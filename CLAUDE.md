# ARCH

Agent IA incarné dans un casque Meta Quest, en WebXR (voir README.md).

## Lancer le projet
Depuis la racine du dépôt :
```bash
./scripts/serveur-https.sh
```
URL : https://localhost:8443/src/ (Quest : IP affichée par le script)

## Structure
```
src/        code source (index.html, style.css, script.js)
assets/     images, SVG, sons
scripts/    outils (serveur HTTPS local)
README.md   présentation et feuille de route
```

## Conventions
- kebab-case pour les fichiers, commentaires en français.
- WebXR exige HTTPS : toujours tester via le script serveur.
