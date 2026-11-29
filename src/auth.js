(() => {
  const cfg = window.BLOXYMAX_CONFIG;
  const $ = id => document.getElementById(id);
  const client = window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseAnonKey);
  const notice = $('notice');
  const loginForm = $('login-form');
  const registerForm = $('register-form');
  let captchaValue = 0;

  function digits(value) {
    return String(value || '').replace(/[۰-۹]/g, d => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)))
      .replace(/[٠-٩]/g, d => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)));
  }
  function accountEmail(e164) { return 'p' + e164.replace(/\D/g, '') + '@bloxmax.invalid'; }\n  function iranPhone(value) {
    const p = digits(value).replace(/[\s-]/g, '');
    if (!/^09\d{9}$/.test(p)) throw new Error('شماره باید ۱۱ رقم و با 09 شروع شود؛ نمونه: 09123456789');
    return { local: p, e164: '+98' + p.slice(1) };
  }
  function show(message, ok=false) {
    notice.textContent = message;
    notice.className = 'notice show ' + (ok ? 'ok' : 'error');
  }
  function clearNotice(){notice.className='notice';notice.textContent='';}
  function setBusy(form,busy){
    const btn=form.querySelector('button[type=submit]');
    btn.disabled=busy;btn.textContent=busy?'لطفاً صبر کنید…':(form===loginForm?'ورود به حساب کاربری':'ساخت حساب کاربری');
  }
  function translateError(error) {
    const m=(error && error.message || '').toLowerCase();
    const code=String(error && (error.code || error.status) || '').toLowerCase();
    if(code.includes('user_already_exists')||code==='409'||m.includes('already registered')||m.includes('already been registered')||m.includes('user already exists')||m.includes('phone number already')||m.includes('duplicate key')) return 'این شماره قبلاً حساب دارد. از بخش ورود استفاده کنید.';
    if(m.includes('invalid login credentials')) return 'شماره تلفن یا رمز عبور اشتباه است.';
    if(m.includes('email provider is disabled')||m.includes('email signups are disabled')) return 'ثبت‌نام با ایمیل در Supabase غیرفعال است؛ مدیر باید Email Provider را فعال کند.';
    if(m.includes('email')&&m.includes('confirm')) return 'تأیید ایمیل داخلی هنوز روشن است؛ مدیر باید Confirm email را خاموش کند.';
    if(m.includes('password')) return 'رمز عبور باید حداقل ۸ کاراکتر باشد.';
    if(m.includes('rate limit')) return 'تعداد تلاش زیاد است. کمی بعد دوباره امتحان کنید.';
    return 'عملیات انجام نشد. لطفاً اطلاعات را بررسی کنید و دوباره تلاش کنید.';
  }
  function setTab(which){
    const isLogin=which==='login';
    loginForm.hidden=!isLogin;registerForm.hidden=isLogin;
    $('tab-login').classList.toggle('active',isLogin);
    $('tab-register').classList.toggle('active',!isLogin);
    $('tab-login').setAttribute('aria-selected',String(isLogin));
    $('tab-register').setAttribute('aria-selected',String(!isLogin));
    clearNotice();
  }
  function newCaptcha(){
    const a=Math.floor(Math.random()*8)+2,b=Math.floor(Math.random()*8)+1;
    captchaValue=a+b;
    $('captcha-question').textContent='سؤال امنیتی: '+a+' + '+b+' چند می‌شود؟';
    $('captcha-answer').value='';
  }
  $('tab-login').addEventListener('click',()=>setTab('login'));
  $('tab-register').addEventListener('click',()=>{setTab('register');newCaptcha();});
  const saved=localStorage.getItem('bloxmax_saved_phone');
  if(saved){$('login-phone').value=saved;$('remember-phone').checked=true;}

  loginForm.addEventListener('submit',async e=>{
    e.preventDefault();clearNotice();
    let phone;
    try{phone=iranPhone($('login-phone').value);}catch(err){return show(err.message);}
    const password=$('login-password').value;
    if(password.length<8)return show('رمز عبور باید حداقل ۸ کاراکتر باشد.');
    if($('remember-phone').checked)localStorage.setItem('bloxmax_saved_phone',phone.local);
    else localStorage.removeItem('bloxmax_saved_phone');
    setBusy(loginForm,true);
    try{
      const {error}=await client.auth.signInWithPassword({email:accountEmail(phone.e164),password});
      if(error)throw error;
      show('با موفقیت وارد حساب کاربری شدید.',true);
      $('login-password').value='';
      setTimeout(()=>{window.location.href='index.html';},700);
    }catch(err){show(translateError(err));}
    finally{setBusy(loginForm,false);}
  });

  registerForm.addEventListener('submit',async e=>{
    e.preventDefault();clearNotice();
    let phone;
    try{phone=iranPhone($('register-phone').value);}catch(err){return show(err.message);}
    const first=$('first-name').value.trim(),last=$('last-name').value.trim();
    const password=$('register-password').value,confirm=$('confirm-password').value;
    const answer=digits($('captcha-answer').value).trim();
    if(!first||!last)return show('نام و نام خانوادگی را وارد کنید.');
    if(password.length<8)return show('رمز عبور باید حداقل ۸ کاراکتر باشد.');
    if(password!==confirm)return show('رمز عبور و تکرار آن یکسان نیستند.');
    if(answer!==String(captchaValue))return show('پاسخ سؤال امنیتی درست نیست.');
    setBusy(registerForm,true);
    try{
      const {data,error}=await client.auth.signUp({
        email:accountEmail(phone.e164),password,
        options:{data:{first_name:first,last_name:last,phone_local:phone.local,phone:phone.local,display_name:first+' '+last}}
      });
      if(error)throw error;
      if(!data.session){
        show('حساب ساخته شد، اما تأیید ایمیل داخلی در Supabase روشن است. مدیر باید تأیید ایمیل را خاموش کند تا ورود بدون کد فعال شود.');
        return;
      }
      show('حساب شما ساخته شد. اکنون می‌توانید وارد شوید.',true);
      $('login-phone').value=phone.local;
      setTab('login');
      show('حساب ساخته شد؛ شماره را وارد کرده و با رمز عبور وارد شوید.',true);
    }catch(err){show(translateError(err));}
    finally{setBusy(registerForm,false);}
  });
})();