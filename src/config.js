// تنظیمات عمومی Supabase برای BLOXYMAX
// این کلید از نوع Publishable است و برای استفاده در مرورگر طراحی شده است.
// هرگز Service Role / Secret Key را در Frontend قرار نده.
window.BLOXYMAX_CONFIG = {
  supabaseUrl: 'https://tlgxssgyzgiigyagmieu.supabase.co',
  supabaseAnonKey: 'sb_publishable_WRIKzK3uSinAEK2F0nVv_g_m2iDG3sS',
  turnstileSiteKey: 'YOUR_CLOUDFLARE_TURNSTILE_SITE_KEY',
  currencyLabel: 'تومان',
  // فعلاً روشن می‌ماند تا Edge Functionها، RLS و منطق سفارش امن آزمایش شوند.
  demoMode: true
};
