/* BLOXYMAX customer account, checkout and order tracking. */
(function () {
  'use strict';
  const cfg = window.BLOXYMAX_CONFIG || {};
  const $ = (id) => document.getElementById(id);
  const say = (id, message, error) => {
    const el = $(id);
    if (!el) return;
    el.textContent = message || '';
    el.className = 'bm-note ' + (error ? 'bm-error' : 'bm-success');
  };
  if (!window.supabase || !cfg.supabaseUrl || !cfg.supabaseAnonKey) return;

  const sb = window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseAnonKey, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
  });
  let session = null;
  let mode = 'login';
  let pendingProduct = null;
  let settings = null;

  const css = '<style>' +
    '.bm-modal{position:fixed;inset:0;background:#090611c9;z-index:100;display:none;align-items:center;justify-content:center;padding:16px;backdrop-filter:blur(6px)}' +
    '.bm-modal.show{display:flex}.bm-card{width:min(100%,520px);max-height:92vh;overflow:auto;background:var(--card,#fff);color:var(--ink,#211536);border:1px solid var(--line,#ddd);border-radius:20px;padding:22px;box-shadow:0 24px 80px #0006}' +
    '.bm-card h2{margin:0 0 8px;font-size:22px}.bm-card p{color:var(--mut,#777);font-size:13px}.bm-card label{display:block;font-size:13px;margin:12px 0 5px}' +
    '.bm-card input,.bm-card textarea{width:100%;padding:11px;border:1px solid var(--line,#ddd);border-radius:10px;background:var(--bg,#fff);color:var(--ink);font:inherit}' +
    '.bm-btn{border:0;border-radius:10px;padding:11px 16px;background:var(--pu,#6a2bd9);color:#fff;font:inherit;font-weight:700;width:100%;margin-top:12px}' +
    '.bm-ghost{border:0;background:none;color:var(--pu,#6a2bd9);font:inherit;padding:10px;cursor:pointer}.bm-close{float:left;border:0;background:none;font-size:24px;color:inherit;cursor:pointer}' +
    '.bm-auth-tabs{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin:14px 0}.bm-auth-tabs button{padding:10px;border:1px solid var(--line);border-radius:10px;background:transparent;color:inherit;font:inherit}.bm-auth-tabs button.active{background:var(--pu);color:white;border-color:var(--pu)}' +
    '.bm-note{font-size:12px!important;min-height:20px}.bm-error{color:#c03950!important}.bm-success{color:#16845e!important}.bm-tag{display:inline-block;background:#eee8ff;color:#5b35b5;padding:4px 9px;border-radius:20px;font-size:11px}' +
    '.bm-payinfo{background:var(--bg,#f6f4fb);border:1px solid var(--line);border-radius:12px;padding:12px;margin:12px 0;font-size:13px}.bm-order{border:1px solid var(--line);border-radius:12px;padding:12px;margin:10px 0;font-size:13px}.bm-order small{color:var(--mut)}' +
    '</style>';
  document.head.insertAdjacentHTML('beforeend', css);
  document.body.insertAdjacentHTML('beforeend',
    '<div class="bm-modal" id="bm-auth"><div class="bm-card">' +
      '<button class="bm-close" data-close="bm-auth">×</button><div class="bm-tag">BLOXYMAX ACCOUNT</div>' +
      '<h2>حساب کاربری</h2><div class="bm-auth-tabs"><button type="button" id="bm-tab-signup" class="active">ساخت حساب</button><button type="button" id="bm-tab-login">ورود</button></div>' +
      '<div id="bm-signup-panel"><p>نام، نام خانوادگی، شماره تلفن و رمز عبور را وارد کن.</p>' +
      '<label>نام</label><input id="bm-first-name" maxlength="60" autocomplete="given-name" placeholder="نام">' +
      '<label>نام خانوادگی</label><input id="bm-last-name" maxlength="60" autocomplete="family-name" placeholder="نام خانوادگی">' +
      '<label>شماره تلفن</label><input id="bm-signup-phone" type="tel" maxlength="20" autocomplete="tel" placeholder="مثلاً 09123456789">' +
      '<label>رمز عبور (حداقل ۸ حرف یا عدد)</label><input id="bm-signup-password" type="password" minlength="8" autocomplete="new-password" placeholder="رمز عبور">' +
      '<label>کد امنیتی: <b id="bm-captcha-question"></b></label><input id="bm-captcha-answer" inputmode="numeric" placeholder="پاسخ را وارد کن">' +
      '<button class="bm-btn" id="bm-signup-submit">ساخت حساب</button></div>' +
      '<div id="bm-login-panel" hidden><p>شماره تلفن و رمز عبور حساب را وارد کن.</p>' +
      '<label>شماره تلفن</label><input id="bm-login-phone" type="tel" maxlength="20" autocomplete="tel" placeholder="شماره تلفن ثبت‌شده">' +
      '<label>رمز عبور</label><input id="bm-login-password" type="password" autocomplete="current-password" placeholder="رمز عبور">' +
      '<button class="bm-btn" id="bm-login-submit">ورود به حساب</button></div>' +
      '<p class="bm-note" id="bm-auth-note"></p></div></div>' +
    '<div class="bm-modal" id="bm-checkout"><div class="bm-card">' +
      '<button class="bm-close" data-close="bm-checkout">×</button><div class="bm-tag">ORDER CHECKOUT</div><h2>ثبت سفارش و ارسال رسید</h2>' +
      '<p>اطلاعات تماس و نام کاربری بازی را وارد کن؛ مبلغ سفارش از فهرست قیمت معتبر فروشگاه محاسبه می‌شود.</p>' +
      '<div class="bm-payinfo" id="bm-payment-info">در حال دریافت اطلاعات پرداخت…</div>' +
      '<label>نام کاربری Roblox</label><input id="bm-roblox" maxlength="64" placeholder="نام کاربری دقیق">' +
      '<label>شماره تماس</label><input id="bm-phone" inputmode="tel" maxlength="30" placeholder="شماره تماس">' +
      '<label>توضیحات سفارش (اختیاری)</label><textarea id="bm-details" rows="3" maxlength="1000" placeholder="توضیحات لازم برای انجام خدمت"></textarea>' +
      '<label>تصویر رسید پرداخت (JPG، PNG یا WebP؛ حداکثر ۵ مگابایت)</label><input id="bm-receipt" type="file" accept="image/jpeg,image/png,image/webp">' +
      '<button class="bm-btn" id="bm-submit-order">ثبت سفارش و ارسال رسید</button><p class="bm-note" id="bm-order-note"></p></div></div>' +
    '<div class="bm-modal" id="bm-account"><div class="bm-card">' +
      '<button class="bm-close" data-close="bm-account">×</button><div class="bm-tag">MY ACCOUNT</div><h2>حساب کاربری و سفارش‌ها</h2>' +
      '<p id="bm-account-email"></p><h3>سفارش‌های من</h3><div id="bm-order-history">در حال دریافت سفارش‌ها…</div><hr><h3>پشتیبانی</h3><form id="bm-ticket-form"><label>موضوع درخواست</label><input id="bm-ticket-subject" maxlength="160" required placeholder="موضوع درخواست"><label>پیام</label><textarea id="bm-ticket-body" rows="3" maxlength="2000" required placeholder="متن درخواست"></textarea><button class="bm-btn" type="submit">ارسال درخواست پشتیبانی</button></form><div id="bm-ticket-history"></div>' +
      '<button class="bm-btn" id="bm-logout">خروج از حساب</button></div></div>'
  );

  function open(id) { $(id).classList.add('show'); }
  let captchaExpected=0, authPhone='', authReturnPanel='signup';
  function newCaptcha(){const x=Math.floor(Math.random()*8)+2,y=Math.floor(Math.random()*8)+1;captchaExpected=x+y;$('bm-captcha-question').textContent=x+' + '+y+' = ؟';$('bm-captcha-answer').value='';}
  function normalizePhone(value){let p=String(value||'').replace(/[۰-۹]/g,d=>String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d))).replace(/[٠-٩]/g,d=>String('٠١٢٣٤٥٦٧٨٩'.indexOf(d))).replace(/[\s()\-]/g,'');if(/^09\d{9}$/.test(p))p='+98'+p.slice(1);else if(/^9\d{9}$/.test(p))p='+98'+p;if(!/^\+[1-9]\d{7,14}$/.test(p))throw new Error('شماره را با پیش‌شماره کشور وارد کن؛ برای ایران مثل 09123456789.');return p;}
  function localPhone(p){return p.startsWith('+98')?'0'+p.slice(3):p;}
  function accountEmail(p){return 'p'+p.replace(/\D/g,'')+'@bloxmax.invalid';}
  function setAuthTab(tab){authReturnPanel=tab;$('bm-signup-panel').hidden=tab!=='signup';$('bm-login-panel').hidden=tab!=='login';$('bm-tab-signup').classList.toggle('active',tab==='signup');$('bm-tab-login').classList.toggle('active',tab==='login');say('bm-auth-note','');if(tab==='signup')newCaptcha();}
  function showAuth(tab){setAuthTab(tab==='login'?'login':'signup');open('bm-auth');}
  $('bm-tab-signup').onclick=()=>setAuthTab('signup');$('bm-tab-login').onclick=()=>setAuthTab('login');
  async function finishCustomerProfile(user, pending){
    const phone=user.user_metadata?.phone_local||user.user_metadata?.phone||(pending&&pending.phone)||user.phone||'';
    const first=pending?.first_name||user.user_metadata?.first_name||'';
    const last=pending?.last_name||user.user_metadata?.last_name||'';
    const profile={id:user.id,email:user.email||'',display_name:(first+' '+last).trim()||user.user_metadata?.display_name||'',first_name:first,last_name:last,phone};
    const [saved,customerSaved]=await Promise.all([sb.from('profiles').upsert(profile),sb.from('customer_profiles').upsert({id:user.id,email:user.email||'',first_name:first,last_name:last,phone})]);
    if(saved.error)throw saved.error;
    if(customerSaved.error)throw customerSaved.error;
    if(pending)localStorage.removeItem('bloxymax_pending_customer');
  }
  $('bm-signup-submit').onclick=async function(){
    const b=this;b.disabled=true;
    try{
      const phone=normalizePhone($('bm-signup-phone').value), first=$('bm-first-name').value.trim(), last=$('bm-last-name').value.trim(), password=$('bm-signup-password').value;
      if(!first||!last)throw new Error('نام و نام خانوادگی را کامل وارد کن.');
      if(password.length<8)throw new Error('رمز عبور باید حداقل ۸ کاراکتر باشد.');
      if($('bm-captcha-answer').value.trim()!==String(captchaExpected)){newCaptcha();throw new Error('پاسخ کد امنیتی درست نیست.');}
      const pending={first_name:first,last_name:last,phone:localPhone(phone)};
      localStorage.setItem('bloxymax_pending_customer',JSON.stringify(pending));
      const result=await sb.auth.signUp({email:accountEmail(phone),password,options:{data:{first_name:first,last_name:last,phone_local:localPhone(phone),phone:localPhone(phone),display_name:first+' '+last}}});
      if(result.error)throw result.error;
      if(result.data.session){await finishCustomerProfile(result.data.user,pending);say('bm-auth-note','حساب ساخته شد؛ وارد حساب شدی.');}
      else say('bm-auth-note','حساب ساخته شد. برای ورود فوری، تأیید ایمیل در تنظیمات Supabase باید خاموش باشد؛ سپس با شماره و رمز وارد شو.');
    }catch(err){say('bm-auth-note',err.message||'ساخت حساب ناموفق بود.',true);}
    finally{b.disabled=false;}
  };
  $('bm-login-submit').onclick=async function(){
    const b=this;b.disabled=true;
    try{
      const phone=normalizePhone($('bm-login-phone').value),password=$('bm-login-password').value;
      if(!password)throw new Error('رمز عبور را وارد کن.');
      const result=await sb.auth.signInWithPassword({email:accountEmail(phone),password});
      if(result.error)throw result.error;
      say('bm-auth-note','ورود موفق بود؛ در حال بازکردن حساب…');
    }catch(err){say('bm-auth-note',err.message||'شماره تلفن یا رمز عبور نادرست است.',true);}
    finally{b.disabled=false;}
  };

  async function loadSettings() {
    const result = await sb.from('store_settings').select('payment_card_number,payment_card_holder,payment_note,support_contact').eq('id', 1).maybeSingle();
    if (!result.error) settings = result.data;
  }
  async function loadCatalog() {
    if (typeof P === 'undefined') return;
    const result = await sb.from('products').select('id,name,description,category,price,active,image_url').eq('active', true).order('id');
    if (result.error || !result.data) return;
    const activeIds = new Set();
    const colors = { 'معمولی':'#6b7280', 'نادر':'#2f6bff', 'افسانه‌ای':'#e0a100' };
    const placeholder = 'data:image/svg+xml;charset=UTF-8,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 160"><rect width="160" height="160" rx="24" fill="#eee8ff"/><text x="80" y="100" text-anchor="middle" font-size="76">🍍</text></svg>');
    result.data.forEach(function (row) {
      activeIds.add(Number(row.id));
      let item = P.find(function (p) { return Number(p.id) === Number(row.id); });
      if (!item) {
        item = { id:Number(row.id), n:row.name, en:row.name, c:row.category || 'معمولی', col:colors[row.category] || colors['معمولی'], pr:Number(row.price), old:0, im:placeholder };
        P.push(item);
      }
      item.n = row.name;
      item.pr = Number(row.price);
      item.c = row.category || 'معمولی';
      item.col = colors[item.c] || colors['معمولی'];
      item.im = row.image_url && /^https:\/\//i.test(row.image_url) ? row.image_url : (item.im || placeholder);
    });
    P.splice(0, P.length, ...P.filter(function (p) { return activeIds.has(Number(p.id)); }));
    const safeShow = function () {
      const q = $('q').value.trim().toLowerCase();
      const list = P.filter(function (p) { return (cat === 'همه' || p.c === cat) && (p.n.toLowerCase().includes(q) || String(p.en || '').toLowerCase().includes(q)); });
      const html = list.map(function (p) {
        const image = (String(p.im).startsWith('https://') || String(p.im).startsWith('data:image/png;base64,') || String(p.im).startsWith('data:image/svg+xml')) ? p.im : placeholder;
        return '<div class="p"><div class="im"><img src="' + image + '" alt="' + escapeHtml(p.n) + '"></div><h3>' + escapeHtml(p.n) + '</h3><small>' + escapeHtml(p.en || '') + '</small><span class="tag" style="background:' + (colors[p.c] || colors['معمولی']) + '">' + escapeHtml(p.c) + '</span><div class="price">' + T(p.pr) + (p.old ? '<s>' + fa(p.old) + '</s>' : '') + '</div><button class="add" data-i="' + Number(p.id) + '">افزودن به سبد</button></div>';
      }).join('');
      $('g').innerHTML = html || '<div class="empty">محصولی برای نمایش وجود ندارد.</div>';
    };
    show = safeShow;
    $('q').oninput = safeShow;
    safeShow();
    if (typeof draw === 'function') draw();
  }
  function paymentInfo() {
    const el = $('bm-payment-info');
    if (!settings) {
      el.textContent = 'اطلاعات پرداخت هنوز توسط مدیر فروشگاه ثبت نشده است.';
      return;
    }
    const card = settings.payment_card_number ? '<b>شماره کارت:</b> ' + escapeHtml(settings.payment_card_number) + '<br>' : '';
    const holder = settings.payment_card_holder ? '<b>به نام:</b> ' + escapeHtml(settings.payment_card_holder) + '<br>' : '';
    const note = settings.payment_note ? escapeHtml(settings.payment_note) : '';
    const support = settings.support_contact ? '<br><b>پشتیبانی:</b> ' + escapeHtml(settings.support_contact) : '';
    el.innerHTML = (card + holder + note + support) || 'اطلاعات پرداخت هنوز توسط مدیر فروشگاه ثبت نشده است.';
  }
  function escapeHtml(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, function (ch) {
      return ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]);
    });
  }
  async function afterLogin() {
    const result = await sb.auth.getUser();
    if (result.error || !result.data.user) throw new Error('نشست کاربری معتبر نیست؛ دوباره وارد شو.');
    session = (await sb.auth.getSession()).data.session;
    try {
      const pending=JSON.parse(localStorage.getItem('bloxymax_pending_customer')||'null');
      const user=result.data.user, phone=user.user_metadata?.phone_local||user.user_metadata?.phone||(pending&&pending.phone)||user.phone||'';
      const first=pending?.first_name||user.user_metadata?.first_name||'', last=pending?.last_name||user.user_metadata?.last_name||'';
      const profile={id:user.id,email:user.email||'',display_name:pending?[pending.first_name,pending.last_name].join(' '):(user.user_metadata?.display_name||''),first_name:first,last_name:last,phone};
      const [saved,customerSaved]=await Promise.all([sb.from('profiles').upsert(profile),sb.from('customer_profiles').upsert({id:user.id,email:user.email||'',first_name:first,last_name:last,phone})]);
      if(saved.error) throw saved.error;
      if(customerSaved.error) throw customerSaved.error;
      if(pending) localStorage.removeItem('bloxymax_pending_customer');
    } catch(profileError){console.warn('Customer profile save failed',profileError);toastSafe('ورود انجام شد؛ ذخیره اطلاعات تماس ناموفق بود: '+profileError.message);}

    if (pendingProduct != null && typeof cart !== 'undefined') {
      const id = String(pendingProduct);
      cart[id] = (cart[id] || 0) + 1;
      if (typeof draw === 'function') draw();
      pendingProduct = null;
    }
    await Promise.all([loadSettings(), loadCatalog()]);
    if (typeof window.toast === 'function') window.toast('با موفقیت وارد شدی');
  }
  function authRequired() {
    if (session) return true;
    showAuth('login');
    return false;
  }

  const originalGrid = $('g') && $('g').onclick;
  if ($('g')) {
    $('g').onclick = function (e) {
      const button = e.target.closest('[data-i]');
      if (!button) return;
      if (!session) {
        pendingProduct = button.dataset.i;
        showAuth('login');
        say('bm-auth-note', 'پس از ورود، محصول انتخابی به سبد خرید اضافه می‌شود.');
        return;
      }
      if (typeof originalGrid === 'function') originalGrid.call($('g'), e);
    };
  }
  if ($('pay')) {
    $('pay').onclick = async function () {
      if (!Object.keys(typeof cart !== 'undefined' ? cart : {}).length) return toastSafe('سبد خرید خالی است');
      if (!authRequired()) return;
      await loadSettings();
      if (!settings || !settings.payment_card_number || !settings.payment_card_holder) {
        return toastSafe('اطلاعات کارت و صاحب حساب هنوز توسط مدیر تنظیم نشده است.');
      }
      paymentInfo();
      open('bm-checkout');
    };
  }
  $('bm-submit-order').onclick = async function () {
    const username = $('bm-roblox').value.trim();
    const phone = $('bm-phone').value.trim();
    const file = $('bm-receipt').files[0];
    if (!username || !phone || !file) return say('bm-order-note', 'نام کاربری، شماره تماس و تصویر رسید الزامی است.', true);
    if (!['image/jpeg','image/png','image/webp'].includes(file.type)) return say('bm-order-note', 'فقط تصویر JPG، PNG یا WebP مجاز است.', true);
    if (file.size > 5 * 1024 * 1024) return say('bm-order-note', 'حجم رسید باید کمتر از ۵ مگابایت باشد.', true);
    const btn = $('bm-submit-order');
    btn.disabled = true;
    try {
      const userResult = await sb.auth.getUser();
      if (userResult.error || !userResult.data.user) throw new Error('لطفاً دوباره وارد حساب شو.');
      const user = userResult.data.user;
      const cartObject = typeof cart !== 'undefined' ? cart : {};
      const ids = Object.keys(cartObject);
      if (!ids.length) throw new Error('سبد خرید خالی است.');
      const products = ids.map(function (id) {
        const p = typeof P !== 'undefined' && P.find(function (item) { return String(item.id) === String(id); });
        if (!p) throw new Error('یکی از محصولات سبد خرید پیدا نشد.');
        return { product_id: String(p.id), product_name: p.n, quantity: Number(cartObject[id]), unit_price: Number(p.pr) };
      });
      const total = products.reduce(function (sum, item) { return sum + item.quantity * item.unit_price; }, 0);
      const orderId = 'BM-' + Date.now().toString(36).toUpperCase();
      const safeName = file.name.replace(/[^\w.-]/g, '_').slice(-80);
      const path = user.id + '/' + orderId + '/' + Date.now() + '-' + safeName;
      const upload = await sb.storage.from('payment-receipts').upload(path, file, { upsert: false, contentType: file.type });
      if (upload.error) throw upload.error;
      const insert = await sb.from('orders').insert({
        id: orderId,
        customer_id: user.id,
        customer_email: user.email,
        roblox_username: username,
        phone: phone,
        customer_notes: $('bm-details').value.trim(),
        items: products,
        total_amount: total,
        status: 'awaiting_review',
        discount_code: (typeof discountApplied !== 'undefined' && discountApplied) ? discountApplied.code : null,
        receipt_path: path
      });
      if (insert.error) {
        await sb.storage.from('payment-receipts').remove([path]);
        throw insert.error;
      }
      cart = {};
      if (typeof discountApplied !== 'undefined') discountApplied = null;
      if ($('discount-input')) $('discount-input').value = '';
      if (typeof draw === 'function') draw();
      $('bm-receipt').value = '';
      close('bm-checkout');
      toastSafe('سفارش ثبت شد؛ از بخش حساب کاربری وضعیت آن را پیگیری کن.');
    } catch (e) {
      say('bm-order-note', e.message || 'ثبت سفارش ناموفق بود.', true);
    } finally {
      btn.disabled = false;
    }
  };

  async function showAccount() {
    if (!authRequired()) return;
    const user = (await sb.auth.getUser()).data.user;
    const profileResult=await sb.from('profiles').select('first_name,last_name,phone').eq('id',user.id).maybeSingle();
    const profile=profileResult.data||{};
    $('bm-account-email').textContent=[profile.first_name,profile.last_name,user.phone||profile.phone].filter(Boolean).join(' · ');
    $('bm-order-history').textContent = 'در حال دریافت سفارش‌ها…';
    open('bm-account');
    loadCustomerTickets(user.id);
    const result = await sb.from('orders').select('id,items,total_amount,status,created_at,receipt_path').eq('customer_id', user.id).order('created_at', { ascending: false }).limit(30);
    if (result.error) {
      $('bm-order-history').textContent = 'دریافت سفارش‌ها ناموفق بود: ' + result.error.message;
      return;
    }
    const statusNames = { awaiting_review:'در انتظار بررسی', in_progress:'در حال انجام', completed:'تکمیل‌شده', rejected:'ردشده', cancelled:'لغوشده' };
    const rows = result.data || [];
    $('bm-order-history').innerHTML = rows.length ? rows.map(function (o) {
      const items = (o.items || []).map(function (x) { return escapeHtml(x.product_name) + ' × ' + Number(x.quantity).toLocaleString('fa-IR'); }).join('، ');
      return '<div class="bm-order"><b>' + escapeHtml(o.id) + '</b><br>' + items +
        '<br><b>' + Number(o.total_amount).toLocaleString('fa-IR') + ' تومان</b><br><small>' +
        escapeHtml(statusNames[o.status] || o.status) + ' · ' + new Date(o.created_at).toLocaleDateString('fa-IR') + '</small></div>';
    }).join('') : 'هنوز سفارشی ثبت نکرده‌ای.';
  }
  async function loadCustomerTickets(userId) {
    const target = $('bm-ticket-history');
    target.textContent = 'در حال دریافت درخواست‌ها…';
    const result = await sb.from('tickets').select('id,subject,status,created_at').eq('customer_id', userId).order('created_at', {ascending:false}).limit(20);
    if (result.error) { target.textContent = 'دریافت درخواست‌ها ناموفق بود: ' + result.error.message; return; }
    const tickets = result.data || [];
    if (!tickets.length) { target.textContent = 'درخواستی ثبت نکرده‌ای.'; return; }
    const ids = tickets.map(function (t) { return t.id; });
    const messagesResult = await sb.from('ticket_messages').select('ticket_id,sender_id,body,created_at').in('ticket_id', ids).order('created_at', {ascending:true});
    const messages = messagesResult.data || [];
    const statuses = {open:'باز',in_progress:'در حال پیگیری',closed:'بسته'};
    target.innerHTML = tickets.map(function (t) {
      const thread = messages.filter(function (m) { return m.ticket_id === t.id; }).map(function (m) {
        return '<p><b>' + (m.sender_id === userId ? 'شما' : 'پشتیبانی') + ':</b> ' + escapeHtml(m.body) + '</p>';
      }).join('');
      return '<div class="bm-order"><b>' + escapeHtml(t.subject) + '</b> · ' + escapeHtml(statuses[t.status] || t.status) + '<div>' + thread + '</div><button class="bm-ghost" data-ticket-reply="' + escapeHtml(t.id) + '">پاسخ به درخواست</button><div id="bm-ticket-reply-' + escapeHtml(t.id) + '" hidden><textarea rows="2" maxlength="2000" placeholder="پیام شما"></textarea><button class="bm-btn" data-ticket-send="' + escapeHtml(t.id) + '">ارسال پیام</button></div></div>';
    }).join('');
    target.querySelectorAll('[data-ticket-reply]').forEach(function (b) {
      b.onclick = function () { const el = $('bm-ticket-reply-' + b.dataset.ticketReply); el.hidden = !el.hidden; };
    });
    target.querySelectorAll('[data-ticket-send]').forEach(function (b) {
      b.onclick = async function () {
        const id = b.dataset.ticketSend, area = $('bm-ticket-reply-' + id).querySelector('textarea'), body = area.value.trim();
        if (!body) return;
        b.disabled = true;
        const sent = await sb.from('ticket_messages').insert({ticket_id:id,sender_id:userId,body:body});
        b.disabled = false;
        if (sent.error) toastSafe(sent.error.message); else { toastSafe('پیام ارسال شد.'); await loadCustomerTickets(userId); }
      };
    });
  }
  $('bm-ticket-form').onsubmit = async function (e) {
    e.preventDefault();
    const subject = $('bm-ticket-subject').value.trim(), body = $('bm-ticket-body').value.trim();
    if (!subject || !body) return;
    const userResult = await sb.auth.getUser();
    if (userResult.error || !userResult.data.user) return toastSafe('برای ارسال درخواست وارد حساب شو.');
    const user = userResult.data.user;
    const created = await sb.from('tickets').insert({customer_id:user.id,subject:subject}).select('id').single();
    if (created.error) return toastSafe(created.error.message);
    const sent = await sb.from('ticket_messages').insert({ticket_id:created.data.id,sender_id:user.id,body:body});
    if (sent.error) return toastSafe('درخواست ساخته شد اما پیام ارسال نشد: ' + sent.error.message);
    $('bm-ticket-form').reset();
    toastSafe('درخواست پشتیبانی ثبت شد.');
    await loadCustomerTickets(user.id);
  };
  const accountLink = $('account-link');
  function syncAccountLink(active) {
    if (!accountLink) return;
    accountLink.textContent = active ? 'داشبورد' : 'ورود به حساب';
    accountLink.href = active ? 'dashboard.html' : 'account.html';
  }
  syncAccountLink(!!session);
  $('bm-logout').onclick = async function () {
    await sb.auth.signOut();
    session = null;
    syncAccountLink(false);
    close('bm-account');
    toastSafe('از حساب خارج شدی');
  };

  sb.auth.onAuthStateChange(function (event, newSession) {
    session = newSession;
    syncAccountLink(!!newSession);
    if (event === 'SIGNED_IN' && newSession) {
      window.setTimeout(function () {
        close('bm-auth');
        afterLogin().catch(function (error) {
          toastSafe(error.message || 'ورود انجام شد، اما بارگذاری حساب ناموفق بود.');
        });
      }, 0);
    }
  });
  sb.auth.getSession().then(async function (result) {
    session = result.data.session;
    if (session) await Promise.all([loadSettings(), loadCatalog()]); else loadCatalog();
  });
})();
