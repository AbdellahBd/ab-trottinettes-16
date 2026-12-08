import {requireAccess} from "./access.mjs";
import fs from "node:fs";
import path from "node:path";
import {DatabaseSync, backup} from "node:sqlite";
import {fileURLToPath} from "node:url";

export function snapshot(db, target) {
  const temp = target + "." + process.pid + ".tmp";
  try {
    db.prepare("VACUUM INTO ?").run(temp);
    if (fs.existsSync(target)) throw Error("Le fichier de destination existe déjà.");
    fs.renameSync(temp, target);
  } finally { fs.rmSync(temp, {force:true}); }
}
export function openStore() {
  const home = process.env.AB_DATA;
  if (!home) return new DatabaseSync(process.env.VOLT_DATABASE || "boutique.sqlite");
  fs.mkdirSync(path.join(home,"Sauvegardes"), {recursive:true});
  const target = path.join(home,"boutique.sqlite");
  const legacy = path.resolve("boutique.sqlite");
  if (!fs.existsSync(target) && fs.existsSync(legacy)) {
    const old = new DatabaseSync(legacy,{readOnly:true});
    try { snapshot(old,target); } finally { old.close(); }
  }
  const db = new DatabaseSync(target);
  db.exec("PRAGMA busy_timeout=5000; PRAGMA synchronous=FULL");
  return db;
}
export async function daily(db) {
  const dir=path.join(process.env.AB_DATA,"Sauvegardes");
  const stamp=new Date().toISOString().slice(0,10);
  const target=path.join(dir,"auto-"+stamp+".sqlite");
  if (!fs.existsSync(target)) {
    const temp=target+"."+process.pid+".tmp";
    try{await backup(db,temp,{rate:100});if(!fs.existsSync(target))fs.renameSync(temp,target)}
    finally{fs.rmSync(temp,{force:true})}
  }
  for(const name of fs.readdirSync(dir).filter(n=>/^auto-\d{4}-\d{2}-\d{2}\.sqlite$/.test(n)).sort().slice(0,-14))
    fs.unlinkSync(path.join(dir,name));
}
if(process.argv[1] && path.resolve(process.argv[1])===fileURLToPath(import.meta.url)) {
requireAccess();
  const [mode,file]=process.argv.slice(2);
  const db=openStore();
  try {
    if(mode==="export") snapshot(db,file);
    else if(mode==="restore") {
      const source=new DatabaseSync(file,{readOnly:true});
      try {
        if(source.prepare("PRAGMA integrity_check").get().integrity_check!=="ok") throw Error("Copie endommagée");
        for(const table of ["products","orders","pro_movements"]) source.prepare("SELECT * FROM "+table+" LIMIT 0").all();
        snapshot(db,path.join(process.env.AB_DATA,"Sauvegardes","avant-restauration-"+Date.now()+".sqlite"));
        db.close();
        await backup(source,path.join(process.env.AB_DATA,"boutique.sqlite"));
      } finally {source.close();}
    } else throw Error("Opération inconnue");
  } finally {if(db.isOpen) db.close();}
}
