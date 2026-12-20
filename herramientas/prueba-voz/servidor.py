"""Servidor de la prueba de voz (puerto 8090). Solo para la red de la casa.
GET  /            página para instalar prueba-voz.apk
GET  /eco         mide la ida y vuelta
POST /stt?modelo= audio PCM 16 kHz mono → texto (Whisper en el Mac)
POST /hablar      texto → audio PCM 16 kHz con la voz Paulina del Mac
POST /resultado   guarda el JSON de resultados en resultados/
"""
import json, os, subprocess, tempfile, time, threading, urllib.parse
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import numpy as np
import whisper

AQUI = os.path.dirname(os.path.abspath(__file__))
os.makedirs(os.path.join(AQUI, "resultados"), exist_ok=True)
MODELOS = {n: whisper.load_model(n) for n in ("base", "medium")}
CANDADO = threading.Lock()
print("listo", flush=True)


class M(BaseHTTPRequestHandler):
    def log_message(self, f, *a):
        print(self.command, self.path.split("?")[0], a[1] if len(a) > 1 else "", flush=True)

    def enviar(self, cuerpo, tipo="application/json"):
        self.send_response(200)
        self.send_header("Content-Type", tipo)
        self.send_header("Content-Length", str(len(cuerpo)))
        self.end_headers()
        self.wfile.write(cuerpo)

    def do_GET(self):
        if self.path == "/eco":
            return self.enviar(b"ok", "text/plain")
        if self.path == "/prueba-voz.apk":
            with open(os.path.join(AQUI, "prueba-voz.apk"), "rb") as f:
                return self.enviar(f.read(), "application/vnd.android.package-archive")
        self.enviar('<html><body style="font:22px sans-serif;text-align:center;padding:60px">'
                    '<a href="/prueba-voz.apk" style="background:#0A6CFF;color:#fff;padding:18px 30px;'
                    'border-radius:16px;text-decoration:none">Descargar la prueba de voz</a></body></html>'
                    .encode(), "text/html; charset=utf-8")

    def do_POST(self):
        n = int(self.headers.get("Content-Length", 0))
        cuerpo = self.rfile.read(n)
        url = urllib.parse.urlparse(self.path)
        if url.path == "/stt":
            modelo = urllib.parse.parse_qs(url.query).get("modelo", ["base"])[0]
            audio = np.frombuffer(cuerpo, np.int16).astype(np.float32) / 32768
            t = time.time()
            with CANDADO:
                r = MODELOS.get(modelo, MODELOS["base"]).transcribe(audio, language="es", fp16=False)
            ms = int((time.time() - t) * 1000)
            return self.enviar(json.dumps({"texto": r["text"].strip(), "ms": ms}, ensure_ascii=False).encode())
        if url.path == "/hablar":
            with tempfile.TemporaryDirectory() as d:
                a = os.path.join(d, "v.aiff")
                subprocess.run(["say", "-v", "Paulina", "-o", a, cuerpo.decode("utf-8")], check=True)
                pcm = subprocess.run(["ffmpeg", "-loglevel", "error", "-i", a, "-f", "s16le", "-ar", "16000", "-ac", "1", "-"],
                                     check=True, capture_output=True).stdout
            return self.enviar(pcm, "application/octet-stream")
        if url.path == "/resultado":
            with open(os.path.join(AQUI, "resultados", "ultimo.json"), "wb") as f:
                f.write(cuerpo)
            return self.enviar(b"{}")
        self.send_error(404)


ThreadingHTTPServer(("0.0.0.0", 8090), M).serve_forever()
