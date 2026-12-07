// Vérifie que le navigateur (PC ou Quest) gère WebXR en mode immersif
const statut = document.getElementById("statut");

if (!navigator.xr) {
  statut.textContent = "WebXR indisponible (HTTPS requis ou navigateur non compatible).";
} else {
  navigator.xr.isSessionSupported("immersive-vr").then((ok) => {
    statut.textContent = ok ? "WebXR disponible : prêt pour la VR." : "Mode immersive-vr non supporté ici.";
  });
}
