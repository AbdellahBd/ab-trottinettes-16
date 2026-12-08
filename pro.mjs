import path from "node:path";
import crypto from "node:crypto";
import fs from "node:fs";
import {DatabaseSync, backup} from "node:sqlite";
const json=(body,status=200)=>Response.json(body,{status,headers:{"Cache-Control":"no-store"}});
const day=()=>new Date().toISOString();
const id=()=>crypto.randomUUID();
const amount=(x)=>Number.isSafeInteger(x)&&x>=0;
const text=(x)=>typeof x==="string"&&x.trim().length>0&&x.length<=500;
export function createPro(db){
 db.exec(`CREATE TABLE IF NOT EXISTS pro_sales(id TEXT PRIMARY KEY,customer TEXT,phone TEXT,items TEXT,total INTEGER,cost INTEGER,created TEXT);
 CREATE TABLE IF NOT EXISTS pro_contacts(id TEXT PRIMARY KEY,kind TEXT,name TEXT,phone TEXT,address TEXT);
 CREATE TABLE IF NOT EXISTS pro_invoices(seq INTEGER PRIMARY KEY AUTOINCREMENT,source TEXT NOT NULL,sourceId TEXT NOT NULL,created TEXT NOT NULL,snapshot TEXT NOT NULL,UNIQUE(source,sourceId));
 CREATE TABLE IF NOT EXISTS pro_purchases(id TEXT PRIMARY KEY,supplier TEXT NOT NULL,reference TEXT NOT NULL,items TEXT NOT NULL,total INTEGER NOT NULL,created TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS pro_expenses(id TEXT PRIMARY KEY,label TEXT,amount INTEGER,created TEXT);
 CREATE TABLE IF NOT EXISTS pro_service(id TEXT PRIMARY KEY,customer TEXT,phone TEXT,article TEXT,serial TEXT,description TEXT,status TEXT,created TEXT);
 CREATE TABLE IF NOT EXISTS pro_outbox(id TEXT PRIMARY KEY, payload TEXT NOT NULL, sent INTEGER DEFAULT 0);
 CREATE TABLE IF NOT EXISTS pro_remote(id TEXT PRIMARY KEY,data TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS pro_settings(key TEXT PRIMARY KEY,value TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS pro_movements(id TEXT PRIMARY KEY,product TEXT,qty INTEGER,reason TEXT,created TEXT);`);
 const all=(table)=>db.prepare("SELECT * FROM "+table+" ORDER BY rowid DESC").all();
 const transaction=fn=>{db.exec("BEGIN IMMEDIATE");try{const result=fn();db.exec("COMMIT");return result}catch(e){db.exec("ROLLBACK");throw e}};
 const move=(product,qty,reason)=>{const result=db.prepare("UPDATE products SET stock=stock+? WHERE id=? AND stock+?>=0").run(qty,product,qty);if(!result.changes)throw Error("Stock insuffisant ou article inconnu.");db.prepare("INSERT INTO pro_movements VALUES(?,?,?,?,?)").run(id(),product,qty,reason,day())};
 const setting=k=>db.prepare("SELECT value FROM pro_settings WHERE key=?").get(k)?.value||"";
 const config=()=>({url:setting("url"),key:setting("key")});
 let syncing=null,lastError="";
 async function sync(){if(syncing)return syncing;const c=config();if(!c.url||!c.key)return;syncing=(async()=>{
 try{const endpoint=new URL("/api/sync",c.url);const headers={"Authorization":"Bearer "+c.key,"Content-Type":"application/json"};
 for(const item of db.prepare("SELECT * FROM pro_outbox WHERE sent=0 ORDER BY rowid").all()){const r=await fetch(endpoint,{method:"POST",headers,body:item.payload,redirect:"error",signal:AbortSignal.timeout(12000)});if(!r.ok)throw Error("Transfert refusé : "+r.status);db.prepare("UPDATE pro_outbox SET sent=1 WHERE id=?").run(item.id)}
 const r=await fetch(endpoint,{headers,redirect:"error",signal:AbortSignal.timeout(12000)});if(!r.ok)throw Error("Synchronisation : "+r.status);const d=await r.json();transaction(()=>{for(const o of d.orders)db.prepare("INSERT INTO pro_remote VALUES(?,?) ON CONFLICT(id) DO UPDATE SET data=excluded.data").run(o.id,JSON.stringify(o));db.prepare("INSERT INTO pro_settings VALUES('remoteStock',?) ON CONFLICT(key) DO UPDATE SET value=excluded.value").run(JSON.stringify(d.stock));});lastError="";
 }catch(e){lastError=e.message}})();try{return await syncing}finally{syncing=null}}
 const interval=setInterval(sync,20000);interval.unref();void sync();
 return async r=>{
  if(r.headers.get("oai-authenticated-user-id")!=="local-owner")return json({error:"Accès réservé."},403);
  if(r.method==="GET")return json({sales:all("pro_sales"),invoices:all("pro_invoices"),purchases:all("pro_purchases"),contacts:all("pro_contacts"),expenses:all("pro_expenses"),service:all("pro_service"),movements:all("pro_movements"),online:!!setting("url"),url:setting("url"),remote:all("pro_remote").map(x=>JSON.parse(x.data)),remoteStock:JSON.parse(setting("remoteStock")||"[]"),pending:db.prepare("SELECT count(*) n FROM pro_outbox WHERE sent=0").get().n,syncError:lastError});
  if(r.method!=="POST"||r.headers.get("origin")!==new URL(r.url).origin)return json({error:"Requête interdite."},403);
  try{const b=await r.json();
   if(b.action==="configure"){const u=new URL(b.url);if(u.protocol!=="https:"||u.username||u.password||!text(b.key)||b.key.length<32)throw Error("Adresse HTTPS et clé requises.");if(setting("url")&&setting("url")!==u.origin&&db.prepare("SELECT count(*) n FROM pro_outbox").get().n)throw Error("La boutique est déjà liée à un historique de transferts.");transaction(()=>{for(const [k,v] of [["url",u.origin],["key",b.key]])db.prepare("INSERT INTO pro_settings VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value").run(k,v)});await sync();return json({ok:true})}
   if(b.action==="sync"){await sync();if(lastError)throw Error(lastError);return json({ok:true})}
   if(b.action==="allocate"){if(!setting("url"))throw Error("Configurez la boutique en ligne.");if(!amount(b.qty))throw Error("Quantité invalide.");transaction(()=>{const p=db.prepare("SELECT * FROM products WHERE id=?").get(b.product);if(!p)throw Error("Article inconnu.");const transfer=id();if(b.qty)move(p.id,-b.qty,"Réservation boutique en ligne "+transfer.slice(0,8));db.prepare("INSERT INTO pro_outbox(id,payload) VALUES(?,?)").run(transfer,JSON.stringify({action:"transfer",id:transfer,product:p,qty:b.qty}))});await sync();return json({ok:true})}
   if(b.action==="remoteStatus"){
    if(!["Confirmée","Terminée","Annulée"].includes(b.status))throw Error("Statut invalide.");
    await sync();const c=config();if(!c.url||!c.key)throw Error("Boutique non connectée.");
    const reply=await fetch(new URL("/api/sync",c.url),{method:"POST",headers:{"Authorization":"Bearer "+c.key,"Content-Type":"application/json"},body:JSON.stringify({action:"status",id:b.id,status:b.status}),redirect:"error",signal:AbortSignal.timeout(12000)});
    if(!reply.ok)throw Error("Modification en ligne refusée.");
    const existing=db.prepare("SELECT data FROM pro_remote WHERE id=?").get(b.id);
    if(existing){const order=JSON.parse(existing.data);order.status=b.status;db.prepare("UPDATE pro_remote SET data=? WHERE id=?").run(JSON.stringify(order),b.id)}
    await sync();return json({ok:true})
   }
   if(b.action==="invoice"){
     return json(transaction(()=>{
       const params=[b.source,b.sourceId];
       const lookup=db.prepare("SELECT * FROM pro_invoices WHERE source=? AND sourceId=?");
       const existing=lookup.get(...params);
       if(existing)return existing;
       let record;
       if(b.source==="sale")record=db.prepare("SELECT * FROM pro_sales WHERE id=?").get(b.sourceId);
       else if(b.source==="order")record=db.prepare("SELECT * FROM orders WHERE id=?").get(b.sourceId);
       else if(b.source==="web"){
         const cached=db.prepare("SELECT data FROM pro_remote WHERE id=?").get(b.sourceId);
         if(cached)record=JSON.parse(cached.data);
       }
       if(!record || (b.source!=="sale" && record.status!=="Terminée"))throw Error("Seules les ventes et les commandes terminées peuvent être facturées.");
       const snapshot={customer:record.customer,phone:record.phone,address:record.address||"",items:JSON.parse(record.items),total:record.total};
       db.prepare("INSERT INTO pro_invoices(source,sourceId,created,snapshot) VALUES(?,?,?,?)").run(...params,day(),JSON.stringify(snapshot));
       return lookup.get(...params);
     }));
   }
   if(b.action==="purchase"){
    if(!text(b.id)||!text(b.supplier)||!Array.isArray(b.items)||!b.items.length||b.items.length>100)throw Error("Réception incomplète.");
    const prior=db.prepare("SELECT * FROM pro_purchases WHERE id=?").get(b.id);if(prior)return json(prior);
    return json(transaction(()=>{
      const supplier=db.prepare("SELECT * FROM pro_contacts WHERE id=? AND kind='Fournisseur'").get(b.supplier);if(!supplier)throw Error("Fournisseur introuvable.");
      let total=0;const items=[],seen=new Set();
      for(const l of b.items){if(seen.has(l.id)||!amount(l.qty)||l.qty<1||l.qty>999999||!amount(l.cost)||l.cost>99999999)throw Error("Ligne d’achat invalide.");seen.add(l.id);
        const p=db.prepare("SELECT * FROM products WHERE id=?").get(l.id);if(!p||p.stock+l.qty>999999)throw Error("Quantité ou article invalide.");
        const meta=JSON.parse(p.meta||"{}");const oldCost=Number(meta.cost);const weighted=Number.isFinite(oldCost)&&meta.cost!==""?Math.round((oldCost*p.stock+l.cost*l.qty)/(p.stock+l.qty)):l.cost;
        meta.cost=String(weighted);meta.supplier=supplier.name.slice(0,200);
        move(p.id,l.qty,"Achat "+(b.reference||b.id.slice(0,8)));db.prepare("UPDATE products SET meta=? WHERE id=?").run(JSON.stringify(meta),p.id);
        total+=l.qty*l.cost;items.push({id:p.id,name:p.name,qty:l.qty,cost:l.cost});
      }
      const purchase={id:b.id,supplier:supplier.name,reference:String(b.reference||"").slice(0,100),items:JSON.stringify(items),total,created:day()};
      db.prepare("INSERT INTO pro_purchases VALUES(?,?,?,?,?,?)").run(...Object.values(purchase));return purchase;
    }));
   }
   if(b.action==="sale"){if(!text(b.customer)||!Array.isArray(b.items)||!b.items.length||!text(b.id))throw Error("Vente incomplète.");
    const existing=db.prepare("SELECT * FROM pro_sales WHERE id=?").get(b.id);if(existing)return json(existing);
    return json(transaction(()=>{let total=0,cost=0;const lines=[];const seen=new Set();
     for(const l of b.items){if(seen.has(l.id)||!amount(l.qty)||!l.qty)throw Error("Quantité invalide.");seen.add(l.id);const p=db.prepare("SELECT * FROM products WHERE id=?").get(l.id);if(!p)throw Error("Article introuvable.");const unitCost=Number(JSON.parse(p.meta||"{}").cost||0);total+=p.price*l.qty;cost+=unitCost*l.qty;move(p.id,-l.qty,"Vente magasin "+b.id.slice(0,8));lines.push({id:p.id,name:p.name,price:p.price,qty:l.qty,serial:String(l.serial||"").slice(0,150)})}
     const sale={id:b.id,customer:b.customer,phone:String(b.phone||"").slice(0,100),items:JSON.stringify(lines),total,cost,created:day()};
     db.prepare("INSERT INTO pro_sales VALUES(?,?,?,?,?,?,?)").run(...Object.values(sale));return sale}));
   }
   if(b.action==="movement"){if(!Number.isSafeInteger(b.qty)||!b.qty||!text(b.reason))throw Error("Mouvement incomplet.");transaction(()=>move(b.product,b.qty,b.reason));}
   else if(b.action==="contact"){if(!["Client","Fournisseur"].includes(b.kind)||!text(b.name))throw Error("Contact incomplet.");db.prepare("INSERT INTO pro_contacts VALUES(?,?,?,?,?)").run(id(),b.kind,b.name,String(b.phone||"").slice(0,100),String(b.address||"").slice(0,500))}
   else if(b.action==="expense"){if(!text(b.label)||!amount(b.amount)||!b.amount)throw Error("Dépense invalide.");db.prepare("INSERT INTO pro_expenses VALUES(?,?,?,?)").run(id(),b.label,b.amount,day())}
   else if(b.action==="service"){if(!text(b.customer)||!text(b.article)||!text(b.description))throw Error("Dossier incomplet.");db.prepare("INSERT INTO pro_service VALUES(?,?,?,?,?,?,?,?)").run(id(),b.customer,String(b.phone||""),b.article,String(b.serial||""),b.description,"Reçu",day())}
   else if(b.action==="serviceStatus"){if(!["Reçu","Diagnostic","Réparation","Prêt","Restitué"].includes(b.status))throw Error("Statut invalide.");db.prepare("UPDATE pro_service SET status=? WHERE id=?").run(b.status,b.id)}
   else if(b.action==="backup"){const name=path.join(process.env.AB_DATA ? path.join(process.env.AB_DATA,"Sauvegardes") : ".", "AB-sauvegarde-"+Date.now()+".sqlite");await backup(db,name,{rate:100});return json({file:name})}
   else throw Error("Action inconnue.");
   return json({ok:true});
  }catch(e){return json({error:e.message},400)}
 };
}
