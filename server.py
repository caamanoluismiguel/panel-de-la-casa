#!/usr/bin/env python3
"""Ayudante de la casa para el panel: corre en un computador de la red (Mac o Linux).

El panel funciona sin él: tareas, mensajes, fotos, clima y números vienen del
script de Google. Este ayudante solo sirve para:

  /instalar       página para descargar la app en la tablet
  /panel.apk      la app (la construye android/construir.sh en data/)
  /version.json   la versión más nueva, para que la app avise cuando hay una
  /dispositivos   qué hay conectado al Wi-Fi de la casa
  /api            respaldo: si la tablet no logra hablar con Google, el ayudante pasa la consulta

Sin dependencias: solo la biblioteca estándar de Python 3.9+.
"""
import datetime as dt
import html
import ipaddress
import json
import os
import platform
import re
import subprocess
import threading
import time
import urllib.parse
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

BASE = os.path.dirname(os.path.abspath(__file__))
DATA = os.path.join(BASE, "data")
os.makedirs(DATA, exist_ok=True)


def leer_config():
    ruta = os.path.join(BASE, "config.json")
    if not os.path.exists(ruta):
        ruta = os.path.join(BASE, "config.example.json")
    with open(ruta, encoding="utf-8") as f:
        return json.load(f)


CFG = leer_config()
PUERTO = int(CFG.get("puerto") or CFG.get("port") or 8080)
CACHE = {}


def leer_permitidas():
    """IP (o redes) que pueden usar el ayudante, de config.json → ips_permitidas.

    panel.apk lleva adentro la clave del script, la del Wi-Fi y la de la aspiradora:
    solo la tablet (y quien instale la app) debería poder bajarla.
    """
    redes = []
    for x in CFG.get("ips_permitidas") or []:
        try:
            redes.append(ipaddress.ip_network(str(x).strip(), strict=False))
        except ValueError:
            print("ips_permitidas: no entiendo", repr(x), flush=True)
    return redes


PERMITIDAS = leer_permitidas()


def normalizar_mac(m):
    """aa:bb:c:… → aa:bb:0c:… (macOS quita los ceros de la izquierda); None si no es una MAC."""
    partes = re.split(r"[:-]", str(m).strip().lower())
    if len(partes) != 6 or not all(re.fullmatch(r"[0-9a-f]{1,2}", x) for x in partes):
        return None
    return ":".join(x.zfill(2) for x in partes)


def leer_macs():
    """Identificadores físicos (MAC) que pueden usar el ayudante aunque cambie su IP: config.json → macs_permitidas."""
    macs = set()
    for x in CFG.get("macs_permitidas") or []:
        m = normalizar_mac(x)
        if m:
            macs.add(m)
        else:
            print("macs_permitidas: no entiendo", repr(x), flush=True)
    return macs


MACS = leer_macs()


def mac_de(ip):
    """MAC del equipo que tiene esa IP en la red local, según la tabla ARP del computador."""
    try:
        if platform.system() == "Darwin":
            r = subprocess.run(["arp", "-n", ip], capture_output=True, text=True, timeout=3).stdout
        else:
            with open("/proc/net/arp") as f:
                r = f.read()
            r = "\n".join(l for l in r.splitlines() if l.split()[:1] == [ip])
    except (OSError, subprocess.TimeoutExpired):
        return None
    for m in re.findall(r"(?:[0-9a-fA-F]{1,2}[:-]){5}[0-9a-fA-F]{1,2}", r):
        m = normalizar_mac(m)
        if m and m != "00:00:00:00:00:00" and m != "ff:ff:ff:ff:ff:ff":
            return m
    return None


def ip_permitida(ip):
    if not PERMITIDAS and not MACS:
        return True  # sin listas, como antes (se avisa al arrancar)
    try:
        a = ipaddress.ip_address(ip)
    except ValueError:
        return False
    if a.is_loopback or any(a in r for r in PERMITIDAS):
        return True
    # la tablet cambió de IP: se reconoce por su identificador físico
    return bool(MACS) and a.is_private and mac_de(ip) in MACS


def ahora():
    return dt.datetime.now()


def log(*a):
    print(ahora().strftime("%Y-%m-%d %H:%M:%S"), *a, flush=True)


def leer_url_script():
    """URL del script de Google, de google/despliegue.env (no va en el repositorio)."""
    try:
        with open(os.path.join(BASE, "google", "despliegue.env"), encoding="utf-8") as f:
            for linea in f:
                if linea.startswith("URL_SCRIPT="):
                    return linea.split("=", 1)[1].strip().strip('"')
    except FileNotFoundError:
        pass
    return ""


# ---------------------------------------------------------------- dispositivos en el Wi-Fi
def red_local():
    """(interfaz, ip propia, red /24, puerta de enlace) de la ruta por defecto."""
    if platform.system() == "Darwin":
        r = subprocess.run(["route", "-n", "get", "default"], capture_output=True, text=True, timeout=10).stdout
        iface = re.search(r"interface:\s*(\S+)", r).group(1)
        gw = re.search(r"gateway:\s*(\S+)", r).group(1)
        ip = subprocess.run(["ipconfig", "getifaddr", iface], capture_output=True, text=True, timeout=10).stdout.strip()
    else:
        r = subprocess.run(["ip", "route", "get", "1.1.1.1"], capture_output=True, text=True, timeout=10).stdout
        iface = re.search(r"dev\s+(\S+)", r).group(1)
        gw = re.search(r"via\s+(\S+)", r).group(1)
        ip = re.search(r"src\s+(\S+)", r).group(1)
    return iface, ip, ipaddress.ip_network(ip + "/24", strict=False), gw


def nombre_dns(ip, gw):
    """Nombre que el router le da al equipo (casi todos los routers lo responden)."""
    try:
        r = subprocess.run(["dig", "+short", "+time=1", "+tries=1", "-x", ip, "@" + gw],
                           capture_output=True, text=True, timeout=5).stdout.strip().splitlines()
    except (FileNotFoundError, subprocess.TimeoutExpired):
        return ""
    n = r[0].rstrip(".") if r else ""
    for sufijo in (".lan", ".local", ".home"):
        if n.endswith(sufijo):
            n = n[: -len(sufijo)]
    return n


def actualizar_dispositivos():
    iface, propia, red, gw = red_local()
    espera = ["-W300"] if platform.system() == "Darwin" else ["-W1"]
    ping = lambda h: subprocess.run(["ping", "-c1", *espera, str(h)], capture_output=True, timeout=5)
    with ThreadPoolExecutor(64) as ex:
        list(ex.map(ping, red.hosts()))
    arp = subprocess.run(["arp", "-an"], capture_output=True, text=True, timeout=10).stdout
    ips = set(re.findall(r"\((\d+\.\d+\.\d+\.\d+)\) at [0-9a-f:]+ ", arp))
    ips = {i for i in ips if ipaddress.ip_address(i) in red and not i.endswith(".255")}
    ips.add(propia)
    nombres = CFG.get("nombres_dispositivos", {})
    ocultar = set(CFG.get("ocultar_dispositivos", []))
    lista = []
    for i in sorted(ips, key=lambda x: int(x.split(".")[-1])):
        host = nombre_dns(i, gw)
        nombre = nombres.get(host) or host or "Sin nombre"
        if nombre not in ocultar:
            lista.append({"nombre": nombre, "ip": i, "conocido": host in nombres})
    CACHE["dispositivos"] = {"total": len(lista), "lista": lista, "hora": ahora().strftime("%H:%M")}


def bucle_fondo():
    while True:
        try:
            actualizar_dispositivos()
        except Exception as ex:  # una red rara no debe tumbar el ayudante
            log("dispositivos: fallo", type(ex).__name__, ex)
        time.sleep(180)


# ---------------------------------------------------------------- servidor
def pagina_instalar():
    try:
        with open(os.path.join(DATA, "version.json"), encoding="utf-8") as f:
            ver = html.escape(json.load(f)["nombre"])
    except (FileNotFoundError, KeyError, json.JSONDecodeError):
        ver = "todavía no hay una app construida"
    return (
        '<!DOCTYPE html><html><head><meta charset="utf-8">'
        '<meta name="viewport" content="width=device-width, initial-scale=1"><title>Instalar el panel</title></head>'
        '<body style="background:#F2F2F5;color:#16161A;font-family:sans-serif;text-align:center;padding:40px">'
        '<h2>Instalar el panel</h2><p style="font-size:20px">Última versión: <b>' + ver + '</b></p>'
        '<p>Toca el botón, abre la descarga y elige <b>Instalar</b>.<br>'
        'Para ver la versión que tienes: en el panel, toca la línea del Wi-Fi.</p>'
        '<a href="/panel.apk" style="display:inline-block;background:#0A6CFF;color:#fff;'
        'padding:18px 30px;border-radius:16px;font-size:22px;text-decoration:none">Descargar el panel</a>'
        '</body></html>')


class Manejador(BaseHTTPRequestHandler):
    def log_message(self, fmt, *args):
        ruta = self.path.split("?")[0]
        if ruta in ("/api", "/panel.apk"):   # sin la consulta: ahí viaja la clave
            log(self.client_address[0], ruta, args[1] if len(args) > 1 else "")

    def enviar(self, codigo, cuerpo=b"", tipo="text/html; charset=utf-8", extra=None):
        self.send_response(codigo)
        self.send_header("Content-Type", tipo)
        self.send_header("Content-Length", str(len(cuerpo)))
        self.send_header("Cache-Control", "no-store")
        for k, v in (extra or {}).items():
            self.send_header(k, v)
        self.end_headers()
        if self.command != "HEAD":
            self.wfile.write(cuerpo)

    def archivo(self, nombre, tipo, extra=None):
        ruta = os.path.join(DATA, nombre)
        if not os.path.exists(ruta):
            return self.enviar(404, b"no hay", "text/plain")
        with open(ruta, "rb") as f:
            return self.enviar(200, f.read(), tipo, extra)

    def do_GET(self):
        url = urllib.parse.urlparse(self.path)
        if not ip_permitida(self.client_address[0]):
            log(self.client_address[0], url.path, "rechazado: no está en ips_permitidas ni macs_permitidas")
            return self.enviar(403, b"no permitido", "text/plain")
        if url.path in ("/", "/instalar"):
            return self.enviar(200, pagina_instalar().encode("utf-8"))
        if url.path == "/panel.apk":
            return self.archivo("panel.apk", "application/vnd.android.package-archive",
                                {"Content-Disposition": 'attachment; filename="panel.apk"'})
        if url.path == "/version.json":
            return self.archivo("version.json", "application/json")
        if url.path == "/dispositivos":
            d = CACHE.get("dispositivos") or {"total": 0, "lista": [], "hora": ""}
            return self.enviar(200, json.dumps(d, ensure_ascii=False).encode("utf-8"), "application/json")
        if url.path == "/api":
            destino = leer_url_script()
            if not destino:
                return self.enviar(503, b'{"error":"sin_script"}', "application/json")
            try:
                req = urllib.request.Request(destino + "?" + url.query, headers={"User-Agent": "panel-casa/1"})
                with urllib.request.urlopen(req, timeout=60) as r:
                    return self.enviar(200, r.read(), "application/json")
            except Exception as ex:
                log("api: fallo", type(ex).__name__)
                return self.enviar(502, b'{"error":"google"}', "application/json")
        self.enviar(404, b"no encontrado", "text/plain")


if __name__ == "__main__":
    if not PERMITIDAS and not MACS:
        log("OJO: sin ips_permitidas ni macs_permitidas en config.json, cualquier equipo del Wi-Fi puede bajar "
            "la app (y las claves que lleva adentro). Pon ahí la IP o el identificador físico de la tablet.")
    else:
        log("Solo responde a:", ", ".join([str(r) for r in PERMITIDAS] + [f"{len(MACS)} equipo(s) por identificador físico"] * bool(MACS)))
    threading.Thread(target=bucle_fondo, daemon=True).start()
    srv = ThreadingHTTPServer(("0.0.0.0", PUERTO), Manejador)
    log(f"Ayudante del panel listo: http://<esta-ip>:{PUERTO}/instalar")
    srv.serve_forever()
