import {requireAccess} from "./access.mjs";
import http from "node:http";
import {spawn} from "node:child_process";
import {openStore,daily} from "./storage.mjs";
import fs from "node:fs";
import crypto from "node:crypto";
import {createPro} from "./pro.mjs";
import site from "./dist/server/index.js";
requireAccess();
const sql=openStore();
if(!sql.prepare("SELECT name FROM sqlite_master WHERE name='products'").get())sql.exec(fs.readFileSync("drizzle/0000_store.sql","utf8"));
if(!sql.prepare("PRAGMA table_info(products)").all().some(c=>c.name==="meta"))sql.exec("ALTER TABLE products ADD COLUMN meta TEXT NOT NULL DEFAULT '{}'");
class Statement{constructor(s,v=[]){this.s=s;this.v=v}bind(...v){return new Statement(this.s,v)}run(){return {meta:sql.prepare(this.s).run(...this.v)}}all(){return {results:sql.prepare(this.s).all(...this.v)}}first(){return sql.prepare(this.s).get(...this.v)}}
const DB={prepare:s=>new Statement(s),batch:async ss=>{sql.exec("BEGIN");try{const r=ss.map(s=>s.run());sql.exec("COMMIT");return r}catch(e){sql.exec("ROLLBACK");throw e}}};
const pro=createPro(sql);
const port=Number(process.env.PORT||0);
let origin;
const key=crypto.randomBytes(32).toString("hex");
const server=http.createServer(async(req,res)=>{try{const url=new URL(req.url,origin);if(url.pathname==="/admin-local/"+key){res.writeHead(303,{"Set-Cookie":"volt_local="+key+"; HttpOnly; SameSite=Strict; Path=/","Location":"/#gestion"});res.end();return}
const headers=new Headers(req.headers);headers.delete("oai-authenticated-user-id");headers.delete("oai-authenticated-user-email");
if((req.headers.cookie||"").split("; ").includes("volt_local="+key)){headers.set("oai-authenticated-user-id","local-owner");headers.set("oai-authenticated-user-email","local-admin")}
if(url.pathname==="/api/health"){res.writeHead(200,{"Content-Type":"application/json","Cache-Control":"no-store"});res.end(JSON.stringify({ok:true,authenticated:headers.get("oai-authenticated-user-id")==="local-owner"}));return}
const chunks=[];let length=0;for await(const c of req){length+=c.length;if(length>3500000){res.writeHead(413,{"Content-Type":"application/json"});res.end(JSON.stringify({error:"Fichier trop volumineux."}));return}chunks.push(c)}
const request=new Request(url,{method:req.method,headers,body:chunks.length?Buffer.concat(chunks):undefined});
const r=url.pathname.startsWith("/api/pro")?await pro(request):await site.fetch(request,{DB,LOCAL_ADMIN:true,DEMO:process.argv.includes("--demo")});res.writeHead(r.status,Object.fromEntries(r.headers));res.end(Buffer.from(await r.arrayBuffer()))}catch(e){console.error("Erreur locale : "+(e.code||e.name||"Erreur"));if(!res.headersSent)res.writeHead(500,{"Content-Type":"application/json"});if(!res.writableEnded)res.end(JSON.stringify({error:"Une erreur locale est survenue. Actualisez avant de reessayer."}))}});
server.on("error", e => { console.error("Demarrage impossible : "+e.message); process.exitCode=1; });
server.listen(port,"127.0.0.1",async()=>{
  origin="http://127.0.0.1:"+server.address().port;
  try {
    const response=await site.fetch(new Request(origin+"/api/store"),{DB,LOCAL_ADMIN:true,DEMO:process.argv.includes("--demo")});
    if (!response.ok || !Array.isArray((await response.json()).products)) throw Error("Catalogue indisponible");
    const link=origin+"/admin-local/"+key;
    if(process.env.AB_DESKTOP){ console.log("READY "+link); process.stdin.resume(); process.stdin.on("end",()=>server.close(()=>{sql.close();process.exit(0)})); let backingUp=false;const safeBackup=async()=>{if(backingUp)return;backingUp=true;try{await daily(sql)}catch(e){console.error("Sauvegarde automatique : "+(e.code||e.name||"Erreur"))}finally{backingUp=false}};setImmediate(safeBackup);setInterval(safeBackup,3600000).unref(); } else fs.writeFileSync("acces-admin-local.txt",link);
    console.log("Boutique prete : "+origin);
    console.log("Laissez cette fenetre ouverte. Acces gestion : acces-admin-local.txt");
    if(process.argv.includes("--ouvrir")){
      const edge=[process.env["ProgramFiles(x86)"],process.env.ProgramFiles].filter(Boolean).map(p=>p+"\\Microsoft\\Edge\\Application\\msedge.exe").find(p=>fs.existsSync(p));
      const child=edge?spawn(edge,["--app="+link],{windowsHide:true,stdio:"ignore",detached:true}):spawn("explorer.exe",[link],{windowsHide:true,stdio:"ignore",detached:true});
      child.on("error",()=>console.error("Ouvrez le lien dans acces-admin-local.txt."));
      child.unref();
    }
  } catch(e) {console.error("Verification HTTP impossible : "+(e.cause?.message||e.message));server.close();process.exitCode=1;}
});
