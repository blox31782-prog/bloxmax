/* BLOXYMAX owner console. Access is enforced by Supabase Auth + profiles RLS. */
(function () {
  'use strict';
  const C = window.BLOXYMAX_CONFIG || {};
  const $ = (id) => document.getElementById(id);
  const esc = (v) => String(v == null ? '' : v).replace(/[&<>"']/g, (c) => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const money = (n) => Number(n || 0).toLocaleString('fa-IR') + ' تومان';
  const msg = (t, bad) => { $('msg').textContent = t || ''; $('msg').style.color = bad ? '#ff8b9b' : '#80e0b3'; };
  if (!window.supabase || !C.supabaseUrl || !C.supabaseAnonKey) { msg('تنظیمات اتصال Supabase پیدا نشد.', true); return; }
  const sb = window.supabase.createClient(C.supabaseUrl, C.supabaseAnonKey, { auth: { persistSession:true, autoRefreshToken:true, detectSessionInUrl:true, storage:window.localStorage, storageKey:'bloxmax-auth-v1' } });
  let currentUser = null;
  let currentRole = 'customer';
  let activeTab = 'orders';
  let activeTicketId = null;
  const OWNER_EMAIL = 'ffffmikail@gmail.com';
  const OWNER_PHONE = '09906021344';
  function normalizeDigits(value) {
    return String(value || '').replace(/[۰-۹]/g, d => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)))
      .replace(/[٠-٩]/g, d => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d))).replace(/[\s-]/g, '');
  }

  $('send').onclick = async function () {
    const phone = staffPhoneCandidates($('phone').value);
    const password = $('password').value;
    if (!phone) return msg('شماره موبایل معتبر وارد کن.', true);
    if (!password) return msg('رمز عبور را وارد کن.', true);
    $('send').disabled = true;
    try {
      const email = phone.local === OWNER_PHONE ? OWNER_EMAIL : phone.email;
      const { data, error } = await sb.auth.signInWithPassword({ email, password });
      if (error) throw error;
      currentUser = data.user;
      await authorizeAndOpen();
    } catch (e) {
      msg(e.message || 'شماره موبایل یا رمز عبور نادرست است.', true);
    } finally {
      $('send').disabled = false;
    }
  };

  async function authorizeAndOpen() {
    const { data, error } = await sb.from('profiles').select('role,active,display_name,phone').eq('id', currentUser.id).single();
    const permitted = ['owner','support','service','orders','finance'];
    if (error || !data || !data.active || !permitted.includes(data.role)) {
      await sb.auth.signOut();
      currentUser = null;
      throw new Error('این حساب دسترسی پنل مدیریت ندارد یا غیرفعال است.');
    }
    currentRole = data.role;
    $('login').hidden = true; $('app').hidden = false;
    $('who').textContent = (data.phone || currentUser.email || '') + ' · ' + (data.display_name || data.role);
    const allowedTabs = currentRole === 'owner' ? ['orders','products','tickets','customers','settings','staff','discounts'] : ['orders','tickets'];
    document.querySelectorAll('[data-tab]').forEach(button => { button.hidden = !allowedTabs.includes(button.dataset.tab); });
    document.querySelectorAll('[data-panel]').forEach(panel => { panel.hidden = !allowedTabs.includes(panel.dataset.panel); });
    if (currentRole === 'owner') {
      await Promise.all([loadOrders(), loadProducts(), loadTickets(), loadSettings(), loadStaff(), loadCustomers(), loadDiscounts()]);
    } else if (currentRole === 'support') {
      await Promise.all([loadOrders(), loadTickets()]);
    } else {
      await Promise.all([loadOrders(), loadTickets()]);
    }
    showTab(allowedTabs[0]);
    subscribe();
  }
  async function loadOrders() {
    const { data, error } = await sb.from('orders').select('*').order('created_at',{ascending:false}).limit(300);
    if (error) return msg('خطا در دریافت سفارش‌ها: ' + error.message, true);
    const rows = data || [];
    $('newCount').textContent = rows.filter(x => x.status === 'awaiting_review').length.toLocaleString('fa-IR');
    $('allCount').textContent = rows.length.toLocaleString('fa-IR');
    $('orders').innerHTML = rows.map(o => '<tr><td>'+esc(o.id)+'</td><td>'+esc(o.roblox_username)+'<br>'+esc(o.phone)+'</td><td>'+esc((o.items||[]).map(x=>x.product_name+' × '+x.quantity).join('، '))+'</td><td style="white-space:pre-wrap;min-width:180px">'+esc(o.customer_notes||'—')+'</td><td>'+money(o.total_amount)+'</td><td><select data-order-status="'+esc(o.id)+'"><option value="awaiting_review" '+(o.status==='awaiting_review'?'selected':'')+'>در انتظار بررسی</option><option value="in_progress" '+(o.status==='in_progress'?'selected':'')+'>در حال انجام</option><option value="completed" '+(o.status==='completed'?'selected':'')+'>تکمیل‌شده</option><option value="rejected" '+(o.status==='rejected'?'selected':'')+'>ردشده</option><option value="cancelled" '+(o.status==='cancelled'?'selected':'')+'>لغوشده</option></select></td><td>'+(o.receipt_path&&currentRole!=='support'?'<button data-receipt="'+esc(o.receipt_path)+'">نمایش رسید</button>':'—')+'</td><td>'+(currentRole==='finance'||currentRole==='support'?'—':'<button data-save-order="'+esc(o.id)+'">ذخیره</button>')+(currentRole==='owner'?' <button class="danger" data-order-delete="'+esc(o.id)+'">حذف سفارش</button>':'')+'</td></tr>').join('') || '<tr><td colspan="8">هنوز سفارشی ثبت نشده است.</td></tr>';
    document.querySelectorAll('[data-order-delete]').forEach((b)=>b.onclick=async()=>{
      const id=b.dataset.orderDelete;
      if(currentRole!=='owner')return msg('فقط مالک فروشگاه اجازه حذف سفارش دارد.',true);
      if(!confirm('این سفارش برای همیشه حذف شود؟ این عملیات قابل بازگشت نیست.'))return;
      b.disabled=true;
      const {error}=await sb.from('orders').delete().eq('id',id);
      if(error){b.disabled=false;msg('حذف سفارش ناموفق بود: '+error.message,true);}
      else{msg('سفارش حذف شد.');await loadOrders();}
    });
    document.querySelectorAll('[data-save-order]').forEach((b)=>b.onclick=async()=>{
      const id=b.dataset.saveOrder, status=document.querySelector('[data-order-status="'+CSS.escape(id)+'"]').value;
      const {error}=await sb.from('orders').update({status,updated_at:new Date().toISOString()}).eq('id',id);
      if(error)msg(error.message,true);else{
        const event = status === 'in_progress' ? 'paid_order' : 'order_status';
        const label = ({awaiting_review:'در انتظار بررسی',in_progress:'در حال انجام / پرداخت تأیید شد',completed:'تکمیل‌شده',rejected:'ردشده',cancelled:'لغوشده'})[status] || status;
        try {
          const notice = await sb.functions.invoke('telegram-notify', { body: {
            event,
            order_id: id,
            text: (event === 'paid_order' ? '💳 پرداخت/سفارش تأیید شد' : '🔔 تغییر وضعیت سفارش') + '\\nشماره: ' + id + '\\nوضعیت: ' + label,
            customer_text: '🔔 وضعیت سفارش شما تغییر کرد.\\nکد سفارش: ' + id + '\\nوضعیت جدید: ' + label
          }});
          if (notice.error) {
            console.error('Telegram notification failed:', notice.error);
            msg('وضعیت ذخیره شد، اما اعلان تلگرام ارسال نشد: ' + (notice.error.message || 'خطای دسترسی'), true);
           } else if (notice.data && notice.data.customer_attempted > 0 && notice.data.customer_delivered === 0) {
            msg('وضعیت ذخیره شد؛ اما پیام مشتری ارسال نشد. اتصال تلگرام مشتری را بررسی کن.', true);
          } else if (notice.data && notice.data.admin_attempted > 0 && notice.data.admin_delivered === 0) {
            msg('وضعیت ذخیره شد؛ اما اعلان ادمین ارسال نشد. چت ربات ادمین را بررسی کن.', true);
          } else {
            msg('وضعیت سفارش ذخیره شد و اعلان تلگرام ارسال شد.');
          }
        } catch (err) {
          console.error('Telegram notification failed:', err);
          msg('وضعیت ذخیره شد، اما ارسال اعلان تلگرام خطا داد.', true);
        }
        await loadOrders();
      }
    });
    document.querySelectorAll('[data-receipt]').forEach((b)=>b.onclick=async()=>{
      const {data,error}=await sb.storage.from('payment-receipts').createSignedUrl(b.dataset.receipt,120);
      if(error)msg(error.message,true);else window.open(data.signedUrl,'_blank','noopener');
    });
  }
  async function loadProducts() {
    const {data,error}=await sb.from('products').select('*').order('id');
    if(error)return msg('خطا در دریافت محصولات: '+error.message,true);
    $('products').innerHTML=(data||[]).map(p=>'<tr><td>'+p.id+'</td><td><input data-p-name="'+p.id+'" value="'+esc(p.name)+'"></td><td><input data-p-desc="'+p.id+'" value="'+esc(p.description)+'"></td><td><select data-p-category="'+p.id+'"><option '+(p.category==='معمولی'?'selected':'')+'>معمولی</option><option '+(p.category==='نادر'?'selected':'')+'>نادر</option><option '+(p.category==='افسانه‌ای'?'selected':'')+'>افسانه‌ای</option></select></td><td><input data-p-price="'+p.id+'" type="number" min="0" value="'+p.price+'"></td><td><input data-p-image="'+p.id+'" value="'+esc(p.image_url||'')+'" placeholder="https://..."></td><td><input data-p-active="'+p.id+'" type="checkbox" '+(p.active?'checked':'')+'></td><td><label class="status-toggle"><input data-p-available="'+p.id+'" type="checkbox" '+(p.available!==false?'checked':'')+'><span>'+(p.available!==false?'موجود':'ناموجود')+'</span></label></td><td><button data-p-save="'+p.id+'">ذخیره</button> <button data-p-delete="'+p.id+'" class="danger">غیرفعال</button></td></tr>').join('') || '<tr><td colspan="9">محصولی ثبت نشده است.</td></tr>';
    document.querySelectorAll('[data-p-save]').forEach(b=>b.onclick=async()=>{
      const id=Number(b.dataset.pSave);
      const payload={name:document.querySelector('[data-p-name="'+id+'"]').value.trim(),description:document.querySelector('[data-p-desc="'+id+'"]').value.trim(),category:document.querySelector('[data-p-category="'+id+'"]').value,price:Number(document.querySelector('[data-p-price="'+id+'"]').value),image_url:document.querySelector('[data-p-image="'+id+'"]').value.trim(),active:document.querySelector('[data-p-active="'+id+'"]').checked,available:document.querySelector('[data-p-available="'+id+'"]').checked};
      if(!payload.name||!Number.isSafeInteger(payload.price)||payload.price<0)return msg('نام و قیمت معتبر وارد کن.',true);
      const {error}=await sb.from('products').update(payload).eq('id',id);
      if(error)msg(error.message,true);else{msg('محصول ذخیره شد.');await loadProducts();}
    });
    document.querySelectorAll('[data-p-delete]').forEach(b=>b.onclick=async()=>{
      if(!confirm('محصول حذف شود؟ سفارش‌های قبلی دست‌نخورده می‌مانند.'))return;
      const {error}=await sb.from('products').update({active:false}).eq('id',Number(b.dataset.pDelete));
      if(error)msg(error.message,true);else{msg('محصول غیرفعال شد.');await loadProducts();}
    });
  }
  $('product-form').onsubmit=async(e)=>{
    e.preventDefault();
    const name=$('p-name').value.trim(),description=$('p-desc').value.trim(),category=$('p-category').value,image_url=$('p-image').value.trim(),price=Number($('p-price').value);
    if(!name||!Number.isSafeInteger(price)||price<0)return msg('نام و قیمت معتبر وارد کن.',true);
    const {error}=await sb.from('products').insert({name,description,category,image_url,price,active:$('p-active').checked,available:$('p-available').checked});
    if(error)msg(error.message,true);else{$('product-form').reset();$('p-active').checked=true;msg('محصول جدید اضافه شد.');await loadProducts();}
  };
  async function loadTickets() {
    const {data,error}=await sb.from('tickets').select('*').order('created_at',{ascending:false}).limit(300);
    if(error)return msg('خطا در دریافت تیکت‌ها: '+error.message,true);
    const customerIds=[...new Set((data||[]).map(t=>t.customer_id).filter(Boolean))];
    const profilesResult=customerIds.length?await sb.from('profiles').select('id,username,first_name,last_name,display_name').in('id',customerIds):{data:[],error:null};
    if(profilesResult.error)return msg('خطا در دریافت نام مشتریان: '+profilesResult.error.message,true);
    const profileMap=new Map((profilesResult.data||[]).map(p=>[p.id,p]));
    const ticketIds=(data||[]).map(t=>t.id).filter(Boolean);
    const messagesResult=ticketIds.length?await sb.from('ticket_messages').select('ticket_id,body,created_at').in('ticket_id',ticketIds).order('created_at',{ascending:false}):{data:[],error:null};
    if(messagesResult.error)return msg('خطا در دریافت توضیحات تیکت‌ها: '+messagesResult.error.message,true);
    const latestMessage=new Map();
    (messagesResult.data||[]).forEach(m=>{if(!latestMessage.has(m.ticket_id))latestMessage.set(m.ticket_id,m.body);});
    $('tickets').innerHTML=(data||[]).map(t=>{
      const p=profileMap.get(t.customer_id)||{};
      const fullName=[p.first_name,p.last_name].filter(Boolean).join(' ').trim()||p.display_name||'—';
      const lastBody=latestMessage.get(t.id)||'هنوز پیامی ثبت نشده است.';
      return '<tr><td>'+esc(t.id)+'</td><td>'+esc(fullName)+'</td><td>'+esc(p.username||'—')+'</td><td>'+esc(t.customer_id)+'</td><td>'+esc(t.subject)+'</td><td style="white-space:pre-wrap;min-width:220px;max-width:380px;overflow-wrap:anywhere">'+esc(lastBody)+'</td><td><select data-ticket-status="'+esc(t.id)+'"><option value="open" '+(t.status==='open'?'selected':'')+'>باز</option><option value="in_progress" '+(t.status==='in_progress'?'selected':'')+'>در حال پیگیری</option><option value="closed" '+(t.status==='closed'?'selected':'')+'>بسته</option></select></td><td><button data-ticket-open="'+esc(t.id)+'">گفت‌وگو</button> <button data-ticket-save="'+esc(t.id)+'">ذخیره</button>'+' <button class="danger" data-ticket-delete="'+esc(t.id)+'">حذف تیکت</button>'+'</td></tr>';
    }).join('')||'<tr><td colspan="8">تیکتی ثبت نشده است.</td></tr>';
    document.querySelectorAll('[data-ticket-open]').forEach(b=>b.onclick=()=>loadTicketThread(b.dataset.ticketOpen));
    document.querySelectorAll('[data-ticket-delete]').forEach(b=>b.onclick=async()=>{
      if(!confirm('این تیکت و تمام پیام‌های داخل آن برای همیشه حذف شود؟')) return;
      const {error}=await sb.from('tickets').delete().eq('id',b.dataset.ticketDelete);
      if(error) msg('حذف تیکت ناموفق بود: '+error.message,true);
      else { if(activeTicketId===b.dataset.ticketDelete){activeTicketId=null;$('ticket-thread').hidden=true;} msg('تیکت و پیام‌های آن حذف شد.'); await loadTickets(); }
    });
    document.querySelectorAll('[data-ticket-save]').forEach(b=>b.onclick=async()=>{
      const id=b.dataset.ticketSave,status=document.querySelector('[data-ticket-status="'+CSS.escape(id)+'"]').value;
      const {error}=await sb.from('tickets').update({status}).eq('id',id);
      if(error)msg(error.message,true);else{msg('وضعیت تیکت ذخیره شد.');await loadTickets();}
    });
  }
  async function loadTicketThread(id) {
    activeTicketId = id;
    $('ticket-thread').hidden = false;
    const ticketInfo=await sb.from('tickets').select('customer_id,subject').eq('id',id).single();
    if(ticketInfo.error){$('ticket-thread-messages').textContent=ticketInfo.error.message;return;}
    const ticketCustomerId=ticketInfo.data.customer_id;
    $('ticket-thread-title').textContent = 'گفت‌وگو: ' + ticketInfo.data.subject + ' · ' + id;
    $('ticket-thread-messages').textContent = 'در حال دریافت پیام‌ها…';
    const {data,error}=await sb.from('ticket_messages').select('sender_id,body,created_at').eq('ticket_id',id).order('created_at',{ascending:true});
    if(error){$('ticket-thread-messages').textContent=error.message;return;}
    $('ticket-thread-messages').innerHTML=(data||[]).map(m=>'<article><b>'+(m.sender_id===ticketCustomerId?'مشتری':'پشتیبانی')+'</b><p>'+esc(m.body)+'</p><small>'+new Date(m.created_at).toLocaleString('fa-IR')+'</small></article>').join('')||'هنوز پیامی ثبت نشده است.';
    $('ticket-thread').scrollIntoView({behavior:'smooth',block:'nearest'});
  }
  $('ticket-send').onclick=async()=>{
    if(!activeTicketId)return;
    const body=$('ticket-reply').value.trim();if(!body)return;
    $('ticket-send').disabled=true;
    const {error}=await sb.from('ticket_messages').insert({ticket_id:activeTicketId,sender_id:currentUser.id,body});
    $('ticket-send').disabled=false;
    if(error)msg(error.message,true);else{const ticketId=activeTicketId;sb.functions.invoke('telegram-notify',{body:{event:'ticket_reply',ticket_id:ticketId,text:'پاسخ جدید پشتیبانی برای تیکت '+ticketId,customer_text:'💬 پشتیبانی به تیکت شما پاسخ داد.\\nمتن پاسخ: '+body}}).catch(err=>console.warn('Telegram customer ticket notification failed',err));$('ticket-reply').value='';msg('پاسخ ارسال شد.');await loadTicketThread(activeTicketId);}
  };
  async function loadSettings() {
    const {data,error}=await sb.from('store_settings').select('*').eq('id',1).maybeSingle();
    if(error)return msg('خطا در دریافت تنظیمات: '+error.message,true);
    if(!data)return;
    $('s-card').value=data.payment_card_number||'';
    $('s-holder').value=data.payment_card_holder||'';
    $('s-note').value=data.payment_note||'';
    $('s-support').value=data.support_contact||'';
  }
  $('settings-form').onsubmit=async(e)=>{
    e.preventDefault();
    const {error}=await sb.from('store_settings').upsert({id:1,payment_card_number:$('s-card').value.trim(),payment_card_holder:$('s-holder').value.trim(),payment_note:$('s-note').value.trim(),support_contact:$('s-support').value.trim(),updated_at:new Date().toISOString()});
    if(error)msg(error.message,true);else msg('تنظیمات فروشگاه ذخیره شد.');
  };
  async function loadDiscounts() {
    const {data,error}=await sb.from('discount_codes').select('*').order('created_at',{ascending:false});
    if(error)return msg('خطا در دریافت کدهای تخفیف: '+error.message,true);
    $('discount-list').innerHTML=(data||[]).map(d=>'<tr><td>'+esc(d.code)+'</td><td>'+(d.discount_type==='percent'?'درصدی':'مبلغ ثابت')+'</td><td>'+esc(d.discount_value)+(d.discount_type==='percent'?'٪':' تومان')+'</td><td>'+esc(d.uses_count)+' / '+esc(d.max_uses==null?'∞':d.max_uses)+'</td><td><input type="checkbox" data-discount-active="'+d.id+'" '+(d.active?'checked':'')+'></td><td><button data-discount-save="'+d.id+'">ذخیره</button> <button class="danger" data-discount-delete="'+d.id+'">حذف</button></td></tr>').join('')||'<tr><td colspan="6">هنوز کد تخفیفی ساخته نشده است.</td></tr>';
    document.querySelectorAll('[data-discount-save]').forEach(b=>b.onclick=async()=>{
      const id=Number(b.dataset.discountSave),active=document.querySelector('[data-discount-active="'+id+'"]').checked;
      const {error}=await sb.from('discount_codes').update({active}).eq('id',id);
      if(error)msg('ذخیره وضعیت کد ناموفق بود: '+error.message,true);else{msg('وضعیت کد ذخیره شد.');await loadDiscounts();}
    });
    document.querySelectorAll('[data-discount-delete]').forEach(b=>b.onclick=async()=>{
      if(!confirm('کد تخفیف برای همیشه حذف شود؟'))return;
      const {error}=await sb.from('discount_codes').delete().eq('id',Number(b.dataset.discountDelete));
      if(error)msg('حذف کد ناموفق بود: '+error.message,true);else{msg('کد تخفیف حذف شد.');await loadDiscounts();}
    });
  }
  $('discount-form').onsubmit=async(e)=>{
    e.preventDefault();
    const code=$('d-code').value.trim().toUpperCase(),type=$('d-type').value,value=Number($('d-value').value),min=Number($('d-min').value||0),max=$('d-max').value.trim()?Number($('d-max').value):null;
    const products=$('d-products').value.trim()?$('d-products').value.split(',').map(x=>Number(x.trim())):[];
    if(!/^[A-Z0-9_-]{3,32}$/.test(code)||!Number.isSafeInteger(value)||value<1||(type==='percent'&&value>100)||!Number.isSafeInteger(min)||min<0||(max!==null&&(!Number.isSafeInteger(max)||max<1))||products.some(x=>!Number.isSafeInteger(x)||x<1))return msg('مقادیر کد تخفیف معتبر نیستند.',true);
    const expires=$('d-exp').value?new Date($('d-exp').value).toISOString():null;
    const {error}=await sb.from('discount_codes').insert({code,discount_type:type,discount_value:value,min_order:min,max_uses:max,expires_at:expires,applies_to_product_ids:products,active:$('d-active').checked});
    if(error)msg('ساخت کد ناموفق بود: '+(error.code==='23505'?'این کد قبلاً وجود دارد.':error.message),true);
    else{$('discount-form').reset();$('d-active').checked=true;$('d-min').value='0';msg('کد تخفیف در دیتابیس ذخیره شد.');await loadDiscounts();}
  };
  function staffPhoneCandidates(value){
    const digits=String(value||'').replace(/[۰-۹]/g,d=>String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d))).replace(/[٠-٩]/g,d=>String('٠١٢٣٤٥٦٧٨٩'.indexOf(d))).replace(/\D/g,'');
    if(!digits) return null;
    let local=digits, intl=digits;
    if(digits.startsWith('0098')){intl=digits.slice(2);local='0'+digits.slice(4);}
    else if(digits.startsWith('98')){intl=digits;local='0'+digits.slice(2);}
    else if(digits.startsWith('0')){intl='98'+digits.slice(1);}
    else if(digits.length===10&&digits.startsWith('9')){local='0'+digits;intl='98'+digits;}
    if(!/^09\d{9}$/.test(local)) return null;
    return {local,intl,email:'p'+intl+'@bloxmax.invalid'};
  }
  $('staff-create-form').onsubmit=async(e)=>{
    e.preventDefault();
    const email=$('staff-create-email').value.trim().toLowerCase();
    const display_name=$('staff-create-name').value.trim();
    const password=$('staff-create-password').value;
    const role=$('staff-create-role').value;
    const color=$('staff-create-color').value;
    const status=$('staff-create-msg');
    status.textContent='در حال ساخت حساب…';
    const submit=$('staff-create-form').querySelector('button[type="submit"]');
    submit.disabled=true;
    try{
      const {data,error}=await sb.functions.invoke('admin-staff',{body:{action:'create',email,password,display_name,role,color}});
      if(error){
        let detail=error.message||'خطای نامشخص';
        try{const response=error.context;const payload=response&&typeof response.json==='function'?await response.json():null;if(payload&&payload.error)detail=payload.error;}catch(_){}
        throw new Error(detail);
      }
      if(data&&data.error)throw new Error(data.error);
      status.textContent='ادمین ساخته شد. اطلاعات ورود را امن به خود کاربر بده و از او بخواه بعد از ورود رمز را تغییر دهد.';
      $('staff-create-form').reset();
      $('staff-create-color').value='#7c3aed';
      await loadStaff();
    }catch(err){
      status.textContent='ساخت ادمین ناموفق بود: '+(err.message||'خطای نامشخص');
    }finally{
      submit.disabled=false;
    }
  };
  $('staff-add-form').onsubmit=async(e)=>{
    e.preventDefault();
    $('staff-add-msg').textContent='در حال جست‌وجو…';$('staff-add-results').innerHTML='';
    const phone=staffPhoneCandidates($('staff-add-phone').value),role=$('staff-add-role').value;
    if(!phone){$('staff-add-msg').textContent='شماره موبایل ایران معتبر وارد کن.';return;}
    try{
      const [byPhone,byEmail]=await Promise.all([
        sb.from('profiles').select('id,email,display_name,phone,role,active').in('phone',[phone.local,phone.intl,'+'+phone.intl]),
        sb.from('profiles').select('id,email,display_name,phone,role,active').eq('email',phone.email)
      ]);
      if(byPhone.error)throw byPhone.error;if(byEmail.error)throw byEmail.error;
      const users=[...(byPhone.data||[]),...(byEmail.data||[])].filter((u,i,a)=>a.findIndex(x=>x.id===u.id)===i);
      if(!users.length){$('staff-add-msg').textContent='حسابی با این شماره پیدا نشد. از شخص بخواه اول در سایت ثبت‌نام کند و رمز عبورش را خودش تنظیم کند.';return;}
      $('staff-add-msg').textContent='حساب پیدا شد؛ دسترسی موردنظر را فعال کن.';
      $('staff-add-results').innerHTML=users.map(u=>'<article><div><strong>'+esc(u.display_name||u.phone||u.email||'حساب کاربری')+'</strong><small>'+esc(u.phone||'')+' · '+esc(u.email||'')+' · '+esc(u.role)+'</small></div><button type="button" data-grant-staff="'+esc(u.id)+'">اعطای دسترسی</button></article>').join('');
      document.querySelectorAll('[data-grant-staff]').forEach(btn=>btn.onclick=async()=>{
        btn.disabled=true;
        const {error}=await sb.functions.invoke('admin-staff',{body:{action:'set_role',user_id:btn.dataset.grantStaff,role,active:true}});
        btn.disabled=false;
        if(error){$('staff-add-msg').textContent='اعطای دسترسی ناموفق بود: '+error.message;return;}
        $('staff-add-msg').textContent='دسترسی ادمین فعال شد. کاربر با رمز خودش وارد پنل می‌شود.';
        $('staff-add-results').innerHTML='';
        await loadStaff();
      });
    }catch(err){$('staff-add-msg').textContent=err.message||'جست‌وجوی کاربر ناموفق بود.';}
  };
  async function loadStaff() {
    const {data,error}=await sb.from('profiles').select('id,email,display_name,phone,role,active').neq('role','customer').order('created_at',{ascending:true});
    if(error)return msg('خطا در دریافت مدیران: '+error.message,true);
    $('staffCount').textContent=(data||[]).length.toLocaleString('fa-IR');
    $('staff').innerHTML=(data||[]).map(p=>'<tr data-staff-row data-search="'+esc((p.email||'')+' '+(p.phone||'')+' '+p.id).toLowerCase()+'" data-active-state="'+(p.active?'active':'inactive')+'"><td><strong>'+esc(p.display_name||p.email||'بدون نام')+'</strong><small class="staff-email">'+esc(p.phone||'')+' · '+esc(p.email||'')+'</small></td><td><code>'+esc(p.id)+'</code></td><td><select data-role="'+p.id+'"><option value="owner" '+(p.role==='owner'?'selected':'')+'>مالک</option><option value="support" '+(p.role==='support'?'selected':'')+'>پشتیبانی</option><option value="service" '+(p.role==='service'?'selected':'')+'>اجرا</option><option value="orders" '+(p.role==='orders'?'selected':'')+'>سفارش‌ها</option><option value="finance" '+(p.role==='finance'?'selected':'')+'>مالی</option></select></td><td><label class="status-toggle"><input type="checkbox" data-active="'+p.id+'" '+(p.active?'checked':'')+'><span>'+(p.active?'فعال':'غیرفعال')+'</span></label></td><td><button data-staff-save="'+p.id+'">ذخیره تغییرات</button></td></tr>').join('')||'<tr><td colspan="5" class="empty-state">هنوز حساب مدیریتی ثبت نشده است.</td></tr>';
    const filterStaff=()=>{const q=$('staff-search').value.trim().toLowerCase(),f=$('staff-filter').value;document.querySelectorAll('[data-staff-row]').forEach(row=>{row.hidden=!(row.dataset.search.includes(q)&&(f==='all'||row.dataset.activeState===f));});};
    $('staff-search').oninput=filterStaff;$('staff-filter').onchange=filterStaff;
    document.querySelectorAll('[data-staff-save]').forEach(b=>b.onclick=async()=>{
      const id=b.dataset.staffSave;
      if(id===currentUser.id && (document.querySelector('[data-role="'+id+'"]').value!=='owner' || !document.querySelector('[data-active="'+id+'"]').checked))return msg('نقش یا وضعیت حساب مالک فعلی را از این صفحه تغییر نده.',true);
      const payload={role:document.querySelector('[data-role="'+id+'"]').value,active:document.querySelector('[data-active="'+id+'"]').checked};
      const {error}=await sb.functions.invoke('admin-staff',{body:{action:'set_role',user_id:id,role:payload.role,active:payload.active}});
      if(error)msg(error.message,true);else{msg('دسترسی کاربر ذخیره شد.');await loadStaff();}
    });
  }
  async function loadCustomers() {
    const {data,error}=await sb.from('profiles').select('username,first_name,last_name,phone,created_at').eq('role','customer').order('created_at',{ascending:false}).limit(500);
    if(error){$('customers').innerHTML='<tr><td colspan="4">'+esc(error.message)+'</td></tr>';return msg('خطا در دریافت مشتریان: '+error.message,true);}
    $('customerCount').textContent=(data||[]).length.toLocaleString('fa-IR');
    $('customers').innerHTML=(data||[]).map(c=>'<tr><td>'+esc(c.username||'—')+'</td><td>'+esc((c.first_name+' '+c.last_name).trim())+'</td><td>'+esc(c.phone)+'</td><td>'+new Date(c.created_at).toLocaleString('fa-IR')+'</td></tr>').join('')||'<tr><td colspan="4">هنوز مشتری ثبت نشده است.</td></tr>';
  }
  function showTab(tab) {
    activeTab=tab;
    document.querySelectorAll('[data-tab]').forEach(b=>b.classList.toggle('on',b.dataset.tab===tab));
    document.querySelectorAll('[data-panel]').forEach(p=>p.hidden=p.dataset.panel!==tab);
  }
  document.querySelectorAll('[data-tab]').forEach(b=>b.onclick=()=>{showTab(b.dataset.tab);if(b.dataset.tab==='customers')loadCustomers();if(b.dataset.tab==='discounts')loadDiscounts();});
  function notifyAdmin(title,body) {
    const box=$('admin-notifications');
    box.style.display='block';
    box.textContent=title+'\n'+body+'\n'+new Date().toLocaleString('fa-IR');
    if('Notification' in window && Notification.permission==='granted') {
      try { new Notification(title,{body}); } catch (_) {}
    }
  }
  function subscribe() {
    sb.channel('bloxymax-admin-live-'+currentUser.id)
      .on('postgres_changes',{event:'INSERT',schema:'public',table:'orders'},payload=>{
        notifyAdmin('🛒 سفارش جدید ثبت شد','کد سفارش: '+(payload.new&&payload.new.id||''));
        loadOrders();
      })
      .on('postgres_changes',{event:'*',schema:'public',table:'orders'},loadOrders)
      .on('postgres_changes',{event:'INSERT',schema:'public',table:'tickets'},payload=>{
        notifyAdmin('🎫 تیکت پشتیبانی جدید','موضوع: '+(payload.new&&payload.new.subject||'')+'\nشناسه: '+(payload.new&&payload.new.id||''));
        loadTickets();
      })
      .on('postgres_changes',{event:'INSERT',schema:'public',table:'ticket_messages'},async payload=>{
        const m=payload.new||{};
        if(m.sender_id===currentUser.id)return;
        const t=await sb.from('tickets').select('id,subject,customer_id').eq('id',m.ticket_id).maybeSingle();
        if(t.data && t.data.customer_id===m.sender_id)notifyAdmin('💬 پیام جدید در تیکت',t.data.subject+'\n'+String(m.body||'').slice(0,500));
        if(t.data)loadTickets();
        if(activeTicketId===m.ticket_id)loadTicketThread(m.ticket_id);
      })
      .on('postgres_changes',{event:'*',schema:'public',table:'tickets'},loadTickets)
      .subscribe();
  }
  $('logout').onclick=async()=>{await sb.auth.signOut();location.reload();};
  sb.auth.getSession().then(async({data})=>{
    if(!data.session)return;
    currentUser=data.session.user;
    try{await authorizeAndOpen();}catch(e){msg(e.message,true);}
  });
})();
