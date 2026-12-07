#!/bin/bash
# Serveur HTTPS local pour tester WebXR sur le Quest (WebXR exige HTTPS).
# Usage : ./scripts/serveur-https.sh   (depuis la racine du dépôt)

set -e
cd "$(dirname "$0")/.."

CERTS=".certs"
PORT=8443
IP=$(ipconfig getifaddr en0 2>/dev/null || echo "localhost")

# Certificat auto-signé, généré une seule fois (dossier ignoré par git)
if [ ! -f "$CERTS/cert.pem" ]; then
  mkdir -p "$CERTS"
  openssl req -x509 -newkey rsa:2048 -nodes -days 365 \
    -keyout "$CERTS/key.pem" -out "$CERTS/cert.pem" \
    -subj "/CN=arch" \
    -addext "subjectAltName=DNS:localhost,IP:127.0.0.1,IP:$IP"
fi

echo "Sur le PC     : https://localhost:$PORT/src/"
echo "Sur le Quest  : https://$IP:$PORT/src/  (accepter l'avertissement du certificat)"

python3 - "$CERTS" "$PORT" <<'PY'
import http.server, ssl, sys, os, json, subprocess, tempfile
certs, port = sys.argv[1], int(sys.argv[2])

def version_fichiers():
    """Date de modification la plus récente dans src/ et assets/ (sert au refresh auto)."""
    plus_recent = 0
    for dossier in ("src", "assets"):
        for racine, _, fichiers in os.walk(dossier):
            for f in fichiers:
                plus_recent = max(plus_recent, os.stat(os.path.join(racine, f)).st_mtime_ns)
    return str(plus_recent)

PERSONNALITE = os.path.abspath("assets/personnalite.txt")
historique = []  # échanges (question, réponse), gardés en mémoire tant que le serveur tourne
MAX_ECHANGES = 10
etat = {"id": 0, "reponse": "", "voix": False}  # dernière réponse d'ARCH, lue par la page VR
VOIX = "Shelley (Français (France))"  # voix de la commande say
FICHIER_VOIX = os.path.join(tempfile.gettempdir(), "arch-voix.wav")

def generer_voix(texte):
    """Transforme le texte en fichier audio WAV avec la commande say (macOS)."""
    subprocess.run(
        ["say", "-v", VOIX, "-o", FICHIER_VOIX, "--data-format=LEI16@22050", "-f", "-"],
        input=texte, text=True, check=True, timeout=30,
    )

def demander_a_claude(question):
    """Envoie la question à `claude -p` (abonnement, sans outils) avec la personnalité d'ARCH."""
    contexte = "".join(f"Utilisateur : {q}\nARCH : {r}\n\n" for q, r in historique[-MAX_ECHANGES:])
    prompt = (f"Conversation jusqu'ici :\n\n{contexte}" if contexte else "") + f"Utilisateur : {question}\nARCH :"
    resultat = subprocess.run(
        ["claude", "-p", "--system-prompt-file", PERSONNALITE, "--tools", "", "--no-session-persistence"],
        input=prompt, capture_output=True, text=True, timeout=90,
        cwd=tempfile.gettempdir(),  # hors du projet : on ne charge pas son CLAUDE.md
    )
    if resultat.returncode != 0:
        raise RuntimeError(resultat.stderr.strip() or "claude a échoué")
    reponse = resultat.stdout.strip()
    historique.append((question, reponse))
    return reponse

MODELE_WHISPER = os.path.abspath("models/ggml-small.bin")

def transcrire(audio):
    """Transcrit un enregistrement du navigateur (webm, ogg, wav...) en texte avec whisper.cpp."""
    with tempfile.TemporaryDirectory() as dossier:
        entree = os.path.join(dossier, "entree.audio")
        sortie = os.path.join(dossier, "sortie.wav")
        with open(entree, "wb") as f:
            f.write(audio)
        subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", entree, "-ar", "16000", "-ac", "1", sortie],
                       check=True, timeout=30)
        resultat = subprocess.run(
            ["whisper-cli", "-m", MODELE_WHISPER, "-l", "fr", "-nt", "-np", "--prompt", "ARCH, ", "-f", sortie],
            capture_output=True, text=True, timeout=60,
        )
        if resultat.returncode != 0:
            raise RuntimeError(resultat.stderr.strip() or "whisper a échoué")
        return resultat.stdout.strip()

def repondre_json(handler, corps, code):
    donnees = json.dumps(corps, ensure_ascii=False).encode()
    handler.send_response(code)
    handler.send_header("Content-Type", "application/json; charset=utf-8")
    handler.send_header("Content-Length", str(len(donnees)))
    handler.end_headers()
    handler.wfile.write(donnees)

class Handler(http.server.SimpleHTTPRequestHandler):
    def do_POST(self):
        if self.path == "/ecouter":
            try:
                taille = int(self.headers.get("Content-Length", 0))
                repondre_json(self, {"texte": transcrire(self.rfile.read(taille))}, 200)
            except Exception as e:
                repondre_json(self, {"erreur": str(e)}, 500)
            return
        if self.path != "/demander":
            self.send_error(404)
            return
        try:
            taille = int(self.headers.get("Content-Length", 0))
            question = json.loads(self.rfile.read(taille))["message"].strip()
            if not question:
                raise ValueError("message vide")
            etat["id"] += 1
            etat["reponse"] = "…"  # ARCH réfléchit
            etat["voix"] = False
            reponse = demander_a_claude(question)
            try:
                generer_voix(reponse)
                etat["voix"] = True
            except Exception:
                pass  # sans voix, la réponse reste affichée en texte
            etat["reponse"] = reponse
            corps, code = {"reponse": reponse}, 200
        except Exception as e:
            etat["reponse"] = "Oups, je n'ai pas réussi à répondre."
            corps, code = {"erreur": str(e)}, 500
        donnees = json.dumps(corps, ensure_ascii=False).encode()
        self.send_response(code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(donnees)))
        self.end_headers()
        self.wfile.write(donnees)

    def do_GET(self):
        if self.path == "/derniere":
            donnees = json.dumps(etat, ensure_ascii=False).encode()
            self.send_response(200)
            self.send_header("Content-Type", "application/json; charset=utf-8")
            self.send_header("Content-Length", str(len(donnees)))
            self.end_headers()
            self.wfile.write(donnees)
        elif self.path.split("?")[0] == "/voix":
            try:
                with open(FICHIER_VOIX, "rb") as f:
                    donnees = f.read()
            except FileNotFoundError:
                self.send_error(404)
                return
            self.send_response(200)
            self.send_header("Content-Type", "audio/wav")
            self.send_header("Content-Length", str(len(donnees)))
            self.end_headers()
            self.wfile.write(donnees)
        elif self.path == "/__version":
            corps = version_fichiers().encode()
            self.send_response(200)
            self.send_header("Content-Type", "text/plain")
            self.send_header("Cache-Control", "no-store")
            self.send_header("Content-Length", str(len(corps)))
            self.end_headers()
            self.wfile.write(corps)
        else:
            super().do_GET()
    def end_headers(self):
        self.send_header("Cache-Control", "no-store")  # toujours la dernière version des fichiers
        super().end_headers()
    def log_message(self, *args):
        pass  # pas de log, le sondage du refresh auto est bavard

ctx = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
ctx.load_cert_chain(f"{certs}/cert.pem", f"{certs}/key.pem")
srv = http.server.ThreadingHTTPServer(("0.0.0.0", port), Handler)
srv.socket = ctx.wrap_socket(srv.socket, server_side=True)
srv.serve_forever()
PY
