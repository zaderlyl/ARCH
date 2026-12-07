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

// --- Boucle de rendu (setAnimationLoop est requis pour la VR) ---
renderer.setAnimationLoop(() => {
  renderer.render(scene, camera);
});

window.addEventListener("resize", () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});
