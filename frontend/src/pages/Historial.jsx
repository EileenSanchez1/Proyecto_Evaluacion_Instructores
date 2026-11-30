import { useEffect, useMemo, useState } from "react";
import api, { mensajeError } from "../api/axiosConfig";
import { detalleEvaluacion } from "../services/Reporteservice";
import { listarPeriodos } from "../services/PeriodoService";
import { listarFichas } from "../services/FichaServices";
import {
  etiquetaDesdeValor,
  porcentajeDesdeValor,
  colorDesdePorcentaje,
} from "../utils/escalaEvaluacion";
import { esEvaluacionCerrada } from "../utils/evaluacionEstado";
import "../styles/Evaluaciones.css";

function formatearFecha(fecha) {
  if (!fecha) return "—";
  const f = new Date(fecha);
  if (Number.isNaN(f.getTime())) return String(fecha);
  return f.toLocaleDateString("es-CO", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
}

function Historial() {
  const [historial, setHistorial] = useState([]);
  const [periodos, setPeriodos] = useState([]);
  const [fichas, setFichas] = useState([]);
  const [filtros, setFiltros] = useState({
    periodo_id: "",
    ficha_id: "",
  });
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState("");
  const [detalle, setDetalle] = useState(null);
  const [cargandoDetalle, setCargandoDetalle] = useState(false);

  // Opciones de filtro: TODOS los periodos y fichas (activos e inactivos).
  // 1) endpoint dedicado del admin; 2) respaldo: listados generales.
  useEffect(() => {
    let cancelado = false;
    const cargarFiltros = async () => {
      try {
        const { data } = await api.get("/reportes/historial/filtros");
        if (cancelado) return;
        setPeriodos(Array.isArray(data?.periodos) ? data.periodos : []);
        setFichas(Array.isArray(data?.fichas) ? data.fichas : []);
        return;
      } catch {
        /* respaldo abajo */
      }
      const [p, f] = await Promise.all([
        listarPeriodos().catch(() => []),
        listarFichas().catch(() => []),
      ]);
      if (cancelado) return;
      setPeriodos(Array.isArray(p) ? p : []);
      setFichas(Array.isArray(f) ? f : []);
    };
    cargarFiltros();
    return () => {
      cancelado = true;
    };
  }, []);

  const cargarHistorial = async () => {
    try {
      setCargando(true);
      setError("");
      const params = {};
      if (filtros.periodo_id) params.periodo_id = filtros.periodo_id;
      if (filtros.ficha_id) params.ficha_id = filtros.ficha_id;

      const response = await api.get("/reportes/historial", { params });
      const data = response?.data;
      setHistorial(Array.isArray(data) ? data : []);
    } catch (err) {
      console.error(err);
      setError(mensajeError(err, "No se pudo cargar el historial de evaluaciones."));
      setHistorial([]);
    } finally {
      setCargando(false);
    }
  };

  useEffect(() => {
    cargarHistorial();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filtros.periodo_id, filtros.ficha_id]);

  // Si por algún motivo los listados llegan vacíos, completar las opciones
  // con los periodos/fichas que aparecen en el historial.
  const opcionesPeriodo = useMemo(() => {
    const mapa = new Map();
    periodos.forEach((p) => mapa.set(String(p.id_periodo), p));
    historial.forEach((h) => {
      if (h.id_periodo != null && !mapa.has(String(h.id_periodo))) {
        mapa.set(String(h.id_periodo), { id_periodo: h.id_periodo, nombre: h.periodo });
      }
    });
    return Array.from(mapa.values());
  }, [periodos, historial]);

  const opcionesFicha = useMemo(() => {
    const mapa = new Map();
    fichas.forEach((f) => mapa.set(String(f.id_ficha), f));
    historial.forEach((h) => {
      if (h.id_ficha != null && !mapa.has(String(h.id_ficha))) {
        mapa.set(String(h.id_ficha), {
          id_ficha: h.id_ficha,
          numero_ficha: h.ficha,
          programa: h.programa,
        });
      }
    });
    return Array.from(mapa.values()).sort((a, b) =>
      String(a.numero_ficha).localeCompare(String(b.numero_ficha), "es", { numeric: true })
    );
  }, [fichas, historial]);

  const periodoInactivo = (p) => {
    if (p.activo === false) return true;
    if (p.estado == null) return false;
    return String(p.estado).trim().toLowerCase() !== "activo";
  };

  const manejarCambio = (e) => {
    const { name, value } = e.target;
    setFiltros((prev) => ({ ...prev, [name]: value }));
  };

  const limpiarFiltros = () => setFiltros({ periodo_id: "", ficha_id: "" });

  const verDetalle = async (id) => {
    try {
      setCargandoDetalle(true);
      setDetalle(null);
      const data = await detalleEvaluacion(id);
      setDetalle(data);
    } catch (err) {
      setCargandoDetalle(false);
      alert(mensajeError(err, "No se pudo cargar el detalle."));
    } finally {
      setCargandoDetalle(false);
    }
  };

  const hayFiltros = Boolean(filtros.periodo_id || filtros.ficha_id);

  return (
    <div className="pagina-evaluaciones pagina-historial">
      <div className="historial-encabezado">
        <h1 className="historial-titulo">
          <i className="bi bi-clipboard-check" aria-hidden="true" />
          Evaluaciones
        </h1>
        <p className="historial-subtitulo">
          Consulta el registro completo de evaluaciones del sistema (Administrador y
          Coordinador). Puedes filtrar por periodos y fichas activos o inactivos.
        </p>
      </div>

      {/* Filtros */}
      <div className="historial-filtros">
        <div className="historial-filtro">
          <label htmlFor="filtro-periodo">Periodo</label>
          <select
            id="filtro-periodo"
            name="periodo_id"
            value={filtros.periodo_id}
            onChange={manejarCambio}
          >
            <option value="">Todos los periodos</option>
            {opcionesPeriodo.map((p) => (
              <option key={p.id_periodo} value={p.id_periodo}>
                {p.nombre || `Periodo #${p.id_periodo}`}
                {periodoInactivo(p) ? " (Inactivo)" : ""}
              </option>
            ))}
          </select>
        </div>

        <div className="historial-filtro">
          <label htmlFor="filtro-ficha">Ficha</label>
          <select
            id="filtro-ficha"
            name="ficha_id"
            value={filtros.ficha_id}
            onChange={manejarCambio}
          >
            <option value="">Todas las fichas</option>
            {opcionesFicha.map((f) => (
              <option key={f.id_ficha} value={f.id_ficha}>
                {f.numero_ficha}
                {f.programa ? ` — ${f.programa}` : ""}
                {f.activo === false ? " (Inactiva)" : ""}
              </option>
            ))}
          </select>
        </div>

        {hayFiltros && (
          <button type="button" className="historial-limpiar" onClick={limpiarFiltros}>
            <i className="bi bi-x-circle" /> Limpiar filtros
          </button>
        )}

        {!cargando && (
          <span className="historial-contador">
            {historial.length} {historial.length === 1 ? "evaluación" : "evaluaciones"}
          </span>
        )}
      </div>

      {error && (
        <div className="alerta alerta-error" role="alert">
          <i className="bi bi-exclamation-triangle" />{" "}
          {typeof error === "string" ? error : "Error al cargar el historial."}
        </div>
      )}

      {cargando && (
        <div className="cargando-centrado">
          <div className="spinner" />
          <p>Cargando historial...</p>
        </div>
      )}

      {!cargando && !error && historial.length === 0 && (
        <div className="estado-vacio" style={{ textAlign: "center", padding: 40 }}>
          <h4>No hay evaluaciones registradas</h4>
          <p style={{ color: "#6b7280" }}>
            {hayFiltros
              ? "No hay evaluaciones para los filtros seleccionados."
              : "Cuando los aprendices evalúen instructores, aparecerán aquí."}
          </p>
        </div>
      )}

      {!cargando && historial.length > 0 && (
        <div className="tabla-historial">
          <table className="tabla tabla-historial-responsive">
            <thead>
              <tr>
                <th>ID</th>
                <th>Fecha</th>
                <th>Periodo</th>
                <th>Aprendiz</th>
                <th>Ficha</th>
                <th>Programa</th>
                <th>Instructor</th>
                <th>Estado</th>
                <th>Detalle</th>
              </tr>
            </thead>
            <tbody>
              {historial.map((h) => (
                <tr key={h.id_evaluacion}>
                  <td data-label="ID">#{h.id_evaluacion}</td>
                  <td data-label="Fecha">{formatearFecha(h.fecha)}</td>
                  <td data-label="Periodo">{h.periodo || "—"}</td>
                  <td data-label="Aprendiz">{h.aprendiz || "—"}</td>
                  <td data-label="Ficha">{h.ficha || "—"}</td>
                  <td data-label="Programa">{h.programa || "—"}</td>
                  <td data-label="Instructor">{h.instructor || "—"}</td>
                  <td data-label="Estado">
                    <span
                      className={`badge-estado ${
                        esEvaluacionCerrada(h.estado) ? "evaluado" : "pendiente"
                      }`}
                    >
                      {h.estado || "Pendiente"}
                    </span>
                  </td>
                  <td data-label="Detalle">
                    <button
                      type="button"
                      className="btn-evaluar btn-detalle-historial"
                      onClick={() => verDetalle(h.id_evaluacion)}
                    >
                      <i className="bi bi-eye" />
                      Ver detalle
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {(detalle || cargandoDetalle) && (
        <div
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(15,23,42,0.45)",
            zIndex: 1000,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: 16,
          }}
          onClick={() => !cargandoDetalle && setDetalle(null)}
        >
          <div
            style={{
              background: "#fff",
              borderRadius: 16,
              maxWidth: 720,
              width: "100%",
              maxHeight: "90vh",
              overflow: "auto",
              padding: 24,
              boxShadow: "0 20px 50px rgba(0,0,0,.2)",
            }}
            className="historial-modal"
            onClick={(e) => e.stopPropagation()}
          >
            {cargandoDetalle && (
              <div className="cargando-centrado" style={{ minHeight: 120 }}>
                <div className="spinner" />
                <p>Cargando detalle...</p>
              </div>
            )}
            {detalle && (
              <>
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    flexWrap: "wrap",
                    gap: 12,
                    marginBottom: 16,
                  }}
                >
                  <div>
                    <h3 style={{ margin: 0, color: "#1a3c28" }}>
                      Detalle de evaluación
                    </h3>
                    <p style={{ color: "#6b7280", margin: "6px 0 0" }}>
                      {detalle.fecha
                        ? new Date(detalle.fecha).toLocaleDateString("es-CO")
                        : ""}{" "}
                      · Ficha {detalle.ficha || "—"} · {detalle.programa || "—"}
                    </p>
                    <p style={{ margin: "4px 0 0" }}>
                      <strong>Instructor:</strong> {detalle.instructor || "—"} ·{" "}
                      <strong>Periodo:</strong> {detalle.periodo || "—"}
                    </p>
                    <p style={{ margin: "4px 0 0" }}>
                      <strong>Aprendiz:</strong> {detalle.aprendiz || "—"} ·{" "}
                      <strong>Estado:</strong> {detalle.estado || "—"}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setDetalle(null)}
                    style={{
                      border: "none",
                      background: "#f3f4f6",
                      borderRadius: 8,
                      padding: "8px 12px",
                      cursor: "pointer",
                      height: "fit-content",
                    }}
                  >
                    Cerrar
                  </button>
                </div>

                <h4 style={{ marginTop: 8, color: "#1a3c28" }}>
                  Respuestas por pregunta
                </h4>
                <p
                  style={{
                    color: "#6b7280",
                    fontSize: "0.85rem",
                    margin: "0 0 10px",
                  }}
                >
                  Escala: <strong>Siempre</strong> · <strong>Algunas veces</strong> ·{" "}
                  <strong>Nunca</strong> (se muestra el porcentaje de desempeño).
                </p>
                <ul style={{ listStyle: "none", padding: 0, margin: 0 }}>
                  {(detalle.respuestas || []).map((r) => {
                    const valor = r.calificacion ?? r.respuesta ?? r.valor;
                    const etiqueta = etiquetaDesdeValor(valor);
                    const pct = porcentajeDesdeValor(valor);
                    const color = colorDesdePorcentaje(pct);
                    return (
                      <li
                        key={r.id_pregunta}
                        style={{
                          padding: "12px 0",
                          borderBottom: "1px solid #f3f4f6",
                        }}
                      >
                        <div
                          style={{
                            display: "flex",
                            justifyContent: "space-between",
                            gap: 12,
                            flexWrap: "wrap",
                            alignItems: "center",
                          }}
                        >
                          <span style={{ flex: 1, minWidth: 200 }}>
                            <strong>{r.orden}.</strong> {r.pregunta}
                          </span>
                          <span
                            style={{
                              fontWeight: 700,
                              padding: "4px 12px",
                              borderRadius: 20,
                              background: color.fondo,
                              color: color.texto,
                              border: `1px solid ${color.borde}`,
                              whiteSpace: "nowrap",
                            }}
                          >
                            {etiqueta} · {pct}%
                          </span>
                        </div>
                        <div
                          style={{
                            marginTop: 8,
                            height: 8,
                            background: "#e5e7eb",
                            borderRadius: 4,
                            overflow: "hidden",
                          }}
                        >
                          <div
                            style={{
                              height: "100%",
                              width: `${pct}%`,
                              background:
                                pct >= 80
                                  ? "linear-gradient(90deg,#39a900,#2d7a4f)"
                                  : pct >= 50
                                  ? "linear-gradient(90deg,#f59e0b,#d97706)"
                                  : "linear-gradient(90deg,#ef4444,#b91c1c)",
                            }}
                          />
                        </div>
                      </li>
                    );
                  })}
                </ul>

                {detalle.observacion_general && (
                  <div
                    style={{
                      marginTop: 20,
                      padding: 16,
                      background: "#ecfdf5",
                      border: "1px solid #a7f3d0",
                      borderRadius: 12,
                    }}
                  >
                    <h4 style={{ margin: "0 0 8px", color: "#065f46" }}>
                      <i className="bi bi-chat-quote" /> Observación general del
                      aprendiz
                    </h4>
                    <p style={{ margin: 0, color: "#1f2937", lineHeight: 1.5 }}>
                      {detalle.observacion_general}
                    </p>
                  </div>
                )}

                {!detalle.observacion_general && (
                  <p style={{ color: "#9ca3af", marginTop: 12 }}>
                    Esta evaluación no tiene observación general registrada.
                  </p>
                )}
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export default Historial;
