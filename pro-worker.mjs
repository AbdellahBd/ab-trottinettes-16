const enc=new TextEncoder();
const adminSecret=env=>(typeof env.AB_ADMIN_PASSWORD==="string"&&env.AB_ADMIN_PASSWORD.length>=6)?env.AB_ADMIN_PASSWORD:(typeof env.AB_SYNC_KEY==="string"&&env.AB_SYNC_KEY.length>=16?env.AB_SYNC_KEY:"");
async function hmacHex(secret,msg){
 const key=await crypto.subtle.importKey("raw",enc.encode(secret),{name:"HMAC",hash:"SHA-256"},false,["sign"]);
 const sig=await crypto.subtle.sign("HMAC",key,enc.encode(msg));
 return [...new Uint8Array(sig)].map(b=>b.toString(16).padStart(2,"0")).join("");
}
async function sameSecret(a,b){
 if(typeof a!=="string"||typeof b!=="string"||!a||!b)return false;
 const ha=new Uint8Array(await crypto.subtle.digest("SHA-256",enc.encode(a)));
 const hb=new Uint8Array(await crypto.subtle.digest("SHA-256",enc.encode(b)));
 let diff=0;for(let i=0;i<ha.length;i++)diff|=ha[i]^hb[i];
 return diff===0&&a.length===b.length;
}
function getCookie(r,name){
 const raw=r.headers.get("cookie")||"";
 for(const part of raw.split(";")){const [k,...rest]=part.trim().split("=");if(k===name)return rest.join("=")}
 return "";
}
async function hasAdminCookie(r,env){
 const secret=adminSecret(env);if(!secret)return false;
 const token=getCookie(r,"ab_admin_session");
 const dot=token.indexOf(".");if(dot<=0)return false;
 const exp=Number(token.slice(0,dot)),sig=token.slice(dot+1);
 if(!Number.isFinite(exp)||exp<Date.now()||sig.length!==64)return false;
 const expected=await hmacHex(secret,"ab-admin:"+exp);
 return sameSecret(sig,expected);
}
async function handleAuth(r,env){
 const url=new URL(r.url);
 const secure=url.protocol==="https:"?"; Secure":"";
 if(r.method==="GET")return Response.json({authenticated:await hasAdminCookie(r,env)},{headers:{"Cache-Control":"no-store"}});
 if(r.method!=="POST")return Response.json({error:"Méthode invalide"},{status:405});
 if(r.headers.get("origin")!==url.origin)return Response.json({error:"Origine invalide."},{status:403});
 const body=await r.json().catch(()=>({}));
 if(body.action==="logout")return Response.json({ok:true},{headers:{"Set-Cookie":"ab_admin_session=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0"+secure,"Cache-Control":"no-store"}});
 const secret=adminSecret(env);
 if(!secret)return Response.json({error:"Mot de passe gérant non configuré sur Cloudflare."},{status:503});
 if(!await sameSecret(String(body.password||""),secret))return Response.json({error:"Mot de passe incorrect."},{status:403});
 const exp=Date.now()+2592000*1000;
 const sig=await hmacHex(secret,"ab-admin:"+exp);
 return Response.json({ok:true},{headers:{"Set-Cookie":"ab_admin_session="+exp+"."+sig+"; HttpOnly; SameSite=Strict; Path=/; Max-Age=2592000"+secure,"Cache-Control":"no-store"}});
}
async function handleCloudPro(r,env){
 const cJson=(body,status=200)=>Response.json(body,{status,headers:{"Cache-Control":"no-store"}});
 const authId=r.headers.get("oai-authenticated-user-id");
 if(authId!=="local-owner"&&authId!=="sync-owner")return cJson({error:"Accès réservé."},403);
 const db=env.DB;
 const all=async t=>(await db.prepare("SELECT * FROM "+t+" ORDER BY rowid DESC").all()).results;
 const cId=()=>crypto.randomUUID();
 const cDay=()=>new Date().toISOString();
 const cAmt=x=>Number.isSafeInteger(x)&&x>=0;
 const cTxt=x=>typeof x==="string"&&x.trim().length>0&&x.length<=500;
 if(r.method==="GET"){
  try{
   const [sales,invoices,purchases,contacts,expenses,service,movements]=await Promise.all([
    all("pro_sales"),all("pro_invoices"),all("pro_purchases"),all("pro_contacts"),all("pro_expenses"),all("pro_service"),all("pro_movements")
   ]);
   return cJson({sales,invoices,purchases,contacts,expenses,service,movements,cloud:true,online:true,url:new URL(r.url).origin,remote:[],remoteStock:[],pending:0,syncError:""});
  }catch{return cJson({error:"Tables de gestion absentes. Appliquez la migration 0003_pro.sql sur D1."},503)}
 }
 if(r.method!=="POST"||r.headers.get("origin")!==new URL(r.url).origin)return cJson({error:"Requête interdite."},403);
 try{
  const b=await r.json();
  if(b.action==="invoice"){
   const existing=await db.prepare("SELECT * FROM pro_invoices WHERE source=? AND sourceId=?").bind(b.source,b.sourceId).first();
   if(existing)return cJson(existing);
   let record;
   if(b.source==="sale")record=await db.prepare("SELECT * FROM pro_sales WHERE id=?").bind(b.sourceId).first();
   else if(b.source==="order")record=await db.prepare("SELECT * FROM orders WHERE id=?").bind(b.sourceId).first();
   if(!record||(b.source!=="sale"&&record.status!=="Terminée"))throw Error("Seules les ventes et les commandes terminées peuvent être facturées.");
   const snapshot={customer:record.customer,phone:record.phone,address:record.address||"",items:JSON.parse(record.items),total:record.total};
   await db.prepare("INSERT OR IGNORE INTO pro_invoices(source,sourceId,created,snapshot) VALUES(?,?,?,?)").bind(b.source,b.sourceId,cDay(),JSON.stringify(snapshot)).run();
   return cJson(await db.prepare("SELECT * FROM pro_invoices WHERE source=? AND sourceId=?").bind(b.source,b.sourceId).first());
  }
  if(b.action==="purchase"){
   if(!cTxt(b.id)||!cTxt(b.supplier)||!Array.isArray(b.items)||!b.items.length||b.items.length>100)throw Error("Réception incomplète.");
   const prior=await db.prepare("SELECT * FROM pro_purchases WHERE id=?").bind(b.id).first();
   if(prior)return cJson(prior);
   const supplier=await db.prepare("SELECT * FROM pro_contacts WHERE id=? AND kind='Fournisseur'").bind(b.supplier).first();
   if(!supplier)throw Error("Fournisseur introuvable.");
   let total=0;const items=[],seen=new Set(),writes=[];
   for(const l of b.items){
    if(seen.has(l.id)||!cAmt(l.qty)||l.qty<1||l.qty>999999||!cAmt(l.cost)||l.cost>99999999)throw Error("Ligne d’achat invalide.");
    seen.add(l.id);
    const p=await db.prepare("SELECT * FROM products WHERE id=?").bind(l.id).first();
    if(!p||p.stock+l.qty>999999)throw Error("Quantité ou article invalide.");
    const m=JSON.parse(p.meta||"{}");const oldCost=Number(m.cost);
    const weighted=Number.isFinite(oldCost)&&m.cost!==""?Math.round((oldCost*p.stock+l.cost*l.qty)/(p.stock+l.qty)):l.cost;
    m.cost=String(weighted);m.supplier=supplier.name.slice(0,200);
    writes.push(db.prepare("UPDATE products SET stock=stock+?,meta=? WHERE id=?").bind(l.qty,JSON.stringify(m),p.id));
    writes.push(db.prepare("INSERT INTO pro_movements VALUES(?,?,?,?,?)").bind(cId(),p.id,l.qty,"Achat "+(b.reference||b.id.slice(0,8)),cDay()));
    total+=l.qty*l.cost;items.push({id:p.id,name:p.name,qty:l.qty,cost:l.cost});
   }
   const purchase={id:b.id,supplier:supplier.name,reference:String(b.reference||"").slice(0,100),items:JSON.stringify(items),total,created:cDay()};
   writes.push(db.prepare("INSERT INTO pro_purchases VALUES(?,?,?,?,?,?)").bind(...Object.values(purchase)));
   await db.batch(writes);
   return cJson(purchase);
  }
  if(b.action==="sale"){
   if(!cTxt(b.customer)||!Array.isArray(b.items)||!b.items.length||!cTxt(b.id))throw Error("Vente incomplète.");
   const existing=await db.prepare("SELECT * FROM pro_sales WHERE id=?").bind(b.id).first();
   if(existing)return cJson(existing);
   let total=0,cost=0;const lines=[],seen=new Set(),writes=[];
   for(const l of b.items){
    if(seen.has(l.id)||!cAmt(l.qty)||!l.qty)throw Error("Quantité invalide.");
    seen.add(l.id);
    const p=await db.prepare("SELECT * FROM products WHERE id=?").bind(l.id).first();
    if(!p||p.stock<l.qty)throw Error(p?"Stock insuffisant.":"Article introuvable.");
    const unitCost=Number(JSON.parse(p.meta||"{}").cost||0);
    total+=p.price*l.qty;cost+=unitCost*l.qty;
    writes.push(db.prepare("UPDATE products SET stock=CASE WHEN stock>=? THEN stock-? ELSE -1 END WHERE id=?").bind(l.qty,l.qty,p.id));
    writes.push(db.prepare("INSERT INTO pro_movements VALUES(?,?,?,?,?)").bind(cId(),p.id,-l.qty,"Vente magasin "+b.id.slice(0,8),cDay()));
    lines.push({id:p.id,name:p.name,price:p.price,qty:l.qty,serial:String(l.serial||"").slice(0,150)});
   }
   const sale={id:b.id,customer:b.customer,phone:String(b.phone||"").slice(0,100),items:JSON.stringify(lines),total,cost,created:cDay()};
   writes.push(db.prepare("INSERT INTO pro_sales VALUES(?,?,?,?,?,?,?)").bind(...Object.values(sale)));
   await db.batch(writes);
   return cJson(sale);
  }
  if(b.action==="movement"){
   if(!Number.isSafeInteger(b.qty)||!b.qty||!cTxt(b.reason)||!cTxt(b.product))throw Error("Mouvement incomplet.");
   const p=await db.prepare("SELECT stock FROM products WHERE id=?").bind(b.product).first();
   if(!p||p.stock+b.qty<0)throw Error("Stock insuffisant ou article inconnu.");
   await db.batch([
    db.prepare("UPDATE products SET stock=CASE WHEN stock+?>=0 THEN stock+? ELSE -1 END WHERE id=?").bind(b.qty,b.qty,b.product),
    db.prepare("INSERT INTO pro_movements VALUES(?,?,?,?,?)").bind(cId(),b.product,b.qty,b.reason,cDay())
   ]);
   return cJson({ok:true});
  }
  if(b.action==="contact"){
   if(!["Client","Fournisseur"].includes(b.kind)||!cTxt(b.name))throw Error("Contact incomplet.");
   await db.prepare("INSERT INTO pro_contacts VALUES(?,?,?,?,?)").bind(cId(),b.kind,b.name,String(b.phone||"").slice(0,100),String(b.address||"").slice(0,500)).run();
   return cJson({ok:true});
  }
  if(b.action==="expense"){
   if(!cTxt(b.label)||!cAmt(b.amount)||!b.amount)throw Error("Dépense invalide.");
   await db.prepare("INSERT INTO pro_expenses VALUES(?,?,?,?)").bind(cId(),b.label,b.amount,cDay()).run();
   return cJson({ok:true});
  }
  if(b.action==="service"){
   if(!cTxt(b.customer)||!cTxt(b.article)||!cTxt(b.description))throw Error("Dossier incomplet.");
   await db.prepare("INSERT INTO pro_service VALUES(?,?,?,?,?,?,?,?)").bind(cId(),b.customer,String(b.phone||""),b.article,String(b.serial||""),b.description,"Reçu",cDay()).run();
   return cJson({ok:true});
  }
  if(b.action==="serviceStatus"){
   if(!["Reçu","Diagnostic","Réparation","Prêt","Restitué"].includes(b.status))throw Error("Statut invalide.");
   await db.prepare("UPDATE pro_service SET status=? WHERE id=?").bind(b.status,b.id).run();
   return cJson({ok:true});
  }
  if(b.action==="backup"){
   const [products,orders,sales,invoices,purchases,contacts,expenses,service,movements]=await Promise.all([
    all("products"),all("orders"),all("pro_sales"),all("pro_invoices"),all("pro_purchases"),all("pro_contacts"),all("pro_expenses"),all("pro_service"),all("pro_movements")
   ]);
   return cJson({exportedAt:cDay(),products,orders,sales,invoices,purchases,contacts,expenses,service,movements});
  }
  throw Error("Action inconnue.");
 }catch(e){return cJson({error:e.message||"Opération impossible."},400)}
}
