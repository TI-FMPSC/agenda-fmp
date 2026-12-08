// FMP Google authentication. Deploy as a Cloudflare Worker with AUTH_STORE KV.
// Variables: GOOGLE_CLIENT_ID, ALLOWED_ORIGIN=https://ti-fmpsc.github.io
const DOMAIN='fmpsc.edu.br';
const USERS_URL='https://raw.githubusercontent.com/TI-FMPSC/agenda-fmp/main/dados/usuarios.json';
const TTL=4*60*60;
let googleKeys=null,keyExpiry=0;
const json=(v,status,origin)=>new Response(JSON.stringify(v),{status,headers:{'Content-Type':'application/json','Cache-Control':'no-store','Access-Control-Allow-Origin':origin,'Access-Control-Allow-Headers':'Content-Type','Access-Control-Allow-Methods':'POST, OPTIONS','Vary':'Origin'}});
function requireValue(ok,message,status=403){if(!ok){const e=new Error(message);e.status=status;throw e}}
const digest=async text=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(text)))).map(b=>b.toString(16).padStart(2,'0')).join('');
function decodePart(s){return Uint8Array.from(atob(s.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0))}
async function verifyGoogle(jwt,clientId,nonce){
 requireValue(typeof jwt==='string'&&jwt.length<16000,'Credencial inválida.');
 const parts=jwt.split('.');requireValue(parts.length===3,'Credencial inválida.');
 const header=JSON.parse(new TextDecoder().decode(decodePart(parts[0]))),p=JSON.parse(new TextDecoder().decode(decodePart(parts[1])));
 requireValue(header.alg==='RS256'&&typeof header.kid==='string','Algoritmo inválido.');
 if(!googleKeys||Date.now()>keyExpiry){const r=await fetch('https://www.googleapis.com/oauth2/v3/certs');requireValue(r.ok,'Não foi possível validar a conta Google.',503);googleKeys=(await r.json()).keys;keyExpiry=Date.now()+3600000}
 const jwk=googleKeys.find(k=>k.kid===header.kid);requireValue(jwk,'Chave Google não encontrada. Tente entrar novamente.');
 const key=await crypto.subtle.importKey('jwk',jwk,{name:'RSASSA-PKCS1-v1_5',hash:'SHA-256'},false,['verify']);
 requireValue(await crypto.subtle.verify('RSASSA-PKCS1-v1_5',key,decodePart(parts[2]),new TextEncoder().encode(parts[0]+'.'+parts[1])),'Assinatura Google inválida.');
 const now=Math.floor(Date.now()/1000);
 requireValue(p.aud===clientId&&['accounts.google.com','https://accounts.google.com'].includes(p.iss)&&Number(p.exp)>now&&Number(p.iat)<=now+60,'Credencial Google expirada ou destinada a outro sistema.');
 requireValue(typeof nonce==='string'&&nonce.length>=24&&p.nonce===nonce,'Confirmação de login inválida.');
 const email=String(p.email||'').toLowerCase();
 requireValue(p.email_verified===true&&p.hd===DOMAIN&&email.endsWith('@'+DOMAIN)&&p.sub,'Somente contas institucionais @fmpsc.edu.br podem solicitar acesso.');
 return {sub:String(p.sub),email,name:String(p.name||email).slice(0,150)};
}
async function adminIdentity(body,env){
 const username=String(body.adminUsername||'').toLowerCase();requireValue(['leandropickler','root'].includes(username),'Apenas Leandro ou root podem administrar acessos.');
 requireValue(typeof body.adminPassword==='string'&&body.adminPassword.length<=256,'Informe a senha administrativa.');
 // Basic brute-force protection by account; raw passwords are never stored.
 const rateKey='rate:'+username;const count=Number(await env.AUTH_STORE.get(rateKey)||0);requireValue(count<12,'Muitas tentativas. Aguarde 15 minutos.',429);
 const r=await fetch(USERS_URL+'?t='+Date.now(),{headers:{'Cache-Control':'no-cache'}});requireValue(r.ok,'Não foi possível conferir o administrador.',503);
 const user=(await r.json()).users.find(u=>String(u.username).toLowerCase()===username&&u.active!==false);
 const valid=user&&user.passwordHash&&await digest(body.adminPassword)===user.passwordHash;
 if(!valid){await env.AUTH_STORE.put(rateKey,String(count+1),{expirationTtl:900});requireValue(false,'Login ou senha administrativa inválidos.')}
 await env.AUTH_STORE.delete(rateKey);return username;
}
async function getRecord(env,email){return env.AUTH_STORE.get('request:'+email,{type:'json'})}
async function handle(body,env){
 requireValue(env.GOOGLE_CLIENT_ID&&env.AUTH_STORE,'Serviço ainda não configurado.',503);
 if(body.action==='health')return {ok:true,clientId:env.GOOGLE_CLIENT_ID,domain:DOMAIN};
 if(body.action==='googleLogin'){
  const identity=await verifyGoogle(body.credential,env.GOOGLE_CLIENT_ID,body.nonce),old=await getRecord(env,identity.email);
  requireValue(!old||old.sub===identity.sub,'A identidade desta conta foi alterada. Contate o administrador.');
  const record=old||{...identity,status:'pending',requestedAt:new Date().toISOString()};
  if(!old)await env.AUTH_STORE.put('request:'+identity.email,JSON.stringify(record));
  if(record.status!=='approved')return {ok:true,status:record.status,message:record.status==='pending'?'Solicitação enviada. Aguarde a aprovação do administrador.':'Acesso não autorizado. Contate o administrador.'};
  const token=crypto.randomUUID()+crypto.randomUUID(),expiresAt=Date.now()+TTL*1000;
  await env.AUTH_STORE.put('session:'+await digest(token),JSON.stringify({...identity,expiresAt}),{expirationTtl:TTL});
  return {ok:true,status:'approved',profile:{name:identity.name,username:identity.email,role:'Usuário'},sessionToken:token,expiresAt};
 }
 if(body.action==='session'){
  requireValue(typeof body.sessionToken==='string','Sessão inválida.',401);
  const session=await env.AUTH_STORE.get('session:'+await digest(body.sessionToken),{type:'json'});
  requireValue(session&&session.expiresAt>Date.now(),'Sessão expirada.',401);
  const record=await getRecord(env,session.email);requireValue(record?.status==='approved'&&record.sub===session.sub,'Acesso revogado.',401);
  return {ok:true,expiresAt:session.expiresAt};
 }
 if(body.action==='logout'){if(body.sessionToken)await env.AUTH_STORE.delete('session:'+await digest(body.sessionToken));return {ok:true}}
 const admin=await adminIdentity(body,env);
 if(body.action==='list'){
  let cursor,items=[];do{const page=await env.AUTH_STORE.list({prefix:'request:',cursor});for(const k of page.keys){const row=await env.AUTH_STORE.get(k.name,{type:'json'});if(row)items.push(row)}cursor=page.list_complete?null:page.cursor}while(cursor);
  return {ok:true,requests:items.sort((a,b)=>String(b.requestedAt).localeCompare(String(a.requestedAt)))};
 }
 if(body.action==='decide'){
  requireValue(['approved','rejected','revoked'].includes(body.status),'Decisão inválida.',400);
  const record=await getRecord(env,String(body.email||'').toLowerCase());requireValue(record,'Solicitação não encontrada.',404);
  Object.assign(record,{status:body.status,reviewedBy:admin,reviewedAt:new Date().toISOString()});await env.AUTH_STORE.put('request:'+record.email,JSON.stringify(record));return {ok:true};
 }
 requireValue(false,'Ação inválida.',400);
}
export default {async fetch(request,env){
 const origin=env.ALLOWED_ORIGIN||'https://ti-fmpsc.github.io';
 if(request.headers.get('Origin')!==origin)return json({ok:false,error:'Origem não autorizada.'},403,origin);
 if(request.method==='OPTIONS')return json({ok:true},200,origin);
 if(request.method!=='POST')return json({ok:false,error:'Utilize POST.'},405,origin);
 try{requireValue(Number(request.headers.get('Content-Length')||0)<24000,'Requisição muito grande.',413);const text=await request.text();requireValue(text.length<24000,'Requisição muito grande.',413);return json(await handle(JSON.parse(text),env),200,origin)}catch(e){return json({ok:false,error:e.status?e.message:'Falha no serviço de autenticação.'},e.status||500,origin)}
}};