// Refresh auto (développement) : recharge la page quand un fichier de src/ ou assets/ change.
// Le serveur local expose /__version ; on le sonde toutes les secondes.
let derniereVersion = null;

async function verifier() {
  try {
    const reponse = await fetch("/__version", { cache: "no-store" });
    const version = await reponse.text();
    if (derniereVersion !== null && version !== derniereVersion) {
      location.reload();
      return;
    }
    derniereVersion = version;
  } catch (e) {
    // serveur indisponible : on réessaie au prochain tour
  }
}

setInterval(verifier, 1000);
