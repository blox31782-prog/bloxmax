// تنظیمات عمومی Supabase برای BLOXYMAX
// این کلید از نوع Publishable است و برای استفاده در مرورگر طراحی شده است.
// هرگز Service Role / Secret Key را در Frontend قرار نده.
window.BLOXYMAX_CONFIG = {
  supabaseUrl: 'https://ryvyuvjsihhclerbmgkc.supabase.co',
  supabaseAnonKey: 'sb_publishable_T43MuuRDeHdK8V20aWGZTQ_3Lkssc6m',
  turnstileSiteKey: 'YOUR_CLOUDFLARE_TURNSTILE_SITE_KEY',
  currencyLabel: 'تومان',
  // فعلاً روشن می‌ماند تا Edge Functionها، RLS و منطق سفارش امن آزمایش شوند.
  demoMode: false
};
