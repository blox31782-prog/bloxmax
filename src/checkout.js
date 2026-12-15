(() => {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const fa = (n) => Number(n || 0).toLocaleString('fa-IR');
  const toman = (n) => fa(n) + ' تومان';
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const cfg = window.BLOXYMAX_CONFIG || {};
  const status = (message, error=false) => { $('notice').textContent = message || ''; $('notice').className = 'notice ' + (error ? 'bad' : 'good'); };
  const setBusy = (busy) => { $('submit-order').disabled = busy; $('submit-order').textContent = busy ? 'در حال ثبت سفارش…' : 'ثبت سفارش و ارسال رسید'; };
  let db = null, user = null, products = [], cart = {}, discount = null, discountAmount = 0, settings = null;
  try {
    const saved = JSON.parse(localStorage.getItem('bloxmax-cart-v1') || '{}');
    cart = saved && saved.cart && typeof saved.cart === 'object' ? saved.cart : {};
    discount = saved && saved.discount ? saved.discount : null;
  } catch (_) { cart = {}; discount = null; }

  function showLogin(show) { $('login-card').hidden = !show; $('checkout-layout').hidden = show; }
  function normalizePhone(value) {
    let p = String(value || '').replace(/[۰-۹]/g, d => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d))).replace(/[٠-٩]/g, d => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d))).replace(/[\s()\-]/g, '');
    if (/^09\d{9}$/.test(p)) p = '+98' + p.slice(1);
    else if (/^9\d{9}$/.test(p)) p = '+98' + p;
    if (!/^\+[1-9]\d{7,14}$/.test(p)) throw new Error('شماره تلفن معتبر وارد کن؛ برای ایران مانند 09123456789.');
    return p;
  }
  function loginEmail(phone) { return 'p' + phone.replace(/\D/g, '') + '@bloxmax.invalid'; }
  function saveCart() { try { localStorage.setItem('bloxmax-cart-v1', JSON.stringify({cart, discount})); } catch (_) {} }
  function subtotal() { return Object.keys(cart).reduce((sum,id) => { const p=products.find(x=>String(x.id)===String(id)); return sum + (p ? p.price * Number(cart[id] || 0) : 0); }, 0); }
  function calcDiscount() {
    const sub = subtotal();
    if (!discount || sub < Number(discount.min_order || 0)) return 0;
    const ids = (discount.products || []).map(Number);
    const eligible = Object.keys(cart).reduce((sum,id) => { const p=products.find(x=>String(x.id)===String(id)); return sum + (p && (!ids.length || ids.includes(Number(id))) ? p.price * Number(cart[id] || 0) : 0); }, 0);
    return Math.max(0, Math.min(eligible, discount.type === 'percent' ? Math.floor(eligible * Number(discount.value) / 100) : Math.min(Number(discount.value), eligible)));
  }
  function renderCart() {
    const ids = Object.keys(cart).filter(id => Number(cart[id]) > 0 && products.some(p=>String(p.id)===String(id)));
    if (!ids.length) $('cart-lines').innerHTML = '<div class="empty">سبد خرید خالی است. <a href="index.html">بازگشت به فروشگاه</a></div>';
    else $('cart-lines').innerHTML = ids.map(id => {
      const p=products.find(x=>String(x.id)===String(id)), q=Number(cart[id]);
      return '<div class="product-line"><div class="product-icon">✦</div><div class="product-info"><b>'+esc(p.name)+'</b><small>'+toman(p.price)+' · '+(p.available===false?'ناموجود':'موجود')+'</small></div><div class="quantity"><button type="button" data-minus="'+esc(id)+'" aria-label="کم کردن">−</button><b>'+fa(q)+'</b><button type="button" data-plus="'+esc(id)+'" aria-label="زیاد کردن" '+(p.available===false?'disabled':'')+'>+</button></div><strong>'+toman(p.price*q)+'</strong></div>';
    }).join('');
    discountAmount = calcDiscount();
    $('subtotal').textContent = toman(subtotal());
    $('discount-total').textContent = discountAmount ? '− ' + toman(discountAmount) : toman(0);
    $('grand-total').textContent = toman(Math.max(0, subtotal()-discountAmount));
    $('discount-state').textContent = discount ? 'کد '+discount.code+' اعمال شده است.' : '';
    $('cart-count').textContent = fa(ids.reduce((s,id)=>s+Number(cart[id]),0));
    saveCart();
    $('empty-warning').hidden = !!ids.length;
  }
  function renderPayment() {
    if (!settings || !settings.payment_card_number || !settings.payment_card_holder) {
      $('card-box').innerHTML = '<b>اطلاعات کارت هنوز تنظیم نشده است.</b><p>لطفاً با پشتیبانی فروشگاه تماس بگیر.</p>';
      return;
    }
    const number = String(settings.payment_card_number);
    $('card-box').innerHTML = '<div class="card-caption">کارت‌به‌کارت به حساب فروشگاه</div><div class="card-number" dir="ltr">'+esc(number)+'</div><button type="button" class="copy-card" id="copy-card">کپی شماره کارت</button><div class="card-holder">به نام: <b>'+esc(settings.payment_card_holder)+'</b></div>'+(settings.payment_note?'<p>'+esc(settings.payment_note)+'</p>':'')+(settings.support_contact?'<p>پشتیبانی: '+esc(settings.support_contact)+'</p>':'');
    $('copy-card').addEventListener('click', async () => { try { await navigator.clipboard.writeText(number.replace(/\s/g,'')); status('شماره کارت کپی شد.'); } catch (_) { status('کپی خودکار ممکن نشد؛ شماره کارت را دستی انتخاب کن.', true); } });
  }
  async function loadData() {
    const [p,s] = await Promise.all([
      db.from('products').select('id,name,price,active,available').eq('active',true).order('id'),
      db.from('store_settings').select('payment_card_number,payment_card_holder,payment_note,support_contact').eq('id',1).maybeSingle()
    ]);
    if (p.error) throw p.error;
    if (s.error) throw s.error;
    products = p.data || [];
    settings = s.data;
    renderCart(); renderPayment();
    const profile = await db.from('profiles').select('phone').eq('id',user.id).maybeSingle();
    if (profile.error) throw profile.error;
    if (profile.data && profile.data.phone && !$('phone').value) $('phone').value = profile.data.phone;
    // Revalidate a cart-restored discount against the live public policy; expired or exhausted codes are cleared.
    if (discount && discount.code) {
      const d = await db.from('discount_codes').select('code,discount_type,discount_value,min_order,applies_to_product_ids').eq('code',String(discount.code).toUpperCase()).eq('active',true).maybeSingle();
      if (d.error) throw d.error;
      if (!d.data) discount = null;
      else discount = {code:d.data.code,type:d.data.discount_type,value:Number(d.data.discount_value),min_order:Number(d.data.min_order||0),products:(d.data.applies_to_product_ids||[]).map(Number)};
    }
    renderCart();
  }
  async function refreshAuth() {
    const r = await db.auth.getSession();
    user = r.data && r.data.session ? r.data.session.user : null;
    if (user) { showLogin(false); await loadData(); }
    else { showLogin(true); $('login-note').textContent = 'برای ثبت سفارش، با حساب کاربری فروشگاه وارد شو.'; }
  }
  $('login-form').addEventListener('submit', async e => {
    e.preventDefault();
    const btn = $('login-submit'); btn.disabled = true; $('login-note').textContent = 'در حال ورود…';
    try {
      const phone = normalizePhone($('login-phone').value);
      const password = $('login-password').value;
      if (!password) throw new Error('رمز عبور را وارد کن.');
      const r = await db.auth.signInWithPassword({email:loginEmail(phone),password});
      if (r.error) throw r.error;
      user = r.data.user; showLogin(false); await loadData(); status('با موفقیت وارد شدی.');
    } catch (e2) { $('login-note').textContent = e2.message || 'ورود انجام نشد.'; }
    finally { btn.disabled = false; }
  });
  $('cart-lines').addEventListener('click', e => {
    const plus=e.target.closest('[data-plus]'), minus=e.target.closest('[data-minus]');
    if (plus) { const id=plus.dataset.plus; cart[id]=Number(cart[id]||0)+1; }
    if (minus) { const id=minus.dataset.minus; cart[id]=Number(cart[id]||0)-1; if(cart[id]<=0) delete cart[id]; }
    renderCart();
  });
  $('apply-discount').addEventListener('click', async () => {
    const code=$('discount-code').value.trim().toUpperCase();
    if(!code){discount=null;renderCart();status('کد تخفیف حذف شد.');return;}
    const b=$('apply-discount');b.disabled=true;
    try{
      const r=await db.from('discount_codes').select('code,discount_type,discount_value,min_order,applies_to_product_ids').eq('code',code).eq('active',true).maybeSingle();
      if(r.error)throw r.error;if(!r.data)throw new Error('کد تخفیف معتبر یا فعال نیست.');
      const sub=subtotal();if(sub<Number(r.data.min_order||0))throw new Error('حداقل مبلغ خرید برای این کد رعایت نشده است.');
      const ids=(r.data.applies_to_product_ids||[]).map(Number);
      const eligible=Object.keys(cart).reduce((sum,id)=>{const p=products.find(x=>String(x.id)===String(id));return sum+(p&&(!ids.length||ids.includes(Number(id)))?p.price*Number(cart[id]):0);},0);
      if(!eligible)throw new Error('این کد روی محصولات سبد شما اعمال نمی‌شود.');
      discount={code:r.data.code,type:r.data.discount_type,value:Number(r.data.discount_value),min_order:Number(r.data.min_order||0),products:ids};
      renderCart();status('کد تخفیف اعمال شد.');
    }catch(err){status(err.message||'بررسی کد تخفیف انجام نشد.',true);}
    finally{b.disabled=false;}
  });
  $('receipt').addEventListener('change', () => {
    const f=$('receipt').files[0], preview=$('receipt-preview');
    if(!f){preview.hidden=true;return;}
    if(!['image/jpeg','image/png','image/webp'].includes(f.type)||f.size>5*1024*1024){preview.hidden=true;status('فقط JPG، PNG یا WebP تا حجم ۵ مگابایت مجاز است.',true);$('receipt').value='';return;}
    preview.src=URL.createObjectURL(f);preview.hidden=false;
  });
  $('checkout-form').addEventListener('submit', async e => {
    e.preventDefault();status('');
    if(!user){showLogin(true);return;}
    const username=$('roblox').value.trim(), phone=$('phone').value.trim(), file=$('receipt').files[0];
    if(!username||!phone||!file)return status('نام کاربری روبلاکس، شماره تماس و تصویر رسید را کامل کن.',true);
    if(!settings||!settings.payment_card_number||!settings.payment_card_holder)return status('اطلاعات کارت فروشگاه هنوز تنظیم نشده است.',true);
    if(!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>5*1024*1024)return status('تصویر رسید باید JPG، PNG یا WebP و حداکثر ۵ مگابایت باشد.',true);
    const ids=Object.keys(cart).filter(id=>Number(cart[id])>0);
    if(!ids.length)return status('سبد خرید خالی است.',true);
    const unavailable=ids.find(id=>{const p=products.find(x=>String(x.id)===String(id));return !p||p.available===false;});
    if(unavailable)return status('یکی از محصولات سبد خرید ناموجود شده یا دیگر در فروشگاه نیست. سبد را اصلاح کن.',true);
    const items=ids.map(id=>{const p=products.find(x=>String(x.id)===String(id));return {product_id:String(p.id),product_name:p.name,quantity:Number(cart[id]),unit_price:Number(p.price)};});
    const sub=items.reduce((sum,x)=>sum+x.quantity*x.unit_price,0), disc=calcDiscount(), total=Math.max(0,sub-disc);
    setBusy(true);
    let path=null;
    try{
      const fresh=await db.auth.getUser();if(fresh.error||!fresh.data.user)throw new Error('نشست ورود منقضی شده؛ دوباره وارد شو.');
      const orderId='BM-'+Date.now().toString(36).toUpperCase();
      const safeName=file.name.replace(/[^\w.-]/g,'_').slice(-80);
      path=fresh.data.user.id+'/'+orderId+'/'+Date.now()+'-'+safeName;
      const up=await db.storage.from('payment-receipts').upload(path,file,{upsert:false,contentType:file.type});
      if(up.error)throw up.error;
      const row={id:orderId,customer_id:fresh.data.user.id,customer_email:fresh.data.user.email,roblox_username:username,phone,customer_notes:$('details').value.trim(),items,total_amount:total,status:'awaiting_review',discount_code:discount?discount.code:null,discount_amount:disc,receipt_path:path};
      const ins=await db.from('orders').insert(row);
      if(ins.error){await db.storage.from('payment-receipts').remove([path]);path=null;throw ins.error;}
      db.functions.invoke('telegram-notify',{body:{type:'order',id:orderId}}).then(({error})=>{if(error)console.warn('Order notification failed',error);}).catch(err=>console.warn('Order notification failed',err));
      cart={};discount=null;localStorage.removeItem('bloxmax-cart-v1');
      $('checkout-layout').hidden=true;$('success-card').hidden=false;
      $('success-id').textContent=orderId;$('success-total').textContent=toman(total);
      window.scrollTo({top:0,behavior:'smooth'});
    }catch(err){status('ثبت سفارش انجام نشد: '+(err.message||'خطای نامشخص'),true);}
    finally{setBusy(false);}
  });
  $('back-store').addEventListener('click',()=>location.href='index.html');
  if(!window.supabase||!cfg.supabaseUrl||!cfg.supabaseAnonKey){showLogin(true);$('login-note').textContent='اتصال به سامانه برقرار نشد. صفحه را تازه‌سازی کن یا با پشتیبانی تماس بگیر.';return;}
  db=window.supabase.createClient(cfg.supabaseUrl,cfg.supabaseAnonKey,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true,storage:window.localStorage,storageKey:'bloxmax-auth-v1'}});
  refreshAuth().catch(err=>{showLogin(true);$('login-note').textContent='بارگذاری صفحه ناموفق بود: '+(err.message||'خطای اتصال');});
  db.auth.onAuthStateChange((event,session)=>{user=session&&session.user||null;if(user){showLogin(false);setTimeout(()=>loadData().catch(e=>status(e.message,true)),0);}else showLogin(true);});
})();