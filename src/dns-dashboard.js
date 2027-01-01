/* BLOXIMAX customer DNS portal: private DNS details + customer IP registration. */
(async function () {
  'use strict';
  const cfg = window.BLOXYMAX_CONFIG || {};
  const host = document.getElementById('dns-services');
  const note = document.getElementById('dns-note');
  if (!host || !window.supabase || !cfg.supabaseUrl || !cfg.supabaseAnonKey) return;
  const $ = (id) => document.getElementById(id);
  const client = window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseAnonKey, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, storage: window.localStorage, storageKey: 'bloxmax-auth-v1' }
  });
  const query = new URLSearchParams(location.search);
  const autoRegister = query.get('registerDnsIp') === '1' || sessionStorage.getItem('bmx-register-dns-ip-after-login') === '1';
  if (query.get('registerDnsIp') === '1') sessionStorage.setItem('bmx-register-dns-ip-after-login', '1');
  const esc = (value) => String(value == null ? '' : value).replace(/[&<>"']/g, (c) => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const say = (message, bad) => { if (note) { note.textContent = message || ''; note.className = 'note ' + (bad ? 'dns-error' : 'dns-success'); } };
  const statusText = { pending: 'در انتظار فعال‌سازی', active: 'فعال', suspended: 'متوقف‌شده', expired: 'منقضی‌شده' };
  const copyText = async (value, button) => {
    try { await navigator.clipboard.writeText(String(value || '')); button.textContent = 'کپی شد ✓'; }
    catch (_) { say('کپی خودکار در این مرورگر در دسترس نیست؛ مقدار را دستی انتخاب کن.', true); }
  };
  function renderServices(rows) {
    host.replaceChildren();
    if (!rows.length) {
      const p = document.createElement('p');
      p.textContent = 'هنوز DNS اختصاصی برای حسابت فعال نشده است. بعد از خرید و تأیید سفارش، اطلاعات این بخش توسط مدیریت ثبت می‌شود.';
      host.appendChild(p);
      return;
    }
    rows.forEach((service) => {
      const box = document.createElement('article');
      box.className = 'dns-service';
      const expired = service.expires_at && new Date(service.expires_at).getTime() < Date.now();
      const actualStatus = expired ? 'expired' : service.status;
      const heading = document.createElement('div');
      heading.className = 'dns-service-heading';
      const title = document.createElement('h3');
      title.textContent = service.plan_name || 'DNS اختصاصی';
      const badge = document.createElement('span');
      badge.className = 'dns-state ' + actualStatus;
      badge.textContent = statusText[actualStatus] || actualStatus;
      heading.append(title, badge);
      box.appendChild(heading);
      const expiry = document.createElement('p');
      expiry.textContent = service.expires_at ? 'اعتبار تا: ' + new Date(service.expires_at).toLocaleString('fa-IR') : 'تاریخ انقضا ثبت نشده است.';
      box.appendChild(expiry);
      if (service.primary_dns) {
        const row = document.createElement('div');
        row.className = 'dns-value-row';
        const label = document.createElement('b');
        label.textContent = 'Primary DNS';
        const value = document.createElement('code');
        value.textContent = service.primary_dns;
        const button = document.createElement('button');
        button.type = 'button'; button.className = 'btn secondary'; button.textContent = 'کپی';
        button.addEventListener('click', () => copyText(service.primary_dns, button));
        row.append(label, value, button); box.appendChild(row);
      }
      if (service.secondary_dns) {
        const row = document.createElement('div');
        row.className = 'dns-value-row';
        const label = document.createElement('b');
        label.textContent = 'Secondary DNS';
        const value = document.createElement('code');
        value.textContent = service.secondary_dns;
        const button = document.createElement('button');
        button.type = 'button'; button.className = 'btn secondary'; button.textContent = 'کپی';
        button.addEventListener('click', () => copyText(service.secondary_dns, button));
        row.append(label, value, button); box.appendChild(row);
      }
      if (service.notes) {
        const p = document.createElement('p'); p.className = 'muted'; p.textContent = service.notes; box.appendChild(p);
      }
      host.appendChild(box);
    });
  }
  async function fetchPublicIp() {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 9000);
    try {
      const response = await fetch('https://api64.ipify.org?format=json', { cache: 'no-store', signal: controller.signal });
      if (!response.ok) throw new Error('سرویس تشخیص IP پاسخ نداد.');
      const body = await response.json();
      const ip = String(body.ip || '').trim();
      if (!ip || ip.length > 80) throw new Error('IP معتبر از سرویس دریافت نشد.');
      return ip;
    } finally { clearTimeout(timer); }
  }
  async function saveIp(ip) {
    const clean = String(ip || '').trim();
    if (!clean || clean.length > 80 || !/^[0-9a-fA-F:.]+$/.test(clean)) throw new Error('آدرس IP معتبر وارد کن.');
    const result = await client.from('dns_ip_registrations').upsert({
      customer_id: window.BMX_DNS_USER_ID,
      ip_address: clean,
      updated_at: new Date().toISOString()
    }, { onConflict: 'customer_id' }).select('ip_address,updated_at').single();
    if (result.error) throw result.error;
    $('dns-ip-address').value = result.data.ip_address;
    $('dns-ip-current').textContent = result.data.ip_address;
    $('dns-ip-updated').textContent = 'آخرین ثبت: ' + new Date(result.data.updated_at).toLocaleString('fa-IR');
    say('IP اینترنت با موفقیت ثبت شد. اگر دستگاهت روی همین اینترنت است، DNS را روی آن تنظیم کن.');
  }
  async function registerCurrentIp() {
    const button = $('dns-register-ip');
    if (button) { button.disabled = true; button.textContent = 'در حال تشخیص و ثبت…'; }
    try { const ip = await fetchPublicIp(); await saveIp(ip); }
    catch (error) { say('ثبت خودکار IP انجام نشد: ' + (error.message || 'خطای شبکه') + '؛ می‌توانی IP را دستی وارد کنی.', true); }
    finally { if (button) { button.disabled = false; button.textContent = 'تشخیص خودکار و ثبت IP'; } }
  }
  const { data: { session }, error: sessionError } = await client.auth.getSession();
  if (sessionError || !session) {
    host.textContent = 'برای مشاهده DNS اختصاصی ابتدا وارد حساب کاربری شو.';
    return;
  }
  window.BMX_DNS_USER_ID = session.user.id;
  const dnsCard = document.getElementById('dns-card'); if (dnsCard) dnsCard.hidden = false;
  const [servicesResult, ipResult] = await Promise.all([
    client.from('dns_services').select('id,plan_name,primary_dns,secondary_dns,status,expires_at,notes,created_at').eq('customer_id', session.user.id).order('created_at', { ascending: false }),
    client.from('dns_ip_registrations').select('ip_address,updated_at').eq('customer_id', session.user.id).maybeSingle()
  ]);
  if (servicesResult.error) {
    host.textContent = 'بخش DNS هنوز روی پایگاه دادهٔ متصل راه‌اندازی نشده است. ابتدا مهاجرت DNS را روی Supabase پروژهٔ فعال اجرا کنید.';
    say(servicesResult.error.message, true);
    return;
  }
  renderServices(servicesResult.data || []);
  if (ipResult.error && !/does not exist|schema cache/i.test(ipResult.error.message || '')) say('دریافت IP ثبت‌شده ناموفق بود: ' + ipResult.error.message, true);
  if (ipResult.data) {
    $('dns-ip-address').value = ipResult.data.ip_address || '';
    $('dns-ip-current').textContent = ipResult.data.ip_address || 'ثبت نشده';
    $('dns-ip-updated').textContent = 'آخرین ثبت: ' + new Date(ipResult.data.updated_at).toLocaleString('fa-IR');
  } else {
    $('dns-ip-current').textContent = 'ثبت نشده';
    $('dns-ip-updated').textContent = 'هنوز IP برای این حساب ثبت نشده است.';
  }
  $('dns-register-ip').addEventListener('click', registerCurrentIp);
  $('dns-save-manual-ip').addEventListener('click', async () => {
    const button = $('dns-save-manual-ip');
    button.disabled = true;
    try { await saveIp($('dns-ip-address').value); }
    catch (error) { say('ثبت IP ناموفق بود: ' + (error.message || 'خطای نامشخص'), true); }
    finally { button.disabled = false; }
  });
  $('dns-copy-register-link').addEventListener('click', async () => {
    const url = new URL('dashboard.html?registerDnsIp=1', location.href).href;
    const button = $('dns-copy-register-link');
    try { await navigator.clipboard.writeText(url); button.textContent = 'لینک کپی شد ✓'; }
    catch (_) { say('کپی لینک در این مرورگر در دسترس نیست.', true); }
  });
  if (autoRegister) {
    sessionStorage.removeItem('bmx-register-dns-ip-after-login');
    await registerCurrentIp();
    history.replaceState({}, '', location.pathname);
  }
})();