import api from '../api/axiosConfig';

/**
 * Lista fichas. Por defecto trae activas e inactivas (el admin necesita ver todas).
 * params: { solo_activas?: boolean }
 * Nota: la barra final evita una redirección 307 del backend que en Render
 * puede salir como http:// y el navegador la bloquea (filtros vacíos).
 */
export const listarFichas = async (params = {}) => {
  const response = await api.get('/fichas/', { params });
  return response.data;
};

export const obtenerFicha = async (id) => {
  const response = await api.get(`/fichas/${id}`);
  return response.data;
};

export const crearFicha = async (datos) => {
  const response = await api.post('/fichas/', datos);
  return response.data;
};

export const actualizarFicha = async (id, datos) => {
  const response = await api.put(`/fichas/${id}`, datos);
  return response.data;
};

/**
 * Elimina la ficha si está vacía; si tiene aprendices/instructores la DESACTIVA.
 * Respuesta: { mensaje, accion: "eliminada" | "desactivada" }
 */
export const eliminarFicha = async (id) => {
  const response = await api.delete(`/fichas/${id}`);
  return response.data;
};

export const desactivarFicha = async (id) => {
  const response = await api.post(`/fichas/${id}/desactivar`);
  return response.data;
};

export const reactivarFicha = async (id) => {
  const response = await api.post(`/fichas/${id}/reactivar`);
  return response.data;
};
