import {env} from "cloudflare:workers";
import {seed, type Product} from "../../../lib/catalog";
export const dynamic="force-dynamic";
const reply=(body:unknown,status=200)=>Response.json(body,{status,headers:{"Cache-Control":"no-store"}});
function admin(r:Request){return r.headers.get("oai-authenticated-user-id")==="local-owner" || r.headers.get("oai-authenticated-user-id")==="sync-owner"}
async function catalog(){const db=env.DB!;if(env.DEMO===true && !env.NO_SEED)await db.batch(seed.map(p=>db.prepare("INSERT OR IGNORE INTO products(id,name,category,detail,photo,price,stock) VALUES(?,?,?,?,?,?,?)").bind(p.id,p.name,p.category,p.detail,p.photo,p.price,p.stock)));return (await db.prepare("SELECT * FROM products ORDER BY rowid").all<Product>()).results}
export async function GET(r:Request){try{const products=await catalog();const isAdmin=admin(r);return reply({products:products.filter(p=>isAdmin||JSON.parse((p as Product & {meta?:string}).meta||"{}").published!==false).map(p=>{ if(isAdmin)return p; const {meta,...pub}=p as Product & {meta?:string}; const m=JSON.parse(meta||"{}"); delete m.cost; delete m.supplier; return {...pub,meta:JSON.stringify(m)} }),isAdmin,orders:isAdmin?(await env.DB!.prepare("SELECT * FROM orders ORDER BY created DESC").all()).results:[]})}catch{return reply({error:"Catalogue momentanément indisponible."},503)}}
const str=(v:unknown,max=160)=>typeof v==="string" && v.trim().length>0 && v.length<=max;
const validPhoto=(v:unknown)=>typeof v==="string" && v.length<=550000 && /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(v);
function validMeta(m:any){if(m==null)return true;if(typeof m!=="object"||Array.isArray(m))return false;const keys=["brand","model","sku","barcode","color","condition","motor","range","battery","speed","charge","weight","load","wheels","brakes","warranty","compatibility","supplier","cost","threshold","oldPrice","photos","published"];return Object.keys(m).every(k=>keys.includes(k))&&Object.entries(m).every(([k,v])=>k==="photos"?Array.isArray(v)&&v.length<=4&&v.every(validPhoto):k==="published"?typeof v==="boolean":typeof v==="string"&&v.length<=200);}
const int=(v:unknown,max:number)=>Number.isSafeInteger(v)&&Number(v)>=0&&Number(v)<=max;
export async function POST(r:Request){
if(r.headers.get("origin")!==new URL(r.url).origin)return reply({error:"Origine invalide."},403);
const db=env.DB!;try{const b=await r.json();
if(b.action==="order"){
if(!str(b.customer,100)||!/^0[567]\d{8}$/.test(b.phone)||!["Retrait","Livraison"].includes(b.mode)||(b.mode==="Livraison"&&!str(b.address,300))||!Array.isArray(b.lines)||!b.lines.length||b.lines.length>60||!str(b.id,50))return reply({error:"Vérifie les coordonnées et le panier."},400);
const prior=await db.prepare("SELECT id,customer,phone,mode,address,items FROM orders WHERE id=?").bind(b.id).first<any>();if(prior){const lines=JSON.parse(prior.items).map((l:any)=>({id:l.id,qty:l.qty,price:l.price}));const same=prior.phone===b.phone&&prior.customer===b.customer.trim()&&prior.mode===b.mode&&prior.address===(b.mode==="Livraison"?b.address.trim():"")&&JSON.stringify(lines)===JSON.stringify(b.lines.map((l:any)=>({id:l.id,qty:l.qty,price:l.price})));return same?reply({id:b.id}):reply({error:"Référence de commande déjà utilisée."},409)}
const products=await catalog();const unique=new Set();const items=[];for(const l of b.lines){const p=products.find(p=>p.id===l.id && JSON.parse((p as Product & {meta?:string}).meta||"{}").published!==false);if(!p||unique.has(l.id)||!int(l.qty,999)||l.qty<1||p.price!==l.price)return reply({error:"Le panier a changé. Vérifie les quantités et les prix."},409);unique.add(l.id);items.push({id:p.id,name:p.name,price:p.price,qty:l.qty})}
const total=items.reduce((s,l)=>s+l.price*l.qty,0);
await db.batch([db.prepare("INSERT INTO orders(id,customer,phone,address,mode,items,total,status,created) VALUES(?,?,?,?,?,?,?,'Nouvelle',?)").bind(b.id,b.customer.trim(),b.phone,b.mode==="Livraison"?b.address.trim():"",b.mode,JSON.stringify(items),total,new Date().toISOString()),...items.map(l=>db.prepare("UPDATE products SET stock=CASE WHEN price=? AND COALESCE(json_extract(meta,'$.published'),1)<>0 THEN stock-? ELSE -1 END WHERE id=?").bind(l.price,l.qty,l.id))]);return reply({id:b.id})}
if(!admin(r))return reply({error:"Accès réservé au gérant."},403);
if(b.action==="product"){
if(!str(b.name,100)||!str(b.detail,3000)||!["Trottinettes","Accessoires"].includes(b.category)||!int(b.price,99999999)||!int(b.stock,999999)||!(["city","pro","helmet","lock"].includes(b.photo)||validPhoto(b.photo))||!validMeta(b.meta))return reply({error:"Fiche produit invalide."},400);
const productId=b.id||crypto.randomUUID();
if(b.id){
 const original=await db.prepare("SELECT stock FROM products WHERE id=?").bind(b.id).first<any>();if(!original||original.stock!==b.original)return reply({error:"Le stock a changé. Actualise la fiche."},409);
 const delta=b.stock-b.original;
 const update=db.prepare("UPDATE products SET name=?,category=?,detail=?,photo=?,price=?,stock=?,meta=? WHERE id=? AND stock=?").bind(b.name,b.category,b.detail,b.photo,b.price,b.stock,JSON.stringify(b.meta||{}),b.id,b.original);
 const writes=[update];if(env.LOCAL_ADMIN&&delta)writes.push(db.prepare("INSERT INTO pro_movements(id,product,qty,reason,created) SELECT ?,?,?,?,? WHERE changes()=1").bind(crypto.randomUUID(),productId,delta,"Ajustement fiche produit",new Date().toISOString()));
 const result=await db.batch(writes);if(!result[0].meta.changes)return reply({error:"Le stock a changé. Actualise la fiche."},409)
}else{
 const writes=[db.prepare("INSERT INTO products(id,name,category,detail,photo,price,stock,meta) VALUES(?,?,?,?,?,?,?,?)").bind(productId,b.name,b.category,b.detail,b.photo,b.price,b.stock,JSON.stringify(b.meta||{}))];
 if(env.LOCAL_ADMIN&&b.stock)writes.push(db.prepare("INSERT INTO pro_movements VALUES(?,?,?,?,?)").bind(crypto.randomUUID(),productId,b.stock,"Stock initial",new Date().toISOString()));await db.batch(writes);
}
return reply({ok:true})}
if(b.action==="status"){const o=await db.prepare("SELECT status,items FROM orders WHERE id=?").bind(b.id).first<{status:string,items:string}>();if(o?.status===b.status)return reply({ok:true});if(!o||!(o.status==="Nouvelle"&&["Confirmée","Annulée"].includes(b.status)||o.status==="Confirmée"&&["Terminée","Annulée"].includes(b.status)))return reply({error:"Transition indisponible."},409);
const restores=b.status==="Annulée"?JSON.parse(o.items).map((l:{qty:number,id:string})=>db.prepare("UPDATE products SET stock=stock+? WHERE id=? AND EXISTS(SELECT 1 FROM orders WHERE id=? AND status=?)").bind(l.qty,l.id,b.id,o.status)):[];await db.batch([...restores,db.prepare("UPDATE orders SET status=? WHERE id=? AND status=?").bind(b.status,b.id,o.status)]);return reply({ok:true})}
return reply({error:"Action inconnue."},400)
}catch{return reply({error:"Opération non enregistrée. Actualise pour vérifier le stock et réessaie."},409)}}
