import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { Resend } from 'https://esm.sh/resend@4';
const cors={ 'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'authorization, x-client-info, apikey, content-type','Access-Control-Allow-Methods':'POST, OPTIONS' };
Deno.serve(async(req)=>{
 if(req.method==='OPTIONS')return new Response('ok',{headers:cors});
 try{
  const auth=req.headers.get('Authorization')||'';
  const userClient=createClient(Deno.env.get('SUPABASE_URL')!,Deno.env.get('SUPABASE_ANON_KEY')!,{global:{headers:{Authorization:auth}}});
  const {data:{user},error}=await userClient.auth.getUser();if(error||!user)throw new Error('Unauthorized');
  const {email}=await req.json();if(!email||email.toLowerCase()!==user.email?.toLowerCase())throw new Error('Email mismatch');
  const admin=createClient(Deno.env.get('SUPABASE_URL')!,Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
  const code=String(Math.floor(100000+Math.random()*900000));
  const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(`${user.id}:${code}:${Deno.env.get('OTP_PEPPER')}`));
  const hash=Array.from(new Uint8Array(digest)).map(x=>x.toString(16).padStart(2,'0')).join('');
  const {error:dbErr}=await admin.from('email_login_otps').insert({user_id:user.id,code_hash:hash,expires_at:new Date(Date.now()+5*60*1000).toISOString()});if(dbErr)throw dbErr;
  const resend=new Resend(Deno.env.get('RESEND_API_KEY'));
  const {error:mailErr}=await resend.emails.send({from:Deno.env.get('EMAIL_FROM')!,to:[user.email!],subject:'کد ورود BLOXYMAX',html:`<div dir="rtl" style="font-family:Arial"><h2>کد ورود شما</h2><p style="font-size:28px;letter-spacing:6px"><b>${code}</b></p><p>این کد تا ۵ دقیقه معتبر است. اگر درخواست ورود نداده‌اید، این پیام را نادیده بگیرید.</p></div>`});if(mailErr)throw mailErr;
  return new Response(JSON.stringify({sent:true}),{headers:{...cors,'Content-Type':'application/json'}});
 }catch(e){return new Response(JSON.stringify({error:String(e.message||e)}),{status:400,headers:{...cors,'Content-Type':'application/json'}})}
});
