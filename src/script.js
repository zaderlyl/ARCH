import * as THREE from "three";
import { FBXLoader } from "three/addons/loaders/FBXLoader.js";
import { creerEcoute, extraireRequete } from "./micro.js";

// --- Scène, caméra, rendu ---
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x1a1a2e);

const camera = new THREE.PerspectiveCamera(70, window.innerWidth / window.innerHeight, 0.1, 50);
camera.position.set(0, 1.6, 3); // hauteur des yeux ~1,6 m (hors VR)

const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true }); // alpha : laisse voir la pièce réelle (passthrough)
renderer.setClearColor(0x000000, 0);
renderer.setPixelRatio(window.devicePixelRatio);
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.xr.enabled = true; // active WebXR
document.body.appendChild(renderer.domElement);

// Bouton « Entrer en réalité mixte » : session immersive-ar (passthrough du Quest)
let espaceBornes = null; // espace « bounded-floor » : donne la limite de jeu
let zone = null; // limite de jeu dans notre repère : [{ x, z }]
const boutonMixte = document.createElement("button");
boutonMixte.style.cssText = "position:absolute;bottom:20px;left:50%;transform:translateX(-50%);padding:12px 24px;font:16px sans-serif;border:1px solid #fff;border-radius:6px;background:rgba(0,0,0,0.6);color:#fff;cursor:pointer";
boutonMixte.textContent = "Réalité mixte indisponible";
document.body.appendChild(boutonMixte);

if (navigator.xr) {
  navigator.xr.isSessionSupported("immersive-ar").then((ok) => {
    if (!ok) return;
    boutonMixte.textContent = "Entrer en réalité mixte";
    boutonMixte.onclick = async () => {
      const session = await navigator.xr.requestSession("immersive-ar", {
        optionalFeatures: ["local-floor", "bounded-floor", "mesh-detection", "plane-detection", "camera-access"], // origine au sol + maillage de la pièce
      });
      renderer.xr.setReferenceSpaceType("local-floor");
      await renderer.xr.setSession(session);
      console.log("Fonctions XR actives :", (session.enabledFeatures ?? []).join(", "));
      // Zone autorisée : la limite de jeu définie dans le Quest
      try {
        espaceBornes = await session.requestReferenceSpace("bounded-floor");
        console.log("Zone : limite de jeu de", espaceBornes.boundsGeometry.length, "points");
      } catch (e) {
        espaceBornes = null;
        console.log("Zone : limite de jeu indisponible (", e.message, ")");
      }
    };
  });
}

// En réalité mixte : fond transparent et pas de sol virtuel (on voit la vraie pièce)
renderer.xr.addEventListener("sessionstart", () => {
  scene.background = null;
  sol.visible = false;
  grille.visible = false;
  boutonMixte.style.display = "none";
  aPlacer = true;
});
renderer.xr.addEventListener("sessionend", () => {
  scene.background = new THREE.Color(0x1a1a2e);
  sol.visible = true;
  grille.visible = true;
  boutonMixte.style.display = "";
  monde.position.set(0, 0, 0);
  monde.rotation.set(0, 0, 0);
});

// --- Monde d'ARCH : tous les panneaux, replacés devant toi au début de la session ---
// (en réalité mixte, l'origine est celle de la pièce, pas celle de ta tête)
const monde = new THREE.Group();
scene.add(monde);
let aPlacer = false;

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
const grille = new THREE.GridHelper(10, 20, 0x5555aa, 0x333355);
scene.add(grille);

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
monde.add(panneauAvatar);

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
const textureBouton = new THREE.CanvasTexture(canvasBouton);
textureBouton.colorSpace = THREE.SRGBColorSpace;

// Dessine le bouton ; plus clair quand une manette le vise
function dessinerBouton(survole) {
  ctxBouton.clearRect(0, 0, 400, 140);
  ctxBouton.fillStyle = survole ? "#d9485c" : "#8b2e3a";
  ctxBouton.beginPath();
  ctxBouton.roundRect(4, 4, 392, 132, 30);
  ctxBouton.fill();
  ctxBouton.fillStyle = "#ffffff";
  ctxBouton.font = "bold 64px sans-serif";
  ctxBouton.textAlign = "center";
  ctxBouton.textBaseline = "middle";
  ctxBouton.fillText("Quitter", 200, 74);
  textureBouton.needsUpdate = true;
}
dessinerBouton(false);

const boutonQuitter = new THREE.Mesh(
  new THREE.PlaneGeometry(0.4, 0.14),
  new THREE.MeshBasicMaterial({ map: textureBouton, transparent: true })
);
boutonQuitter.position.set(0, 1.2, -1.5);
monde.add(boutonQuitter);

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
monde.add(barreSaisie);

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
monde.add(clavier);

let toucheSurvolee = null;
let boutonSurvole = false;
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
function envoyerSaisie() {
  const message = saisie.trim();
  saisie = "";
  envoyerMessage(message);
}

async function envoyerMessage(message) {
  if (!message || enAttente) return;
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
    } else if (raycaster.intersectObject(boutonMicro).length > 0) {
      basculerMicro();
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
monde.add(panneauTexte);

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

// --- Écoute mains libres : bouton Micro (interrupteur) et mot d'appel « ARCH » ---
const canvasMicro = document.createElement("canvas");
canvasMicro.width = 400;
canvasMicro.height = 140;
const ctxMicro = canvasMicro.getContext("2d");
const textureMicro = new THREE.CanvasTexture(canvasMicro);
textureMicro.colorSpace = THREE.SRGBColorSpace;

let boutonMicroSurvole = false;
function dessinerBoutonMicro() {
  const actif = ecoute.actif;
  ctxMicro.clearRect(0, 0, 400, 140);
  ctxMicro.fillStyle = actif ? (boutonMicroSurvole ? "#3fae6e" : "#2e7d4f") : (boutonMicroSurvole ? "#777777" : "#555555");
  ctxMicro.beginPath();
  ctxMicro.roundRect(4, 4, 392, 132, 30);
  ctxMicro.fill();
  ctxMicro.fillStyle = "#ffffff";
  ctxMicro.font = "bold 56px sans-serif";
  ctxMicro.textAlign = "center";
  ctxMicro.textBaseline = "middle";
  ctxMicro.fillText(actif ? "Micro : ON" : "Micro : OFF", 200, 74);
  textureMicro.needsUpdate = true;
}

const boutonMicro = new THREE.Mesh(
  new THREE.PlaneGeometry(0.4, 0.14),
  new THREE.MeshBasicMaterial({ map: textureMicro, transparent: true })
);
boutonMicro.position.set(0.45, 1.2, -1.5);
monde.add(boutonMicro);

// Une phrase entendue : on la transcrit sur le Mac, puis on ne garde que celles qui commencent par « ARCH »
async function traiterPhrase(wav) {
  try {
    const res = await fetch("/ecouter", { method: "POST", body: wav });
    const { texte, erreur } = await res.json();
    if (erreur) throw new Error(erreur);
    if (!texte) return;
    const requete = extraireRequete(texte);
    console.log("Entendu :", texte, "=>", requete);
    if (requete === null) return; // pas adressé à ARCH
    if (requete === "") afficherTexte("Oui ?");
    else if (donnerOrdres(requete)) {
      // ordre de déplacement ou de regard : traité sans passer par Claude
    } else envoyerMessage(requete);
  } catch (e) {
    afficherTexte("Oups, je n'ai pas réussi à t'entendre.");
  }
}

const ecoute = creerEcoute({ onPhrase: traiterPhrase, onEtat: dessinerBoutonMicro });
dessinerBoutonMicro();

async function basculerMicro() {
  if (ecoute.actif) {
    ecoute.arreter();
    return;
  }
  try {
    await ecoute.demarrer();
  } catch (e) {
    afficherTexte("Micro indisponible : " + e.name);
  }
}

// Le micro est coupé pendant qu'ARCH parle, pour qu'il ne s'entende pas lui-même
lecteurVoix.addEventListener("play", () => ecoute.suspendre(true));
["ended", "pause", "error"].forEach((evt) => lecteurVoix.addEventListener(evt, () => ecoute.suspendre(false)));

// --- Détection de la pièce : maillage fourni par le Quest (sol, murs, meubles, marches) ---
const AFFICHER_PIECE = false; // mettre true pour afficher le maillage de la pièce en fil de fer (test)
const couleursPiece = { floor: 0x33ff66, wall: 0x3399ff, ceiling: 0xaaaaaa };
const materiauxPiece = {};
function materiauPiece(label) {
  const couleur = couleursPiece[label] ?? 0xff9933;
  materiauxPiece[couleur] ??= new THREE.MeshBasicMaterial({ color: couleur, wireframe: true, transparent: true, opacity: 0.5, side: THREE.DoubleSide });
  return materiauxPiece[couleur];
}
const piece = new Map(); // XRMesh -> THREE.Mesh
const plansDetectes = new Map(); // XRPlane -> { label, centre, taille }
let dernierBilan = 0;

// Nombre de plans détectés par étiquette (porte, fenêtre, mur, sol...)
function etiquettesPlans(frame) {
  const compte = {};
  frame.detectedPlanes?.forEach((plan) => {
    const nom = plan.semanticLabel ?? "sans étiquette";
    compte[nom] = (compte[nom] ?? 0) + 1;
  });
  return compte;
}

function majPiece(frame, temps) {
  const maillages = frame.detectedMeshes;
  if (!maillages) return;
  const ref = renderer.xr.getReferenceSpace();
  maillages.forEach((xrMesh) => {
    const pose = frame.getPose(xrMesh.meshSpace, ref);
    if (!pose) return;
    let objet = piece.get(xrMesh);
    if (!objet || objet.userData.modifie !== xrMesh.lastChangedTime) {
      if (objet) {
        objet.geometry.dispose();
      } else {
        objet = new THREE.Mesh(new THREE.BufferGeometry(), materiauPiece(xrMesh.semanticLabel));
        objet.matrixAutoUpdate = false;
        objet.frustumCulled = false;
        objet.visible = AFFICHER_PIECE;
        objet.userData.label = xrMesh.semanticLabel ?? "inconnu";
        scene.add(objet);
        piece.set(xrMesh, objet);
      }
      objet.geometry.setAttribute("position", new THREE.BufferAttribute(xrMesh.vertices, 3));
      objet.geometry.setIndex(new THREE.BufferAttribute(xrMesh.indices, 1));
      objet.userData.modifie = xrMesh.lastChangedTime;
    }
    objet.matrix.fromArray(pose.transform.matrix);
    objet.matrixWorldNeedsUpdate = true;
  });
  // Plans détectés (porte, mur, tableau...) : position au centre et étendue
  const plans = frame.detectedPlanes;
  if (plans) {
    plans.forEach((plan) => {
      const poseP = frame.getPose(plan.planeSpace, ref);
      if (!poseP) return;
      let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
      for (const pt of plan.polygon) {
        minX = Math.min(minX, pt.x); maxX = Math.max(maxX, pt.x);
        minZ = Math.min(minZ, pt.z); maxZ = Math.max(maxZ, pt.z);
      }
      const { x, y, z } = poseP.transform.position;
      plansDetectes.set(plan, {
        label: plan.semanticLabel ?? "",
        centre: new THREE.Vector3(x, y, z),
        taille: new THREE.Vector3(maxX - minX, 0, maxZ - minZ),
      });
    });
    for (const plan of plansDetectes.keys()) if (!plans.has(plan)) plansDetectes.delete(plan);
  }
  // Retire les maillages disparus
  for (const [xrMesh, objet] of piece) {
    if (!maillages.has(xrMesh)) {
      scene.remove(objet);
      objet.geometry.dispose();
      piece.delete(xrMesh);
    }
  }
  // Bilan toutes les 3 s (aide au test)
  if (temps - dernierBilan > 3000) {
    dernierBilan = temps;
    const labels = {};
    for (const o of piece.values()) labels[o.userData.label] = (labels[o.userData.label] ?? 0) + 1;
    console.log("Pièce :", piece.size, "maillages", JSON.stringify(labels), "| plans :", JSON.stringify(etiquettesPlans(frame)));
  }
}

// --- ARCH : robot 3D animé (Quaternius, CC0) posé sur le sol détecté, tourné vers toi ---
const TAILLE_ARCH = 0.5; // hauteur en mètres
const DECALAGE_FACE = 0; // ajuster (en radians) si le robot ne regarde pas dans la bonne direction
const arch = new THREE.Group(); // l'origine est aux pieds
arch.position.set(0, 0, -2);
scene.add(arch);

let mixeur = null;
const actions = {}; // animations par nom court : Idle, Walking, Wave...
let actionCourante = null;

function jouerAnimation(nom) {
  const suivante = actions[nom];
  if (!suivante || suivante === actionCourante) return;
  suivante.reset().fadeIn(0.25).play();
  actionCourante?.fadeOut(0.25);
  actionCourante = suivante;
}

new FBXLoader().load("../assets/modeles/robot.fbx", (modele) => {
  // Met le modèle à la bonne taille, pieds à l'origine
  const boite = new THREE.Box3().setFromObject(modele);
  const echelle = TAILLE_ARCH / (boite.max.y - boite.min.y);
  modele.scale.setScalar(echelle);
  modele.position.y = -boite.min.y * echelle;
  arch.add(modele);
  mixeur = new THREE.AnimationMixer(modele);
  for (const clip of modele.animations) {
    actions[clip.name.split("_").pop()] = mixeur.clipAction(clip);
  }
  console.log("Animations d'ARCH :", Object.keys(actions).join(", "));
  jouerAnimation("Idle");
}, undefined, (erreur) => console.log("Erreur chargement robot :", erreur?.message ?? erreur));

// --- Zone autorisée : ARCH ne sort pas de la limite de jeu ---
let derniereZone = 0;
function majZone(frame, temps) {
  if (!espaceBornes || temps - derniereZone < 2000) return;
  derniereZone = temps;
  const pose = frame.getPose(espaceBornes, renderer.xr.getReferenceSpace());
  if (!pose) return;
  const matrice = new THREE.Matrix4().fromArray(pose.transform.matrix);
  const points = Array.from(espaceBornes.boundsGeometry).map((pt) => {
    const v = new THREE.Vector3(pt.x, 0, pt.z).applyMatrix4(matrice);
    return { x: v.x, z: v.z };
  });
  const premiere = zone === null && points.length >= 3;
  zone = points.length >= 3 ? points : null;
  if (premiere) console.log("Zone : active,", points.length, "points");
}

function pointDansZone(x, z) {
  let dedans = false;
  for (let i = 0, j = zone.length - 1; i < zone.length; j = i++) {
    const a = zone[i];
    const b = zone[j];
    if (a.z > z !== b.z > z && x < ((b.x - a.x) * (z - a.z)) / (b.z - a.z) + a.x) dedans = !dedans;
  }
  return dedans;
}
const dansZone = (x, z) => zone === null || pointDansZone(x, z);

// Raccourcit un trajet pour qu'il s'arrête au bord de la zone ; null si même le début est hors zone
function limiterALaZone(depart, cible) {
  if (dansZone(cible.x, cible.z) || !dansZone(depart.x, depart.z)) return cible;
  for (let t = 0.95; t >= 0.1; t -= 0.05) {
    const x = depart.x + (cible.x - depart.x) * t;
    const z = depart.z + (cible.z - depart.z) * t;
    if (dansZone(x, z)) return { x, z };
  }
  return null;
}

// --- Promenade d'ARCH sur le sol détecté ---
const VITESSE_MARCHE = 0.5; // mètres par seconde
const MARCHE_MAX = 0.45; // plus haute marche franchissable (m)
const raycasterSol = new THREE.Raycaster();
const raycasterObstacle = new THREE.Raycaster();

function surfaces(filtre) {
  const liste = [...piece.values()].filter(filtre);
  liste.forEach((o) => o.updateMatrixWorld(true));
  return liste;
}

// Hauteur du sol sous un point : rayon vers le bas depuis yDepart (le plafond est ignoré)
function hauteurSol(x, z, yDepart, seulementSol = false) {
  let cibles = surfaces((o) => o.userData.label !== "ceiling");
  if (seulementSol) {
    const sols = cibles.filter((o) => o.userData.label === "floor");
    if (sols.length) cibles = sols;
  }
  if (cibles.length === 0) return null;
  raycasterSol.set(new THREE.Vector3(x, yDepart, z), new THREE.Vector3(0, -1, 0));
  const touches = raycasterSol.intersectObjects(cibles, false);
  return touches.length ? touches[0].point.y : null;
}

// Vrai si un mur ou un meuble barre la route juste devant (marches exclues : le sol est ignoré)
function obstacleDevant(x, y, z, dirX, dirZ, distance) {
  const cibles = surfaces((o) => o.userData.label !== "floor" && o.userData.label !== "ceiling");
  if (cibles.length === 0) return false;
  raycasterObstacle.set(new THREE.Vector3(x, y + 0.3, z), new THREE.Vector3(dirX, 0, dirZ));
  raycasterObstacle.far = distance;
  return raycasterObstacle.intersectObjects(cibles, false).length > 0;
}

const horloge = new THREE.Clock();
let archPlace = false;
let etatArch = "attente"; // attente | marche
let finAttente = 0;
let cibleArch = null; // { x, z }
let hauteurCible = 0;
let dernierControle = 0;
let nord = { x: 0, z: -1 }; // direction du nord (fixée au démarrage de la session)

// Vecteurs des points cardinaux : le nord est devant toi au démarrage, l'est est à ta droite
function vecteurCardinal(nom) {
  const est = { x: -nord.z, z: nord.x };
  if (nom === "nord") return { x: nord.x, z: nord.z };
  if (nom === "sud") return { x: -nord.x, z: -nord.z };
  if (nom === "est") return est;
  return { x: -est.x, z: -est.z }; // ouest
}

// Point cardinal dit dans la phrase (« vers le nord », « à l'est ») ou null
function cardinalDit(texte) {
  const m = texte.match(/\b(nord|sud|ouest)\b/) ?? (/\b(?:vers|au|a|direction)\s+(?:le\s+|l\s+)?est\b/.test(texte) ? ["", "est"] : null);
  return m ? vecteurCardinal(m[1]) : null;
}

let versToi = false; // ARCH reste en place un moment après un ordre
let fileOrdres = []; // actions à exécuter l'une après l'autre
let arretDemande = false; // « stop » reçu : ARCH reste calme un moment
let recul = false;
let deviation = 0; // écart (radians) pris pour contourner un obstacle
let deviationReste = 0; // distance restante à parcourir avec cet écart (m)
let essaisContournement = 0; // ARCH marche à reculons (il garde le visage dans le même sens)
let interruption = false; // un nouvel ordre arrive : on arrête l'action en cours
let attenteRotation = false; // ARCH est en train de se tourner pour un ordre
let regard = null; // { angle, jusqua } : direction du regard imposée par un ordre

// Mots français -> étiquettes du scan du Quest
const OBJETS = [
  { mots: /\b(ecran|television|tele|moniteur)\b/, etiquettes: ["screen"], nom: "écran" },
  { mots: /\b(table|bureau)\b/, etiquettes: ["table"], nom: "table" },
  { mots: /\b(canape|sofa)\b/, etiquettes: ["couch"], nom: "canapé" },
  { mots: /\blit\b/, etiquettes: ["bed"], nom: "lit" },
  { mots: /\blampe\b/, etiquettes: ["lamp"], nom: "lampe" },
  { mots: /\bplante\b/, etiquettes: ["plant"], nom: "plante" },
  { mots: /\bporte\b/, etiquettes: ["door frame", "door"], nom: "porte" },
  { mots: /\bfenetre\b/, etiquettes: ["window frame", "window"], nom: "fenêtre" },
  { mots: /\b(etagere|rangement|meuble)\b/, etiquettes: ["storage"], nom: "rangement" },
  { mots: /\b(tableau|cadre)\b/, etiquettes: ["wall art"], nom: "tableau" },
];

const NOMBRES = { un: 1, une: 1, deux: 2, trois: 3, quatre: 4, cinq: 5, six: 6, sept: 7, huit: 8, neuf: 9, dix: 10 };
const DISTANCE_MAX = 10; // mètres

// Distance dite dans la phrase : « 2 mètres », « deux mètres », « 50 centimètres », « demi mètre », « 3 pas »
function distanceDite(texte) {
  const m = texte.match(/(demi|\d+(?:[.,]\d+)?|un|une|deux|trois|quatre|cinq|six|sept|huit|neuf|dix)\s*(?:de\s+)?(metres?|m|centimetres?|cm|pas)\b/);
  if (!m) return null;
  const valeur = m[1] === "demi" ? 0.5 : (NOMBRES[m[1]] ?? parseFloat(m[1].replace(",", ".")));
  const unite = m[2].startsWith("c") ? 0.01 : m[2] === "pas" ? 0.5 : 1;
  return Math.min(valeur * unite, DISTANCE_MAX);
}

// Objet de la pièce portant l'une des étiquettes, le plus proche d'ARCH : { centre, taille } ou null
// (le scan donne des maillages : table, écran... et des plans : porte, mur, tableau...)
function objetLePlusProche(etiquettes) {
  let meilleur = null;
  let meilleureDistance = Infinity;
  const essayer = (centre, taille) => {
    const d = Math.hypot(centre.x - arch.position.x, centre.z - arch.position.z);
    if (d < meilleureDistance) {
      meilleureDistance = d;
      meilleur = { centre, taille };
    }
  };
  for (const o of piece.values()) {
    if (!etiquettes.includes(o.userData.label)) continue;
    o.updateMatrixWorld(true);
    const boite = new THREE.Box3().setFromObject(o);
    essayer(boite.getCenter(new THREE.Vector3()), boite.getSize(new THREE.Vector3()));
  }
  for (const plan of plansDetectes.values()) {
    if (etiquettes.includes(plan.label)) essayer(plan.centre, plan.taille);
  }
  return meilleur;
}

// Transforme un morceau de phrase en action, ou null s'il n'est pas compris
function parserSegment(texte) {
  const objet = OBJETS.find((o) => o.mots.test(texte));
  const distance = distanceDite(texte);
  // Arrêt immédiat
  if (/\b(stop|stoppe|arrete|arretes|arrete toi|ne bouge plus|bouge plus|pause|attends|attend)\b/.test(texte)) return { type: "stop" };
  const cap = cardinalDit(texte);
  const degres = texte.match(/(\d+)\s*degres?/);
  const angleDit = degres ? (parseInt(degres[1], 10) * Math.PI) / 180 : Math.PI / 2;
  if (/\b(demi tour|retourne toi)\b/.test(texte)) return { type: "tourner", angle: Math.PI };
  if (/\bquart de tour\b/.test(texte)) return { type: "tourner", angle: /\bdroite\b/.test(texte) ? -Math.PI / 2 : Math.PI / 2 };
  if (cap && /\b(regarde|regardes|tourne|tournes|oriente)\b/.test(texte)) return { type: "cap", vecteur: cap };
  if (cap && /\b(avance|avances|marche|marches|va|vas|vais|aller|allez|deplace)\b/.test(texte)) {
    return { type: "marcher", vecteur: cap, distance: distance ?? 2 };
  }
  if (/\b(regarde|regardes|tourne|tournes)\b/.test(texte)) {
    if (/\b(derriere|arriere)\b/.test(texte)) return { type: "tourner", angle: Math.PI };
    if (/\bgauche\b/.test(texte)) return { type: "tourner", angle: angleDit };
    if (/\bdroite\b/.test(texte)) return { type: "tourner", angle: -angleDit };
    if (/\bmoi\b/.test(texte)) return { type: "regarderJoueur" };
    if (objet) return { type: "regarderObjet", objet };
    if (/\btourne/.test(texte)) return { type: "tourner", angle: Math.PI };
    return null;
  }
  if (/\b(viens|reviens|approche)\b/.test(texte)) return { type: "venir", distance: distance ?? 1 };
  if (/\b(recule|recules|reculer|en arriere)\b/.test(texte)) return { type: "reculer", distance: distance ?? 1 };
  if (/\b(avance|avances|avancer|marche|marches)\b/.test(texte)) return { type: "marcher", distance: distance ?? 1 };
  if (/\b(va|vas|vais|aller|allez|rends|dirige|deplace)\b/.test(texte)) {
    if (objet) return { type: "aller", objet };
    if (distance !== null && /\bdevant moi\b/.test(texte)) return { type: "devantMoi", distance };
    if (distance !== null && /\bde moi\b/.test(texte)) return { type: "venir", distance };
    if (distance !== null) return { type: "marcher", distance };
  }
  return null;
}

// « Arch, avance de 2 mètres puis tourne à gauche » : renvoie true si la phrase contient des ordres
function donnerOrdres(phrase) {
  const texte = phrase
    .normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
    .replace(/[-']/g, " ");
  const segments = texte.split(
    /\b(?:et\s+)?(?:puis|ensuite|apres ca|apres)\b|\bet\s+(?=(?:avance|recule|tourne|regarde|va|vas|viens|marche|fais)\b)/,
  );
  const actions = [];
  for (const segment of segments) {
    const action = parserSegment(segment);
    if (!action) continue;
    if (action.objet && !objetLePlusProche(action.objet.etiquettes)) {
      afficherTexte(`Je ne détecte aucun objet « ${action.objet.nom} » dans la pièce.`);
      console.log("Ordre : aucun objet", action.objet.etiquettes.join("/"), "détecté");
      continue;
    }
    actions.push(action);
  }
  if (actions.length === 0) return false;
  fileOrdres = actions;
  interruption = true;
  if (actions[0].type === "stop") {
    // Stop : ARCH s'arrête sur place, abandonne la file et reste calme un moment
    fileOrdres = [];
    arretDemande = true;
    afficherTexte("D'accord, je m'arrête.");
    console.log("Ordres : stop");
    return true;
  }
  console.log("Ordres :", actions.map((a) => a.type + (a.distance ? " " + a.distance : "")).join(" > "));
  afficherTexte(actions[0].type === "venir" ? "J'arrive !" : "D'accord !");
  return true;
}

// Lance une action de la file (appelée quand ARCH est libre)
function demarrerAction(action, temps, tete) {
  finAttente = temps + 10000; // après ses ordres, il reste en place un moment
  const dirRegard = arch.rotation.y - DECALAGE_FACE;
  recul = false;
  switch (action.type) {
    case "reculer":
      cibleArch = {
        x: arch.position.x - Math.sin(dirRegard) * action.distance,
        z: arch.position.z - Math.cos(dirRegard) * action.distance,
      };
      recul = true;
      break;
    case "marcher":
      if (action.vecteur) {
        // Marche vers un point cardinal
        cibleArch = {
          x: arch.position.x + action.vecteur.x * action.distance,
          z: arch.position.z + action.vecteur.z * action.distance,
        };
      } else {
        cibleArch = {
          x: arch.position.x + Math.sin(dirRegard) * action.distance,
          z: arch.position.z + Math.cos(dirRegard) * action.distance,
        };
      }
      break;
    case "cap":
      regard = { angle: Math.atan2(action.vecteur.x, action.vecteur.z) + DECALAGE_FACE, jusqua: temps + 15000 };
      attenteRotation = true;
      return;
    case "aller": {
      const o = objetLePlusProche(action.objet.etiquettes);
      if (!o) return;
      // Point du sol à 0,5 m du bord de l'objet, du côté d'ARCH
      const rayon = Math.min(Math.max(o.taille.x, o.taille.z) / 2, 1) + 0.5;
      const dx = arch.position.x - o.centre.x;
      const dz = arch.position.z - o.centre.z;
      const longueur = Math.hypot(dx, dz) || 1;
      cibleArch = { x: o.centre.x + (dx / longueur) * rayon, z: o.centre.z + (dz / longueur) * rayon };
      break;
    }
    case "venir": {
      // Sur la ligne qui va de toi à ARCH, à la distance demandée de toi
      const ex = arch.position.x - tete.x;
      const ez = arch.position.z - tete.z;
      const longueur = Math.hypot(ex, ez) || 1;
      cibleArch = { x: tete.x + (ex / longueur) * action.distance, z: tete.z + (ez / longueur) * action.distance };
      break;
    }
    case "devantMoi": {
      const regardJoueur = renderer.xr.getCamera().getWorldDirection(new THREE.Vector3());
      const longueur = Math.hypot(regardJoueur.x, regardJoueur.z) || 1;
      cibleArch = {
        x: tete.x + (regardJoueur.x / longueur) * action.distance,
        z: tete.z + (regardJoueur.z / longueur) * action.distance,
      };
      break;
    }
    case "tourner":
      regard = { angle: arch.rotation.y + action.angle, jusqua: temps + 15000 };
      attenteRotation = true;
      return;
    case "regarderObjet": {
      const o = objetLePlusProche(action.objet.etiquettes);
      if (!o) return;
      const angle = Math.atan2(o.centre.x - arch.position.x, o.centre.z - arch.position.z) + DECALAGE_FACE;
      regard = { angle, jusqua: temps + 15000 };
      attenteRotation = true;
      return;
    }
    case "regarderJoueur":
      regard = null;
      return;
  }
  // Les actions de déplacement : on ne sort pas de la zone, puis ARCH se met en marche
  const limitee = limiterALaZone(arch.position, cibleArch);
  if (!limitee) {
    afficherTexte("C'est en dehors de ma zone.");
    console.log("Ordre refusé : hors zone");
    return;
  }
  if (limitee !== cibleArch) afficherTexte("Je vais jusqu'au bord de ma zone.");
  cibleArch = limitee;
  deviation = 0;
  essaisContournement = 0;
  regard = null;
  etatArch = "marche";
  versToi = true;
  console.log("ARCH exécute", action.type, cibleArch.x.toFixed(2), cibleArch.z.toFixed(2));
}

// Écart (toujours positif, en radians) entre deux angles
function ecartAngle(a, b) {
  let d = (a - b) % (2 * Math.PI);
  if (d > Math.PI) d -= 2 * Math.PI;
  if (d < -Math.PI) d += 2 * Math.PI;
  return Math.abs(d);
}

function angleVers(actuel, voulu, vitesse) {
  let ecart = ((voulu - actuel + Math.PI) % (2 * Math.PI)) - Math.PI;
  if (ecart < -Math.PI) ecart += 2 * Math.PI;
  return actuel + ecart * Math.min(1, vitesse);
}

// Choisit un point du sol à 1-2,5 m d'ARCH, à 0,8-3,5 m de toi, sans trop de dénivelé
function choisirCible(tete) {
  for (let i = 0; i < 10; i++) {
    const angle = Math.random() * Math.PI * 2;
    const rayon = 1 + Math.random() * 1.5;
    const x = arch.position.x + Math.sin(angle) * rayon;
    const z = arch.position.z + Math.cos(angle) * rayon;
    const distanceJoueur = Math.hypot(x - tete.x, z - tete.z);
    if (distanceJoueur < 0.8 || distanceJoueur > 3.5) continue;
    if (!dansZone(x, z)) continue;
    const y = hauteurSol(x, z, arch.position.y + 1);
    if (y === null || Math.abs(y - arch.position.y) > 1) continue;
    return { x, z };
  }
  return null;
}

// Hauteur du sol si la voie est libre dans cette direction (0,2 m devant), sinon null
function voieLibre(angle) {
  const dirX = Math.sin(angle);
  const dirZ = Math.cos(angle);
  const { x, y, z } = arch.position;
  if (obstacleDevant(x, y, z, dirX, dirZ, 0.3)) return null;
  const ax = x + dirX * 0.2;
  const az = z + dirZ * 0.2;
  // Interdit de sortir de la zone (sauf s'il est déjà dehors : il peut alors rentrer)
  if (dansZone(x, z) && !dansZone(ax, az)) return null;
  const sol = hauteurSol(ax, az, y + MARCHE_MAX + 0.1);
  if (sol === null || Math.abs(sol - y) > MARCHE_MAX) return null;
  return sol;
}

function majArch(temps, dt) {
  const tete = renderer.xr.isPresenting ? renderer.xr.getCamera().position : camera.position;
  mixeur?.update(dt);
  if (!renderer.xr.isPresenting) {
    archPlace = false;
    return;
  }
  // Au début de la session : ARCH apparaît à 2 m devant toi, sur le sol
  if (!archPlace && !aPlacer) {
    const devant = monde.localToWorld(new THREE.Vector3(0, 0, -2));
    const y = hauteurSol(devant.x, devant.z, tete.y, true);
    if (y === null) return; // on attend que le maillage de la pièce arrive
    arch.position.set(devant.x, y, devant.z);
    hauteurCible = y;
    etatArch = "attente";
    finAttente = temps + 2000;
    archPlace = true;
  }
  if (!archPlace) return;

  // Un nouvel ordre arrive : ARCH interrompt ce qu'il faisait
  if (interruption) {
    interruption = false;
    attenteRotation = false;
    etatArch = "attente";
    recul = false;
    finAttente = arretDemande ? temps + 15000 : 0;
    arretDemande = false;
  }

  const versJoueur = Math.atan2(tete.x - arch.position.x, tete.z - arch.position.z) + DECALAGE_FACE;

  if (etatArch === "attente") {
    jouerAnimation("Idle");
    // Il regarde dans la direction ordonnée, sinon vers toi
    const angleVoulu = regard && temps < regard.jusqua ? regard.angle : versJoueur;
    arch.rotation.y = angleVers(arch.rotation.y, angleVoulu, 5 * dt);
    if (attenteRotation && ecartAngle(angleVoulu, arch.rotation.y) < 0.1) {
      attenteRotation = false;
    }
    if (!attenteRotation && fileOrdres.length) {
      demarrerAction(fileOrdres.shift(), temps, tete);
    } else if (!attenteRotation && temps > finAttente) {
      cibleArch = choisirCible(tete);
      if (cibleArch) {
        etatArch = "marche";
        versToi = false;
        regard = null;
        deviation = 0;
        essaisContournement = 0;
        console.log("ARCH marche vers", cibleArch.x.toFixed(2), cibleArch.z.toFixed(2));
      } else {
        finAttente = temps + 1000;
      }
    }
  } else {
    const dx = cibleArch.x - arch.position.x;
    const dz = cibleArch.z - arch.position.z;
    const distance = Math.hypot(dx, dz);
    const arrete = (raison) => {
      console.log("ARCH s'arrête :", raison);
      etatArch = "attente";
      // Après « viens », il reste près de toi un moment avant de repartir
      finAttente = temps + (versToi ? 10000 : 1500 + Math.random() * 3000);
      versToi = false;
      recul = false;
      deviation = 0;
    };
    if (distance < 0.1) {
      arrete("arrivé");
    } else {
      jouerAnimation("Walking");
      if (actions.Walking) actions.Walking.timeScale = recul ? -1 : 1; // à reculons : animation à l'envers
      const cap = Math.atan2(dx, dz); // direction directe vers la cible
      // Contrôle du terrain devant (10 fois par seconde) : mur, meuble, trou, marche haute, bord de la zone
      if (temps - dernierControle > 100) {
        dernierControle = temps;
        const y = voieLibre(cap + deviation);
        if (y !== null) {
          hauteurCible = y;
          if (deviationReste <= 0) deviation = 0;
        } else {
          // Route barrée : on essaie de partir de côté, de plus en plus fort
          let trouve = false;
          for (const delta of [0.52, -0.52, 1.05, -1.05, 1.57, -1.57, 2.1, -2.1]) {
            const yAlt = voieLibre(cap + delta);
            if (yAlt !== null) {
              deviation = delta;
              deviationReste = 0.6;
              hauteurCible = yAlt;
              trouve = true;
              break;
            }
          }
          essaisContournement++;
          if (!trouve || essaisContournement > 12) {
            arrete("bloqué");
            return;
          }
        }
      }
      const angle = cap + deviation;
      const dirX = Math.sin(angle);
      const dirZ = Math.cos(angle);
      if (!recul) arch.rotation.y = angleVers(arch.rotation.y, angle + DECALAGE_FACE, 8 * dt);
      const pas = Math.min(VITESSE_MARCHE * dt, distance);
      arch.position.x += dirX * pas;
      arch.position.z += dirZ * pas;
      if (deviation !== 0) {
        deviationReste -= pas;
        if (deviationReste <= 0) deviation = 0;
      }
    }
  }
  // La hauteur suit le sol en douceur (montée de marches)
  arch.position.y += (hauteurCible - arch.position.y) * Math.min(1, 10 * dt);
}

// --- Boussole : panneau à gauche du visage ---
// Les lettres N E S O tournent avec ton regard ; en haut, la direction où tu regardes ;
// le triangle orange indique où regarde ARCH.
const canvasBoussole = document.createElement("canvas");
canvasBoussole.width = canvasBoussole.height = 256;
const ctxBoussole = canvasBoussole.getContext("2d");
const textureBoussole = new THREE.CanvasTexture(canvasBoussole);
textureBoussole.colorSpace = THREE.SRGBColorSpace;
const boussole = new THREE.Mesh(
  new THREE.PlaneGeometry(0.3, 0.3),
  new THREE.MeshBasicMaterial({ map: textureBoussole, transparent: true })
);
boussole.position.set(-0.45, 1.2, -1.5);
monde.add(boussole);

// Cap (radians, 0 = nord, positif vers l'est) d'un vecteur du sol
function capDe(x, z) {
  const est = vecteurCardinal("est");
  return Math.atan2(x * est.x + z * est.z, x * nord.x + z * nord.z);
}

let derniereBoussole = 0;
function majBoussole(temps) {
  if (temps - derniereBoussole < 200) return;
  derniereBoussole = temps;
  const regardJoueur = (renderer.xr.isPresenting ? renderer.xr.getCamera() : camera).getWorldDirection(new THREE.Vector3());
  const capJoueur = capDe(regardJoueur.x, regardJoueur.z);
  const capArch = capDe(Math.sin(arch.rotation.y - DECALAGE_FACE), Math.cos(arch.rotation.y - DECALAGE_FACE));
  const c = ctxBoussole;
  const centre = 128;
  const rayon = 92;
  c.clearRect(0, 0, 256, 256);
  c.fillStyle = "rgba(10, 10, 30, 0.75)";
  c.beginPath();
  c.arc(centre, centre, 120, 0, Math.PI * 2);
  c.fill();
  c.strokeStyle = "#8888cc";
  c.lineWidth = 3;
  c.stroke();
  // Lettres cardinales
  c.font = "bold 34px sans-serif";
  c.textAlign = "center";
  c.textBaseline = "middle";
  [["N", 0, "#ff5555"], ["E", Math.PI / 2, "#ffffff"], ["S", Math.PI, "#ffffff"], ["O", -Math.PI / 2, "#ffffff"]].forEach(([lettre, cap, couleur]) => {
    const phi = cap - capJoueur;
    c.fillStyle = couleur;
    c.fillText(lettre, centre + Math.sin(phi) * rayon, centre - Math.cos(phi) * rayon);
  });
  // Ton regard : repère fixe en haut
  c.fillStyle = "#ffffff";
  c.beginPath();
  c.moveTo(centre, 8);
  c.lineTo(centre - 10, 28);
  c.lineTo(centre + 10, 28);
  c.fill();
  // Direction d'ARCH
  const phiArch = capArch - capJoueur;
  c.save();
  c.translate(centre, centre);
  c.rotate(phiArch);
  c.fillStyle = "#ff9933";
  c.beginPath();
  c.moveTo(0, -52);
  c.lineTo(-16, 18);
  c.lineTo(16, 18);
  c.closePath();
  c.fill();
  c.restore();
  textureBoussole.needsUpdate = true;
}

// --- Test de la caméra du casque (WebXR camera-access) ---
let testCameraFait = false;
function testerCamera(frame) {
  const session = renderer.xr.getSession();
  const actif = (session?.enabledFeatures ?? []).includes("camera-access");
  const pose = frame.getViewerPose(renderer.xr.getReferenceSpace());
  if (!pose) return; // on réessaie à l'image suivante
  testCameraFait = true;
  console.log("Caméra : fonction active =", actif);
  pose.views.forEach((vue, i) => {
    const camera = vue.camera;
    console.log("Caméra : vue", i, camera ? `image ${camera.width}x${camera.height}` : "aucune image");
  });
  console.log("Caméra : XRWebGLBinding.getCameraImage =", typeof XRWebGLBinding !== "undefined" && "getCameraImage" in XRWebGLBinding.prototype);
}
renderer.xr.addEventListener("sessionstart", () => { testCameraFait = false; });
renderer.xr.addEventListener("sessionend", () => { espaceBornes = null; zone = null; });

// --- Boucle de rendu (setAnimationLoop est requis pour la VR) ---
renderer.setAnimationLoop((temps, frame) => {
  if (frame) majPiece(frame, temps);
  majArch(temps, Math.min(horloge.getDelta(), 0.1));
  if (frame) majZone(frame, temps);
  majBoussole(temps);
  if (frame && !testCameraFait) testerCamera(frame);
  // Place le monde devant la tête, orienté comme ton regard (une seule fois par session)
  if (aPlacer && renderer.xr.isPresenting) {
    const tete = renderer.xr.getCamera();
    if (tete.position.y > 0.3) {
      const direction = new THREE.Vector3();
      tete.getWorldDirection(direction);
      monde.position.set(tete.position.x, 0, tete.position.z);
      monde.rotation.y = Math.atan2(-direction.x, -direction.z);
      monde.updateMatrixWorld(true);
      // Le nord est la direction de ton regard à l'entrée en réalité mixte
      const norme = Math.hypot(direction.x, direction.z) || 1;
      nord = { x: direction.x / norme, z: direction.z / norme };
      aPlacer = false;
    }
  }
  // Surbrillance de la touche visée
  let survol = null;
  for (const m of manettes) survol = survol ?? toucheVisee(m);
  if (survol !== toucheSurvolee) {
    toucheSurvolee = survol;
    dessinerClavier();
  }
  // Surbrillance du bouton Quitter
  const boutonVise = manettes.some((m) => {
    pointerDepuis(m);
    return raycaster.intersectObject(boutonQuitter).length > 0;
  });
  if (boutonVise !== boutonSurvole) {
    boutonSurvole = boutonVise;
    dessinerBouton(boutonVise);
  }
  // Surbrillance du bouton Micro
  const microVise = manettes.some((m) => {
    pointerDepuis(m);
    return raycaster.intersectObject(boutonMicro).length > 0;
  });
  if (microVise !== boutonMicroSurvole) {
    boutonMicroSurvole = microVise;
    dessinerBoutonMicro();
  }
  renderer.render(scene, camera);
});

window.addEventListener("resize", () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});
