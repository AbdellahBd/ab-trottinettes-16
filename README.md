# AB Trottinettes 16

Boutique publique et API de synchronisation Windows. Les fichiers `cloudflare/` contiennent le Worker et les migrations SQLite D1. Les fichiers `public/` contiennent les sources de l'interface.

Configurer une base D1 du proprietaire, appliquer les migrations dans leur ordre, renseigner son ID dans cloudflare/wrangler.jsonc, deployer le Worker et definir AB_SYNC_KEY comme secret Cloudflare. Ne jamais enregistrer la cle dans Git. Le domaine et la cle doivent ensuite etre configures dans l'application Windows.
