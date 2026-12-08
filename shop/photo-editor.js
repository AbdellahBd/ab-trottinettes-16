async function prepareCatalogPhoto(file) {
  if (!["image/jpeg","image/png","image/webp"].includes(file.type)) throw Error("Choisissez une photo JPG, PNG ou WebP.");
  if (file.size > 30 * 1024 * 1024) throw Error("Cette photo dépasse 30 Mo. Choisissez une version plus petite.");
  let bitmap;
  try { bitmap = await createImageBitmap(file); }
  catch { throw Error("Cette photo est illisible. Essayez une autre image."); }
  const editor = document.createElement("dialog");
  editor.className = "photo-editor";
  editor.setAttribute("aria-label","Préparer la photo du catalogue");
  editor.innerHTML = `<form method="dialog"><h2>Préparer la photo</h2>
    <p>Cadrez le produit entier. Pour un rendu régulier, photographiez-le sur un fond uni, près d’une fenêtre.</p>
    <canvas width="900" height="900" aria-label="Aperçu de la photo carrée"></canvas>
    <div class="photo-options">
    <label>Zoom<input name="zoom" type="range" min="75" max="240" value="100"></label>
    <label>Luminosité<input name="light" type="range" min="70" max="145" value="100"></label>
    <label>Position horizontale<input name="x" type="range" min="-50" max="50" value="0"></label>
    <label>Position verticale<input name="y" type="range" min="-50" max="50" value="0"></label>
    </div><div class="photo-actions"><button type="button" name="rotate">Pivoter de 90°</button>
    <button type="reset">Réinitialiser</button><button value="skip">Ignorer</button>
    <button class="primary" value="apply">Utiliser cette photo</button></div></form>`;
  document.body.append(editor);
  const form = editor.querySelector("form");
  const canvas = editor.querySelector("canvas");
  const ctx = canvas.getContext("2d");
  let rotation = 0;
  function draw() {
    const {zoom,light,x,y} = form.elements;
    const scale = 855 / Math.max(bitmap.width,bitmap.height) * zoom.valueAsNumber / 100;
    ctx.fillStyle = "#fff";
    ctx.fillRect(0,0,900,900);
    ctx.save();
    ctx.translate(450 + x.valueAsNumber * 9,450 + y.valueAsNumber * 9);
    ctx.rotate(rotation * Math.PI / 2);
    ctx.filter = "brightness("+light.value+"%)";
    ctx.drawImage(bitmap,-bitmap.width*scale/2,-bitmap.height*scale/2,bitmap.width*scale,bitmap.height*scale);
    ctx.restore();
  }
  form.oninput = draw;
  form.elements.rotate.onclick = () => { rotation++; draw(); };
  form.onreset = () => { rotation=0; requestAnimationFrame(draw); };
  try {
    draw();
    const closed = new Promise(resolve => editor.addEventListener("close",resolve,{once:true}));
    editor.showModal();
    await closed;
    if (editor.returnValue !== "apply") return null;
    for (const quality of [.86,.74,.62,.5,.38]) {
      const result = canvas.toDataURL("image/jpeg",quality);
      if (result.length<=550000) return result;
    }
    throw Error("Image trop détaillée. Essayez un cadrage plus serré.");
  } finally { editor.remove(); bitmap.close(); }
}
