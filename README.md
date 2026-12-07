# ARCH

Un agent IA incarné qui vit uniquement à l'intérieur d'un casque VR (Meta Quest), en WebXR.
L'agent est invisible dans le monde réel : il répond, parle, bouge et fait des recherches dans l'espace virtuel.

## Feuille de route
1. Squelette et serveur HTTPS local
2. Scène VR (mode immersif)
3. Avatar SVG plat (panneau flottant)
4. Cerveau : API appelant Claude, personnalité fixe
5. Voix : micro puis réponse parlée
6. Vie propre : mémoire, mouvements, recherche web

## Lancer le projet
```bash
./scripts/serveur-https.sh
```
Sur le PC : https://localhost:8443/src/
Sur le Quest (même Wi-Fi) : l'adresse IP affichée par le script ; accepter l'avertissement du certificat.
