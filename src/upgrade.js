/* BLOXIMAX customer accounts, digital-service checkout and order delivery. */
(function () {
  'use strict';
  const cfg = window.BLOXIMAX_CONFIG || {};
  const $ = (id) => document.getElementById(id);
  const say = (id, message, error) => {
    const el = $(id);
    if (!el) return;
    el.textContent = message || '';
    el.className = 'bm-note ' + (error ? 'bm-error' : 'bm-success');
  };
  function toastSafe(message) {
    if (typeof window.toast === 'function') { window.toast(String(message || '')); return; }
    let el = document.getElementById('bm-safe-toast');
    if (!el) {
      el = document.createElement('div');
      el.id = 'bm-safe-toast';
      el.setAttribute('role', 'status');
      el.style.cssText = 'position:fixed;z-index:9999;bottom:22px;left:50%;transform:translateX(-50%);max-width:calc(100% - 32px);padding:12px 18px;border-radius:12px;background:#211536;color:#fff;box-shadow:0 8px 30px #0004;font:14px/1.6 inherit;text-align:center;display:none';
      document.body.appendChild(el);
    }
    el.textContent = String(message || '');
    el.style.display = 'block';
    clearTimeout(el._hideTimer);
    el._hideTimer = window.setTimeout(() => { el.style.display = 'none'; }, 4000);
  }
  const hasSupabase = !!(window.supabase && cfg.supabaseUrl && cfg.supabaseAnonKey);
  const sb = hasSupabase ? window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseAnonKey, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, storage: window.localStorage, storageKey: 'bloxmax-auth-v1' }
  }) : null;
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
    '.bm-confirm-icon{width:64px;height:64px;margin:8px auto 14px;border-radius:50%;display:grid;place-items:center;background:#e6f7ef;color:#16845e;font-size:34px;font-weight:900}.bm-confirm{text-align:center}.bm-confirm .bm-payinfo{text-align:right}' +
    '</style>';
  document.head.insertAdjacentHTML('beforeend', css);
  document.body.insertAdjacentHTML('beforeend',
    '<div class="bm-modal" id="bm-auth"><div class="bm-card">' +
      '<button class="bm-close" data-close="bm-auth">×</button><div class="bm-tag">BLOXIMAX ACCOUNT</div>' +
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
    '<div class="bm-modal" id="bm-order-confirm"><div class="bm-card bm-confirm"><div class="bm-confirm-icon">✓</div><div class="bm-tag">BLOXIMAX ORDER</div><h2>سفارش شما ثبت شد</h2><p>رسید پرداخت شما با موفقیت ارسال شد و سفارش در حال بررسی و پیگیری است. پس از تأیید رسید توسط مدیریت، وضعیت سفارش به‌روزرسانی می‌شود.</p><div class="bm-payinfo" id="bm-confirm-order-id"></div><p class="bm-note bm-success">برای مشاهده آخرین وضعیت، به بخش سفارش‌های من در حساب کاربری مراجعه کن.</p><button class="bm-btn" id="bm-confirm-done">متوجه شدم</button></div></div>' +
    '<div class="bm-modal" id="bm-checkout"><div class="bm-card">' +
      '<button class="bm-close" data-close="bm-checkout">×</button><div class="bm-tag">ORDER CHECKOUT</div><h2>ثبت سفارش و ارسال رسید</h2>' +
      '<p>شماره تماس و توضیحات لازم برای تحویل سرویس را وارد کن؛ مبلغ سفارش از فهرست قیمت فروشگاه محاسبه می‌شود.</p>' +
      '<div class="bm-payinfo" id="bm-payment-info">در حال دریافت اطلاعات پرداخت…</div>' +
      '<label>شماره تماس</label><input id="bm-phone" inputmode="tel" maxlength="30" placeholder="شماره تماس">' +
      '<label>توضیحات سفارش (اختیاری)</label><textarea id="bm-details" rows="3" maxlength="1000" placeholder="توضیحات لازم برای انجام خدمت"></textarea>' +
      '<label>تصویر رسید پرداخت (JPG، PNG یا WebP؛ حداکثر ۵ مگابایت)</label><input id="bm-receipt" type="file" accept="image/jpeg,image/png,image/webp">' +
      '<button class="bm-btn" id="bm-submit-order">ثبت سفارش و ارسال رسید</button><p class="bm-note" id="bm-order-note"></p></div></div>'
  );

  if (location.pathname.toLowerCase().endsWith('/checkout.html')) {
    const summary = document.createElement('section');
    summary.className = 'bm-payinfo';
    summary.innerHTML = '<strong>خلاصه سبد خرید</strong><div id="bm-checkout-items"></div><div class="tot"><span>جمع کالاها</span><span id="bm-checkout-subtotal"></span></div><div class="tot"><span>تخفیف</span><span id="bm-checkout-discount"></span></div><div class="tot"><span>مبلغ قابل پرداخت</span><span id="bm-checkout-total"></span></div><p>کد تخفیف را وارد و اعمال کن تا مبلغ نهایی به‌روزرسانی شود.</p>';
    const payment = $('bm-payment-info');
    if (payment) payment.insertAdjacentElement('afterend', summary);
    const moves = [['items','bm-checkout-items'],['subtot','bm-checkout-subtotal'],['disc','bm-checkout-discount'],['tt','bm-checkout-total']];
    moves.forEach(([source,target])=>{const node=$(source),parent=$(target);if(node&&parent)parent.appendChild(node);});
    const discount=document.querySelector('.discount-row'),message=$('discount-msg');
    if(discount&&summary)summary.appendChild(discount);
    if(message&&summary)summary.appendChild(message);
  }

  function open(id) { const el = $(id); if (el) el.classList.add('show'); }
  function close(id) { const el = $(id); if (el) el.classList.remove('show'); }
  // Keep the checkout visible even if Supabase's browser client/config fails to load.
  if (!sb) {
    if (location.pathname.toLowerCase().endsWith('/checkout.html')) {
      const info = $('bm-payment-info');
      if (info) info.textContent = 'اتصال به سامانه سفارش موقتاً برقرار نشد. صفحه را تازه‌سازی کن؛ اگر مشکل ادامه داشت با پشتیبانی تماس بگیر.';
      const submit = $('bm-submit-order');
      if (submit) { submit.disabled = true; submit.textContent = 'اتصال برقرار نیست'; }
      open('bm-checkout');
    }
    return;
  }
  // Delegate close buttons for dynamically inserted account/checkout dialogs.
  document.addEventListener('click', function (event) {
    const button = event.target.closest('[data-close]');
    if (!button) return;
    event.preventDefault();
    close(button.getAttribute('data-close'));
  });
  $('bm-confirm-done').onclick = () => close('bm-order-confirm');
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
  const colors = {
    'کانفیگ V2Ray':'#2563eb',
    'اشتراک اینترنت':'#7c3aed',
    'سرویس DNS':'#0891b2',
    'خدمات شبکه':'#0f766e'
  };
  function networkIcon(category) {
    const icons = {'کانفیگ V2Ray':'⇄','اشتراک اینترنت':'∞','سرویس DNS':'DNS','خدمات شبکه':'⚙'};
    const label = icons[category] || 'NET';
    const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 160"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#dbeafe"/><stop offset="1" stop-color="#ede9fe"/></linearGradient></defs><rect width="160" height="160" rx="26" fill="url(#g)"/><circle cx="80" cy="80" r="53" fill="#fff" opacity=".72"/><text x="80" y="96" text-anchor="middle" font-family="Arial,sans-serif" font-size="'+(label==='DNS'?29:58)+'" font-weight="700" fill="#245cb2">'+label+'</text></svg>';
    return 'data:image/svg+xml;charset=UTF-8,' + encodeURIComponent(svg);
  }
  async function loadCatalog() {
    if (typeof P === 'undefined') return;
    const result = await sb.from('products').select('id,name,description,category,price,active,available,image_url').eq('active', true).order('id');
    if (result.error || !result.data) {
      const grid=$('g');
      if(grid)grid.innerHTML='<div class="empty">دریافت پلن‌ها ناموفق بود. اتصال فروشگاه را بررسی کنید.</div>';
      console.warn('BLOXIMAX catalog load failed:',result.error);
      return;
    }
    P.splice(0,P.length);
    result.data.forEach(function(row) {
      const category=row.category || 'کانفیگ V2Ray';
      const image=row.image_url && /^https:\/\//i.test(row.image_url) ? row.image_url : networkIcon(category);
      P.push({
        id:Number(row.id), n:String(row.name||''), en:String(row.name||''),
        c:category, col:colors[category]||'#2563eb', pr:Number(row.price||0),
        old:0, im:image, description:String(row.description||''),
        available:row.available!==false
      });
    });
    const chipRoot=$('chips');
    if(chipRoot){
      const cats=['همه'].concat([...new Set(P.map(p=>p.c))]);
      chipRoot.innerHTML=cats.map((name,i)=>'<button type="button" class="chip'+(i===0?' on':'')+'">'+escapeHtml(name)+'</button>').join('');
      chipRoot.onclick=function(e){
        const button=e.target.closest('.chip');
        if(!button)return;
        cat=button.textContent;
        [...chipRoot.children].forEach(b=>b.classList.toggle('on',b===button));
        safeShow();
      };
    }
    const safeShow=function(){
      const q=$('q')?$('q').value.trim().toLowerCase():'';
      const matches=P.filter(function(p){
        return (cat==='همه'||p.c===cat) &&
          (p.n.toLowerCase().includes(q)||p.c.toLowerCase().includes(q)||p.description.toLowerCase().includes(q));
      });
      const card=function(p){
        const image=(String(p.im).startsWith('https://')||String(p.im).startsWith('data:image/'))?p.im:networkIcon(p.c);
        return '<div class="p"><div class="im"><img src="'+escapeHtml(image)+'" alt="'+escapeHtml(p.n)+'" loading="lazy" decoding="async"></div>'+
          '<span class="tag" style="background:'+(colors[p.c]||'#2563eb')+'">'+escapeHtml(p.c)+'</span>'+
          '<h3>'+escapeHtml(p.n)+'</h3>'+
          '<small class="product-desc">'+escapeHtml(p.description||'برای این محصول هنوز توضیحی ثبت نشده است.')+'</small>'+
          '<span class="stock '+(p.available===false?'out':'in')+'">'+(p.available===false?'ناموجود':'موجود')+'</span>'+
          '<div class="price">'+T(p.pr)+'</div>'+
          '<button class="add" data-i="'+Number(p.id)+'" '+(p.available===false?'disabled':'')+'>'+(p.available===false?'ناموجود':'افزودن به سبد')+'</button></div>';
      };
      const grid=$('g');
      if(grid)grid.innerHTML=matches.map(card).join('')||'<div class="empty">در این دسته هنوز پلن فعالی ثبت نشده است.</div>';
    };
    if(typeof show==='function')show=safeShow;
    if($('q'))$('q').oninput=safeShow;
    safeShow();
    if(typeof draw==='function')draw();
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
    if (location.pathname.toLowerCase().endsWith('/checkout.html')) {
      if (!settings || !settings.payment_card_number || !settings.payment_card_holder) {
        toastSafe('اطلاعات کارت و صاحب حساب هنوز توسط مدیر تنظیم نشده است.');
      } else {
        paymentInfo();
        open('bm-checkout');
      }
    }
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
  // Services are rendered in a separate grid, so delegate their add-to-cart clicks too.
  if ($('services-g')) {
    $('services-g').onclick = function (e) {
      const button = e.target.closest('[data-i]');
      if (!button || button.disabled) return;
      if (!session) {
        pendingProduct = button.dataset.i;
        showAuth('login');
        say('bm-auth-note', 'پس از ورود، سرویس انتخابی به سبد خرید اضافه می‌شود.');
        return;
      }
      if (typeof originalGrid === 'function') originalGrid.call($('g'), e);
    };
  }
  if ($('pay')) {
    $('pay').onclick = async function () {
      if (!Object.keys(typeof cart !== 'undefined' ? cart : {}).length) return toastSafe('سبد خرید خالی است');
      // Always take the customer to the dedicated checkout page first.
      if (!location.pathname.toLowerCase().endsWith('/checkout.html')) {
        try { localStorage.setItem('bloxmax-network-cart-v1', JSON.stringify({cart: cart, discount: (typeof discountApplied !== 'undefined' ? discountApplied : null)})); }
        catch (e) { return toastSafe('ذخیره سبد خرید ممکن نشد؛ فضای مرورگر را بررسی کن.'); }
        location.href = 'checkout.html';
        return;
      }
      if (!authRequired()) {
        say('bm-auth-note', 'برای ادامه خرید وارد حساب کاربری شو؛ بعد از ورود فرم پرداخت باز می‌شود.');
        return;
      }
      await loadSettings();
      if (!settings || !settings.payment_card_number || !settings.payment_card_holder) return toastSafe('اطلاعات کارت و صاحب حساب هنوز توسط مدیر تنظیم نشده است.');
      paymentInfo(); open('bm-checkout');
    };
  }
  $('bm-submit-order').onclick = async function () {
    const phone = $('bm-phone').value.trim();
    const file = $('bm-receipt').files[0];
    if (!phone || !file) return say('bm-order-note', 'شماره تماس و تصویر رسید الزامی است.', true);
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
        if (p.available === false) throw new Error('یکی از پلن‌های سبد خرید ناموجود شده است؛ آن را از سبد حذف کن.');
        return { product_id: String(p.id), product_name: p.n, quantity: Number(cartObject[id]), unit_price: Number(p.pr) };
      });
      const subtotal = products.reduce(function (sum, item) { return sum + item.quantity * item.unit_price; }, 0);
      let discountAmount = 0;
      const applied = typeof discountApplied !== 'undefined' ? discountApplied : null;
      if (applied && subtotal >= Number(applied.min_order || 0)) {
        const eligible = products.reduce(function(sum,item){return sum + ((!applied.products || !applied.products.length || applied.products.includes(Number(item.product_id))) ? item.quantity * item.unit_price : 0);},0);
        discountAmount = applied.type === 'percent' ? Math.floor(eligible * Number(applied.value) / 100) : Math.min(Number(applied.value), eligible);
        discountAmount = Math.max(0, Math.min(discountAmount, eligible));
      }
      const total = Math.max(0, subtotal - discountAmount);
      const orderId = 'BM-' + Date.now().toString(36).toUpperCase();
      const safeName = file.name.replace(/[^\w.-]/g, '_').slice(-80);
      const path = user.id + '/' + orderId + '/' + Date.now() + '-' + safeName;
      const upload = await sb.storage.from('payment-receipts').upload(path, file, { upsert: false, contentType: file.type });
      if (upload.error) throw upload.error;
      const insert = await sb.from('orders').insert({
        id: orderId,
        customer_id: user.id,
        customer_email: user.email,
        roblox_username: null,
        phone: phone,
        customer_notes: $('bm-details').value.trim(),
        items: products,
        total_amount: total,
        status: 'awaiting_review',
        discount_code: applied ? applied.code : null,
        receipt_path: path
      });
      if (insert.error) {
        await sb.storage.from('payment-receipts').remove([path]);
        throw insert.error;
      }
      // Notify both store admins after the order is safely saved.
      sb.functions.invoke('telegram-notify', { body: { type: 'order', id: orderId } })
        .then(({ error }) => { if (error) console.warn('Order notification failed:', error.message); })
        .catch((error) => console.warn('Order notification failed:', error));
      cart = {};
      if (typeof discountApplied !== 'undefined') discountApplied = null;
      try { localStorage.removeItem('bloxmax-network-cart-v1'); } catch (e) {}
      if ($('discount-input')) $('discount-input').value = '';
      if (typeof draw === 'function') draw();
      $('bm-receipt').value = '';
      close('bm-checkout');
      $('bm-confirm-order-id').innerHTML = '<b>شماره سفارش:</b> ' + escapeHtml(orderId) + '<br><b>وضعیت فعلی:</b> در حال پیگیری';
      open('bm-order-confirm');
    } catch (e) {
      say('bm-order-note', e.message || 'ثبت سفارش ناموفق بود.', true);
    } finally {
      btn.disabled = false;
    }
  };

  sb.auth.onAuthStateChange(function (event, newSession) {
    session = newSession;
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
    if (session) {
      await Promise.all([loadSettings(), loadCatalog()]);
      if (location.pathname.toLowerCase().endsWith('/checkout.html')) {
        if (settings && settings.payment_card_number && settings.payment_card_holder) {
          paymentInfo();
          open('bm-checkout');
        } else toastSafe('اطلاعات کارت و صاحب حساب هنوز توسط مدیر تنظیم نشده است.');
      }
    } else {
      loadCatalog();
      if (location.pathname.toLowerCase().endsWith('/checkout.html')) showAuth('login');
    }
  });
})();
