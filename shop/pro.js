const proTabs=["Tableau de bord","Commandes","Achats","Caisse","Factures","Mouvements","Clients & fournisseurs","SAV","Finances","Sauvegarde","Boutique en ligne"];
let proData,proTab="Tableau de bord";
async function proFetch(body){return apiRequest("/api/pro",{method:body?"POST":"GET",headers:{"Content-Type":"application/json"},body:body?JSON.stringify(body):undefined})}
const oldManagement=management;
const sections=[["ACCUEIL",["Tableau de bord"]],["COMMERCE",["Produits","Stock faible","Mouvements","Achats","Caisse","Commandes","Factures","Clients & fournisseurs"]],["GESTION",["SAV","Finances","Boutique en ligne","Sauvegarde"]]];
const symbols={"Factures":"▤","Tableau de bord":"▦","Produits":"▤","Stock faible":"!","Mouvements":"⇄","Achats":"＋","Caisse":"▣","Commandes":"▧","Clients & fournisseurs":"♙","SAV":"⚒","Finances":"DA","Boutique en ligne":"◎","Sauvegarde":"↓"};
let currentAdmin="Tableau de bord",viewSequence=0;
function navigateAdmin(tab){currentAdmin=tab;if(proTabs.includes(tab))return showPro(tab);adminTab=tab;adminQuery="";management()}
function sidebar(aside,tab){
 const statusTitle=localDesk?"Base locale active":"Base en ligne active";
 const statusSub=localDesk?"Mode hors connexion":"Cloudflare D1 · iPhone / Web";
 aside.innerHTML='<div class="deskbrand"><img class="desk-brand-img" src="/photos/ab-logo.jpg" alt="AB"><div><b>Trottinettes 16</b><small>GESTION PRO</small></div></div><div class="desk-nav"></div><div class="desk-bottom"><span class="local-dot"></span><div><strong>'+statusTitle+'</strong><small>'+statusSub+'</small></div></div>';
 const nav=aside.querySelector(".desk-nav");
 for(const [group,names] of sections){const label=document.createElement("div");label.className="desk-group";label.textContent=group;nav.append(label);for(const name of names){const b=btn(name,()=>navigateAdmin(name),name===tab?"selected":"");b.innerHTML='<span class="desk-icon">'+esc(symbols[name])+'</span><span>'+esc(name)+'</span>';if(name===tab)b.setAttribute("aria-current","page");nav.append(b)}}
}
function workspaceHeader(section,tab){const bar=document.createElement("div");bar.className="desk-top";bar.innerHTML='<div><span>Administration</span><span class="desk-slash"> / </span><b>'+esc(tab)+'</b></div><div class="desk-actions"></div>';const actions=bar.querySelector(".desk-actions");actions.append(btn("Actualiser",async()=>{try{await refresh();toast("Données actualisées")}catch(e){toast(e.message)}}),btn("Voir la boutique",()=>switchView(false)));if(!localDesk)actions.append(btn("Déconnexion",logoutCloud));section.prepend(bar)}
management=function(){if(proTabs.includes(currentAdmin)){showPro(currentAdmin);return}oldManagement();const root=$("management");const layout=root.querySelector(".admin-layout");layout.classList.add("desktop-shell");sidebar(layout.querySelector("aside"),adminTab);const section=layout.querySelector("section");workspaceHeader(section,adminTab);section.querySelector(".desk-top .desk-actions").append(btn("Exporter CSV",exportCSV));
 if(adminTab!=="Commandes"){const filters=document.createElement("div");filters.className="stockfilters";filters.innerHTML=selectField("category","Catégorie",[["Toutes","Toutes"],["Trottinettes","Trottinettes"],["Accessoires","Accessoires"]])+selectField("availability","Disponibilité",["Tous","En stock","Rupture","Brouillon"].map(v=>[v,v]))+selectField("sort","Trier par",[["name","Nom"],["stock","Quantité croissante"],["price","Prix croissant"]]);const selects=filters.querySelectorAll("select");selects[0].value=adminCategory;selects[1].value=adminAvailability;selects[2].value=adminSort;
 filters.onchange=()=>{adminCategory=selects[0].value;adminAvailability=selects[1].value;adminSort=selects[2].value;records()};$("records").before(filters);records();}
};

const field=(name,label,type="text",required=true)=>'<label>'+label+'<input name="'+name+'" type="'+type+'" '+(required?"required":"")+(type==="number"?' min="0" step="1"':'')+'></label>';
const selectField=(name,label,values)=>'<label>'+label+'<select name="'+name+'">'+values.map(([v,l])=>'<option value="'+esc(v)+'">'+esc(l)+'</option>').join("")+'</select></label>';
function table(headers,rows){return '<div class="protable"><table><thead><tr>'+headers.map(x=>'<th>'+esc(x)+'</th>').join("")+'</tr></thead><tbody>'+rows.map(r=>'<tr>'+r.map(x=>'<td>'+esc(x)+'</td>').join("")+'</tr>').join("")+'</tbody></table></div>'}
const date=v=>new Date(v).toLocaleString("fr-DZ");
function proForm(title,html,submit){modal(title,'<form class="fields">'+html+'<button class="primary">Enregistrer</button></form>');const f=$("body").querySelector("form");f.onsubmit=async e=>{e.preventDefault();const button=f.querySelector("button");button.disabled=true;try{await submit(Object.fromEntries(new FormData(f)));$("modal").close();await refresh();await showPro(proTab)}catch(e){$("error").textContent=e.message}finally{button.disabled=false}}}
function invoice(s){modal("Reçu de vente",'<div id="invoice"><h2>AB Trottinettes 16</h2><p>Reçu '+esc(s.id.slice(0,8))+' · '+date(s.created)+'</p><p>Client : '+esc(s.customer)+'</p>'+table(["Article","Qté","Prix","N° série"],JSON.parse(s.items).map(l=>[l.name,l.qty,money(l.price),l.serial||""]))+'<h3>Total : '+money(s.total)+'</h3></div>');$("body").append(btn("Imprimer le reçu",()=>window.print(),"primary"),btn("Émettre la facture",()=>issueInvoice("sale",s.id)))}
const invoiceNumber=doc=>"FAC-"+String(doc.seq).padStart(6,"0");
function displayInvoice(doc){
 const details=JSON.parse(doc.snapshot);
 const rows=details.items.map(line=>[line.name,line.qty,money(line.price),money(line.price*line.qty)]);
 modal(invoiceNumber(doc),'<article id="invoice"><h2>AB Trottinettes 16</h2><h3>Facture '+esc(invoiceNumber(doc))+'</h3><p>'+esc(date(doc.created))+'</p><p>Client : '+esc(details.customer)+'</p><p>'+esc(details.phone||"")+' '+esc(details.address||"")+'</p>'+table(["Désignation","Quantité","Prix unitaire","Montant"],rows)+'<h3>Total : '+money(details.total)+'</h3></article>');
 $("body").append(btn("Imprimer la facture",()=>window.print(),"primary"));
}
async function issueInvoice(source,sourceId){
 try{displayInvoice(await proFetch({action:"invoice",source,sourceId}))}catch(e){toast(e.message)}
}
function cashier(){const lines=new Map();const requestId=crypto.randomUUID();modal("Nouvelle vente en magasin",'<form class="fields" id="sale">'+field("customer","Nom du client","text",false)+field("phone","Téléphone","tel",false)+selectField("product","Article",products.filter(p=>p.stock>0).map(p=>[p.id,p.name+" · "+money(p.price)+" · "+p.stock+" en stock"]))+'<label>Quantité<input name="qty" type="number" value="1" min="1" required></label>'+field("serial","Numéro de série (facultatif)","text",false)+'<button type="button" id="addline" class="outline">Ajouter à la vente</button><div id="salelines"></div><strong id="saletotal"></strong><button class="primary" id="pay">Valider la vente</button></form>');const f=$("sale");function draw(){$("salelines").replaceChildren();let total=0;for(const l of lines.values()){const p=byId(l.id);const r=document.createElement("div");r.className="row";r.textContent=p.name+" × "+l.qty+" · "+money(p.price*l.qty);const remove=btn("Retirer",()=>{lines.delete(l.id);draw()});remove.type="button";r.append(remove);$("salelines").append(r);total+=p.price*l.qty}$("saletotal").textContent=money(total);$("pay").disabled=!lines.size}draw();$("addline").onclick=()=>{const p=byId(f.elements.product.value),qty=Number(f.elements.qty.value);if(!p||!Number.isSafeInteger(qty)||qty<1||qty+(lines.get(p.id)?.qty||0)>p.stock){toast("Quantité indisponible");return}lines.set(p.id,{id:p.id,qty:qty+(lines.get(p.id)?.qty||0),serial:f.elements.serial.value});draw()};f.onsubmit=async e=>{e.preventDefault();$("pay").disabled=true;try{const s=await proFetch({action:"sale",id:requestId,customer:f.elements.customer.value||"Client comptoir",phone:f.elements.phone.value,items:[...lines.values()]});await refresh();await showPro("Caisse");invoice(s)}catch(e){$("error").textContent=e.message;$("pay").disabled=false}}}

let orderFilter="Toutes",orderSource="Toutes",orderSearch="",orderBusy=false;
function combinedOrders(d){
 const map=new Map();
 for(const o of orders||[])map.set("order:"+o.id,{...o,source:"order"});
 for(const o of d.remote||[])map.set("web:"+o.id,{...o,source:"web"});
 return [...map.values()].sort((a,b)=>String(b.created).localeCompare(String(a.created)));
}
function renderUnifiedOrders(c,d){
 const list=combinedOrders(d),statuses=["Toutes","Nouvelle","Confirmée","Terminée","Annulée"];
 c.innerHTML='<div class="stats">'+statuses.slice(1).map(s=>'<article>'+esc(s)+'<strong>'+list.filter(o=>o.status===s).length+'</strong></article>').join("")+'</div><div class="box"><p class="muted">'+(d.online?'Boutique en ligne : '+esc(d.syncError||'connexion configurée'):'Boutique non connectée — historique local disponible')+'</p><div id="order-sync"></div></div><div class="stockfilters">'+selectField("state","Statut",statuses.map(x=>[x,x]))+selectField("source","Origine",[["Toutes","Toutes"],["web","Site web"],["order","Magasin"]])+'<label>Recherche<input id="order-search" placeholder="Client, téléphone, référence" value="'+esc(orderSearch)+'"></label></div><div id="unified-orders"></div>';
 const filters=c.querySelector(".stockfilters"),[statusSelect,sourceSelect]=filters.querySelectorAll("select");
 statusSelect.value=orderFilter;sourceSelect.value=orderSource;
 const target=$("unified-orders");
 function draw(){
  target.replaceChildren();
  const q=orderSearch.trim().toLowerCase();
  const matching=list.filter(o=>(orderFilter==="Toutes"||o.status===orderFilter)&&(orderSource==="Toutes"||o.source===orderSource)&&[o.customer,o.phone,o.id,o.status].join(" ").toLowerCase().includes(q));
  for(const o of matching){
   const el=document.createElement("article");el.className="box";
   el.innerHTML='<div class="row"><div><div class="kicker">'+esc(o.status)+' · '+(o.source==="web"?"SITE WEB":"MAGASIN")+'</div><h3>'+esc(o.customer)+' · '+esc(o.id.slice(0,8).toUpperCase())+'</h3></div><strong>'+money(o.total)+'</strong></div><p>'+esc(o.phone||"")+' · '+esc(o.mode||"")+' '+esc(o.address||"")+'</p><p>'+JSON.parse(o.items).map(l=>esc(l.name)+' × '+l.qty).join(", ")+'</p><p class="muted">'+esc(date(o.created))+'</p>';
   if(o.status==="Terminée")el.append(btn("Facture",()=>issueInvoice(o.source,o.id)));
   const transitions=o.status==="Nouvelle"?["Confirmée","Annulée"]:o.status==="Confirmée"?["Terminée","Annulée"]:[];
   for(const status of transitions)el.append(btn(status,async()=>{
    if(orderBusy)return;
    if(status==="Annulée"&&!confirm("Annuler la commande et restituer le stock correspondant ?"))return;
    orderBusy=true;for(const b of el.querySelectorAll("button"))b.disabled=true;
    try{if(o.source==="web")await proFetch({action:"remoteStatus",id:o.id,status});else await post({action:"status",id:o.id,status});await refresh();if(currentAdmin==="Commandes")await showPro("Commandes")}catch(e){toast(e.message)}finally{orderBusy=false;for(const b of el.querySelectorAll("button"))b.disabled=false}
   },status==="Annulée"?"outline":"primary"));
   target.append(el);
  }
  if(!matching.length)target.textContent="Aucune commande pour ces filtres.";
 }
 statusSelect.onchange=()=>{orderFilter=statusSelect.value;draw()};sourceSelect.onchange=()=>{orderSource=sourceSelect.value;draw()};$("order-search").oninput=e=>{orderSearch=e.target.value;draw()};
 $("order-sync").append(btn("Synchroniser maintenant",async()=>{if(orderBusy)return;orderBusy=true;try{await proFetch({action:"sync"});await refresh();if(currentAdmin==="Commandes")await showPro("Commandes");toast("Commandes actualisées")}catch(e){toast(e.message)}finally{orderBusy=false}},"primary"),btn("Exporter les commandes CSV",()=>{
  const rows=[["Origine","Référence","Client","Téléphone","Statut","Total"],...list.map(o=>[o.source==="web"?"Site web":"Magasin",o.id,o.customer,o.phone,o.status,o.total])];
  const blob=new Blob(["\ufeff"+rows.map(row=>row.map(v=>'"'+String(v??"").replace(/^[=+@-]/,"'$&").replaceAll('"','""')+'"').join(";")).join("\n")],{type:"text/csv"});
  const a=document.createElement("a");a.href=URL.createObjectURL(blob);a.download="AB-Commandes.csv";a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);
 },"outline")); draw();
}
setInterval(()=>{if(managing&&currentAdmin==="Commandes"&&!orderBusy&&!$("modal").open&&document.activeElement?.id!=="order-search")showPro("Commandes")},10000);

async function showPro(tab){currentAdmin=tab;proTab=tab;const seq=++viewSequence;try{const result=await proFetch();if(seq!==viewSequence||currentAdmin!==tab||!managing)return;proData=result}catch(e){toast(e.message);return}const root=$("management");root.innerHTML='<div class="admin-layout pro desktop-shell"><aside></aside><section><div class="desk-heading"><div><h1>'+esc(tab)+'</h1><p class="muted" id="desk-subtitle"></p></div><div id="desk-quick"></div></div><div id="procontent"></div></section></div>';const layout=root.querySelector(".desktop-shell");sidebar(layout.querySelector("aside"),tab);workspaceHeader(layout.querySelector("section"),tab);const c=$("procontent"),d=proData;const descriptions={"Commandes":"Suivez les commandes du magasin et du site, de la reception a la livraison","Tableau de bord":"Vue d’ensemble de votre activité commerciale","Caisse":"Enregistrez et retrouvez les ventes en magasin","Mouvements":"Suivez toutes les entrées et sorties","Achats":"Réceptions fournisseurs, coûts et réapprovisionnement","Clients & fournisseurs":"Gérez votre carnet de contacts","SAV":"Suivi des interventions et garanties","Finances":"Suivez les recettes, coûts et dépenses","Sauvegarde":"Protégez les données de votre magasin","Boutique en ligne":"Synchronisez les articles et les commandes Internet"};$("desk-subtitle").textContent=descriptions[tab]||"";
const sales=d.sales.reduce((s,x)=>s+x.total,0),cost=d.sales.reduce((s,x)=>s+x.cost,0),expenses=d.expenses.reduce((s,x)=>s+x.amount,0),web=combinedOrders(d).filter(o=>o.status==="Terminée").reduce((n,o)=>n+o.total,0);
 if(tab==="Commandes"){renderUnifiedOrders(c,d);return}
if(tab==="Tableau de bord"){
 const low=products.filter(p=>p.stock<=Number(meta(p).threshold??2));
 const pending=combinedOrders(d).filter(o=>["Nouvelle","Confirmée"].includes(o.status)).length;
 const now=new Date();const startDay=new Date(now.getFullYear(),now.getMonth(),now.getDate());
 const salesToday=d.sales.filter(x=>new Date(x.created)>=startDay).reduce((n,x)=>n+x.total,0);
 const days=Array.from({length:7},(_,i)=>{const day=new Date(startDay);day.setDate(day.getDate()-6+i);const end=new Date(day);end.setDate(end.getDate()+1);return {day,total:d.sales.filter(x=>new Date(x.created)>=day&&new Date(x.created)<end).reduce((n,x)=>n+x.total,0)}});
 const peak=Math.max(1,...days.map(x=>x.total));
 $("desk-quick").append(btn("+ Nouvelle vente",cashier,"primary"));
 c.innerHTML='<div class="desk-date">'+esc(now.toLocaleDateString("fr-DZ",{weekday:"long",day:"numeric",month:"long",year:"numeric"}))+'</div><div class="stats desk-kpis"><article><span class="kpi-icon">DA</span>Ventes aujourd’hui<strong>'+money(salesToday)+'</strong><small>'+d.sales.filter(x=>new Date(x.created)>=startDay).length+' vente(s)</small></article><article><span class="kpi-icon blue">▤</span>Stock magasin<strong>'+products.reduce((n,p)=>n+p.stock,0)+'</strong><small>'+products.length+' référence(s)</small></article><article><span class="kpi-icon orange">!</span>Stock faible<strong>'+low.length+'</strong><small>Articles à réapprovisionner</small></article><article><span class="kpi-icon purple">▧</span>Commandes à traiter<strong>'+pending+'</strong><small>Magasin et boutique en ligne</small></article></div><div class="desk-widgets"><article class="desk-panel"><div class="panel-heading"><div><h2>Ventes magasin</h2><p>7 derniers jours • DA</p></div><strong>'+money(days.reduce((n,x)=>n+x.total,0))+'</strong></div><div class="sales-chart">'+days.map(x=>'<div class="chartcol"><span class="chartvalue">'+esc(x.total?money(x.total):"0")+'</span><div class="charttrack"><div class="chartbar" style="height:'+Math.max(x.total?4:0,100*x.total/peak)+'%"></div></div><small>'+esc(x.day.toLocaleDateString("fr-DZ",{weekday:"short"}))+'</small></div>').join("")+'</div></article><article class="desk-panel"><div class="panel-heading"><h2>À surveiller</h2></div><div id="desk-alerts"></div></article></div><article class="desk-panel"><div class="panel-heading"><h2>Dernières ventes</h2><div id="more-sales"></div></div>'+(d.sales.length?table(["Date","Client","Total"],d.sales.slice(0,6).map(s=>[date(s.created),s.customer,money(s.total)])):'<p class="empty-state">Aucune vente enregistrée. Utilisez la caisse pour commencer.</p>')+'</article>';
 const alerts=$("desk-alerts");for(const [label,count,target] of [["Stock faible",low.length,"Stock faible"],["Commandes en attente",pending,"Commandes"],["Transferts à synchroniser",d.pending,"Boutique en ligne"]]){const b=btn(label,()=>navigateAdmin(target),"desk-alert");b.innerHTML='<span>'+label+'</span><b>'+count+'</b>';alerts.append(b)}
 alerts.append(btn("+ Créer un article",()=>product(),"outline"));$("more-sales").append(btn("Toutes les ventes",()=>navigateAdmin("Caisse")));
}
if(tab==="Achats"){
 const purchases=d.purchases||[];const suppliers=d.contacts.filter(c=>c.kind==="Fournisseur");
 c.innerHTML='<div class="stats"><article>Réceptions<strong>'+purchases.length+'</strong></article><article>Unités reçues<strong>'+purchases.reduce((n,x)=>n+JSON.parse(x.items).reduce((a,l)=>a+l.qty,0),0)+'</strong></article><article>Total des achats<strong>'+money(purchases.reduce((n,x)=>n+x.total,0))+'</strong></article></div>';
 $("desk-quick").append(btn("+ Réception fournisseur",()=>purchaseForm(suppliers),"primary"));
 c.insertAdjacentHTML("beforeend",'<article class="desk-panel"><h2>Historique des achats</h2><div id="purchase-list"></div></article>');
 const list=$("purchase-list");if(!purchases.length)list.innerHTML='<p class="empty-state">Aucune réception. Enregistrez un fournisseur puis une réception pour alimenter le stock.</p>';
 for(const x of purchases){const row=document.createElement("div");row.className="box row";row.innerHTML='<div><strong>'+esc(x.supplier)+'</strong><p class="muted">'+esc(x.reference||x.id.slice(0,8))+' · '+date(x.created)+'</p></div><strong>'+money(x.total)+'</strong><span>'+JSON.parse(x.items).length+' article(s)</span>';row.append(btn("Détails",()=>modal("Réception fournisseur",'<p>'+esc(x.supplier)+' · '+esc(x.reference||x.id.slice(0,8))+'</p>'+table(["Article","Quantité","Coût unitaire"],JSON.parse(x.items).map(l=>[l.name,l.qty,money(l.cost)]))+'<strong>Total : '+money(x.total)+'</strong>')));list.append(row)}
}
if(tab==="Factures"){
 const search=document.createElement("input");search.type="search";search.className="adminsearch";search.placeholder="Numéro ou nom du client";search.setAttribute("aria-label",search.placeholder);c.append(search);
 const list=document.createElement("div");c.append(list);
 function drawInvoices(){
  list.replaceChildren();
  for(const doc of d.invoices){
   const info=JSON.parse(doc.snapshot);
   if(!(invoiceNumber(doc)+" "+info.customer).toLowerCase().includes(search.value.trim().toLowerCase()))continue;
   const row=document.createElement("div");row.className="box row";
   row.innerHTML='<div><strong>'+esc(invoiceNumber(doc))+'</strong><p>'+esc(info.customer)+' · '+date(doc.created)+'</p></div><b>'+money(info.total)+'</b>';
   row.append(btn("Consulter / imprimer",()=>displayInvoice(doc)));list.append(row);
  }
  if(!list.children.length)list.textContent=d.invoices.length?"Aucune facture correspondante.":"Émettez une facture depuis une vente en caisse ou une commande terminée.";
 }
 search.oninput=drawInvoices;drawInvoices();
}
if(tab==="Caisse"){c.append(btn("+ Nouvelle vente",cashier,"primary"));for(const s of d.sales){const div=document.createElement("div");div.className="inventory";div.innerHTML='<div></div><div><b>'+esc(s.customer)+'</b><p>'+date(s.created)+'</p></div><b>'+money(s.total)+'</b><span>'+JSON.parse(s.items).length+' article(s)</span>';div.append(btn("Reçu",()=>invoice(s)),btn("Facture",()=>issueInvoice("sale",s.id)));c.append(div)}}
if(tab==="Mouvements"){c.append(btn("+ Entrée / sortie",()=>proForm("Mouvement de stock",selectField("product","Produit",products.map(p=>[p.id,p.name+" ("+p.stock+")"]))+selectField("direction","Type",[["1","Entrée"],["-1","Sortie"]])+field("qty","Quantité","number")+field("reason","Motif"),b=>proFetch({...b,action:"movement",qty:+b.qty*+b.direction})),"primary"));c.insertAdjacentHTML("beforeend",table(["Date","Produit","Quantité","Motif"],d.movements.map(m=>[date(m.created),byId(m.product)?.name||m.product,m.qty,m.reason])))}
if(tab==="Clients & fournisseurs"){c.append(btn("+ Nouveau contact",()=>proForm("Nouveau contact",selectField("kind","Type",[["Client","Client"],["Fournisseur","Fournisseur"]])+field("name","Nom")+field("phone","Téléphone","tel",false)+field("address","Adresse","text",false),b=>proFetch({...b,action:"contact"})),"primary"));c.insertAdjacentHTML("beforeend",table(["Type","Nom","Téléphone","Adresse"],d.contacts.map(x=>[x.kind,x.name,x.phone,x.address])))}
if(tab==="SAV"){c.append(btn("+ Nouveau dossier",()=>proForm("Dossier SAV",field("customer","Client")+field("phone","Téléphone","tel",false)+field("article","Article")+field("serial","Numéro de série","text",false)+field("description","Panne ou intervention"),b=>proFetch({...b,action:"service"})),"primary"));for(const x of d.service){const div=document.createElement("div");div.className="box";div.innerHTML='<h3>'+esc(x.article)+'</h3><p>'+esc(x.customer)+' · '+esc(x.phone)+' · '+esc(x.serial)+'</p><p>'+esc(x.description)+'</p>';const sel=document.createElement("select");for(const status of ["Reçu","Diagnostic","Réparation","Prêt","Restitué"]){sel.add(new Option(status,status))}sel.value=x.status;sel.onchange=async()=>{try{await proFetch({action:"serviceStatus",id:x.id,status:sel.value});await showPro(tab)}catch(e){toast(e.message)}};div.append(sel);c.append(div)}}
if(tab==="Finances"){c.innerHTML='<div class="stats"><article>Ventes magasin<strong>'+money(sales)+'</strong></article><article>Coûts enregistrés<strong>'+money(cost)+'</strong></article><article>Dépenses<strong>'+money(expenses)+'</strong></article><article>Marge estimée*<strong>'+money(sales-cost-expenses)+'</strong></article></div><p class="muted">* Ventes magasin uniquement. La marge dépend des prix d’achat renseignés.</p>';c.append(btn("+ Dépense",()=>proForm("Enregistrer une dépense",field("label","Libellé")+field("amount","Montant en DA","number"),b=>proFetch({...b,action:"expense",amount:+b.amount})),"primary"));c.insertAdjacentHTML("beforeend",table(["Date","Dépense","Montant"],d.expenses.map(x=>[date(x.created),x.label,money(x.amount)])))}
if(tab==="Sauvegarde"){if(d.cloud){c.innerHTML='<div class="box"><h3>Sauvegarde en ligne (JSON)</h3><p>Téléchargez une copie complète des produits, commandes, ventes, factures, achats, contacts, SAV et dépenses.</p></div>';c.append(btn("Télécharger la sauvegarde",async()=>{try{const snap=await proFetch({action:"backup"});const blob=new Blob([JSON.stringify(snap,null,2)],{type:"application/json"});const a=document.createElement("a");a.href=URL.createObjectURL(blob);a.download="AB-sauvegarde-"+new Date().toISOString().slice(0,10)+".json";a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)}catch(e){toast(e.message)}},"primary"))}else{c.innerHTML='<div class="box"><h3>Sauvegarde locale</h3><p>Créez une copie cohérente de la base SQLite, y compris les photos.</p></div>';c.append(btn("Créer une sauvegarde",async()=>{try{const b=await proFetch({action:"backup"});toast("Sauvegarde créée : "+b.file)}catch(e){toast(e.message)}},"primary"))}}
if(tab==="Boutique en ligne"){if(d.cloud){c.innerHTML='<div class="box"><h3>Boutique en ligne connectée</h3><p>Vous gérez directement la base en ligne (Cloudflare D1) depuis votre iPhone ou navigateur. Toute modification sur les produits, commandes ou ventes est immédiate.</p></div>';c.append(btn("Voir les commandes ("+combinedOrders(d).length+")",()=>navigateAdmin("Commandes"),"primary"))}else{c.innerHTML='<div class="box"><h3>'+(!d.online?"Boutique à connecter":"Boutique : "+esc(d.url))+'</h3><p>Le stock magasin et le stock réservé au site sont distincts. Les transferts diminuent immédiatement le stock local et sont envoyés lors de la reconnexion.</p><p>Transferts en attente : '+d.pending+' · '+esc(d.syncError||"Aucune erreur signalée")+'</p></div>';c.append(btn("Configurer la connexion",()=>proForm("Connexion à la boutique",field("url","Adresse HTTPS","url")+field("key","Clé de synchronisation","password"),b=>proFetch({...b,action:"configure"})),"outline"));if(d.online){c.append(btn("Synchroniser",async()=>{await proFetch({action:"sync"});await showPro(tab)},"outline"),btn("Publier / réserver des unités",()=>proForm("Réserver pour le site",selectField("product","Produit",products.map(p=>[p.id,p.name+" ("+p.stock+" en magasin)"]))+field("qty","Unités à transférer (0 = mise à jour de la fiche)","number"),b=>proFetch({...b,action:"allocate",qty:+b.qty})),"primary"));c.insertAdjacentHTML("beforeend","<h2>Stock boutique en ligne</h2>"+table(["Article","Disponible"],d.remoteStock.map(p=>[p.name,p.stock]))+"<h2>Commandes Internet</h2>");c.append(btn("Voir toutes les commandes ("+d.remote.length+")",()=>navigateAdmin("Commandes"),"primary"))}}}}

async function openAdminLogin(){
 modal("Connexion gérant",'<form class="fields" id="admin-login"><label>Mot de passe gérant<input name="password" type="password" autocomplete="current-password" required></label><p class="muted">Accès complet à la gestion depuis votre iPhone ou navigateur.</p><button class="primary">Se connecter</button></form>');
 const f=$("admin-login"),submit=f.querySelector("button");
 f.onsubmit=async e=>{
  e.preventDefault();submit.disabled=true;
  try{
   await apiRequest("/api/auth",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({password:f.elements.password.value})});
   $("modal").close();await refresh();switchView(true);
  }catch(err){$("error").textContent=err.message;submit.disabled=false}
 };
}
async function logoutCloud(){
 try{await apiRequest("/api/auth",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({action:"logout"})})}catch{}
 switchView(false);await refresh().catch(()=>{});toast("Déconnecté");
}

const oldSwitch=switchView;switchView=function(v){document.body.classList.toggle("desktop-mode",v);if(v)currentAdmin="Tableau de bord";else ++viewSequence;oldSwitch(v)};$("admin").onclick=()=>switchView(true);

if(location.hash==="#gestion"||location.pathname==="/gestion"){let tries=0;const ready=()=>{if(isAdmin)switchView(true);else if(storeLoaded&&!localDesk)openAdminLogin();else if(++tries<40)setTimeout(ready,250)};ready()}

function purchaseForm(suppliers){
 if(!suppliers.length){toast("Ajoutez un fournisseur avant d’enregistrer un achat.");navigateAdmin("Clients & fournisseurs");return}
 if(!products.length){toast("Créez d’abord un article.");navigateAdmin("Produits");return}
 const lines=new Map(),requestId=crypto.randomUUID();
 modal("Réception fournisseur",'<form class="fields" id="purchase">'+selectField("supplier","Fournisseur",suppliers.map(x=>[x.id,x.name]))+field("reference","Référence de facture","text",false)+selectField("product","Article",products.map(p=>[p.id,p.name]))+'<div class="formgrid">'+field("qty","Quantité reçue","number")+field("cost","Coût unitaire (DA)","number")+'</div><button type="button" id="addPurchase" class="outline">Ajouter la ligne</button><div id="purchase-lines"></div><strong id="purchase-total">0 DA</strong><button class="primary" id="receive">Valider la réception</button></form>');
 const f=$("purchase");f.elements.qty.value=1;
 function defaultCost(){f.elements.cost.value=meta(byId(f.elements.product.value)).cost||0}f.elements.product.onchange=defaultCost;defaultCost();
 function draw(){const root=$("purchase-lines");root.replaceChildren();let total=0;for(const l of lines.values()){const row=document.createElement("div");row.className="row";row.textContent=byId(l.id).name+" × "+l.qty+" · "+money(l.cost*l.qty);const b=btn("Retirer",()=>{lines.delete(l.id);draw()});b.type="button";row.append(b);root.append(row);total+=l.qty*l.cost}$("purchase-total").textContent="Total : "+money(total);$("receive").disabled=!lines.size}
 $("addPurchase").onclick=()=>{const id=f.elements.product.value,qty=Number(f.elements.qty.value),cost=Number(f.elements.cost.value);if(!id||!Number.isSafeInteger(qty)||qty<1||!Number.isSafeInteger(cost)||cost<0){toast("Vérifiez la quantité et le coût.");return}lines.set(id,{id,qty,cost});draw()};draw();
 f.onsubmit=async e=>{e.preventDefault();$("receive").disabled=true;try{await proFetch({action:"purchase",id:requestId,supplier:f.elements.supplier.value,reference:f.elements.reference.value,items:[...lines.values()]});$("modal").close();await refresh();await showPro("Achats");toast("Réception enregistrée et stock actualisé.")}catch(e){$("error").textContent=e.message;$("receive").disabled=false}}
}
