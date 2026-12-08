# AB Trottinettes 16 — sources version 2.2

Projet modifiable avec VS Code. Application Windows + boutique publique Cloudflare Workers + base D1.

## Structure
- shop/ : HTML, CSS, JavaScript de l'interface (gestion, catalogue, photos).
- app/api/store/route.ts : produits et commandes.
- pro.mjs : fonctions de gestion, synchronisation, stock, caisse et facturation.
- local.mjs : serveur local HTTP séparé d'Internet ; access.mjs : authentification ; storage.mjs : sauvegarde.
- lib/ et public/ : modèles, catalogue de démonstration et images.
- drizzle/ : schéma SQLite ; cloudflare/migrations/ : migrations D1.
- installer/ : code C# du lanceur et de l'installateur Windows.
- build.mjs : génère le Worker et les ressources embarquées.
- verification.mjs : tests isolés, aucune modification de la base de production.

## Développement et compilation Windows
Installer Node.js 24+ 64 bits (nodejs.org) et Microsoft Edge. Ouvrir PowerShell dans le dossier du projet.
```powershell
npm test
powershell -ExecutionPolicy Bypass -File .\Construire-Windows.ps1
```
Le fichier build/AB-Trottinettes-16-Installer.exe est généré. Pour tester, utiliser un compte Windows ou une machine virtuelle de test, jamais la base de production sans sauvegarde. Le code ne nécessite pas npm install pour la gestion locale.

## Site web
La boutique du client est https://boutique.ab-trottinettes-16.workers.dev. La configuration Wrangler cible le compte Cloudflare du client et sa base D1 actuelle. Le site reste sur la version déjà déployée tant qu'un changement de serveur n'est pas expressément souhaité. Pour modifier le site : éditer shop/ et app/, exécuter npm test, puis déployer sur son compte avec Wrangler (npx wrangler deploy --config cloudflare/wrangler.jsonc). La clé AB_SYNC_KEY est un secret Cloudflare, jamais à ajouter au dépôt. Ne pas réinitialiser ni recréer la base existante.

## Données et diagnostic
Les données et accès de l'application restent séparés de l'installation : %LOCALAPPDATA%\AB Trottinettes 16\Donnees. Sauvegarder via l'application avant une mise à jour. Le fichier demarrage.log sert au diagnostic ; ne pas partager la base, les clés ni les données personnelles de clients.
En cas d'erreur de service local : garder le lanceur AB Gestion ouvert, cliquer sur Redémarrer le service ; une nouvelle fenêtre de gestion s'ouvre. Fermer l'ancienne fenêtre. Ne pas répéter une écriture sans vérifier si elle a été enregistrée.
