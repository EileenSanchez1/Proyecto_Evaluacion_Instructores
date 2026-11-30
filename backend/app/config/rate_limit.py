"""
Limitador de intentos en memoria (anti fuerza bruta / enumeración de correos).

- Cuenta intentos FALLIDOS por clave (IP, IP+correo, etc.) dentro de una ventana.
- Al superar el máximo, la clave queda bloqueada durante `bloqueo_seg`.
- Funciona igual en local (terminal) y en Render: la IP real se toma de
  X-Forwarded-For cuando el backend está detrás del proxy de Render.

Nota: el estado vive en memoria del proceso. Con un solo worker de uvicorn
(configuración actual de Render y local) es suficiente. Si algún día se usan
varios workers, cada uno lleva su propio conteo (sigue limitando, solo que por
worker).
"""
from __future__ import annotations

import threading
import time
from collections import deque

from fastapi import HTTPException, Request


class LimitadorIntentos:
    def __init__(self, max_intentos: int, ventana_seg: int, bloqueo_seg: int):
        self.max_intentos = max_intentos
        self.ventana_seg = ventana_seg
        self.bloqueo_seg = bloqueo_seg
        self._fallos: dict[str, deque] = {}
        self._bloqueos: dict[str, float] = {}
        self._lock = threading.Lock()

    def _limpiar(self, clave: str, ahora: float) -> None:
        cola = self._fallos.get(clave)
        if cola is not None:
            while cola and ahora - cola[0] > self.ventana_seg:
                cola.popleft()
            if not cola:
                self._fallos.pop(clave, None)
        fin = self._bloqueos.get(clave)
        if fin is not None and fin <= ahora:
            self._bloqueos.pop(clave, None)
            self._fallos.pop(clave, None)

    def segundos_bloqueo(self, clave: str) -> int:
        """Segundos que faltan para desbloquear (0 si no está bloqueada)."""
        with self._lock:
            ahora = time.time()
            self._limpiar(clave, ahora)
            fin = self._bloqueos.get(clave)
            return int(fin - ahora) + 1 if fin else 0

    def registrar_fallo(self, clave: str) -> tuple[int, int]:
        """Registra un fallo. Devuelve (intentos_restantes, segundos_bloqueo)."""
        with self._lock:
            ahora = time.time()
            self._limpiar(clave, ahora)
            cola = self._fallos.setdefault(clave, deque())
            cola.append(ahora)
            if len(cola) >= self.max_intentos:
                self._bloqueos[clave] = ahora + self.bloqueo_seg
                return 0, self.bloqueo_seg
            return self.max_intentos - len(cola), 0

    def reiniciar(self, clave: str) -> None:
        with self._lock:
            self._fallos.pop(clave, None)
            self._bloqueos.pop(clave, None)


def ip_cliente(request: Request) -> str:
    """IP real del cliente (Render/Vercel envían X-Forwarded-For)."""
    xff = request.headers.get("x-forwarded-for") or ""
    if xff:
        return xff.split(",")[0].strip()
    real = request.headers.get("x-real-ip")
    if real:
        return real.strip()
    return request.client.host if request.client else "desconocida"


def id_dispositivo(request: Request) -> str:
    """IP + navegador. Evita que en una red compartida (p. ej. una sede del SENA con
    una sola IP pública) los errores de una persona bloqueen a todo el salón."""
    import hashlib

    ua = request.headers.get("user-agent") or ""
    huella = hashlib.sha256(ua.encode("utf-8", "ignore")).hexdigest()[:12]
    return f"{ip_cliente(request)}|{huella}"


def minutos_texto(segundos: int) -> str:
    minutos = max(1, (int(segundos) + 59) // 60)
    return f"{minutos} minuto" + ("" if minutos == 1 else "s")


def error_bloqueo(segundos: int, mensaje: str) -> HTTPException:
    """HTTP 429 con mensaje claro y cabecera Retry-After."""
    return HTTPException(
        status_code=429,
        detail=f"{mensaje} Intenta de nuevo en {minutos_texto(segundos)}.",
        headers={"Retry-After": str(int(segundos))},
    )


# ── Límites usados por el login ─────────────────────────────────────────────
# Correos de instructor NO registrados: 3 intentos por dispositivo / 15 min → bloqueo 15 min
LIMITE_CORREO_NO_REGISTRADO = LimitadorIntentos(max_intentos=3, ventana_seg=900, bloqueo_seg=900)
# Contraseña incorrecta: 5 intentos por IP+correo / 15 min → bloqueo 15 min
LIMITE_LOGIN_CORREO = LimitadorIntentos(max_intentos=5, ventana_seg=900, bloqueo_seg=900)
# Tope global por IP (evita probar muchos correos distintos aunque cambien de navegador).
# Es alto porque en una sede varias personas comparten la misma IP pública.
LIMITE_LOGIN_IP = LimitadorIntentos(max_intentos=60, ventana_seg=900, bloqueo_seg=900)
# Códigos de verificación (6 dígitos): 5 intentos por IP+correo / 15 min
LIMITE_CODIGO = LimitadorIntentos(max_intentos=5, ventana_seg=900, bloqueo_seg=900)
# Solicitudes de recuperación de contraseña: 5 por IP / 15 min
LIMITE_RECUPERAR = LimitadorIntentos(max_intentos=5, ventana_seg=900, bloqueo_seg=900)
