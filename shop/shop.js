const $=id=>document.getElementById(id), esc=v=>String(v).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c])),money=v=>new Intl.NumberFormat("fr-FR").format(v)+" DA";
let products=[],orders=[],isAdmin=false,storeLoaded=false,filter="Tous",cart={},managing=false,timer;
try{cart=JSON.parse(localStorage.getItem("volt-cart"))||{}}catch{}
const categories=["Trottinettes","Accessoires"],photos=["city","pro","helmet","lock"],byId=id=>products.find(p=>p.id===id);
function toast(t){if($("modal")?.open&&$("error")){$("error").textContent=t;return}$("notice").textContent=t;clearTimeout(timer);timer=setTimeout(()=>$("notice").textContent="",2300)}
function persist(){localStorage.setItem("volt-cart",JSON.stringify(cart));$("count").textContent=Object.values(cart).reduce((s,v)=>s+v,0)}
let requestId=crypto.randomUUID();function change(id,d){const p=byId(id);if(!p)return;const n=(cart[id]||0)+d;if(d>0 && n>p.stock){toast("Stock disponible atteint");return}if(n<=0)delete cart[id];else cart[id]=n;requestId=crypto.randomUUID();persist()}
function btn(label,fn,cls="outline"){const b=document.createElement("button");b.textContent=label;b.className=cls;b.onclick=fn;return b}
const meta=p=>JSON.parse(p.meta||"{}"), img=p=>p.photo.startsWith("data:image/")?p.photo:"/photos/"+p.photo+".png";
$("sort").onchange=render; $("available").onchange=render;
const cartSvg='<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="9" cy="20" r="1.5"/><circle cx="18" cy="20" r="1.5"/><path d="M2.5 3.5h3l2.2 11.2a1 1 0 0 0 1 .8h9.6a1 1 0 0 0 1-.8L21 7.5H6.3"/></svg>';
let activeProductId=null;
function render(){const f=$("filters");f.replaceChildren();for(const k of ["Tous",...categories])f.append(btn(k,()=>{filter=k;render()},"pill "+(filter===k?"selected":"")));
const shown=products.filter(p=>meta(p).published!==false && (!$("available").checked || p.stock>0) && (filter==="Tous"||filter===p.category)&&(p.name+" "+p.detail+" "+(meta(p).brand||"")+" "+(meta(p).model||"")).toLowerCase().includes($("query").value.trim().toLowerCase()));
if($("sort").value)shown.sort((a,b)=>$("sort").value==="asc"?a.price-b.price:b.price-a.price);$("results").textContent=shown.length+" article(s)";
$("cards").innerHTML=shown.map(p=>'<article class="card" data-view="'+esc(p.id)+'"><div class="productimage"><img src="'+esc(img(p))+'" alt="'+esc(p.name)+'" decoding="async"><span class="stock '+(p.stock<=2?'low':'')+'">'+(p.stock===0?'Rupture':p.stock<=2?'Stock faible':'En stock')+'</span></div><div class="cardtext"><div class="type">'+(p.category==="Trottinettes"?"TROTTINETTE":"ACCESSOIRE")+'</div><h3>'+esc(p.name)+'</h3><p class="clamp">'+esc(p.detail)+'</p><span class="details">Voir la fiche</span><div class="cardfoot"><strong>'+money(p.price)+'</strong><div class="card-actions"><button type="button" class="buy-card" data-buy="'+esc(p.id)+'" '+(!p.stock?'disabled':'')+'>Acheter</button><button type="button" class="plus" data-id="'+esc(p.id)+'" aria-label="Ajouter '+esc(p.name)+' au panier" title="Ajouter au panier" '+(!p.stock?'disabled':'')+'>'+cartSvg+'</button></div></div></div></article>').join("")||"<p>Aucun produit trouvé.</p>";
for(const card of $("cards").querySelectorAll(".card"))card.onclick=e=>{const buyBtn=e.target.closest("[data-buy]");if(buyBtn){e.stopPropagation();buyNow(byId(buyBtn.dataset.buy),1);return}const addBtn=e.target.closest("[data-id]");if(addBtn){e.stopPropagation();const before=cart[addBtn.dataset.id]||0;change(addBtn.dataset.id,1);if(cart[addBtn.dataset.id]>before)toast("Produit ajouté au panier");return}const p=byId(card.dataset.view);if(p)viewProduct(p)}}
// Keep reads retryable; do not replay a write whose outcome is unknown.
function connectionNotice(show,message){
 let bar=document.getElementById("local-connection-warning");
 if(!bar){bar=document.createElement("div");bar.id="local-connection-warning";bar.setAttribute("role","alert");bar.style.cssText="position:fixed;bottom:16px;left:16px;right:16px;z-index:9999;background:#7f1d1d;color:white;padding:14px;border-radius:10px;box-shadow:0 4px 20px #0003";document.body.append(bar)}
 bar.hidden=!show;bar.style.display=show?"block":"none";
 if(show)bar.textContent=message;
}
let localDesk=location.hostname==="127.0.0.1"||location.hostname==="localhost";
async function apiRequest(url,options={}){
 const reading=!options.method||options.method==="GET";
 let r;
 try{r=await fetch(url,{...options,signal:AbortSignal.timeout(reading?12000:60000)})}
 catch(e){const message=localDesk?"Service local indisponible. Gardez AB Gestion ouvert. Si nécessaire, cliquez sur Redémarrer le service.":"Connexion indisponible. Vérifiez Internet.";
 if(localDesk)connectionNotice(true,message);
 throw Error(message+(reading?"":" Vérifiez si l'opération a été enregistrée avant de la répéter."))}
 let d;try{d=await r.json()}catch{throw Error("Réponse du serveur invalide. Actualisez les données.")}
 if(!r.ok)throw Error(d.error||("Erreur HTTP "+r.status));
 if(localDesk)connectionNotice(false,"");return d;
}
if(localDesk)setInterval(async()=>{try{const r=await fetch("/api/health",{signal:AbortSignal.timeout(4000)});const d=await r.json();if(!r.ok||!d.ok)throw Error();if(managing&&!d.authenticated){connectionNotice(true,"Session expirée. Rouvrez la gestion depuis AB Gestion.");return}connectionNotice(false,"")}catch{connectionNotice(true,"Service local indisponible. Gardez AB Gestion ouvert, puis cliquez sur Redémarrer le service si nécessaire.")}},7000);
async function refresh(){const d=await apiRequest("/api/store");products=d.products;orders=d.orders;isAdmin=d.isAdmin;storeLoaded=true;$("admin").hidden=!isAdmin;persist();render();syncProductFromHash();if(managing)management()}
async function post(b){return apiRequest("/api/store",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify(b)})}
function modal(title,html){$("title").textContent=title;$("body").innerHTML=html;$("error").textContent="";if(!$("modal").open)$("modal").showModal()}
$("close").onclick=()=>$("modal").close();$("query").oninput=render;
function cartEntries(){
 return Object.entries(cart).map(([id,qty])=>({product:byId(id),qty,id}));
}
function basket(){
 const entries=cartEntries();
 modal("Mon panier",entries.length?"":"<p>Votre panier est vide.</p>");
 let total=0,valid=true;
 for(const {product:p,qty,id} of entries){
  const available=p && meta(p).published!==false && p.stock>=qty;
  valid=valid && available;
  const row=document.createElement("article");row.className="basket-row";
  const subtotal=p?p.price*qty:0;total+=subtotal;
  row.innerHTML=(p?'<img src="'+esc(img(p))+'" alt="">':'')+'<div><strong>'+esc(p?.name||"Article indisponible")+'</strong><p class="muted">'+(p?money(p.price)+" / unité":"")+'</p><div class="basket-controls"></div></div><b>'+money(subtotal)+'</b>';
  const controls=row.querySelector(".basket-controls");
  if(p){controls.append(btn("−",()=>{change(id,-1);basket()},"step"),String(qty),btn("+",()=>{change(id,1);basket()},"step"))}
  controls.append(btn("Retirer",()=>{delete cart[id];requestId=crypto.randomUUID();persist();basket()},"remove-item"));
  if(!available){const error=document.createElement("p");error.className="stockflag";error.textContent=p?"Quantité disponible : "+p.stock:"Retirez cet article pour continuer.";row.append(error)}
  $("body").append(row)
 }
 if(entries.length){$("body").insertAdjacentHTML("beforeend",'<div class="order-total"><span>Total des articles</span><strong>'+money(total)+'</strong></div>');const next=btn("Passer commande",checkout,"primary");next.disabled=!valid;$("body").append(next)}
}
$("basket").onclick=basket;
function buyNow(p,qty=1){
 if(!p||meta(p).published===false||p.stock<qty||qty<1){toast("Stock disponible insuffisant");return}
 requestId=crypto.randomUUID();
 checkout([{product:p,qty,id:p.id}]);
}
function checkout(customEntries=null){
 const isDirectBuy=Array.isArray(customEntries);
 const entries=isDirectBuy?customEntries:cartEntries();
 if(!entries.length||entries.some(x=>!x.product||x.qty>x.product.stock||meta(x.product).published===false)){if(isDirectBuy)toast("Stock disponible insuffisant");else basket();return}
 const lines=entries.map(x=>({id:x.id,qty:x.qty,price:x.product.price}));
 const total=lines.reduce((sum,line)=>sum+line.qty*line.price,0);
 const summary='<details class="checkout-summary"><summary>Récapitulatif · '+money(total)+'</summary>'+entries.map(x=>'<p>'+esc(x.product.name)+' × '+x.qty+' · '+money(x.qty*x.product.price)+'</p>').join("")+'</details>';
 modal("Finaliser ma commande",summary+'<form class="fields"><label>Nom et prénom<input name="customer" autocomplete="name" maxlength="100" required></label><label>Numéro de téléphone<input name="phone" type="tel" autocomplete="tel" placeholder="0550 00 00 00" required></label><fieldset id="addr"><legend>Adresse</legend><div class="formgrid"><label>Wilaya<input name="wilaya" autocomplete="address-level1" maxlength="60" required></label><label>Commune<input name="commune" autocomplete="address-level2" maxlength="60" required></label></div><label>Rue, numéro et bâtiment<textarea name="street" autocomplete="street-address" maxlength="170" required></textarea></label></fieldset><p class="muted" id="terms">Paiement à la réception. Le magasin vous contactera pour confirmer votre commande.</p><button class="primary">Confirmer ma commande</button></form>');
 const f=$("body").querySelector("form"),submit=f.querySelector("button");
 f.onsubmit=async e=>{
  e.preventDefault();
  const phone=f.elements.phone.value.replace(/[\s().-]/g,"").replace(/^(?:\+213|00213)/,"0");
  if(!/^0[567]\d{8}$/.test(phone)){$("error").textContent="Vérifiez votre numéro mobile algérien.";return}
  const address=[f.elements.street,f.elements.commune,f.elements.wilaya].map(x=>x.value.trim()).join(", ");
  submit.disabled=true;
  try{
   const res=await post({action:"order",id:requestId,customer:f.elements.customer.value.trim(),phone,mode:"Livraison",address,lines});
   if(!isDirectBuy){cart={};persist()}
   requestId=crypto.randomUUID();
   modal("Commande enregistrée",'<div class="confirmation"><p>Référence de commande</p><strong>'+esc(res.id.slice(0,8).toUpperCase())+'</strong></div><div class="order-total"><span>Total des articles</span><strong>'+money(total)+'</strong></div><p>'+esc(address)+'</p><p class="muted">Le magasin vous contactera au '+esc(phone)+' pour confirmer votre commande.</p>');
   $("body").append(btn("Continuer mes achats",()=>$("modal").close(),"primary"));await refresh().catch(()=>{});
  }catch(err){await refresh().catch(()=>{});$("error").textContent=err.message;if(!isDirectBuy){const back=btn("Revoir mon panier",basket);back.type="button";if(!f.querySelector(".outline"))f.append(back)}submit.disabled=false}
 };
}
function closeProductPage(clearHash=true){
 activeProductId=null;
 if($("product-page"))$("product-page").hidden=true;
 if($("catalogue"))$("catalogue").hidden=false;
 if(clearHash&&location.hash.startsWith("#produit="))history.replaceState(null,"","#catalogue");
}
function syncProductFromHash(){
 if(location.hash.startsWith("#produit=")){
  const id=decodeURIComponent(location.hash.slice(9));
  const p=byId(id);
  if(p&&meta(p).published!==false){viewProduct(p,false);return}
 }
 if(activeProductId){
  const p=byId(activeProductId);
  if(p&&meta(p).published!==false){viewProduct(p,false);return}
  closeProductPage(true);
 }
}
window.addEventListener("hashchange",()=>{if(!managing)syncProductFromHash()});
function switchView(v){managing=v;$("management").hidden=!v;$("store").hidden=v;$("admin").classList.toggle("current",v);$("home").classList.toggle("current",!v);if(v)management();window.scrollTo(0,0)}
$("home").onclick=()=>{closeProductPage(true);switchView(false)};$("admin").onclick=()=>switchView(true);
const generalFields=[["brand","Marque"],["model","Modèle"],["sku","Référence interne / SKU"],["barcode","Code-barres"],["color","Couleur"],["condition","État"],["warranty","Garantie"]];
const scooterFields=[["motor","Puissance (W)"],["range","Autonomie (km)"],["battery","Batterie (V / Ah)"],["speed","Vitesse maximale (km/h)"],["charge","Temps de charge"],["weight","Poids (kg)"],["load","Charge maximale (kg)"],["wheels","Pneus / dimensions"],["brakes","Freinage"]];
const sellingFields=[["cost","Prix d’achat (DA)","number"],["oldPrice","Ancien prix (DA)","number"],["threshold","Seuil d’alerte","number"],["supplier","Fournisseur"]];
const fields=items=>items.map(([k,label,type])=>'<label>'+label+'<input name="'+k+'" type="'+(type||"text")+'" '+(type?"min=0 step=1":"maxlength=200")+'></label>').join("");
function displayFields(p){const m=meta(p);return [...generalFields,...(p.category==="Trottinettes"?scooterFields:[["compatibility","Compatibilité"]])].filter(([k])=>m[k]).map(([k,l])=>'<div><span>'+l+'</span><strong>'+esc(m[k])+'</strong></div>').join("")}
function viewProduct(p,pushHash=true){
 if(!p)return;
 activeProductId=p.id;
 const m=meta(p);
 const targetHash="#produit="+encodeURIComponent(p.id);
 if(pushHash&&location.hash!==targetHash)location.hash=targetHash;
 $("catalogue").hidden=true;
 const page=$("product-page");
 page.hidden=false;
 const oldPrice=Number(m.oldPrice);
 const priceHtml='<strong class="product-price">'+money(p.price)+'</strong>'+(oldPrice>p.price?'<s class="old-price">'+money(oldPrice)+'</s>':'');
 const specsHtml=displayFields(p);
 page.innerHTML='<div class="product-page-top"><button type="button" class="outline" id="back-to-catalog">← Retour au catalogue</button></div><div class="product-page-grid"><div class="gallery product-gallery"><img id="featured" src="'+esc(img(p))+'" alt="'+esc(p.name)+'"><div id="thumbs"></div></div><div class="product-info"><div class="type">'+(p.category==="Trottinettes"?"TROTTINETTE":"ACCESSOIRE")+'</div><h1>'+esc(p.name)+'</h1><div class="product-price-row"><div>'+priceHtml+'</div><span class="stockflag">'+(p.stock>0?p.stock+' disponible(s)':'Rupture de stock')+'</span></div><p class="product-desc">'+esc(p.detail)+'</p><div class="product-actions"><div class="qty-picker" '+(p.stock?'':'hidden')+'><button type="button" class="step" id="qty-minus" aria-label="Diminuer la quantité">−</button><strong id="qty-val">1</strong><button type="button" class="step" id="qty-plus" aria-label="Augmenter la quantité">+</button></div><button type="button" class="primary buy-now" id="buy-now" '+(p.stock?'':'disabled')+'>Acheter</button><button type="button" class="cart-icon-btn" id="add-to-cart" aria-label="Ajouter au panier" title="Ajouter au panier" '+(p.stock?'':'disabled')+'>'+cartSvg+'<span>Ajouter au panier</span></button></div>'+(specsHtml?'<div class="product-specs-block"><h3>Informations et caractéristiques</h3><div class="specs">'+specsHtml+'</div></div>':'')+'</div></div>';
 $("back-to-catalog").onclick=()=>{closeProductPage(true);window.scrollTo(0,0)};
 const allPhotos=[img(p),...(m.photos||[])];
 allPhotos.forEach((src,i)=>{const b=document.createElement("button");b.type="button";b.className="thumb-btn"+(i===0?" active":"");b.setAttribute("aria-label","Photo "+(i+1)+" de "+p.name);b.innerHTML='<img src="'+esc(src)+'" alt="" decoding="async">';b.onclick=()=>{$("featured").src=src;for(const t of $("thumbs").children)t.classList.remove("active");b.classList.add("active")};$("thumbs").append(b)});
 let qty=1;
 if(p.stock>0){
  $("qty-minus").onclick=()=>{if(qty>1){qty--;$("qty-val").textContent=String(qty)}};
  $("qty-plus").onclick=()=>{if(qty<p.stock){qty++;$("qty-val").textContent=String(qty)}else toast("Stock disponible atteint")};
 }
 $("buy-now").onclick=()=>buyNow(p,qty);
 $("add-to-cart").onclick=()=>{const before=cart[p.id]||0;change(p.id,qty);if((cart[p.id]||0)>before)toast("Produit ajouté au panier")};
 window.scrollTo(0,0);
}
let adminTab="Produits",adminQuery="";
function management(){if(!isAdmin)return;const m=$("management");const low=products.filter(p=>p.stock<=Number(meta(p).threshold??2));m.innerHTML='<div class="admin-layout"><aside><div class="kicker">ADMINISTRATION</div><h2>AB Trottinettes 16</h2><div id="tabs"></div><button id="export" class="outline">Exporter CSV</button></aside><section><div class="row"><div><div class="kicker">ESPACE GÉRANT</div><h1>'+adminTab+'</h1></div><button class="primary" id="new">+ Nouvel article</button></div><div class="stats"><article>Références<strong>'+products.length+'</strong></article><article>Unités en stock<strong>'+products.reduce((n,p)=>n+p.stock,0)+'</strong></article><article>Stock faible<strong>'+low.length+'</strong></article><article>Commandes en attente<strong>'+orders.filter(o=>o.status==="Nouvelle").length+'</strong></article></div><div class="row"><h2>'+adminTab+'</h2><input class="adminsearch" id="adminquery" placeholder="Rechercher..." value="'+esc(adminQuery)+'"></div><div id="records"></div></section></div>';for(const tab of ["Produits","Stock faible","Commandes"]){$("tabs").append(btn(tab,()=>{adminTab=tab;adminQuery="";management()},tab===adminTab?"selected":""))}$("new").onclick=()=>product();$("adminquery").oninput=e=>{adminQuery=e.target.value;records()};$("export").onclick=exportCSV;records()}
let adminCategory="Toutes",adminAvailability="Tous",adminSort="name";
function records(){const root=$("records");root.replaceChildren();const q=adminQuery.toLowerCase();if(adminTab==="Commandes"){for(const o of orders.filter(o=>(o.customer+" "+o.phone+" "+o.status+" "+o.id).toLowerCase().includes(q))){const el=document.createElement("article");el.className="box";el.innerHTML='<div class="kicker">'+esc(o.status)+'</div><h3>'+esc(o.customer)+' · '+esc(o.id.slice(0,8).toUpperCase())+'</h3><p>'+esc(o.phone)+' · '+esc(o.mode)+' '+esc(o.address)+'</p><p>'+JSON.parse(o.items).map(l=>esc(l.name)+' × '+l.qty).join(", ")+'</p><strong>'+money(o.total)+'</strong><p class="muted">'+new Date(o.created).toLocaleString("fr-DZ")+'</p>';if(o.status==="Terminée")el.append(btn("Facture",()=>issueInvoice("order",o.id)));for(const status of o.status==="Nouvelle"?["Confirmée","Annulée"]:o.status==="Confirmée"?["Terminée","Annulée"]:[])el.append(btn(status,async()=>{if(status==="Annulée"&&!confirm("Annuler et restaurer le stock ?"))return;try{await post({action:"status",id:o.id,status});await refresh()}catch(e){toast(e.message)}}));root.append(el)}}
else{const items=products.filter(p=>(p.name+" "+p.category+" "+(meta(p).sku||"")+" "+(meta(p).brand||"")+" "+(meta(p).model||"")+" "+(meta(p).barcode||"")).toLowerCase().includes(q)&&(adminTab!=="Stock faible"||p.stock<=Number(meta(p).threshold??2))&&(adminCategory==="Toutes"||p.category===adminCategory)&&(adminAvailability==="Tous"||adminAvailability==="En stock"&&p.stock>0||adminAvailability==="Rupture"&&p.stock===0||adminAvailability==="Brouillon"&&meta(p).published===false));items.sort((a,b)=>adminSort==="stock"?a.stock-b.stock:adminSort==="price"?a.price-b.price:a.name.localeCompare(b.name,"fr"));for(const p of items){const el=document.createElement("div");el.className="inventory";el.innerHTML='<img src="'+esc(img(p))+'"><div><b>'+esc(p.name)+'</b><p class="muted">'+esc(p.category)+' · '+esc(meta(p).sku||"Sans SKU")+'</p></div><div><b>'+money(p.price)+'</b><p class="muted">'+(meta(p).published===false?"Brouillon":"Publié")+'</p></div><div class="'+(p.stock<=Number(meta(p).threshold??2)?"stockflag":"")+'"><b>'+p.stock+'</b><p>unités</p></div>';el.append(btn("Modifier",()=>product(p)));root.append(el)}}if(!root.children.length)root.textContent="Aucun résultat."}
function exportCSV(){const rows=adminTab==="Commandes"?[["Référence","Client","Téléphone","Statut","Total"],...orders.map(o=>[o.id,o.customer,o.phone,o.status,o.total])]:[["Article","Catégorie","SKU","Stock","Prix","Coût"],...products.map(p=>[p.name,p.category,meta(p).sku||"",p.stock,p.price,meta(p).cost||""])];const blob=new Blob(["\ufeff"+rows.map(r=>r.map(v=>'"'+String(v).replace(/^[=+@-]/,"'$&").replaceAll('"','""')+'"').join(";")).join("\n")],{type:"text/csv"});const a=document.createElement("a");a.href=URL.createObjectURL(blob);a.download="AB-"+adminTab+".csv";a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)}
function articleForm() {
  return `<form class="fields productform article-editor">
    <div class="article-layout"><div class="article-inputs">
      <section><h3>Identité de l’article</h3>
        <label>Nom de l’article *<input name="name" required maxlength="100" placeholder="Ex. Xiaomi Electric Scooter 4"></label>
        <div class="formgrid"><label>Catégorie *<select name="category">${categories.map(s=>'<option>'+s+'</option>').join("")}</select></label>
        ${fields([["sku","Référence interne"]])}</div>
        <label>Description *<textarea name="detail" required maxlength="3000" rows="3" placeholder="Décrivez le produit en quelques mots pour vos clients."></textarea></label>
      </section>
      <section><h3>Prix et disponibilité</h3><div class="formgrid">
        <label>Prix de vente (DA) *<input name="price" type="number" min="0" max="99999999" step="1" required></label>
        <label>Quantité en stock *<input name="stock" type="number" min="0" max="999999" step="1" required></label>
        ${fields(sellingFields.filter(([k])=>k==="threshold"))}
        <label>Visibilité<select name="published"><option value="true">Publié dans la boutique</option><option value="false">Brouillon</option></select></label></div>
      </section>
      <section><div class="article-section-title"><h3>Photos du produit</h3><span id="photo-count"></span></div>
        <p class="field-help">La première photo est la couverture du catalogue.</p><div id="uploads"></div>
        <label class="photo-import">Ajouter des photos <small>JPG, PNG ou WebP</small><input id="files" type="file" multiple accept="image/jpeg,image/png,image/webp"></label>
      </section>
      <details><summary>Marque, modèle et garantie</summary><div class="formgrid">${fields(generalFields.filter(([k])=>k!=="sku"))}</div></details>
      <details><summary>Caractéristiques techniques</summary><div class="formgrid" id="tech">${fields(scooterFields)}${fields([["compatibility","Modèles compatibles"]])}</div></details>
      <details><summary>Achat, fournisseur et ancien prix</summary><div class="formgrid">${fields(sellingFields.filter(([k])=>k!=="threshold"))}</div></details>
    </div><div class="article-rail"><section class="article-preview">
      <h3>Aperçu catalogue</h3><div class="preview-image"><img id="preview-photo" alt="Photo de couverture"></div>
      <span id="preview-category"></span><strong id="preview-name"></strong><b id="preview-price"></b>
      <div class="preview-status"><span id="preview-stock"></span><span id="preview-state"></span></div>
    </section></div></div>
    <div class="article-footer"><small>* Champs obligatoires</small><button class="primary save" type="submit">Enregistrer l’article</button></div>
  </form>`;
}

function updateArticlePreview(form, gallery) {
  const values=form.elements;
  const scooter=values.category.value==="Trottinettes";
  const source=gallery[0] || (scooter?"/photos/city.png":"/photos/helmet.png");
  const image=$("preview-photo");
  if(image.getAttribute("src")!==source) image.src=source;
  $("preview-category").textContent=values.category.value;
  $("preview-name").textContent=values.name.value.trim() || "Nom de l’article";
  $("preview-price").textContent=values.price.value!==""?money(Number(values.price.value)):"Prix à définir";
  const qty=Number(values.stock.value);
  $("preview-stock").textContent=qty>0?qty+" en stock":"Rupture de stock";
  $("preview-state").textContent=values.published.value==="true"?"Publié":"Brouillon";
  $("photo-count").textContent=gallery.length+" / 5";
}

function product(p={name:"",detail:"",category:"Trottinettes",photo:"city",price:0,stock:0}){const m=meta(p),gallery=[...(p.id?[img(p)]:[]),...(m.photos||[])];modal(p.id?"Modifier l’article":"Créer un article",articleForm());const f=$("body").querySelector("form");for(const k of ["name","detail","category","price","stock"])f.elements[k].value=p[k];for(const [k] of [...generalFields,...scooterFields,...sellingFields,["compatibility"]])f.elements[k].value=m[k]??"";f.elements.threshold.value=m.threshold??2;f.elements.published.value=String(m.published!==false);function technical(){for(const [k] of scooterFields)f.elements[k].parentElement.hidden=f.elements.category.value!=="Trottinettes";f.elements.compatibility.parentElement.hidden=f.elements.category.value!=="Accessoires"}technical();f.elements.category.onchange=technical;
f.addEventListener("input",()=>updateArticlePreview(f,gallery));f.addEventListener("change",()=>updateArticlePreview(f,gallery));f.addEventListener("invalid",event=>{const group=event.target.closest("details");if(group)group.open=true},true);
function thumbs(){updateArticlePreview(f,gallery);$("uploads").innerHTML="";gallery.forEach((src,i)=>{const el=document.createElement("div");el.innerHTML='<img src="'+esc(src)+'"><span>'+(i===0?"Principale":"Photo "+(i+1))+'</span>';const b=btn("Supprimer",()=>{gallery.splice(i,1);thumbs()});b.type="button";el.append(b);$("uploads").append(el)})}thumbs();$("files").onchange=async()=>{const files=[...$("files").files];if(files.length+gallery.length>5){toast("Maximum 5 photos");return}const save=f.querySelector(".save");save.disabled=true;try{for(const file of files){const prepared=await prepareCatalogPhoto(file);if(prepared){gallery.push(prepared);thumbs()}}}catch(e){$("error").textContent=e.message}finally{save.disabled=false;$("files").value=""}};
f.onsubmit=async e=>{e.preventDefault();const b=Object.fromEntries(new FormData(f));const save=f.querySelector(".save");save.disabled=true;const extra={};for(const [k] of [...generalFields,...scooterFields,...sellingFields,["compatibility"]])extra[k]=b[k];extra.published=b.published==="true";extra.photos=gallery.slice(1).filter(s=>s.startsWith("data:image/"));const photo=gallery[0]?.startsWith("data:image/")?gallery[0]:gallery[0]?.split("/").pop()?.replace(".png","")||(b.category==="Trottinettes"?"city":"helmet");try{await post({action:"product",id:p.id,original:p.stock,name:b.name,detail:b.detail,category:b.category,stock:+b.stock,price:+b.price,photo,meta:extra});await refresh();$("modal").close();toast("Article enregistré")}catch(e){$("error").textContent=e.message}finally{save.disabled=false}}}
refresh().catch(e=>{$("cards").textContent=e.message});
if(!localDesk&&$("cloud-login")){$("cloud-login").hidden=false;$("cloud-login").onclick=()=>{if(isAdmin)switchView(true);else if(typeof openAdminLogin==="function")openAdminLogin()}}
if(!localDesk&&"serviceWorker"in navigator)navigator.serviceWorker.register("/sw.js").catch(()=>{});
