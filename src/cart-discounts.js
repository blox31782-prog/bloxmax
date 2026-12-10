(() => {
  const cfg = window.BLOXYMAX_CONFIG || {};
  const $ = id => document.getElementById(id);
  if (!window.supabase || !cfg.supabaseUrl || !cfg.supabaseAnonKey) return;
  const db = window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseAnonKey);
  const input = $('discount-input'), button = $('discount-apply'), status = $('discount-msg');
  if (!input || !button || !status) return;
  function say(text, ok=false) {
    status.textContent = text;
    status.style.color = ok ? '#16834a' : '#c33';
  }
  button.addEventListener('click', async () => {
    const code = input.value.trim().toUpperCase();
    if (!code) {
      window.discountApplied = null;
      if (typeof discountApplied !== 'undefined') discountApplied = null;
      draw();
      say('کد تخفیف حذف شد.', true);
      return;
    }
    if (!/^[A-Z0-9_-]{3,32}$/.test(code)) return say('فرمت کد تخفیف درست نیست.');
    button.disabled = true;
    try {
      const { data, error } = await db.from('discount_codes').select('code,discount_type,discount_value,min_order,applies_to_product_ids').eq('code', code).eq('active', true).maybeSingle();
      if (error) throw error;
      if (!data) return say('این کد تخفیف معتبر یا فعال نیست.');
      const subtotal = Object.keys(cart).reduce((sum,id)=>sum+P.find(p=>p.id===Number(id)).pr*cart[id],0);
      if (subtotal < Number(data.min_order || 0)) return say('حداقل مبلغ خرید برای این کد رعایت نشده است.');
      const products = (data.applies_to_product_ids || []).map(Number);
      const eligible = Object.keys(cart).reduce((sum,id)=>{
        const p=P.find(x=>x.id===Number(id));
        return sum+((!products.length||products.includes(p.id))?p.pr*cart[id]:0);
      },0);
      if (eligible <= 0) return say('این کد روی محصولات سبد شما اعمال نمی‌شود.');
      discountApplied = {code:data.code,type:data.discount_type,value:Number(data.discount_value),products,min_order:Number(data.min_order||0)};
      window.discountApplied = discountApplied;
      try { localStorage.setItem('bloxmax-cart-v1', JSON.stringify({cart, discount:discountApplied})); } catch(e) {}
      draw();
      say('کد تخفیف اعمال شد.', true);
    } catch (e) {
      say('بررسی کد تخفیف انجام نشد؛ اتصال را بررسی کنید.');
    } finally {
      button.disabled = false;
    }
  });
})();