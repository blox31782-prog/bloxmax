import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
const cors={ 'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'authorization, x-client-info, apikey, content-type','Access-Control-Allow-Methods':'POST, OPTIONS' };
Deno.serve(async(req)=>{
 if(req.method==='OPTIONS')return new Response('ok',{headers:cors});
 try{
  const auth=req.headers.get('Authorization')||'';
  const userClient=createClient(Deno.env.get('SUPABASE_URL')!,Deno.env.get('SUPABASE_ANON_KEY')!,{global:{headers:{Authorization:auth}}});
  const {data:{user},error}=await userClient.auth.getUser();if(error||!user)throw new Error('Unauthorized');
  const {email,code}=await req.json();if(!code||!/^\d{6}$/.test(code)||email?.toLowerCase()!==user.email?.toLowerCase())throw new Error('Invalid code');
  const admin=createClient(Deno.env.get('SUPABASE_URL')!,Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
  const {data:rows,error:readErr}=await admin.from('email_login_otps').select('id,code_hash,expires_at,attempts').eq('user_id',user.id).is('used_at',null).gt('expires_at',new Date().toISOString()).order('created_at',{ascending:false}).limit(1);
  if(readErr||!rows?.length)throw new Error('کد منقضی شده یا وجود ندارد. دوباره درخواست بده.');
  const row=rows[0];if(row.attempts>=5)throw new Error('تعداد تلاش‌ها بیش از حد مجاز است.');
  const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(`${user.id}:${code}:${Deno.env.get('OTP_PEPPER')}`));
  const hash=Array.from(new Uint8Array(digest)).map(x=>x.toString(16).padStart(2,'0')).join('');
  if(hash!==row.code_hash){await admin.from('email_login_otps').update({attempts:row.attempts+1}).eq('id',row.id);throw new Error('کد واردشده صحیح نیست.');}
  await admin.from('email_login_otps').update({used_at:new Date().toISOString()}).eq('id',row.id);
  return new Response(JSON.stringify({verified:true}),{headers:{...cors,'Content-Type':'application/json'}});
 }catch(e){return new Response(JSON.stringify({error:String(e.message||e)}),{status:400,headers:{...cors,'Content-Type':'application/json'}})}
});
