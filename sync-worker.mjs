async function syncRequest(r,env,handle){
 const expected=env.AB_SYNC_KEY;const supplied=r.headers.get("Authorization")||"";
 if(typeof expected!=="string"||expected.length<32||supplied!=="Bearer "+expected)return Response.json({error:"Accès interdit"},{status:403});
 const db=env.DB;
 try{
 if(r.method==="GET")return Response.json({orders:(await db.prepare("SELECT * FROM orders ORDER BY created DESC").all()).results,stock:(await db.prepare("SELECT id,name,stock FROM products").all()).results});
 if(r.method!=="POST")return Response.json({error:"Méthode invalide"},{status:405});
 const b=await r.json();
 if(b.action==="transfer"){
 const p=b.product;
 if(!p||typeof p.id!=="string"||typeof p.name!=="string"||typeof p.detail!=="string"||!["Trottinettes","Accessoires"].includes(p.category)||!Number.isSafeInteger(p.price)||p.price<0||!Number.isSafeInteger(b.qty)||b.qty<0||typeof b.id!=="string")return Response.json({error:"Transfert invalide"},{status:400});
 const m=JSON.parse(p.meta||"{}");delete m.cost;delete m.supplier;
 await db.batch([db.prepare("INSERT OR IGNORE INTO transfers VALUES(?)").bind(b.id),db.prepare("INSERT INTO products(id,name,category,detail,photo,price,stock,meta) SELECT ?,?,?,?,?,?,?,? WHERE changes()=1 ON CONFLICT(id) DO UPDATE SET name=excluded.name,category=excluded.category,detail=excluded.detail,photo=excluded.photo,price=excluded.price,stock=products.stock+excluded.stock,meta=excluded.meta").bind(p.id,p.name,p.category,p.detail,p.photo,p.price,b.qty,JSON.stringify(m))]);
 return Response.json({ok:true})}
 if(b.action==="status"){const origin=new URL(r.url).origin;return handle(new Request(origin+"/api/store",{method:"POST",headers:{"origin":origin,"oai-authenticated-user-id":"sync-owner","oai-authenticated-user-email":"sync-owner"},body:JSON.stringify(b)}),env)}
 return Response.json({error:"Action inconnue"},{status:400});
 }catch{return Response.json({error:"Synchronisation impossible"},{status:409})}
}
