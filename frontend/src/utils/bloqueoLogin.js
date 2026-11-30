import { useEffect, useState } from "react";

const CLAVE = "login_bloqueo_hasta";

/**
 * Bloqueo temporal del formulario de login cuando el backend responde 429
 * (demasiados intentos). Se guarda en localStorage para que recargar la página
 * no lo salte (el backend igual lo sigue aplicando).
 */
export function useBloqueoLogin() {
  const [hasta, setHasta] = useState(() => {
    const v = Number(localStorage.getItem(CLAVE)) || 0;
    return v > Date.now() ? v : 0;
  });
  const [ahora, setAhora] = useState(() => Date.now());

  useEffect(() => {
    if (!hasta) return undefined;
    const t = setInterval(() => {
      const n = Date.now();
      setAhora(n);
      if (n >= hasta) {
        clearInterval(t);
        localStorage.removeItem(CLAVE);
        setHasta(0);
      }
    }, 1000);
    return () => clearInterval(t);
  }, [hasta]);

  const segundos = hasta ? Math.max(0, Math.ceil((hasta - ahora) / 1000)) : 0;

  const bloquear = (seg) => {
    const n = Date.now();
    const h = n + Math.max(1, seg) * 1000;
    localStorage.setItem(CLAVE, String(h));
    setAhora(n);
    setHasta(h);
  };

  const texto = `${Math.floor(segundos / 60)}:${String(segundos % 60).padStart(2, "0")}`;

  return { bloqueado: segundos > 0, segundos, texto, bloquear };
}
