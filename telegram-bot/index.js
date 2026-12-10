import express from "express";

const app = express();
app.use(express.json({limit:"2mb"}));

const {
  BOT_TOKEN, ADMIN_ID,
  CF_API_TOKEN, CF_ACCOUNT_ID, D1_DATABASE_ID,
  WEBHOOK_SECRET = ""
} = process.env;

const TG = `https://api.telegram.org/bot${BOT_TOKEN}`;
const D1 = `https://api.cloudflare.com/client/v4/accounts/${CF_ACCOUNT_ID}/d1/database/${D1_DATABASE_ID}/query`;

async function telegram(method, body) {
  const r = await fetch(`${TG}/${method}`, {
    method:"POST", headers:{"content-type":"application/json"},
    body:JSON.stringify(body)
  });
  const data = await r.json();
  if (!data.ok) console.error("Telegram API:", data.description);
  return data;
}
async function sql(query, params=[]) {
  const r = await fetch(D1, {
    method:"POST",
    headers:{"authorization":`Bearer ${CF_API_TOKEN}`,"content-type":"application/json"},
    body:JSON.stringify({sql:query,params})
  });
  const data = await r.json();
  if (!r.ok || !data.success) {
    console.error("D1 API error:", JSON.stringify(data.errors || data));
    throw new Error("Database request failed");
  }
  return data.result?.[0] || {results:[],meta:{}};
}
const isAdmin = id => String(id) === String(ADMIN_ID);
const keyboard = rows => ({inline_keyboard:rows});
const reply = (chat_id,text,extra={}) => telegram("sendMessage",{chat_id,text,...extra});
const homeKeyboard = admin => ({
  keyboard:[
    [{text:"🛍 محصولات"},{text:"📦 سفارش‌های من"}],
    ...(admin ? [[{text:"🛠 پنل مدیریت"}]] : [])
  ],resize_keyboard:true
});
async function adminHome(chat) {
  return reply(chat,"🛠 پنل مدیریت BLOXIMAX",{reply_markup:keyboard([
    [{text:"📦 مدیریت محصولات",callback_data:"adm:products"},{text:"➕ افزودن محصول",callback_data:"adm:add"}],
    [{text:"🧾 سفارش‌ها",callback_data:"adm:orders"},{text:"📊 آمار فروش",callback_data:"adm:stats"}],
    [{text:"🗂 دسته‌بندی‌ها",callback_data:"adm:cats"}]
  ])});
}
async function listProducts(chat) {
  const {results=[]}=await sql("SELECT id,title,price,stock,active FROM products ORDER BY id DESC LIMIT 30");
  if(!results.length) return reply(chat,"هنوز محصولی ثبت نشده.",{reply_markup:keyboard([[{text:"➕ افزودن محصول",callback_data:"adm:add"}],[{text:"↩️ پنل",callback_data:"adm:home"}]])});
  for(const p of results) await reply(chat,`#${p.id} | ${p.title}\nقیمت: ${p.price}\nموجودی: ${p.stock}\nوضعیت: ${p.active ? "فعال":"غیرفعال"}`,{reply_markup:keyboard([
    [{text:"💰 تغییر قیمت",callback_data:`adm:price:${p.id}`},{text:"📦 تغییر موجودی",callback_data:`adm:stock:${p.id}`}],
    [{text:p.active?"⛔ غیرفعال‌کردن":"✅ فعال‌کردن",callback_data:`adm:toggle:${p.id}`}]
  ])});
  return reply(chat,"پایان فهرست محصولات",{reply_markup:keyboard([[{text:"➕ افزودن محصول",callback_data:"adm:add"},{text:"↩️ پنل",callback_data:"adm:home"}]])});
}
async function listOrders(chat) {
  const {results=[]}=await sql("SELECT o.id,o.telegram_id,o.total,o.status,o.receipt_file_id,p.title FROM orders o LEFT JOIN products p ON p.id=o.product_id ORDER BY o.id DESC LIMIT 20");
  if(!results.length) return reply(chat,"هنوز سفارشی ثبت نشده.");
  for(const o of results) {
    const rows=[];
    if(o.receipt_file_id) rows.push([{text:"🧾 مشاهده رسید",callback_data:`adm:receipt:${o.id}`}]);
    if(o.status==="pending") rows.push([{text:"✅ تأیید",callback_data:`adm:approve:${o.id}`},{text:"❌ رد",callback_data:`adm:reject:${o.id}`}]);
    await reply(chat,`سفارش #${o.id}\nمحصول: ${o.title || "حذف‌شده"}\nکاربر: ${o.telegram_id}\nمبلغ: ${o.total}\nوضعیت: ${o.status}`,{reply_markup:keyboard(rows)});
  }
}
async function setState(id,state) {
  await sql("INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value",[`admin_state:${id}`,JSON.stringify(state)]);
}
async function getState(id) {
  const {results=[]}=await sql("SELECT value FROM settings WHERE key=?",[ `admin_state:${id}` ]);
  try { return results[0] ? JSON.parse(results[0].value) : null; } catch { return null; }
}
async function clearState(id) { await sql("DELETE FROM settings WHERE key=?",[ `admin_state:${id}` ]); }

app.get("/",(_req,res)=>res.status(200).send("BLOXIMAX Telegram bot is running."));
app.get("/health",(_req,res)=>res.json({ok:true,service:"blox-imax-telegram-bot"}));
app.post("/telegram/webhook",async(req,res)=>{
  if(WEBHOOK_SECRET && req.get("x-telegram-bot-api-secret-token")!==WEBHOOK_SECRET) return res.sendStatus(401);
  res.sendStatus(200);
  try { await handleUpdate(req.body); } catch(e) { console.error("Update error:",e); }
});

async function handleUpdate(update) {
  const m=update.message, cb=update.callback_query;
  if(cb) {
    await telegram("answerCallbackQuery",{callback_query_id:cb.id});
    const chat=cb.message.chat.id, uid=String(cb.from.id), parts=(cb.data||"").split(":");
    if(parts[0]==="buy") {
      const p=(await sql("SELECT id,title,price,stock,active FROM products WHERE id=?",[Number(parts[1])])).results[0];
      if(!p || !p.active || p.stock<1) return reply(chat,"این محصول فعلاً موجود نیست.");
      const r=await sql("INSERT INTO orders(telegram_id,product_id,quantity,total,status) VALUES(?,?,1,?,'pending')",[uid,p.id,p.price]);
      const orderId=r.meta?.last_row_id;
      await reply(chat,`سفارش #${orderId} ثبت شد.\nمبلغ: ${p.price}\nرسید پرداخت را به‌صورت عکس ارسال کن.`);
      if(ADMIN_ID) await reply(ADMIN_ID,`🛒 سفارش جدید #${orderId}\nمحصول: ${p.title}\nمبلغ: ${p.price}\nکاربر: ${uid}`);
      return;
    }
    if(parts[0]==="adm") {
      if(!isAdmin(uid)) return reply(chat,"⛔ دسترسی مدیر ندارید.");
      const action=parts[1], id=Number(parts[2]);
      if(action==="home") return adminHome(chat);
      if(action==="products") return listProducts(chat);
      if(action==="orders") return listOrders(chat);
      if(action==="add") { await setState(uid,{step:"title"}); return reply(chat,"➕ نام محصول را ارسال کن:"); }
      if(action==="cats") {
        const {results=[]}=await sql("SELECT id,name FROM categories ORDER BY id");
        return reply(chat,"🗂 دسته‌بندی‌ها:\n"+results.map(x=>`${x.id} - ${x.name}`).join("\n")+"\n\nافزودن دسته: /category نام");
      }
      if(action==="stats") {
        const s=(await sql("SELECT COUNT(*) total,SUM(CASE WHEN status='approved' THEN 1 ELSE 0 END) approved,SUM(CASE WHEN status='pending' THEN 1 ELSE 0 END) pending,SUM(CASE WHEN status='approved' THEN total ELSE 0 END) revenue FROM orders")).results[0]||{};
        const p=(await sql("SELECT COUNT(*) count FROM products WHERE active=1")).results[0]||{};
        return reply(chat,`📊 آمار فروش\nمحصولات فعال: ${p.count||0}\nکل سفارش‌ها: ${s.total||0}\nدر انتظار: ${s.pending||0}\nتأییدشده: ${s.approved||0}\nفروش تأییدشده: ${s.revenue||0}`);
      }
      if(action==="price"||action==="stock") {
        const p=(await sql("SELECT id,title FROM products WHERE id=?",[id])).results[0];
        if(!p) return reply(chat,"محصول پیدا نشد.");
        await setState(uid,{step:action,product_id:id});
        return reply(chat,action==="price"?"قیمت جدید را به عدد بفرست:":"موجودی جدید را به عدد بفرست:");
      }
      if(action==="toggle") {
        await sql("UPDATE products SET active=CASE WHEN active=1 THEN 0 ELSE 1 END WHERE id=?",[id]);
        return listProducts(chat);
      }
      if(action==="receipt") {
        const o=(await sql("SELECT receipt_file_id FROM orders WHERE id=?",[id])).results[0];
        if(!o?.receipt_file_id) return reply(chat,"رسیدی برای این سفارش ثبت نشده.");
        return telegram("sendPhoto",{chat_id:chat,photo:o.receipt_file_id,caption:`رسید سفارش #${id}`});
      }
      if(action==="approve"||action==="reject") {
        const o=(await sql("SELECT telegram_id,product_id,status FROM orders WHERE id=?",[id])).results[0];
        if(!o) return reply(chat,"سفارش پیدا نشد.");
        if(o.status!=="pending") return reply(chat,"این سفارش قبلاً بررسی شده است.");
        const status=action==="approve"?"approved":"rejected";
        await sql("UPDATE orders SET status=? WHERE id=? AND status='pending'",[status,id]);
        if(status==="approved") await sql("UPDATE products SET stock=CASE WHEN stock>0 THEN stock-1 ELSE 0 END WHERE id=?",[o.product_id]);
        await reply(o.telegram_id,`وضعیت سفارش #${id}: ${status==="approved"?"✅ تأیید شد":"❌ رد شد"}`);
        return reply(chat,"وضعیت سفارش به‌روزرسانی شد.");
      }
    }
    return;
  }
  if(!m) return;
  const chat=m.chat.id, uid=String(m.from.id), text=(m.text||"").trim();
  if(m.photo) {
    const o=(await sql("SELECT id FROM orders WHERE telegram_id=? AND status='pending' ORDER BY id DESC LIMIT 1",[uid])).results[0];
    if(!o) return reply(chat,"سفارش در انتظار پرداختی برای ثبت رسید پیدا نشد.");
    const file=m.photo[m.photo.length-1].file_id;
    await sql("UPDATE orders SET receipt_file_id=? WHERE id=?",[file,o.id]);
    await reply(chat,`رسید سفارش #${o.id} دریافت شد. پس از بررسی مدیر خبر می‌دهیم.`);
    if(ADMIN_ID) await telegram("sendPhoto",{chat_id:ADMIN_ID,photo:file,caption:`🧾 رسید سفارش #${o.id} از کاربر ${uid}`});
    return;
  }
  if(text==="/start") return reply(chat,"به فروشگاه BLOXIMAX خوش آمدی!\nبرای دیدن محصولات از دکمه‌های زیر استفاده کن.",{reply_markup:homeKeyboard(isAdmin(uid))});
  if(text==="/admin"||text==="🛠 پنل مدیریت") return isAdmin(uid)?adminHome(chat):reply(chat,"⛔ دسترسی مدیر ندارید.");
  if(text==="/products"||text==="🛍 محصولات") {
    const {results=[]}=await sql("SELECT p.id,p.title,p.price,p.stock,c.name category FROM products p LEFT JOIN categories c ON c.id=p.category_id WHERE p.active=1 ORDER BY p.id DESC LIMIT 50");
    if(!results.length) return reply(chat,"هنوز محصولی ثبت نشده است.");
    for(const p of results) await reply(chat,`📦 ${p.title}\nدسته: ${p.category||"عمومی"}\nقیمت: ${p.price}\nموجودی: ${p.stock}`,{reply_markup:keyboard([[{text:"ثبت سفارش",callback_data:`buy:${p.id}`}]])});
    return;
  }
  if(text==="📦 سفارش‌های من") {
    const {results=[]}=await sql("SELECT o.id,o.total,o.status,p.title FROM orders o LEFT JOIN products p ON p.id=o.product_id WHERE o.telegram_id=? ORDER BY o.id DESC LIMIT 15",[uid]);
    if(!results.length) return reply(chat,"هنوز سفارشی نداری.");
    for(const o of results) await reply(chat,`#${o.id} - ${o.title||"محصول"}\nمبلغ: ${o.total}\nوضعیت: ${o.status}`);
    return;
  }
  if(isAdmin(uid)) {
    const s=await getState(uid);
    if(s) {
      if(s.step==="title") { await setState(uid,{step:"price",title:text}); return reply(chat,"قیمت محصول را به عدد ارسال کن:"); }
      if(s.step==="price"||s.step==="stock") {
        const n=Number(text);
        if(!Number.isFinite(n)||n<0||!Number.isInteger(n)) return reply(chat,"عدد صحیح و معتبر وارد کن.");
        if(s.step==="price") { await setState(uid,{...s,step:"stock",price:n}); return reply(chat,"موجودی محصول را وارد کن:"); }
        await setState(uid,{...s,step:"category",stock:n});
        const {results=[]}=await sql("SELECT id,name FROM categories ORDER BY id");
        return reply(chat,"شناسه دسته‌بندی را بفرست:\n"+results.map(x=>`${x.id} - ${x.name}`).join("\n")+"\nبرای بدون دسته عدد 0 را بفرست.");
      }
      if(s.step==="category") {
        const cat=Number(text)||null;
        const r=await sql("INSERT INTO products(title,price,stock,category_id,active) VALUES(?,?,?,?,1)",[s.title,s.price,s.stock,cat]);
        await clearState(uid);
        return reply(chat,`✅ محصول ثبت شد. شناسه: ${r.meta?.last_row_id}`,{reply_markup:keyboard([[{text:"📦 مدیریت محصولات",callback_data:"adm:products"},{text:"↩️ پنل",callback_data:"adm:home"}]])});
      }
      if(s.step==="price"||s.step==="stock") {
        const n=Number(text);
        if(!Number.isInteger(n)||n<0) return reply(chat,"عدد صحیح معتبر وارد کن.");
        await sql(`UPDATE products SET ${s.step}=? WHERE id=?`,[n,s.product_id]);
        await clearState(uid);
        return reply(chat,"✅ تغییر ذخیره شد.",{reply_markup:keyboard([[{text:"📦 مدیریت محصولات",callback_data:"adm:products"}]])});
      }
    }
    if(text.startsWith("/category ")) {
      const name=text.slice(10).trim();
      if(name) { await sql("INSERT INTO categories(name) VALUES(?)",[name]); return reply(chat,"دسته‌بندی اضافه شد."); }
    }
  }
  if(text==="/help") return reply(chat,"/products نمایش محصولات\n/admin پنل مدیریت مدیر");
  return reply(chat,"برای شروع /start را بزن یا از دکمه‌های منو استفاده کن.");
}

async function registerWebhook() {
  const url=`${process.env.RENDER_EXTERNAL_URL}/telegram/webhook`;
  const secret=WEBHOOK_SECRET ? {secret_token:WEBHOOK_SECRET} : {};
  const r=await telegram("setWebhook",{url,...secret});
  console.log("Webhook registration:",r.ok ? "success" : r.description);
}

const port=process.env.PORT||3000;
app.listen(port,async()=>{
  console.log(`BLOXIMAX bot listening on ${port}`);
  if(!BOT_TOKEN||!ADMIN_ID||!CF_API_TOKEN||!CF_ACCOUNT_ID||!D1_DATABASE_ID) {
    console.error("Missing required environment variables; check Render Environment settings.");
    return;
  }
  if(process.env.RENDER_EXTERNAL_URL) await registerWebhook();
});
