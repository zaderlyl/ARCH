// Écoute mains libres : détecte les phrases au micro (volume), les encode en WAV et les passe à onPhrase.
// La détection du mot « ARCH » se fait ensuite sur le texte transcrit (voir extraireRequete).

const SEUIL_VOLUME = 0.02;     // volume (RMS) à partir duquel on considère que quelqu'un parle
const SILENCE_FIN_MS = 1000;   // silence qui termine une phrase
const AVANT_PAROLE_MS = 500;   // audio gardé avant le début détecté, pour ne pas couper le « A » de ARCH
const PAROLE_MIN_MS = 300;     // en dessous, on ignore (claquement, bruit)
const PHRASE_MAX_MS = 15000;   // sécurité : on coupe une phrase trop longue
const TAILLE_BLOC = 4096;

// Encode des blocs Float32 (mono) en fichier WAV 16 bits
function encoderWav(blocs, frequence) {
  const total = blocs.reduce((n, b) => n + b.length, 0);
  const tampon = new ArrayBuffer(44 + total * 2);
  const vue = new DataView(tampon);
  const ecrire = (pos, texte) => [...texte].forEach((c, i) => vue.setUint8(pos + i, c.charCodeAt(0)));
  ecrire(0, "RIFF");
  vue.setUint32(4, 36 + total * 2, true);
  ecrire(8, "WAVEfmt ");
  vue.setUint32(16, 16, true);
  vue.setUint16(20, 1, true);          // PCM
  vue.setUint16(22, 1, true);          // mono
  vue.setUint32(24, frequence, true);
  vue.setUint32(28, frequence * 2, true);
  vue.setUint16(32, 2, true);
  vue.setUint16(34, 16, true);
  ecrire(36, "data");
  vue.setUint32(40, total * 2, true);
  let pos = 44;
  for (const bloc of blocs) {
    for (let i = 0; i < bloc.length; i++, pos += 2) {
      vue.setInt16(pos, Math.max(-1, Math.min(1, bloc[i])) * 0x7fff, true);
    }
  }
  return new Blob([tampon], { type: "audio/wav" });
}

// Crée l'écoute : { demarrer(), arreter(), suspendre(bool), actif }
export function creerEcoute({ onPhrase, onEtat }) {
  let contexte = null;
  let flux = null;
  let actif = false;
  let suspendu = false;
  let avant = [];       // derniers blocs avant la parole
  let phrase = null;    // blocs de la phrase en cours (null = silence)
  let blocsParle = 0;
  let dernierBruit = 0;
  let debutPhrase = 0;

  function traiter(donnees, frequence) {
    if (!actif || suspendu) return;
    const bloc = Float32Array.from(donnees);
    let somme = 0;
    for (let i = 0; i < bloc.length; i++) somme += bloc[i] * bloc[i];
    const volume = Math.sqrt(somme / bloc.length);
    const maintenant = performance.now();
    const blocsAvant = Math.ceil((AVANT_PAROLE_MS / 1000) * frequence / TAILLE_BLOC);

    if (phrase === null) {
      avant.push(bloc);
      if (avant.length > blocsAvant) avant.shift();
      if (volume > SEUIL_VOLUME) {
        phrase = [...avant];
        blocsParle = 1;
        dernierBruit = debutPhrase = maintenant;
      }
      return;
    }

    phrase.push(bloc);
    if (volume > SEUIL_VOLUME) {
      blocsParle++;
      dernierBruit = maintenant;
    }
    const fini = maintenant - dernierBruit > SILENCE_FIN_MS || maintenant - debutPhrase > PHRASE_MAX_MS;
    if (fini) {
      const dureeParole = (blocsParle * TAILLE_BLOC / frequence) * 1000;
      const blocs = phrase;
      phrase = null;
      avant = [];
      if (dureeParole >= PAROLE_MIN_MS) onPhrase(encoderWav(blocs, frequence));
    }
  }

  return {
    get actif() { return actif; },
    async demarrer() {
      flux = await navigator.mediaDevices.getUserMedia({ audio: true });
      contexte = new AudioContext();
      const source = contexte.createMediaStreamSource(flux);
      const processeur = contexte.createScriptProcessor(TAILLE_BLOC, 1, 1);
      processeur.onaudioprocess = (e) => traiter(e.inputBuffer.getChannelData(0), contexte.sampleRate);
      source.connect(processeur);
      processeur.connect(contexte.destination); // requis pour que le processeur tourne (sortie silencieuse)
      actif = true;
      onEtat?.(true);
    },
    arreter() {
      actif = false;
      phrase = null;
      avant = [];
      flux?.getTracks().forEach((t) => t.stop());
      contexte?.close();
      contexte = flux = null;
      onEtat?.(false);
    },
    // Coupe l'écoute le temps qu'ARCH parle, pour qu'il ne s'entende pas lui-même
    suspendre(valeur) {
      suspendu = valeur;
      if (valeur) {
        phrase = null;
        avant = [];
      }
    },
  };
}

// Mot d'appel : accepte « arch » et les variantes de transcription (« à rch », « arche », « arc »…).
// Renvoie la requête sans le mot d'appel (chaîne vide si on a seulement appelé ARCH), ou null si la phrase ne commence pas par ARCH.
const MOT_ARCH = /^[\s,.!?…-]*(?:[aàâ]h?\s*r\s*(?:ch|che|sh|k|que|c)|arch|arche|arc|arque|arsh|ark)\b[\s,.!?…:;-]*/i;
export function extraireRequete(texte) {
  const m = texte.match(MOT_ARCH);
  return m ? texte.slice(m[0].length).trim() : null;
}
