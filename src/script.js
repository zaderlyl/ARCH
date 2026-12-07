import * as THREE from "three";
import { VRButton } from "three/addons/webxr/VRButton.js";

// --- Scène, caméra, rendu ---
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x1a1a2e);

const camera = new THREE.PerspectiveCamera(70, window.innerWidth / window.innerHeight, 0.1, 50);
camera.position.set(0, 1.6, 3); // hauteur des yeux ~1,6 m (hors VR)

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(window.devicePixelRatio);
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.xr.enabled = true; // active WebXR
document.body.appendChild(renderer.domElement);

// Bouton « Enter VR » (affiche aussi si WebXR est indisponible)
document.body.appendChild(VRButton.createButton(renderer));

// --- Lumières ---
scene.add(new THREE.HemisphereLight(0xffffff, 0x444466, 1.2));
const lumiere = new THREE.DirectionalLight(0xffffff, 1);
lumiere.position.set(2, 4, 2);
scene.add(lumiere);

// --- Pièce : sol et grille ---
const sol = new THREE.Mesh(
  new THREE.PlaneGeometry(10, 10),
  new THREE.MeshStandardMaterial({ color: 0x2a2a40 })
);
sol.rotation.x = -Math.PI / 2;
scene.add(sol);
scene.add(new THREE.GridHelper(10, 20, 0x5555aa, 0x333355));

// --- Avatar : SVG dessiné sur un canvas, utilisé comme texture d'un panneau ---
const canvasAvatar = document.createElement("canvas");
canvasAvatar.width = canvasAvatar.height = 512;
const ctxAvatar = canvasAvatar.getContext("2d");
const textureAvatar = new THREE.CanvasTexture(canvasAvatar);
textureAvatar.colorSpace = THREE.SRGBColorSpace;

const panneauAvatar = new THREE.Mesh(
  new THREE.PlaneGeometry(0.6, 0.6),
  new THREE.MeshBasicMaterial({ map: textureAvatar, transparent: true })
);
panneauAvatar.position.set(0, 1.6, -1.5); // à 1,5 m devant, à hauteur des yeux, face au joueur
scene.add(panneauAvatar);

// Redessine le SVG sur le canvas puis met la texture à jour
function dessinerAvatar(url) {
  const image = new Image();
  image.onload = () => {
    ctxAvatar.clearRect(0, 0, 512, 512);
    ctxAvatar.drawImage(image, 0, 0, 512, 512);
    textureAvatar.needsUpdate = true;
  };
  image.src = url;
}
dessinerAvatar("../assets/avatar.svg");

// --- Bouton « Quitter » : panneau fixe sous le visage, visé avec la manette ---
const canvasBouton = document.createElement("canvas");
canvasBouton.width = 400;
canvasBouton.height = 140;
const ctxBouton = canvasBouton.getContext("2d");
ctxBouton.fillStyle = "#8b2e3a";
ctxBouton.beginPath();
ctxBouton.roundRect(4, 4, 392, 132, 30);
ctxBouton.fill();
ctxBouton.fillStyle = "#ffffff";
ctxBouton.font = "bold 64px sans-serif";
ctxBouton.textAlign = "center";
ctxBouton.textBaseline = "middle";
ctxBouton.fillText("Quitter", 200, 74);
const textureBouton = new THREE.CanvasTexture(canvasBouton);
textureBouton.colorSpace = THREE.SRGBColorSpace;

const boutonQuitter = new THREE.Mesh(
  new THREE.PlaneGeometry(0.4, 0.14),
  new THREE.MeshBasicMaterial({ map: textureBouton, transparent: true })
);
boutonQuitter.position.set(0, 1.2, -1.5);
scene.add(boutonQuitter);

// --- Barre de saisie et clavier AZERTY (avec accents) ---
let saisie = ""; // texte tapé en VR
const manettes = [];

const canvasBarre = document.createElement("canvas");
canvasBarre.width = 1200;
canvasBarre.height = 120;
const ctxBarre = canvasBarre.getContext("2d");
const textureBarre = new THREE.CanvasTexture(canvasBarre);
textureBarre.colorSpace = THREE.SRGBColorSpace;
const barreSaisie = new THREE.Mesh(
  new THREE.PlaneGeometry(1.2, 0.12),
  new THREE.MeshBasicMaterial({ map: textureBarre, transparent: true })
);
barreSaisie.position.set(0, 1.05, -1.5);
scene.add(barreSaisie);

function dessinerBarre() {
  ctxBarre.clearRect(0, 0, 1200, 120);
  ctxBarre.fillStyle = "#ffffff";
  ctxBarre.beginPath();
  ctxBarre.roundRect(4, 4, 1192, 112, 24);
  ctxBarre.fill();
  ctxBarre.font = "56px sans-serif";
  ctxBarre.textBaseline = "middle";
  ctxBarre.textAlign = "left";
  if (saisie) {
    ctxBarre.fillStyle = "#1a1a2e";
    let visible = saisie;
    while (ctxBarre.measureText(visible + "|").width > 1120 && visible.length > 1) visible = visible.slice(1);
    ctxBarre.fillText(visible + "|", 40, 64);
  } else {
    ctxBarre.fillStyle = "#999999";
    ctxBarre.fillText("Écris ton message…", 40, 64);
  }
  textureBarre.needsUpdate = true;
}
dessinerBarre();

// Disposition : 4 rangées de 10 touches, puis espace + envoyer (touche = 120 × 100 px)
const touches = [];
["azertyuiop", "qsdfghjklm", "wxcvbnéèêà"].forEach((rangee, r) => {
  [...rangee].forEach((c, i) => touches.push({ label: c, type: "car", valeur: c, x: i * 120, y: r * 100, w: 120, h: 100 }));
});
[..."ùçîô',.?!"].forEach((c, i) => touches.push({ label: c, type: "car", valeur: c, x: i * 120, y: 300, w: 120, h: 100 }));
touches.push({ label: "⌫", type: "effacer", x: 1080, y: 300, w: 120, h: 100 });
touches.push({ label: "Espace", type: "car", valeur: " ", x: 0, y: 400, w: 720, h: 100 });
touches.push({ label: "Envoyer", type: "envoyer", x: 720, y: 400, w: 480, h: 100 });

const canvasClavier = document.createElement("canvas");
canvasClavier.width = 1200;
canvasClavier.height = 500;
const ctxClavier = canvasClavier.getContext("2d");
const textureClavier = new THREE.CanvasTexture(canvasClavier);
textureClavier.colorSpace = THREE.SRGBColorSpace;
const clavier = new THREE.Mesh(
  new THREE.PlaneGeometry(1.2, 0.5),
  new THREE.MeshBasicMaterial({ map: textureClavier, transparent: true })
);
clavier.position.set(0, 0.69, -1.5);
scene.add(clavier);

let toucheSurvolee = null;
function dessinerClavier() {
  ctxClavier.clearRect(0, 0, 1200, 500);
  ctxClavier.font = "bold 48px sans-serif";
  ctxClavier.textAlign = "center";
  ctxClavier.textBaseline = "middle";
  for (const t of touches) {
    const couleurs = { car: "#3a3a66", effacer: "#8b2e3a", envoyer: "#2e7d4f" };
    ctxClavier.fillStyle = t === toucheSurvolee ? "#8c8cff" : couleurs[t.type];
    ctxClavier.beginPath();
    ctxClavier.roundRect(t.x + 5, t.y + 5, t.w - 10, t.h - 10, 14);
    ctxClavier.fill();
    ctxClavier.fillStyle = "#ffffff";
    ctxClavier.fillText(t.label, t.x + t.w / 2, t.y + t.h / 2 + 2);
  }
  textureClavier.needsUpdate = true;
}
dessinerClavier();

// Touche visée par une manette (ou null)
function toucheVisee(manette) {
  pointerDepuis(manette);
  const impact = raycaster.intersectObject(clavier)[0];
  if (!impact) return null;
  const x = impact.uv.x * 1200;
  const y = (1 - impact.uv.y) * 500;
  return touches.find((t) => x >= t.x && x < t.x + t.w && y >= t.y && y < t.y + t.h) ?? null;
}

function appuyerTouche(t) {
  if (t.type === "car") saisie += t.valeur;
  else if (t.type === "effacer") saisie = saisie.slice(0, -1);
  else if (t.type === "envoyer") envoyerSaisie();
  dessinerBarre();
}

// Envoie le texte tapé à ARCH ; la réponse revient par le panneau (sondage de /derniere)
let enAttente = false;
async function envoyerSaisie() {
  const message = saisie.trim();
  if (!message || enAttente) return;
  saisie = "";
  enAttente = true;
  afficherTexte("…");
  try {
    await fetch("/demander", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ message }),
    });
  } catch (e) {
    afficherTexte("Oups, le serveur ne répond pas.");
  }
  enAttente = false;
}

// --- Manettes : rayon visible, la gâchette appuie sur une touche ou sur « Quitter » ---
const raycaster = new THREE.Raycaster();
const matriceManette = new THREE.Matrix4();

// Oriente le rayon de visée dans la direction de la manette
function pointerDepuis(manette) {
  matriceManette.identity().extractRotation(manette.matrixWorld);
  raycaster.ray.origin.setFromMatrixPosition(manette.matrixWorld);
  raycaster.ray.direction.set(0, 0, -1).applyMatrix4(matriceManette);
}

for (let i = 0; i < 2; i++) {
  const manette = renderer.xr.getController(i);
  manette.add(
    new THREE.Line(
      new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 0, -3)]),
      new THREE.LineBasicMaterial({ color: 0xffffff })
    )
  );
  manette.addEventListener("selectstart", () => {
    const touche = toucheVisee(manette);
    if (touche) {
      appuyerTouche(touche);
      return;
    }
    pointerDepuis(manette);
    if (raycaster.intersectObject(boutonQuitter).length > 0) {
      renderer.xr.getSession()?.end();
    }
  });
  scene.add(manette);
  manettes.push(manette);
}

// --- Réponse d'ARCH : panneau de texte au-dessus du visage ---
const canvasTexte = document.createElement("canvas");
canvasTexte.width = 1024;
canvasTexte.height = 320;
const ctxTexte = canvasTexte.getContext("2d");
const textureTexte = new THREE.CanvasTexture(canvasTexte);
textureTexte.colorSpace = THREE.SRGBColorSpace;

const panneauTexte = new THREE.Mesh(
  new THREE.PlaneGeometry(1.2, 0.375),
  new THREE.MeshBasicMaterial({ map: textureTexte, transparent: true })
);
panneauTexte.position.set(0, 2.1, -1.5);
scene.add(panneauTexte);

// Écrit un texte dans le panneau, avec retour à la ligne automatique
function afficherTexte(texte) {
  ctxTexte.clearRect(0, 0, 1024, 320);
  ctxTexte.fillStyle = "rgba(47, 47, 85, 0.9)";
  ctxTexte.beginPath();
  ctxTexte.roundRect(4, 4, 1016, 312, 30);
  ctxTexte.fill();
  ctxTexte.fillStyle = "#ffffff";
  ctxTexte.font = "40px sans-serif";
  ctxTexte.textBaseline = "top";
  const lignes = [];
  let ligne = "";
  for (const mot of texte.split(" ")) {
    const essai = ligne ? `${ligne} ${mot}` : mot;
    if (ctxTexte.measureText(essai).width > 940 && ligne) {
      lignes.push(ligne);
      ligne = mot;
    } else {
      ligne = essai;
    }
  }
  lignes.push(ligne);
  lignes.slice(0, 5).forEach((l, i) => ctxTexte.fillText(l, 40, 30 + i * 52));
  textureTexte.needsUpdate = true;
}
afficherTexte("Écris-moi depuis le Mac !");

// --- Voix d'ARCH : le navigateur bloque le son tant qu'il n'y a pas eu de geste (clic, gâchette) ---
const lecteurVoix = new Audio();
let audioDebloque = false;
function debloquerAudio() {
  if (audioDebloque) return;
  audioDebloque = true;
  lecteurVoix.src = "data:audio/wav;base64,UklGRnQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YVAAAACAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgA==";
  lecteurVoix.play().catch(() => { audioDebloque = false; });
}
document.addEventListener("click", debloquerAudio);
renderer.xr.addEventListener("sessionstart", debloquerAudio);
manettes.forEach((m) => m.addEventListener("selectstart", debloquerAudio));

function jouerVoix(id) {
  lecteurVoix.src = `/voix?id=${id}`;
  lecteurVoix.play().catch(() => {});
}

// Interroge le serveur chaque seconde : on met à jour seulement si la réponse a changé
let cleReponse = null;
let premierSondage = true;
setInterval(async () => {
  try {
    const { id, reponse, voix } = await (await fetch("/derniere", { cache: "no-store" })).json();
    const cle = `${id}|${reponse}`;
    if (reponse && cle !== cleReponse) {
      cleReponse = cle;
      afficherTexte(reponse);
      // pas de lecture de l'ancienne réponse au chargement de la page
      if (voix && !premierSondage) jouerVoix(id);
    }
    premierSondage = false;
  } catch (e) {
    // serveur indisponible : on réessaie au prochain tour
  }
}, 1000);

// --- Boucle de rendu (setAnimationLoop est requis pour la VR) ---
renderer.setAnimationLoop(() => {
  // Surbrillance de la touche visée
  let survol = null;
  for (const m of manettes) survol = survol ?? toucheVisee(m);
  if (survol !== toucheSurvolee) {
    toucheSurvolee = survol;
    dessinerClavier();
  }
  renderer.render(scene, camera);
});

window.addEventListener("resize", () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});
