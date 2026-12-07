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
import http.server, ssl, sys
certs, port = sys.argv[1], int(sys.argv[2])
ctx = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
ctx.load_cert_chain(f"{certs}/cert.pem", f"{certs}/key.pem")
srv = http.server.ThreadingHTTPServer(("0.0.0.0", port), http.server.SimpleHTTPRequestHandler)
srv.socket = ctx.wrap_socket(srv.socket, server_side=True)
srv.serve_forever()
PY
