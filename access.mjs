import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import {DatabaseSync} from "node:sqlite";
import {fileURLToPath} from "node:url";

export function authenticate(mode, password, replacement) {
  const dir = process.env.AB_DATA;
  if (!dir) throw Error("Ouvrez AB Gestion depuis le raccourci Windows.");
  fs.mkdirSync(dir,{recursive:true});
  const db=new DatabaseSync(path.join(dir,"acces.sqlite"));
  try {
    db.exec("PRAGMA busy_timeout=5000; CREATE TABLE IF NOT EXISTS owner(id INTEGER PRIMARY KEY CHECK(id=1),salt BLOB NOT NULL,verifier BLOB NOT NULL,failures INTEGER NOT NULL DEFAULT 0,blocked INTEGER NOT NULL DEFAULT 0); BEGIN IMMEDIATE");
    const owner=db.prepare("SELECT * FROM owner WHERE id=1").get();
    const hash=(value,salt)=>crypto.scryptSync(value,salt,32,{N:131072,r:8,p:1,maxmem:192*1024*1024});
    if(mode==="create" && owner) throw Error("Le compte existe déjà.");
    if(mode!=="create"){
      if(!owner) throw Error("Créez le mot de passe dans AB Gestion.");
      if(owner.blocked>Date.now()) throw Error("Trop de tentatives. Réessayez dans une minute.");
      if(!password || password.length>256 || !crypto.timingSafeEqual(hash(password,owner.salt),owner.verifier)){
        const count=owner.failures+1;
        db.prepare("UPDATE owner SET failures=?,blocked=?").run(count>=5?0:count,count>=5?Date.now()+60000:0);
        db.exec("COMMIT");throw Error("Mot de passe incorrect.");
      }
    }
    if(mode==="create" || mode==="change"){
      if(!replacement || replacement.length<12 || replacement.length>256) throw Error("Choisissez un mot de passe de 12 à 256 caractères.");
      const salt=crypto.randomBytes(16);
      db.prepare("INSERT OR REPLACE INTO owner(id,salt,verifier) VALUES(1,?,?)").run(salt,hash(replacement,salt));
    }else db.exec("UPDATE owner SET failures=0,blocked=0");
    db.exec("COMMIT");
  }finally{db.close();}
}
export function requireAccess(){
  const password=process.env.AB_UNLOCK;
  delete process.env.AB_UNLOCK;
  if(!password)throw Error("Connexion nécessaire. Ouvrez AB Gestion.");
  authenticate("verify",password);
}
if(process.argv[1] && path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  try{
    const mode=process.argv[2];
    if(mode==="status"){
      const file=path.join(process.env.AB_DATA,"acces.sqlite");
      if(!fs.existsSync(file)) console.log("NEW");
      else {const db=new DatabaseSync(file,{readOnly:true});try{console.log(db.prepare("SELECT id FROM owner WHERE id=1").get()?"EXISTS":"NEW");}finally{db.close();}}
    }else{
      const lines=fs.readFileSync(0,"utf8").trimEnd().split(/\r?\n/);
      const decode=v=>Buffer.from(v||"","base64").toString("utf8");
      authenticate(mode,decode(lines[0]),decode(lines[1]));
    }
  }catch(e){console.error(e.message);process.exitCode=1;}
}
