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

// --- Repères pour sentir l'échelle (à retirer plus tard) ---
const repere = new THREE.Mesh(
  new THREE.BoxGeometry(0.4, 0.4, 0.4),
  new THREE.MeshStandardMaterial({ color: 0xffb347 })
);
repere.position.set(0, 1.2, -2);
scene.add(repere);

// --- Boucle de rendu (setAnimationLoop est requis pour la VR) ---
renderer.setAnimationLoop(() => {
  repere.rotation.y += 0.01;
  renderer.render(scene, camera);
});

window.addEventListener("resize", () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});
