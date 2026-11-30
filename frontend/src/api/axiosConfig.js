import axios from 'axios';

// Usa VITE_API_URL en .env del frontend para apuntar a un backend de red
// (ej. http://192.168.1.10:8000). Así fotos y API funcionan en todos los PCs.
const API_BASE =
  (typeof import.meta !== "undefined" && import.meta.env?.VITE_API_URL) ||
  "http://127.0.0.1:8000";

/** Tiempo máximo para cargas masivas (Excel/CSV): 5 minutos. */
export const TIMEOUT_CARGA_MASIVA = 300000;

const api = axios.create({
  baseURL: API_BASE,
  timeout: 60000,
  headers: {
    'Content-Type': 'application/json',
  },
});

api.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem('token');
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    if (typeof FormData !== 'undefined' && config.data instanceof FormData) {
      if (config.headers) {
        delete config.headers['Content-Type'];
        delete config.headers['content-type'];
      }
    }
    // Si se forzó Content-Type: undefined, quitarlo
    if (config.headers && config.headers['Content-Type'] === undefined) {
      delete config.headers['Content-Type'];
    }
    return config;
  },
  (error) => Promise.reject(error)
);

/**
 * Endpoints públicos de autenticación (login, recuperar, verificar código...).
 * Un 401 aquí significa "correo o contraseña incorrectos", NO "sesión vencida":
 * no se debe recargar la página, el formulario muestra el mensaje.
 */
function esEndpointAutenticacion(url = "") {
  const ruta = String(url).replace(API_BASE, "");
  return /^\/?login(\/|$|\?)/.test(ruta) && !ruta.includes("cambiar-password");
}

api.interceptors.response.use(
  (response) => response,
  (error) => {
    const url = error.config?.url || "";
    if (error.response?.status === 401 && !esEndpointAutenticacion(url)) {
      let eraInstructor = false;
      try {
        const u = JSON.parse(localStorage.getItem('usuario') || 'null');
        eraInstructor = u?.rol === 'Instructor';
      } catch {
        /* ignore */
      }
      localStorage.removeItem('token');
      localStorage.removeItem('usuario');
      const destino = eraInstructor ? '/login-instructor' : '/login';
      if (window.location.pathname !== destino) {
        window.location.href = destino;
      }
    }
    return Promise.reject(error);
  }
);

/**
 * Convierte cualquier error de axios en un texto legible para mostrar en pantalla.
 * - detail string del backend → tal cual
 * - errores de validación (422, detail = lista) → mensajes unidos
 * - sin respuesta (timeout / red) → explicación clara
 */
export function mensajeError(error, porDefecto = "Ocurrió un error. Intenta de nuevo.") {
  if (!error) return porDefecto;
  if (error.esRolIncorrecto && error.message) return error.message;
  const detail = error.response?.data?.detail;
  if (typeof detail === "string" && detail.trim()) return detail;
  if (Array.isArray(detail) && detail.length > 0) {
    const textos = detail
      .map((d) => {
        const campo = Array.isArray(d?.loc) ? d.loc[d.loc.length - 1] : "";
        let msg = d?.msg || "";
        if (campo === "correo" || /email/i.test(msg)) {
          return "Ingresa un correo electrónico válido.";
        }
        msg = msg.replace(/^Value error, /, "");
        return msg;
      })
      .filter(Boolean);
    if (textos.length) return Array.from(new Set(textos)).join(" ");
  }
  if (error.code === "ECONNABORTED" || /timeout/i.test(error.message || "")) {
    return "El servidor tardó demasiado en responder. Intenta de nuevo en un momento.";
  }
  if (!error.response) {
    return "No hay conexión con el servidor. Verifica tu internet o intenta de nuevo en unos segundos (si el servidor estaba inactivo puede tardar en despertar).";
  }
  if (error.response.status === 429) {
    return "Demasiados intentos. Espera unos minutos e intenta de nuevo.";
  }
  return porDefecto;
}

/** Segundos de bloqueo indicados por el backend (cabecera Retry-After) en un 429. */
export function segundosBloqueo(error) {
  if (error?.response?.status !== 429) return 0;
  const h = error.response.headers?.["retry-after"];
  const n = parseInt(h, 10);
  return Number.isFinite(n) && n > 0 ? n : 900;
}

export default api;
