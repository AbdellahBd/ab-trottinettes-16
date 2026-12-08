import http from "node:http";
import fs from "node:fs";
import {DatabaseSync} from "node:sqlite";
import {timingSafeEqual} from "node:crypto";
import site from "./dist/server/index.js";
const key=process.env.AB_SYNC_KEY;
const origin=process.env.AB_PUBLIC_URL;
if(!key||key.length<32||!origin||!origin.startsWith("https://"))throw Error("Configure AB_SYNC_KEY (32 caractères minimum) et AB_PUBLIC_URL (HTTPS).");
const sql=new DatabaseSync(process.env.AB_ONLINE_DB||"online.sqlite");
if(!sql.prepare("SELECT name FROM sqlite_master WHERE name='products'").get())sql.exec(fs.readFileSync("drizzle/0000_store.sql","utf8"));
if(!sql.prepare("PRAGMA table_info(products)").all().some(c=>c.name==="meta"))sql.exec("ALTER TABLE products ADD COLUMN meta TEXT NOT NULL DEFAULT '{}'");
sql.exec("CREATE TABLE IF NOT EXISTS transfers(id TEXT PRIMARY KEY)");
class St{constructor(s,v=[]){this.s=s;this.v=v}bind(...v){return new St(this.s,v)}run(){return {meta:sql.prepare(this.s).run(...this.v)}}all(){return {results:sql.prepare(this.s).all(...this.v)}}first(){return sql.prepare(this.s).get(...this.v)}}
function tx(fn){sql.exec("BEGIN IMMEDIATE");try{const r=fn();sql.exec("COMMIT");return r}catch(e){sql.exec("ROLLBACK");throw e}}
const DB={prepare:s=>new St(s),batch:ss=>tx(()=>ss.map(s=>s.run()))};
const tokenOk=h=>{const a=Buffer.from(h||""),b=Buffer.from("Bearer "+key);return a.length===b.length&&timingSafeEqual(a,b)};
async function sync(request){if(!tokenOk(request.headers.get("authorization")))return Response.json({error:"Accès interdit"}, {status:403});
 if(request.method==="GET")return Response.json({orders:sql.prepare("SELECT * FROM orders ORDER BY created DESC").all(),stock:sql.prepare("SELECT id,name,stock FROM products").all()});
 const b=await request.json();
 if(b.action==="transfer"){const p=b.product;
 if(!p||typeof p.id!=="string"||!Number.isSafeInteger(b.qty)||b.qty<0||typeof b.id!=="string")return Response.json({error:"Transfert invalide"},{status:400});
 return Response.json(tx(()=>{if(sql.prepare("SELECT id FROM transfers WHERE id=?").get(b.id))return {ok:true};
 const m=JSON.parse(p.meta||"{}");delete m.cost;delete m.supplier;
 sql.prepare("INSERT INTO products(id,name,category,detail,photo,price,stock,meta) VALUES(?,?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET name=excluded.name,category=excluded.category,detail=excluded.detail,photo=excluded.photo,price=excluded.price,stock=products.stock+excluded.stock,meta=excluded.meta").run(p.id,p.name,p.category,p.detail,p.photo,p.price,b.qty,JSON.stringify(m));
 sql.prepare("INSERT INTO transfers VALUES(?)").run(b.id);return {ok:true}}))}
 if(b.action==="status"){const headers=new Headers({"origin":origin,"oai-authenticated-user-id":"sync-owner","oai-authenticated-user-email":"sync-owner"});return site.fetch(new Request(origin+"/api/store",{method:"POST",headers,body:JSON.stringify(b)}),{DB})}
 return Response.json({error:"Action inconnue"},{status:400})}
http.createServer(async(req,res)=>{try{const url=new URL(req.url,origin);if(url.origin!==new URL(origin).origin)throw Error("URL invalide");const h=new Headers(req.headers);h.delete("oai-authenticated-user-id");h.delete("oai-authenticated-user-email");const chunks=[];let n=0;for await(const c of req){n+=c.length;if(n>3500000){res.writeHead(413);res.end();return}chunks.push(c)}
const request=new Request(url,{method:req.method,headers:h,body:chunks.length?Buffer.concat(chunks):undefined});const result=url.pathname==="/api/sync"?await sync(request):await site.fetch(request,{DB,NO_SEED:true,SYNC_INTERNAL:true});res.writeHead(result.status,Object.fromEntries(result.headers));res.end(Buffer.from(await result.arrayBuffer()))}catch{res.writeHead(500);res.end("Erreur serveur")}}).listen(Number(process.env.PORT||8080),"127.0.0.1",()=>console.log("Boutique en ligne : serveur prêt derrière proxy HTTPS"));
