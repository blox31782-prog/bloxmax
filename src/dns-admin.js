/* Owner-only DNS service assignment console. */
(async function () {
  'use strict';
  const cfg = window.BLOXYMAX_CONFIG || {};
  if (!window.supabase || !cfg.supabaseUrl || !cfg.supabaseAnonKey) return;
  const $ = (id) => document.getElementById(id);
  const panel = $('dns-admin-panel');
  if (!panel) return;
  const sb = window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseAnonKey, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, storage: window.localStorage, storageKey: 'bloxmax-auth-v1' }
  });
  const esc = (v) => String(v == null ? '' : v).replace(/[&<>"']/g, (c) => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const say = (message, bad) => { $('dns-admin-note').textContent = message || ''; $('dns-admin-note').className = bad ? 'dns-error' : 'dns-success'; };
  let rows = [];
  let customers = [];
  let ready = false;
  const statuses = { pending:'در انتظار فعال‌سازی', active:'فعال', suspended:'متوقف', expired:'منقضی' };
  const toLocal = (value) => value ? new Date(value).toISOString().slice(0,16) : '';
  async function loadCustomers() {
    const result = await sb.from('profiles').select('id,email,display_name,first_name,last_name,phone').eq('role','customer').order('created_at',{ascending:false}).limit(1000);
    if (result.error) throw result.error;
    customers = result.data || [];
    $('dns-admin-customer').innerHTML = '<option value="">انتخاب مشتری…</option>' + customers.map((c) => {
      const name = [c.first_name,c.last_name].filter(Boolean).join(' ').trim() || c.display_name || c.phone || c.email || c.id;
      return '<option value="' + esc(c.id) + '">' + esc(name + ' · ' + (c.phone || c.email || c.id.slice(0,8))) + '</option>';
    }).join('');
  }
  function resetForm() {
    $('dns-admin-form').reset();
    $('dns-admin-id').value = '';
    $('dns-admin-status').value = 'active';
    $('dns-admin-plan').value = 'DNS اختصاصی';
    $('dns-admin-form-title').textContent = 'اختصاص DNS جدید';
  }
  async function loadServices() {
    const [serviceResult, ipResult] = await Promise.all([
      sb.from('dns_services').select('id,customer_id,order_id,plan_name,primary_dns,secondary_dns,status,expires_at,notes,created_at').order('created_at',{ascending:false}).limit(500),
      sb.from('dns_ip_registrations').select('customer_id,ip_address,updated_at')
    ]);
    if (serviceResult.error) throw serviceResult.error;
    if (ipResult.error) throw ipResult.error;
    rows = serviceResult.data || [];
    const ipByCustomer = new Map((ipResult.data || []).map((x) => [x.customer_id, x]));
    const customerById = new Map(customers.map((x) => [x.id, x]));
    $('dns-admin-rows').innerHTML = rows.map((s) => {
      const c = customerById.get(s.customer_id) || {};
      const name = [c.first_name,c.last_name].filter(Boolean).join(' ').trim() || c.display_name || c.phone || c.email || s.customer_id;
      const ip = ipByCustomer.get(s.customer_id);
      return '<tr><td>' + esc(name) + '<small>' + esc(c.phone || c.email || '') + '</small></td>' +
        '<td>' + esc(s.plan_name) + '</td><td><code>' + esc(s.primary_dns) + '</code><br><code>' + esc(s.secondary_dns || '—') + '</code></td>' +
        '<td><code>' + esc(ip ? ip.ip_address : 'ثبت نشده') + '</code></td>' +
        '<td>' + esc(s.expires_at ? new Date(s.expires_at).toLocaleDateString('fa-IR') : 'بدون تاریخ') + '</td>' +
        '<td>' + esc(statuses[s.status] || s.status) + '</td><td><button type="button" data-dns-edit="' + esc(s.id) + '">ویرایش</button></td></tr>';
    }).join('') || '<tr><td colspan="7">هنوز DNS اختصاصی به مشتری‌ای اختصاص داده نشده است.</td></tr>';
    document.querySelectorAll('[data-dns-edit]').forEach((button) => {
      button.addEventListener('click', () => {
        const s = rows.find((x) => x.id === button.dataset.dnsEdit);
        if (!s) return;
        $('dns-admin-id').value = s.id;
        $('dns-admin-customer').value = s.customer_id;
        $('dns-admin-plan').value = s.plan_name || '';
        $('dns-admin-order').value = s.order_id || '';
        $('dns-admin-primary').value = s.primary_dns || '';
        $('dns-admin-secondary').value = s.secondary_dns || '';
        $('dns-admin-expiry').value = toLocal(s.expires_at);
        $('dns-admin-status').value = s.status || 'active';
        $('dns-admin-notes').value = s.notes || '';
        $('dns-admin-form-title').textContent = 'ویرایش سرویس DNS';
        $('dns-admin-form').scrollIntoView({ behavior:'smooth', block:'start' });
      });
    });
  }
  async function initialize() {
    const { data: { session }, error } = await sb.auth.getSession();
    if (error || !session) return;
    const role = await sb.from('profiles').select('role,active').eq('id',session.user.id).maybeSingle();
    if (role.error || !role.data || role.data.role !== 'owner' || !role.data.active) return;
    ready = true;
    try {
      await loadCustomers();
      await loadServices();
    } catch (error) {
      say('ساختار DNS هنوز روی این Supabase نصب نشده است. فایل supabase/dns-store-migration.sql را روی پروژهٔ مقصد اجرا کن. جزئیات: ' + (error.message || 'خطای دیتابیس'), true);
    }
  }
  $('dns-admin-form').addEventListener('submit', async (event) => {
    event.preventDefault();
    if (!ready) return say('اتصال پنل DNS آماده نیست؛ ابتدا مهاجرت دیتابیس را اجرا کن.', true);
    const button = $('dns-admin-save');
    button.disabled = true;
    const payload = {
      customer_id: $('dns-admin-customer').value,
      order_id: $('dns-admin-order').value.trim() || null,
      plan_name: $('dns-admin-plan').value.trim(),
      primary_dns: $('dns-admin-primary').value.trim(),
      secondary_dns: $('dns-admin-secondary').value.trim(),
      expires_at: $('dns-admin-expiry').value ? new Date($('dns-admin-expiry').value).toISOString() : null,
      status: $('dns-admin-status').value,
      notes: $('dns-admin-notes').value.trim(),
      updated_at: new Date().toISOString()
    };
    try {
      if (!payload.customer_id || !payload.plan_name || !payload.primary_dns) throw new Error('مشتری، نام پلن و Primary DNS الزامی است.');
      const id = $('dns-admin-id').value;
      const result = id
        ? await sb.from('dns_services').update(payload).eq('id',id)
        : await sb.from('dns_services').insert(payload);
      if (result.error) throw result.error;
      say(id ? 'اطلاعات DNS مشتری به‌روزرسانی شد.' : 'DNS به حساب مشتری اختصاص داده شد.');
      resetForm();
      await loadServices();
    } catch (error) { say('ذخیره سرویس ناموفق بود: ' + (error.message || 'خطای نامشخص'), true); }
    finally { button.disabled = false; }
  });
  $('dns-admin-reset').addEventListener('click', resetForm);
  const tab = document.querySelector('[data-tab="dns"]');
  if (tab) tab.addEventListener('click', () => { if (ready) loadServices().catch((e) => say(e.message,true)); });
  await initialize();
})();