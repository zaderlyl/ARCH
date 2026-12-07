// Page de saisie (sur le Mac) : envoie la question à ARCH, la réponse s'affiche ici et dans la VR.
const journal = document.getElementById("journal");
const formulaire = document.getElementById("formulaire");
const champ = document.getElementById("message");

function ajouter(classe, texte) {
  const p = document.createElement("p");
  p.className = classe;
  p.textContent = texte;
  journal.appendChild(p);
  return p;
}

formulaire.addEventListener("submit", async (e) => {
  e.preventDefault();
  const message = champ.value.trim();
  if (!message) return;
  champ.value = "";
  ajouter("question", `Toi : ${message}`);
  const reponse = ajouter("reponse", "ARCH réfléchit…");
  try {
    const res = await fetch("/demander", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ message }),
    });
    const donnees = await res.json();
    reponse.textContent = `ARCH : ${donnees.reponse ?? "(erreur : " + donnees.erreur + ")"}`;
  } catch (err) {
    reponse.textContent = "ARCH : (le serveur ne répond pas)";
  }
});
