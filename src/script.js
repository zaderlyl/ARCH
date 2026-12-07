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

// --- Manettes : rayon visible, la gâchette sur le bouton termine la session VR ---
const raycaster = new THREE.Raycaster();
const matriceManette = new THREE.Matrix4();

for (let i = 0; i < 2; i++) {
  const manette = renderer.xr.getController(i);
  manette.add(
    new THREE.Line(
      new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 0, -3)]),
      new THREE.LineBasicMaterial({ color: 0xffffff })
    )
  );
  manette.addEventListener("selectstart", () => {
    matriceManette.identity().extractRotation(manette.matrixWorld);
    raycaster.ray.origin.setFromMatrixPosition(manette.matrixWorld);
    raycaster.ray.direction.set(0, 0, -1).applyMatrix4(matriceManette);
    if (raycaster.intersectObject(boutonQuitter).length > 0) {
      renderer.xr.getSession()?.end();
    }
  });
  scene.add(manette);
}

// --- Boucle de rendu (setAnimationLoop est requis pour la VR) ---
renderer.setAnimationLoop(() => {
  renderer.render(scene, camera);
});

window.addEventListener("resize", () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});
