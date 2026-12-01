// Z Star Trader - integrated local backend (Node.js built-ins only)
const http=require('http'),fs=require('fs'),path=require('path'),crypto=require('crypto');
const PORT=Number(process.env.PORT||3100), HOST='0.0.0.0';
const DATA_DIR=process.env.DATA_DIR||__dirname; try{require('fs').mkdirSync(DATA_DIR,{recursive:true})}catch(e){}
const DB_FILE=path.join(DATA_DIR,'data.json');
const ADMIN_PASSWORD=process.env.ADMIN_PASSWORD||'ChangeMe-Admin-2026!';
function load(){try{const x=JSON.parse(fs.readFileSync(DB_FILE,'utf8'));x.users||=[];x.deposits||=[];x.withdrawals||=[];x.vip||=[];x.passkeyVault||=[];x.sessions||={};return x}catch{return {users:[],deposits:[],withdrawals:[],vip:[],passkeyVault:[],sessions:{}}}}
let db=load(); function save(){fs.writeFileSync(DB_FILE,JSON.stringify(db,null,2));}
function id(prefix){return prefix+'-'+Date.now().toString(36).toUpperCase()+'-'+crypto.randomBytes(3).toString('hex').toUpperCase()}
function hash(p,s){return crypto.scryptSync(String(p),s,64).toString('hex')}
function check(p,s,h){try{return crypto.timingSafeEqual(Buffer.from(hash(p,s),'hex'),Buffer.from(h,'hex'))}catch{return false}}
function send(res,status,obj){res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'Content-Type, Authorization','Access-Control-Allow-Methods':'GET,POST,PUT,DELETE,OPTIONS','Cache-Control':'no-store'});res.end(JSON.stringify(obj))}
function body(req){return new Promise((resolve,reject)=>{let d='';req.on('data',c=>{d+=c;if(d.length>8e6)reject(Error('Request too large'))});req.on('end',()=>{try{resolve(d?JSON.parse(d):{})}catch{reject(Error('Invalid JSON'))}})})}
function userSafe(u){const online=Object.values(db.sessions).some(s=>(s.userId||s)===u.id&&(!s.expiresAt||Date.now()<=s.expiresAt));return {id:u.id,name:u.name,email:u.email,status:u.status,sessionStatus:online?'ACTIVE':'INACTIVE',depositUsed:db.deposits.some(x=>x.userId===u.id&&x.status==='APPROVED')||u.passkeys.some(p=>p.status==='ACTIVE'),passkeys:u.passkeys.map(p=>({passkey:p.passkey,uid:p.uid,status:p.status,balance:p.balance,tier:p.tier,withdrawalPasskeyUntil:p.withdrawalPasskeyUntil||null,vipUntil:p.vipUntil||null,vipStatus:p.vipStatus||'NONE'})),deposits:db.deposits.filter(x=>x.userId===u.id).map(x=>({id:x.id,status:x.status,approvedAt:x.approvedAt,amount:x.amount,createdAt:x.createdAt})),withdrawals:db.withdrawals.filter(x=>x.userId===u.id).map(x=>({id:x.id,uid:x.uid,passkey:x.passkey,amount:x.amount,details:x.details,status:x.status,tier:x.details||x.tier||'-',createdAt:x.createdAt,approvedAt:x.approvedAt}))}}
function auth(req){let t=(req.headers.authorization||'').replace(/^Bearer /,'');const s=db.sessions[t];if(!s)return null;if(s.expiresAt&&Date.now()>s.expiresAt){delete db.sessions[t];save();return null;}return s.userId||s;}
function admin(req){return req.headers['x-admin-key']===ADMIN_PASSWORD}
function expireRecords(){
 const now=Date.now();let changed=false;
 for(const r of [...db.deposits,...db.withdrawals])if(r.status==='PENDING'&&r.expiresAt&&now>r.expiresAt){r.status='EXPIRED';changed=true;}
 for(const v of db.vip)if(v.status==='PENDING'&&v.expiresAt&&now>v.expiresAt){v.status='EXPIRED';changed=true;}
 for(const u of db.users)for(const p of u.passkeys){if(p.vipStatus==='ACTIVE'&&p.vipUntil&&now>p.vipUntil){p.vipStatus='EXPIRED';p.vipUntil=null;changed=true;}}
 if(changed)save();
}
function findPass(k){for(const u of db.users)for(const p of u.passkeys)if(p.passkey===k)return {u,p};return null}
function findPassForUser(userId,k){const u=db.users.find(x=>x.id===userId);if(!u)return null;const p=(u.passkeys||[]).find(x=>x.passkey===k);return p?{u,p}:null}
async function api(req,res,url){
 if(req.method==='OPTIONS')return send(res,204,{});
 let b={}; if(['POST','PUT','PATCH'].includes(req.method))try{b=await body(req)}catch(e){return send(res,400,{ok:false,message:e.message})}
 if(url==='/api/health')return send(res,200,{ok:true,service:'Z Star Trader Integrated Server',users:db.users.length,features:['register-login','passkey','deposit','withdrawal','vip']});
 if(url==='/api/register'&&req.method==='POST'){
  const name=String(b.name||'').trim(),email=String(b.email||'').trim().toLowerCase(),password=String(b.password||'');
  if(!name||!email||password.length<6)return send(res,400,{ok:false,message:'Name, email and password (6+ characters) are required.'});
  if(db.users.some(u=>u.email===email))return send(res,409,{ok:false,message:'This email is already registered. Please login.'});
  const salt=crypto.randomBytes(16).toString('hex'),u={id:id('USR'),name,email,salt,passwordHash:hash(password,salt),status:'REGISTERED',passkeys:[],createdAt:new Date().toISOString()};
  db.users.push(u);save();const token=crypto.randomBytes(32).toString('hex');db.sessions[token]={userId:u.id,expiresAt:Date.now()+30*24*60*60*1000};save();return send(res,201,{ok:true,token,user:userSafe(u),message:'Registration successful.'});
 }
 if(url==='/api/login'&&req.method==='POST'){
  const email=String(b.email||'').trim().toLowerCase(),u=db.users.find(x=>x.email===email);
  if(!u||!check(String(b.password||''),u.salt,u.passwordHash))return send(res,401,{ok:false,message:'Email or password is incorrect, or account is not registered.'});
  const token=crypto.randomBytes(32).toString('hex');db.sessions[token]={userId:u.id,expiresAt:Date.now()+30*24*60*60*1000};save();return send(res,200,{ok:true,token,user:userSafe(u),message:'Login successful.'});
 }
 if(url==='/api/me'&&req.method==='GET'){const uid=auth(req),u=db.users.find(x=>x.id===uid);return u?send(res,200,{ok:true,user:userSafe(u)}):send(res,401,{ok:false,message:'Please login.'})}
 if(url==='/api/auth/logout'&&req.method==='POST'){const token=(req.headers.authorization||'').replace(/^Bearer /,'');if(token&&db.sessions[token]){delete db.sessions[token];save();}return send(res,200,{ok:true,message:'Logged out; server session marked inactive.'})}
 if(url==='/api/auth/passkey'&&req.method==='POST'){
  const accountId=auth(req),account=db.users.find(x=>x.id===accountId);
  if(!account)return send(res,401,{ok:false,message:'Please login to the correct registered account first.'});
  const requestedPasskey=String(b.passkey||'').trim();
  let hit=findPass(requestedPasskey);
  if(hit&&hit.u.id!==account.id)return send(res,403,{ok:false,message:'This passkey is permanently linked to a different registered account.'});
  if(!hit||hit.p.status!=='ACTIVE'){
   const v=db.passkeyVault.find(x=>x.passkey===requestedPasskey);
   if(!v)return send(res,403,{ok:false,message:'Passkey not found in the saved backup list.'});
   if(v.ownerUserId&&v.ownerUserId!==account.id)return send(res,403,{ok:false,message:'This passkey belongs to a different registered account.'});
   v.activations=v.activations||[];
   if(v.activations.some(a=>a.userId!==account.id))return send(res,403,{ok:false,message:'This passkey has already been assigned to a different registered account.'});
   if(v.activations.some(a=>a.userId===account.id))return send(res,409,{ok:false,message:'This passkey activation is already recorded for your account. Contact admin if it is missing from your dashboard.'});
   if(v.status!=='AVAILABLE'||v.activations.length>0)return send(res,409,{ok:false,message:'This passkey is not available for a new account.'});
   // A backup passkey can belong to exactly one registered account, regardless of the old dashboard-limit field.
   v.ownerUserId=account.id;v.ownerEmail=account.email;v.maxDashboards=1;
   const p={passkey:v.passkey,uid:v.uid,status:'ACTIVE',balance:0,tier:v.tier||'100',createdAt:new Date().toISOString(),ownerUserId:account.id,ownerEmail:account.email,vaultId:v.id};account.passkeys.push(p);v.activations.push({userId:account.id,email:account.email,activatedAt:new Date().toISOString()});v.status='LIMIT_REACHED';account.status='ACTIVE';save();hit={u:account,p};
  }
  return send(res,200,{ok:true,user:{uid:hit.p.uid,tier:hit.p.tier||'1',balance:hit.p.balance,status:hit.p.status,withdrawalPasskeyUntil:hit.p.withdrawalPasskeyUntil||null,vipUntil:hit.p.vipUntil||null,vipStatus:hit.p.vipStatus||'NONE'}});
 }
 if(url==='/api/deposit'&&req.method==='POST'){
  const uid=auth(req),u=db.users.find(x=>x.id===uid);if(!u)return send(res,401,{ok:false,message:'Login required.'});
  const r={id:id('DEP'),userId:u.id,accountId:u.id,accountEmail:u.email,email:u.email,name:String(b.name||u.name),binanceUid:String(b.binanceUid||''),amount:Number(b.amount||0),image:String(b.image||''),status:'PENDING',createdAt:new Date().toISOString(),expiresAt:Date.now()+30*60*1000};
  if(!r.binanceUid||!r.amount||r.amount<=0)return send(res,400,{ok:false,message:'Binance UID and valid amount are required.'});
  if(u.passkeys.some(p=>p.status==='ACTIVE'))return send(res,409,{ok:false,message:'This account already has an active passkey. Deposit is disabled for this account.'});
  if(db.deposits.some(x=>x.userId===u.id&&['PENDING','APPROVED'].includes(x.status)))return send(res,409,{ok:false,message:'A deposit request already exists for this account. Only one deposit is allowed.'});
  db.deposits.push(r);save();return send(res,201,{ok:true,request:r});
 }
 if(url==='/api/withdrawal'&&req.method==='POST'){
  const uid=auth(req),u=db.users.find(x=>x.id===uid);if(!u)return send(res,401,{ok:false,message:'Login required.'});
  const k=String(b.passkey||'').trim(),hit=findPass(k);if(!hit||hit.u.id!==u.id||hit.p.status!=='ACTIVE')return send(res,403,{ok:false,message:'An active passkey for this account is required.'});
  const r={id:id('WDR'),userId:u.id,email:u.email,passkey:k,uid:hit.p.uid,amount:Number(b.amount||0),details:String(b.details||''),status:'PENDING',createdAt:new Date().toISOString(),expiresAt:Date.now()+30*60*1000};
  if(!Number.isFinite(r.amount)||r.amount<=0)return send(res,400,{ok:false,message:'Enter a valid withdrawal amount.'});
  if(r.amount>Number(hit.p.balance||0))return send(res,409,{ok:false,message:'Insufficient simulated balance.'});
  if(db.withdrawals.some(x=>x.userId===u.id&&x.passkey===k&&x.status==='PENDING'))return send(res,409,{ok:false,message:'A withdrawal request is already pending for this passkey.'});
  db.withdrawals.push(r);save();return send(res,201,{ok:true,request:r});
 }
 if(url==='/api/admin/login'&&req.method==='POST')return b.password===ADMIN_PASSWORD?send(res,200,{ok:true,key:ADMIN_PASSWORD}):send(res,401,{ok:false,message:'Incorrect admin password.'});
 if(url.startsWith('/api/admin/')){
  if(!admin(req))return send(res,401,{ok:false,message:'Admin login required.'});
  let m;
  if(url==='/api/admin/data'&&req.method==='GET'){expireRecords();return send(res,200,{ok:true,users:db.users.map(userSafe),deposits:db.deposits,withdrawals:db.withdrawals,vip:db.vip,passkeyVault:db.passkeyVault.map(v=>({...v,activations:v.activations||[]}))});}
  if(url==='/api/admin/passkey-vault/add-tier-balance'&&req.method==='POST'){
   const tier=String(b.tier||'');const amount=Number(b.amount);
   if(!['100','300','500','1000'].includes(tier))return send(res,400,{ok:false,message:'Select a valid dashboard tier.'});
   if(!Number.isFinite(amount)||amount<=0||amount>1000000000)return send(res,400,{ok:false,message:'Enter a valid positive simulated balance amount.'});
   let updatedPasskeys=0;const affectedUsers=new Set();
   for(const u of db.users){for(const p of (u.passkeys||[])){
    if(p.status==='ACTIVE'&&String(p.tier||'100')===tier){
     const current=Number(p.balance||0);if(!Number.isFinite(current)||current<0)continue;
     p.balance=Number((current+amount).toFixed(2));updatedPasskeys++;affectedUsers.add(u.id);
    }
   }}
   if(updatedPasskeys===0)return send(res,200,{ok:true,updatedUsers:0,updatedPasskeys:0,tier,amount,message:'No active passkeys found for this dashboard tier; no balances changed.'});
   save();return send(res,200,{ok:true,updatedUsers:affectedUsers.size,updatedPasskeys,tier,amount,message:'Simulated balance added to all active passkeys in the selected tier.'});
  }
  if(url==='/api/admin/passkey-vault'&&req.method==='POST'){const passkey=String(b.passkey||'').trim(),uid=String(b.uid||'').trim(),maxDashboards=1;if(passkey.length<6||!uid)return send(res,400,{ok:false,message:'Passkey (6+ characters) and UID are required.'});if(findPass(passkey)||db.passkeyVault.some(v=>v.passkey===passkey))return send(res,409,{ok:false,message:'This passkey already exists.'});const v={id:id('VLT'),passkey,uid,maxDashboards,tier:String(b.tier||'100'),status:'AVAILABLE',activations:[],createdAt:new Date().toISOString()};db.passkeyVault.push(v);save();return send(res,201,{ok:true,vault:v});}
  if((m=url.match(/^\/api\/admin\/passkey-vault\/([^/]+)$/))&&req.method==='DELETE'){const before=db.passkeyVault.length;db.passkeyVault=db.passkeyVault.filter(v=>v.id!==m[1]);if(before===db.passkeyVault.length)return send(res,404,{ok:false,message:'Backup passkey not found.'});save();return send(res,200,{ok:true});}
  if((m=url.match(/^\/api\/admin\/users\/([^/]+)$/))&&req.method==='DELETE'){
   const userId=m[1];const exists=db.users.some(u=>u.id===userId);if(!exists)return send(res,404,{ok:false,message:'User not found.'});
   db.users=db.users.filter(u=>u.id!==userId);db.deposits=db.deposits.filter(x=>x.userId!==userId);db.withdrawals=db.withdrawals.filter(x=>x.userId!==userId);db.vip=db.vip.filter(x=>x.userId!==userId);
   for(const [token,session] of Object.entries(db.sessions))if((session.userId||session)===userId)delete db.sessions[token];save();return send(res,200,{ok:true,message:'User, passkeys, deposits, withdrawals and VIP records deleted.'})
  }
  if((m=url.match(/^\/api\/admin\/users\/([^/]+)\/balance$/))&&req.method==='POST'){
   const u=db.users.find(x=>x.id===m[1]),p=u&&u.passkeys.find(x=>x.passkey===b.passkey);if(!p)return send(res,404,{ok:false,message:'User/passkey not found.'});
   const n=Number(b.balance);if(!Number.isFinite(n)||n<0)return send(res,400,{ok:false,message:'Invalid balance.'});p.balance=n;save();return send(res,200,{ok:true});
  }
  if(url==='/api/admin/passkeys'&&req.method==='POST'){
   const u=db.users.find(x=>x.id===b.userId);if(!u)return send(res,404,{ok:false,message:'User not found.'});
   const k=String(b.passkey||'').trim(),uid=String(b.uid||'').trim();if(k.length<6||!uid)return send(res,400,{ok:false,message:'Passkey and UID are required.'});
   if(findPass(k))return send(res,409,{ok:false,message:'Passkey already exists.'});
   u.passkeys.push({passkey:k,uid,status:'ACTIVE',balance:Number(b.balance||0),tier:String(b.tier||'100'),createdAt:new Date().toISOString()});u.status='ACTIVE';save();return send(res,201,{ok:true});
  }
  if((m=url.match(/^\/api\/admin\/deposits\/([^/]+)\/approve$/))&&req.method==='POST'){
   const r=db.deposits.find(x=>x.id===m[1]);if(!r)return send(res,404,{ok:false,message:'Request not found.'});if(r.status!=='PENDING')return send(res,409,{ok:false,message:'This deposit request is no longer pending.'});if(db.deposits.some(x=>x.userId===r.userId&&x.status==='APPROVED'))return send(res,409,{ok:false,message:'This account already has an approved deposit.'});
   const k=String(b.passkey||'').trim(),uid=String(b.uid||'').trim();if(!k||!uid)return send(res,400,{ok:false,message:'Enter a saved backup passkey and its UID.'});
   const ownerId=r.accountId||r.userId;const u=db.users.find(x=>x.id===ownerId);if(!u||u.id!==r.userId||(r.accountEmail&&u.email!==r.accountEmail))return send(res,404,{ok:false,message:'Original deposit account could not be verified.'});
   if(u.passkeys.some(p=>p.status==='ACTIVE')||db.deposits.some(x=>x.userId===u.id&&x.status==='APPROVED'))return send(res,409,{ok:false,message:'This account already has an active passkey or approved deposit.'});
   const v=db.passkeyVault.find(x=>x.passkey===k&&x.uid===uid);
   if(!v)return send(res,404,{ok:false,message:'Passkey/UID pair is not saved in PASSKEY BACKUP.'});
   v.activations=v.activations||[];
   if(v.ownerUserId&&v.ownerUserId!==u.id)return send(res,409,{ok:false,message:'This backup passkey is already assigned to a different registered account.'});
   if(v.activations.some(a=>a.userId!==u.id)||v.activations.length>0)return send(res,409,{ok:false,message:'This backup passkey has already been used and cannot be assigned to another account.'});
   if(v.status!=='AVAILABLE')return send(res,409,{ok:false,message:'This backup passkey is not available.'});
   const now=new Date().toISOString();u.passkeys.push({passkey:v.passkey,uid:v.uid,status:'ACTIVE',balance:0,tier:v.tier||String(b.tier||'100'),createdAt:now,depositRequestId:r.id,ownerUserId:u.id,ownerEmail:u.email,vaultId:v.id});
   v.ownerUserId=u.id;v.ownerEmail=u.email;v.maxDashboards=1;v.activations.push({userId:u.id,email:u.email,activatedAt:now,source:'deposit-approval'});v.status='LIMIT_REACHED';
   u.status='ACTIVE';r.status='APPROVED';r.approvedAt=now;r.approvedForUserId=u.id;r.approvedForEmail=u.email;r.passkey=v.passkey;r.uid=v.uid;save();return send(res,200,{ok:true,activatedFor:{userId:u.id,email:u.email},message:'Saved backup passkey verified and activated only for the account that submitted this deposit.'});
  }
  if((m=url.match(/^\/api\/admin\/withdrawals\/([^/]+)\/passkey$/))&&req.method==='POST'){
   const r=db.withdrawals.find(x=>x.id===m[1]);if(!r)return send(res,404,{ok:false,message:'Withdrawal request not found.'});
   const k=String(b.passkey||'').trim();if(k.length<6)return send(res,400,{ok:false,message:'Enter a valid passkey (at least 6 characters).'});
   const hit=findPass(k);if(!hit||hit.u.id!==r.userId||hit.p.status!=='ACTIVE')return send(res,409,{ok:false,message:'This passkey is not active on the same user account.'});
   r.passkey=hit.p.passkey;r.uid=hit.p.uid;r.details=String(hit.p.tier||r.details||r.tier||'-');
   for(const v of db.vip)if(v.withdrawalId===r.id){v.passkey=r.passkey;v.uid=r.uid;}
   save();return send(res,200,{ok:true,message:'Withdrawal passkey updated.'});
  }
  if((m=url.match(/^\/api\/admin\/withdrawals\/([^/]+)\/approve$/))&&req.method==='POST'){
   const r=db.withdrawals.find(x=>x.id===m[1]);if(!r)return send(res,404,{ok:false,message:'Request not found.'});
   if(r.status!=='PENDING')return send(res,409,{ok:false,message:'This withdrawal is no longer pending.'});
   const hit=findPassForUser(r.userId,r.passkey);if(!hit||hit.p.status!=='ACTIVE')return send(res,404,{ok:false,message:'Linked active passkey not found for this account.'});
   const amount=Number(r.amount||0),balance=Number(hit.p.balance||0);if(!Number.isFinite(amount)||amount<=0)return send(res,400,{ok:false,message:'Invalid withdrawal amount.'});
   if(amount>balance)return send(res,409,{ok:false,message:'Insufficient simulated balance. Withdrawal was not approved.'});
   hit.p.balance=Number((balance-amount).toFixed(2));hit.p.withdrawalPasskeyUntil=Date.now()+30*60*1000;r.status='APPROVED';r.approvedAt=new Date().toISOString();r.balanceAfter=hit.p.balance;
   const v={id:id('VIP'),userId:r.userId,email:r.email,passkey:r.passkey,uid:r.uid,withdrawalId:r.id,amount,status:'PENDING',createdAt:new Date().toISOString(),expiresAt:Date.now()+12*60*60*1000};db.vip.push(v);save();return send(res,200,{ok:true,balance:hit.p.balance,vip:v});
  }
  if((m=url.match(/^\/api\/admin\/vip\/([^/]+)\/(active|pending)$/))&&req.method==='POST'){
   const v=db.vip.find(x=>x.id===m[1]);if(!v)return send(res,404,{ok:false,message:'VIP request not found.'});
   v.status=m[2]==='active'?'ACTIVE':'PENDING';v.updatedAt=new Date().toISOString();
   const hit=findPassForUser(v.userId,v.passkey);if(hit){hit.p.vipUntil=v.status==='ACTIVE'?Date.now()+12*60*60*1000:null;hit.p.vipStatus=v.status;}save();return send(res,200,{ok:true});
  }
  return send(res,404,{ok:false,message:'Admin endpoint not found.'});
 }
 return send(res,404,{ok:false,message:'API endpoint not found.'});
}
const types={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.png':'image/png','.ico':'image/x-icon','.json':'application/json'};
http.createServer(async(req,res)=>{
 const url=decodeURIComponent((req.url||'/').split('?')[0]);
 if(url.startsWith('/api/'))return api(req,res,url);
 if(url==='/admin'||url==='/admin/')return serve(path.join(__dirname,'admin.html'),res);
 let rel=url==='/'?'/index.html':url, file=path.resolve(__dirname,'.'+rel);
 if(!file.startsWith(path.resolve(__dirname)))return send(res,403,{ok:false});
 serve(file,res);
}).listen(PORT,HOST,()=>{console.log('\\nZ Star Trader running: http://localhost:'+PORT);console.log('Admin panel: http://localhost:'+PORT+'/admin');console.log('Admin password: '+ADMIN_PASSWORD);console.log('LAN access: use this PC IP with port '+PORT+'\\n');});
function serve(file,res){fs.readFile(file,(e,d)=>{if(e){res.writeHead(404);return res.end('Not found')};res.writeHead(200,{'Content-Type':types[path.extname(file)]||'application/octet-stream'});res.end(d)})}
