/* BLOXYMAX storefront upgrade. Demo mode remains enabled until Supabase is configured. */
(function(){
 const cfg=window.BLOXYMAX_CONFIG||{};
 const style=`<style>
 .bm-modal{position:fixed;inset:0;background:#090611c9;z-index:100;display:none;align-items:center;justify-content:center;padding:16px;backdrop-filter:blur(6px)}.bm-modal.show{display:flex}.bm-card{width:min(100%,470px);max-height:92vh;overflow:auto;background:var(--card,#fff);color:var(--ink,#211536);border:1px solid var(--line,#ddd);border-radius:20px;padding:22px;box-shadow:0 24px 80px #0006}.bm-card h2{margin:0 0 8px;font-size:22px}.bm-card p{color:var(--mut,#777);font-size:13px}.bm-card label{display:block;font-size:13px;margin:12px 0 5px}.bm-card input,.bm-card textarea{width:100%;padding:11px;border:1px solid var(--line,#ddd);border-radius:10px;background:var(--bg,#fff);color:var(--ink);font:inherit}.bm-btn{border:0;border-radius:10px;padding:11px 16px;background:var(--pu,#6a2bd9);color:#fff;font:inherit;font-weight:700;width:100%;margin-top:12px}.bm-ghost{border:0;background:none;color:var(--pu,#6a2bd9);font:inherit;padding:10px;cursor:pointer}.bm-close{float:left;border:0;background:none;font-size:24px;color:inherit;cursor:pointer}.bm-note{font-size:12px!important;min-height:20px}.bm-error{color:#c03950!important}.bm-success{color:#16845e!important}.bm-row{display:flex;gap:8px}.bm-row>*{flex:1}.bm-tag{display:inline-block;background:#eee8ff;color:#5b35b5;padding:4px 9px;border-radius:20px;font-size:11px}
 </style>`;
 document.head.insertAdjacentHTML('beforeend',style);
 document.body.insertAdjacentHTML('beforeend',`
 <div class="bm-modal" id="bm-auth"><div class="bm-card"><button class="bm-close" data-close="bm-auth">×</button><div class="bm-tag">BLOXYMAX ACCOUNT</div><h2 id="bm-auth-title">ورود به حساب کاربری</h2><p id="bm-auth-desc">برای خرید و پیگیری سفارش وارد حساب خود شوید.</p>
 <div id="bm-auth-fields"><label>ایمیل</label><input id="bm-email" type="email" autocomplete="email" placeholder="name@example.com"><label>رمز عبور</label><input id="bm-password" type="password" autocomplete="current-password" placeholder="رمز عبور"></div>
 <div id="bm-captcha-area"><label>کد امنیتی</label><div class="bm-row"><input id="bm-captcha-answer" placeholder="پاسخ را وارد کنید"><div id="bm-captcha" class="bm-tag" style="display:grid;place-items:center;font-size:19px;letter-spacing:4px"></div><button class="bm-ghost" id="bm-refresh-captcha" type="button">↻</button></div></div>
 <div id="bm-otp-area" style="display:none"><label>کد یک‌بارمصرف ایمیل</label><input id="bm-otp" inputmode="numeric" autocomplete="one-time-code" placeholder="کد ارسال‌شده به ایمیل"></div>
 <button class="bm-btn" id="bm-auth-submit">ورود</button><button class="bm-ghost" id="bm-auth-switch">حساب نداری؟ ثبت‌نام کن</button><p class="bm-note" id="bm-auth-note"></p>
 </div></div>
 <div class="bm-modal" id="bm-checkout"><div class="bm-card"><button class="bm-close" data-close="bm-checkout">×</button><div class="bm-tag">ORDER CHECKOUT</div><h2>ثبت سفارش و ارسال رسید</h2><p>اطلاعات تماس و نام کاربری بازی را وارد کن. سپس پرداخت را انجام بده و تصویر رسید را بارگذاری کن.</p>
 <label>نام کاربری Roblox</label><input id="bm-roblox" placeholder="نام کاربری دقیق"><label>شماره تماس</label><input id="bm-phone" inputmode="tel" placeholder="09..."><label>توضیحات سفارش (اختیاری)</label><textarea id="bm-details" rows="3" placeholder="توضیحات لازم برای انجام خدمت"></textarea>
 <div class="bm-tag" style="margin-top:12px">اطلاعات پرداخت کارت‌به‌کارت باید پس از تنظیم مدیر در پنل نمایش داده شود.</div><label>تصویر رسید پرداخت</label><input id="bm-receipt" type="file" accept="image/*"><button class="bm-btn" id="bm-submit-order">ثبت سفارش و ارسال رسید</button><p class="bm-note" id="bm-order-note"></p></div></div>
 <div class="bm-modal" id="bm-otp-modal"><div class="bm-card"><h2>تأیید ایمیل</h2><p>کد تأیید به ایمیل شما ارسال شد.</p><label>کد یک‌بارمصرف</label><input id="bm-verify-otp" inputmode="numeric"><button class="bm-btn" id="bm-verify-btn">تأیید ایمیل</button><p class="bm-note" id="bm-signup-note"></p></div></div>`);
 let mode='login',captcha='',pendingSession=null,verifiedUser=null,pendingClient=null,authed=false;
 let sb=null;
 const $=id=>document.getElementById(id),say=(id,msg,err=false)=>{const el=$(id);if(el){el.textContent=msg;el.className='bm-note '+(err?'bm-error':'bm-success')}};
 function refreshCaptcha(){const chars='ABCDEFGHJKLMNPQRSTUVWXYZ23456789';captcha=Array.from({length:5},()=>chars[Math.floor(Math.random()*chars.length)]).join('');$('bm-captcha').textContent=captcha;$('bm-captcha-answer').value='';}
 function open(id){$(id).classList.add('show')}function close(id){$(id).classList.remove('show')}
 document.addEventListener('click',e=>{const id=e.target.getAttribute('data-close');if(id)close(id)});
 function authOpen(){mode='login';$('bm-auth-title').textContent='ورود به حساب کاربری';$('bm-auth-submit').textContent='ورود';$('bm-auth-switch').textContent='حساب نداری؟ ثبت‌نام کن';$('bm-otp-area').style.display='none';$('bm-auth-fields').style.display='block';$('bm-captcha-area').style.display='block';say('bm-auth-note','');refreshCaptcha();open('bm-auth')}
 $('bm-refresh-captcha').onclick=refreshCaptcha;
 $('bm-auth-switch').onclick=()=>{mode=mode==='login'?'signup':'login';$('bm-auth-title').textContent=mode==='signup'?'ساخت حساب کاربری':'ورود به حساب کاربری';$('bm-auth-submit').textContent=mode==='signup'?'ثبت‌نام':'ورود';$('bm-auth-switch').textContent=mode==='signup'?'قبلاً حساب ساخته‌ای؟ وارد شو':'حساب نداری؟ ثبت‌نام کن';$('bm-password').autocomplete=mode==='signup'?'new-password':'current-password';say('bm-auth-note','');refreshCaptcha()};
 function configured(){return cfg.supabaseUrl&&!cfg.supabaseUrl.includes('YOUR-PROJECT')&&cfg.supabaseAnonKey&&!cfg.supabaseAnonKey.includes('YOUR_')&&window.supabase;}
 function client(persist){return window.supabase.createClient(cfg.supabaseUrl,cfg.supabaseAnonKey,{auth:{persistSession:!!persist,autoRefreshToken:!!persist,detectSessionInUrl:true}})}
 if(configured()&&!cfg.demoMode){sb=client(true);sb.auth.getSession().then(({data})=>{authed=!!data.session;});}
 $('bm-auth-submit').onclick=async()=>{
  const email=$('bm-email').value.trim(),password=$('bm-password').value;
  if(!email||!password)return say('bm-auth-note','ایمیل و رمز عبور را وارد کن.',true);
  if($('bm-captcha-answer').value.trim().toUpperCase()!==captcha){refreshCaptcha();return say('bm-auth-note','کد امنیتی اشتباه است؛ کد جدید را وارد کن.',true)}
  if(!configured()||cfg.demoMode)return say('bm-auth-note','اتصال Supabase هنوز تنظیم نشده است. پس از دریافت آدرس پروژه و کلید عمومی فعال می‌شود.',true);
  $('bm-auth-submit').disabled=true;
  try{
   const temp=client(false);pendingClient=temp;pendingClient=temp;
   if(mode==='signup'){
    const {data,error}=await temp.auth.signUp({email,password,options:{emailRedirectTo:location.origin}});
    if(error)throw error;
    if(!data.session){say('bm-auth-note','حساب ساخته شد. ایمیل تأیید Supabase را باز کن و ایمیلت را تأیید کن؛ سپس وارد شو.');return;}
    pendingSession=data.session;verifiedUser=data.user;
   }else{
    const {data,error}=await temp.auth.signInWithPassword({email,password});if(error)throw error;
    pendingSession=data.session;verifiedUser=data.user;
   }
   // Custom email second-factor is performed by the server-side Edge Functions included in this project.
   const {data,error}=await temp.functions.invoke('send-login-otp',{body:{email}});if(error)throw error;
   $('bm-auth-fields').style.display='none';$('bm-captcha-area').style.display='none';$('bm-otp-area').style.display='block';$('bm-auth-submit').style.display='none';$('bm-auth-switch').style.display='none';say('bm-auth-note','کد تأیید به ایمیل ارسال شد.');
   $('bm-otp').focus();
  }catch(e){say('bm-auth-note',e.message||'خطا در ورود یا ثبت‌نام.',true);refreshCaptcha()}finally{$('bm-auth-submit').disabled=false}
 };
 $('bm-auth-submit').insertAdjacentElement('afterend',$('bm-otp-area'));
 $('bm-otp-area').insertAdjacentHTML('beforeend','<button class="bm-btn" id="bm-otp-verify">تأیید کد و ورود</button>');
 $('bm-otp-verify').onclick=async()=>{
  const code=$('bm-otp').value.trim();if(!pendingSession||!code)return say('bm-auth-note','کد را وارد کن.',true);
  try{const {data,error}=await pendingClient.functions.invoke('verify-login-otp',{body:{email:$('bm-email').value.trim(),code}});if(error)throw error;if(!data?.verified)throw new Error('کد تأیید معتبر نیست.');
   const {error:setErr}=await sb.auth.setSession({access_token:pendingSession.access_token,refresh_token:pendingSession.refresh_token});if(setErr)throw setErr;authed=true;close('bm-auth');say('bm-auth-note','');toast('ورود با موفقیت انجام شد');
  }catch(e){say('bm-auth-note',e.message||'تأیید ناموفق بود.',true)}
 };
 // Intercept add-to-cart: public browsing remains open; checkout requires authentication.
 const oldCartClick=$('g').onclick;
 $('g').onclick=e=>{const b=e.target.closest('[data-i]');if(!b)return;if(!authed){window.__bmPendingProduct=b.dataset.i;authOpen();say('bm-auth-note','پس از ورود، محصول انتخابی به سبد خرید اضافه می‌شود.');return;}oldCartClick.call($('g'),e)};
 // Keep the original cart button, but gate checkout and preserve cart until order is saved.
 $('pay').onclick=()=>{if(!Object.keys(cart).length)return toast('سبد خرید خالی است');if(!authed){authOpen();return;}open('bm-checkout')};
 $('bm-submit-order').onclick=async()=>{
  const username=$('bm-roblox').value.trim(),phone=$('bm-phone').value.trim(),file=$('bm-receipt').files[0];
  if(!username||!phone||!file)return say('bm-order-note','نام کاربری، شماره تماس و تصویر رسید الزامی است.',true);
  if(!configured()||cfg.demoMode)return say('bm-order-note','برای ثبت واقعی سفارش، اتصال Supabase باید تنظیم شود.',true);
  if(file.size>5*1024*1024)return say('bm-order-note','حجم رسید باید کمتر از ۵ مگابایت باشد.',true);
  const btn=$('bm-submit-order');btn.disabled=true;
  try{
   const {data:{user},error:uerr}=await sb.auth.getUser();if(uerr||!user)throw new Error('لطفاً دوباره وارد حساب شو.');
   const id='BM-'+Date.now().toString().slice(-9),path=`${user.id}/${id}/${Date.now()}-${file.name.replace(/[^\w.\-]/g,'_')}`;
   const {error:upErr}=await sb.storage.from('payment-receipts').upload(path,file,{upsert:false,contentType:file.type});if(upErr)throw upErr;
   const lines=Object.keys(cart).map(i=>{const p=P.find(x=>x.id==i);return {product_id:String(i),product_name:p.n,quantity:cart[i],unit_price:p.pr}});
   const total=lines.reduce((s,x)=>s+x.quantity*x.unit_price,0);
   const {error}=await sb.from('orders').insert({id,customer_id:user.id,customer_email:user.email,roblox_username:username,phone,customer_notes:$('bm-details').value,items:lines,total_amount:total,status:'awaiting_review',receipt_path:path});if(error)throw error;
   cart={};draw();close('bm-checkout');toast('سفارش و رسید با موفقیت ارسال شد');
  }catch(e){say('bm-order-note',e.message||'ثبت سفارش ناموفق بود.',true)}finally{btn.disabled=false}
 };
 // Restore pending product after successful login.
 const observer=new MutationObserver(()=>{if(authed&&window.__bmPendingProduct){const id=window.__bmPendingProduct;delete window.__bmPendingProduct;cart[id]=(cart[id]||0)+1;draw();toast('محصول به سبد خرید اضافه شد')}});observer.observe($('bm-auth'),{attributes:true,attributeFilter:['class']});
 // User-friendly entry point in header; does not block product browsing.
 const headerButton=document.createElement('button');headerButton.className='cartbtn';headerButton.textContent='حساب کاربری';headerButton.onclick=()=>authed?toast('وارد حساب کاربری هستید'):authOpen();document.querySelector('header .w')?.append(headerButton);
})();
