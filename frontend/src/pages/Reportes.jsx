import { useEffect, useState } from "react";
import api from "../api/axiosConfig";
import { listarPeriodos } from "../services/PeriodoService";
import { listarFichas } from "../services/FichaServices";
import { listarInstructores } from "../services/instructorService";
import {
  reportePreguntasInstructor,
  listarPendientesEvaluacion,
  listarInstructoresSinFoto,
  enviarRecordatorioPendientes,
  enviarAdvertenciaSinFoto,
  descargarPendientesExcel,
  descargarSinFotoExcel,
  descargarInstructorPdf,
} from "../services/Reporteservice";
import "../styles/Home.css";
import "../styles/Reportes.css";

function Reportes() {
  const [periodos, setPeriodos] = useState([]);
  const [fichas, setFichas] = useState([]);
  const [instructores, setInstructores] = useState([]);

  const [filtros, setFiltros] = useState({
    periodo_id: "",
    ficha_id: "",
    instructor_id: "",
  });

  const [reporte, setReporte] = useState(null);
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState("");

  // Estados para el detalle por pregunta
  const [instructorSeleccionado, setInstructorSeleccionado] = useState(null);
  const [detallePreguntas, setDetallePreguntas] = useState([]);
  const [cargandoDetalle, setCargandoDetalle] = useState(false);

  // Pendientes y sin foto
  const [pendientes, setPendientes] = useState(null);
  const [sinFoto, setSinFoto] = useState(null);
  const [cargandoPend, setCargandoPend] = useState(false);
  const [msgAccion, setMsgAccion] = useState("");


  const cargarPendientes = async () => {
    try {
      setCargandoPend(true);
      setMsgAccion("");
      const params = {};
      if (filtros.periodo_id) params.periodo_id = filtros.periodo_id;
      if (filtros.ficha_id) params.ficha_id = filtros.ficha_id;
      const data = await listarPendientesEvaluacion(params);
      setPendientes(data);
    } catch (e) {
      console.error(e);
      setMsgAccion("No se pudieron cargar los pendientes.");
    } finally {
      setCargandoPend(false);
    }
  };

  const cargarSinFoto = async () => {
    try {
      setCargandoPend(true);
      setMsgAccion("");
      const data = await listarInstructoresSinFoto();
      setSinFoto(data);
    } catch (e) {
      console.error(e);
      setMsgAccion("No se pudieron cargar instructores sin foto.");
    } finally {
      setCargandoPend(false);
    }
  };

  const leerErrorBlob = async (err) => {
    try {
      if (err.response?.data instanceof Blob) {
        const texto = await err.response.data.text();
        try {
          const j = JSON.parse(texto);
          if (typeof j.detail === "string") return j.detail;
          if (Array.isArray(j.detail))
            return j.detail.map((d) => d.msg || JSON.stringify(d)).join("; ");
        } catch {
          if (texto) return texto.slice(0, 300);
        }
      }
      if (typeof err.response?.data?.detail === "string") return err.response.data.detail;
      if (err.code === "ERR_NETWORK" || err.message === "Network Error") {
        return (
          "Network Error: no se pudo contactar el backend (¿está corriendo en " +
          "http://127.0.0.1:8000?). Si el servidor responde, instala dependencias: " +
          "pip install openpyxl reportlab"
        );
      }
      return err.message || "Error de descarga.";
    } catch {
      return err.message || "Error de descarga.";
    }
  };

  const descargarBlobExcel = async (obtenerBlob, nombreArchivo) => {
    try {
      const blob = await obtenerBlob();
      // Si el backend devolvió un error JSON en lugar del Excel
      if (
        blob.type &&
        (blob.type.includes("application/json") || blob.type.includes("text/plain"))
      ) {
        const texto = await blob.text();
        let detalle = "Error al generar el Excel.";
        try {
          const j = JSON.parse(texto);
          detalle = j.detail || detalle;
        } catch {
          if (texto) detalle = texto.slice(0, 300);
        }
        setMsgAccion(typeof detalle === "string" ? detalle : "Error al generar el Excel.");
        return;
      }
      if (!blob || blob.size === 0) {
        setMsgAccion("El archivo llegó vacío. Revisa el backend y los filtros.");
        return;
      }
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = nombreArchivo;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      setMsgAccion("Descarga iniciada.");
    } catch (e) {
      const msg = await leerErrorBlob(e);
      setMsgAccion(typeof msg === "string" ? msg : "No se pudo descargar el Excel.");
    }
  };

  const onDescargarPendientes = async () => {
    const params = {};
    if (filtros.periodo_id) params.periodo_id = filtros.periodo_id;
    if (filtros.ficha_id) params.ficha_id = filtros.ficha_id;
    await descargarBlobExcel(
      () => descargarPendientesExcel(params),
      "pendientes_evaluacion.xlsx"
    );
  };

  const onDescargarSinFoto = async () => {
    await descargarBlobExcel(
      () => descargarSinFotoExcel(),
      "instructores_sin_foto.xlsx"
    );
  };

  const onDescargarPdfInstructor = async (inst) => {
    if (!inst?.id_instructor) {
      setMsgAccion("No se identificó el instructor para generar el PDF.");
      return;
    }
    try {
      const params = {};
      if (filtros.periodo_id) params.periodo_id = filtros.periodo_id;
      const blob = await descargarInstructorPdf(inst.id_instructor, params);
      if (
        blob.type &&
        (blob.type.includes("application/json") || blob.type.includes("text/plain"))
      ) {
        const texto = await blob.text();
        let detalle = "Error al generar el PDF.";
        try {
          const j = JSON.parse(texto);
          detalle = j.detail || detalle;
        } catch {
          if (texto) detalle = texto.slice(0, 300);
        }
        setMsgAccion(typeof detalle === "string" ? detalle : "Error al generar el PDF.");
        return;
      }
      if (!blob || blob.size === 0) {
        setMsgAccion("El PDF llegó vacío. Revisa el backend (pip install reportlab).");
        return;
      }
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `reporte_instructor_${inst.id_instructor}.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      setMsgAccion("PDF descargado.");
    } catch (e) {
      const msg = await leerErrorBlob(e);
      setMsgAccion(msg || "No se pudo descargar el PDF del instructor.");
    }
  };

  const onEnviarRecordatorio = async () => {
    if (!window.confirm("¿Enviar correo de recordatorio (plazo 24h) a todos los aprendices con evaluaciones pendientes?")) return;
    try {
      const params = {};
      if (filtros.periodo_id) params.periodo_id = filtros.periodo_id;
      if (filtros.ficha_id) params.ficha_id = filtros.ficha_id;
      const res = await enviarRecordatorioPendientes(params);
      setMsgAccion(`Recordatorios enviados: ${res.enviados}. Fallidos: ${res.fallidos}.`);
    } catch (e) {
      setMsgAccion("Error al enviar recordatorios.");
    }
  };

  const onEnviarAdvertenciaFoto = async () => {
    if (!window.confirm("¿Enviar advertencia a instructores sin foto de perfil?")) return;
    try {
      const res = await enviarAdvertenciaSinFoto();
      setMsgAccion(`Advertencias enviadas: ${res.enviados}. Fallidos: ${res.fallidos}.`);
    } catch (e) {
      setMsgAccion("Error al enviar advertencias de foto.");
    }
  };

  // Opciones de filtro: periodos y fichas ACTIVOS e INACTIVOS (el admin ve todo).
  useEffect(() => {
    let cancelado = false;
    const cargarOpciones = async () => {
      try {
        const { data } = await api.get("/reportes/historial/filtros");
        if (cancelado) return;
        setPeriodos(Array.isArray(data?.periodos) ? data.periodos : []);
        setFichas(Array.isArray(data?.fichas) ? data.fichas : []);
      } catch {
        const [p, f] = await Promise.all([
          listarPeriodos().catch(() => []),
          listarFichas().catch(() => []),
        ]);
        if (cancelado) return;
        setPeriodos(Array.isArray(p) ? p : []);
        setFichas(Array.isArray(f) ? f : []);
      }
      const inst = await listarInstructores(true).catch(() => listarInstructores().catch(() => []));
      if (!cancelado) setInstructores(Array.isArray(inst) ? inst : []);
    };
    cargarOpciones();
    return () => {
      cancelado = true;
    };
  }, []);

  // ── Activo / inactivo para agrupar las opciones ──
  const periodoActivo = (p) =>
    p.activo === true || String(p.estado || "").trim().toLowerCase() === "activo";
  const fichaActiva = (f) => f.activo !== false;
  const instructorActivo = (i) => i.activo !== false;

  const periodosActivos = periodos.filter(periodoActivo);
  const periodosInactivos = periodos.filter((p) => !periodoActivo(p));
  const fichasActivas = fichas.filter(fichaActiva);
  const fichasInactivas = fichas.filter((f) => !fichaActiva(f));
  const instructoresActivos = instructores.filter(instructorActivo);
  const instructoresInactivos = instructores.filter((i) => !instructorActivo(i));

  const nombrePeriodo = (id) => {
    const p = periodos.find((x) => String(x.id_periodo) === String(id));
    return p ? p.nombre : "";
  };
  const nombreFicha = (id) => {
    const f = fichas.find((x) => String(x.id_ficha) === String(id));
    return f ? f.numero_ficha : "";
  };
  const nombreInstructor = (id) => {
    const i = instructores.find((x) => String(x.id_instructor) === String(id));
    return i ? `${i.nombre} ${i.apellido}` : "";
  };

  /** Mensaje lógico cuando no hay evaluaciones para la combinación elegida */
  const mensajeSinDatos = () => {
    const partes = [];
    if (filtros.ficha_id) partes.push(`la ficha ${nombreFicha(filtros.ficha_id)}`);
    if (filtros.instructor_id) partes.push(`el instructor ${nombreInstructor(filtros.instructor_id)}`);
    const quien = partes.length ? partes.join(" y ") : "el sistema";
    const cuando = filtros.periodo_id ? ` en el periodo ${nombrePeriodo(filtros.periodo_id)}` : "";
    if (filtros.ficha_id && !filtros.instructor_id) {
      return `Los aprendices de ${quien} no realizaron evaluaciones${cuando}.`;
    }
    if (filtros.instructor_id) {
      return `No hay evaluaciones registradas para ${quien}${cuando}.`;
    }
    return `No hay evaluaciones registradas${cuando}.`;
  };

  const limpiarFiltros = () =>
    setFiltros({ periodo_id: "", ficha_id: "", instructor_id: "" });
  const hayFiltros = Boolean(filtros.periodo_id || filtros.ficha_id || filtros.instructor_id);

  const cargarReporte = async () => {
    try {
      setCargando(true);
      setError("");
      const params = {};
      if (filtros.periodo_id) params.periodo_id = filtros.periodo_id;
      if (filtros.ficha_id) params.ficha_id = filtros.ficha_id;
      if (filtros.instructor_id) params.instructor_id = filtros.instructor_id;

      const response = await api.get("/reportes/dashboard", { params });
      setReporte(response.data);
    } catch (err) {
      setReporte(null);
      setError(
        typeof err.response?.data?.detail === "string"
          ? err.response.data.detail
          : "No se pudo cargar el reporte."
      );
    } finally {
      setCargando(false);
    }
  };

  useEffect(() => {
    cargarReporte();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filtros.periodo_id, filtros.ficha_id, filtros.instructor_id]);

  const manejarCambio = (e) => {
    const { name, value } = e.target;
    setFiltros((prev) => ({ ...prev, [name]: value }));
  };

  const verDetalleInstructor = async (inst) => {
    try {
      setCargandoDetalle(true);
      setInstructorSeleccionado(inst);
      setDetallePreguntas([]);
      const params = {};
      if (filtros.periodo_id) params.periodo_id = Number(filtros.periodo_id);
      if (filtros.ficha_id) params.ficha_id = Number(filtros.ficha_id);
      const idInst = Number(inst.id_instructor);
      if (!idInst) {
        console.error("Instructor sin id_instructor", inst);
        setDetallePreguntas([]);
        return;
      }
      const data = await reportePreguntasInstructor(idInst, params);
      setDetallePreguntas(Array.isArray(data?.preguntas) ? data.preguntas : []);
    } catch (err) {
      console.error("Error al cargar detalle del instructor", err);
      const detalle = err.response?.data?.detail;
      alert(
        typeof detalle === "string"
          ? detalle
          : "No se pudo cargar el detalle de este instructor. Revisa la consola."
      );
      setDetallePreguntas([]);
    } finally {
      setCargandoDetalle(false);
    }
  };

  // ── Helpers de color según desempeño (Siempre / Algunas veces / Nunca → %) ──
  // Escala oficial: Siempre=100, Algunas=50, Nunca=0 → umbrales por %
  const aPorcentaje = (valor) => {
    const n = Number(valor);
    if (valor == null || valor === "" || !n || Number.isNaN(n)) return 0;
    if (n > 5) return Math.min(100, n);
    // Escala 1–5 → 0–100 %, nunca negativo (antes 0 daba -25 %)
    return Math.max(0, Math.min(100, ((n - 1) / 4) * 100));
  };

  const getColorClass = (valor) => {
    const pct = aPorcentaje(valor);
    if (pct >= 80) return "verde";
    if (pct >= 50) return "amarillo";
    return "rojo";
  };

  const getBadgeStyle = (valor) => {
    const pct = aPorcentaje(valor);
    if (pct >= 80)
      return { background: "#d1fae5", color: "#065f46", border: "1px solid #a7f3d0" };
    if (pct >= 50)
      return { background: "#fef3c7", color: "#92400e", border: "1px solid #fde68a" };
    return { background: "#fee2e2", color: "#991b1b", border: "1px solid #fecaca" };
  };

  const getBarGradient = (valor) => {
    const pct = aPorcentaje(valor);
    if (pct >= 80) return "linear-gradient(90deg, #39a900, #2d7a4f)";
    if (pct >= 50) return "linear-gradient(90deg, #f59e0b, #d97706)";
    return "linear-gradient(90deg, #ef4444, #b91c1c)";
  };

  /** Muestra porcentaje de desempeño (no nota 1–5) */
  const formatPromedio = (valor) => {
    if (valor == null || valor === "") return "0%";
    const n = Number(valor);
    if (Number.isNaN(n) || n <= 0) return "0%";
    return `${Math.round(aPorcentaje(n))}%`;
  };

  const sinDatos =
    !!reporte && (reporte.sin_datos || !Number(reporte.total_evaluaciones));

  return (
    <div className="home-page">
      {/* ── Encabezado ── */}
      <div className="home-header">
        <div>
          <h1>Reportes de Evaluación</h1>
          <p>Consulta el desempeño de los instructores por periodo, ficha o instructor.</p>
        </div>
      </div>

      {/* ── Filtros ── */}
      <div className="home-card" style={{ marginBottom: "24px" }}>
        <div className="home-card-header">
          <h3><i className="bi bi-funnel"></i> Filtros de consulta</h3>
        </div>
        <div className="home-card-body">
          <div className="reportes-filtros-grid">
            <div>
              <label style={{ fontSize: "0.85rem", fontWeight: 600, color: "#374151", marginBottom: "6px", display: "block" }}>
                Periodo
              </label>
              <select
                name="periodo_id"
                value={filtros.periodo_id}
                onChange={manejarCambio}
                style={{
                  width: "100%",
                  padding: "10px 14px",
                  borderRadius: "10px",
                  border: "1px solid #e5e7eb",
                  fontSize: "0.85rem",
                  color: "#374151",
                  background: "#fff",
                  outline: "none",
                  cursor: "pointer",
                }}
              >
                <option value="">Todos los periodos</option>
                {periodosActivos.length > 0 && (
                  <optgroup label="Periodo activo">
                    {periodosActivos.map((p) => (
                      <option key={p.id_periodo} value={p.id_periodo}>
                        {p.nombre} (Activo)
                      </option>
                    ))}
                  </optgroup>
                )}
                {periodosInactivos.length > 0 && (
                  <optgroup label="Periodos inactivos">
                    {periodosInactivos.map((p) => (
                      <option key={p.id_periodo} value={p.id_periodo}>
                        {p.nombre} (Inactivo)
                      </option>
                    ))}
                  </optgroup>
                )}
              </select>
            </div>
            <div>
              <label style={{ fontSize: "0.85rem", fontWeight: 600, color: "#374151", marginBottom: "6px", display: "block" }}>
                Ficha
              </label>
              <select
                name="ficha_id"
                value={filtros.ficha_id}
                onChange={manejarCambio}
                style={{
                  width: "100%",
                  padding: "10px 14px",
                  borderRadius: "10px",
                  border: "1px solid #e5e7eb",
                  fontSize: "0.85rem",
                  color: "#374151",
                  background: "#fff",
                  outline: "none",
                  cursor: "pointer",
                }}
              >
                <option value="">Todas las fichas</option>
                {fichasActivas.length > 0 && (
                  <optgroup label="Fichas activas">
                    {fichasActivas.map((f) => (
                      <option key={f.id_ficha} value={f.id_ficha}>
                        {f.numero_ficha} - {f.programa}
                      </option>
                    ))}
                  </optgroup>
                )}
                {fichasInactivas.length > 0 && (
                  <optgroup label="Fichas inactivas">
                    {fichasInactivas.map((f) => (
                      <option key={f.id_ficha} value={f.id_ficha}>
                        {f.numero_ficha} - {f.programa} (Inactiva)
                      </option>
                    ))}
                  </optgroup>
                )}
              </select>
            </div>
            <div>
              <label style={{ fontSize: "0.85rem", fontWeight: 600, color: "#374151", marginBottom: "6px", display: "block" }}>
                Instructor
              </label>
              <select
                name="instructor_id"
                value={filtros.instructor_id}
                onChange={manejarCambio}
                style={{
                  width: "100%",
                  padding: "10px 14px",
                  borderRadius: "10px",
                  border: "1px solid #e5e7eb",
                  fontSize: "0.85rem",
                  color: "#374151",
                  background: "#fff",
                  outline: "none",
                  cursor: "pointer",
                }}
              >
                <option value="">Todos los instructores</option>
                {instructoresActivos.length > 0 && (
                  <optgroup label="Instructores activos">
                    {instructoresActivos.map((i) => (
                      <option key={i.id_instructor} value={i.id_instructor}>
                        {i.nombre} {i.apellido}
                      </option>
                    ))}
                  </optgroup>
                )}
                {instructoresInactivos.length > 0 && (
                  <optgroup label="Instructores inactivos">
                    {instructoresInactivos.map((i) => (
                      <option key={i.id_instructor} value={i.id_instructor}>
                        {i.nombre} {i.apellido} (Inactivo)
                      </option>
                    ))}
                  </optgroup>
                )}
              </select>
            </div>
          </div>
          {hayFiltros && (
            <div className="reportes-filtros-pie">
              <span>
                <i className="bi bi-funnel-fill"></i> Filtrando:
                {filtros.periodo_id && <strong> {nombrePeriodo(filtros.periodo_id)}</strong>}
                {filtros.ficha_id && <strong> · Ficha {nombreFicha(filtros.ficha_id)}</strong>}
                {filtros.instructor_id && <strong> · {nombreInstructor(filtros.instructor_id)}</strong>}
              </span>
              <button type="button" onClick={limpiarFiltros}>
                <i className="bi bi-x-circle"></i> Limpiar filtros
              </button>
            </div>
          )}
        </div>
      </div>

      {error && (
        <div className="home-alerta home-alerta-error" style={{ marginBottom: "20px" }}>
          <i className="bi bi-exclamation-triangle-fill"></i> {error}
        </div>
      )}

      {cargando && (
        <div className="home-cargando" style={{ minHeight: "200px" }}>
          <div className="spinner-home"></div>
          <p>Cargando reporte...</p>
        </div>
      )}

      {reporte && !cargando && (
        <>
          {sinDatos && (
            <div className="reportes-sin-datos" role="status">
              <i className="bi bi-info-circle-fill"></i>
              <div>
                <strong>Sin evaluaciones</strong>
                <p>{mensajeSinDatos()}</p>
              </div>
            </div>
          )}

          {/* ── Stats Cards ── */}
          <section className="home-stats reportes-stats">
            <div className="home-stat-card">
              <div className={`home-stat-icon home-stat-${sinDatos ? "azul" : getColorClass(reporte.promedio_general)}`}>
                <i className="bi bi-star-fill"></i>
              </div>
              <div className="home-stat-info">
                <span className="home-stat-num">
                  {sinDatos ? "0%" : formatPromedio(reporte.promedio_general)}
                </span>
                <span className="home-stat-label">Desempeño general</span>
              </div>
            </div>

            <div className="home-stat-card">
              <div className="home-stat-icon home-stat-azul">
                <i className="bi bi-clipboard-check"></i>
              </div>
              <div className="home-stat-info">
                <span className="home-stat-num">{reporte.total_evaluaciones || 0}</span>
                <span className="home-stat-label">Evaluaciones</span>
              </div>
            </div>

            <div className="home-stat-card">
              <div className="home-stat-icon home-stat-morado">
                <i className="bi bi-people"></i>
              </div>
              <div className="home-stat-info">
                <span className="home-stat-num">{reporte.instructores_evaluados || 0}</span>
                <span className="home-stat-label">Instructores Evaluados</span>
              </div>
            </div>
          </section>

          {/* ── Tabla de desempeño ── */}
          <div className="home-card" style={{ marginTop: "24px" }}>
            <div className="home-card-header">
              <h3><i className="bi bi-bar-chart-line"></i> Desempeño por Instructor</h3>
            </div>
            <div className="home-card-body">
              {!reporte.detalle_instructores?.length ? (
                <div className="home-vacio">
                  <i className="bi bi-inbox"></i>
                  <p>{sinDatos ? mensajeSinDatos() : "No hay datos para mostrar."}</p>
                </div>
              ) : (
                <div style={{ overflowX: "auto" }}>
                  <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.85rem" }}>
                    <thead>
                      <tr style={{ borderBottom: "2px solid #f3f4f6" }}>
                        <th style={{ textAlign: "left", padding: "12px 14px", color: "#6b7280", fontWeight: 600, fontSize: "0.78rem", textTransform: "uppercase", letterSpacing: "0.04em" }}>
                          Instructor
                        </th>
                        <th style={{ textAlign: "center", padding: "12px 14px", color: "#6b7280", fontWeight: 600, fontSize: "0.78rem", textTransform: "uppercase", letterSpacing: "0.04em" }}>
                          Desempeño
                        </th>
                        <th style={{ textAlign: "center", padding: "12px 14px", color: "#6b7280", fontWeight: 600, fontSize: "0.78rem", textTransform: "uppercase", letterSpacing: "0.04em" }}>
                          Respuestas
                        </th>
                        <th style={{ textAlign: "left", padding: "12px 14px", color: "#6b7280", fontWeight: 600, fontSize: "0.78rem", textTransform: "uppercase", letterSpacing: "0.04em", width: "30%" }}>
                          Barra de progreso
                        </th>
                        <th style={{ textAlign: "center", padding: "12px 14px", color: "#6b7280", fontWeight: 600, fontSize: "0.78rem", textTransform: "uppercase", letterSpacing: "0.04em" }}>
                          PDF
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {reporte.detalle_instructores.map((inst) => {
                        const color = getColorClass(inst.promedio);
                        const badgeStyle = getBadgeStyle(inst.promedio);
                        const barGradient = getBarGradient(inst.promedio);
                        const promedioFormateado = formatPromedio(inst.promedio);
                        const porcentajeBarra = aPorcentaje(inst.promedio);

                        return (
                          <tr
                            key={inst.id_instructor}
                            onClick={() => verDetalleInstructor(inst)}
                            style={{ borderBottom: "1px solid #f3f4f6", transition: "background 0.15s", cursor: "pointer" }}
                            onMouseEnter={(e) => (e.currentTarget.style.background = "#f9fafb")}
                            onMouseLeave={(e) => (e.currentTarget.style.background = "transparent")}
                          >
                            <td style={{ padding: "14px" }}>
                              <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
                                <div
                                  style={{
                                    width: "36px",
                                    height: "36px",
                                    borderRadius: "50%",
                                    background: color === "verde" ? "#ecfdf5" : color === "amarillo" ? "#fffbeb" : "#fef2f2",
                                    color: color === "verde" ? "#065f46" : color === "amarillo" ? "#92400e" : "#991b1b",
                                    display: "flex",
                                    alignItems: "center",
                                    justifyContent: "center",
                                    fontSize: "0.9rem",
                                    fontWeight: 700,
                                    flexShrink: 0,
                                  }}
                                >
                                  {inst.nombre?.charAt(0)?.toUpperCase() || "I"}
                                </div>
                                <span style={{ fontWeight: 600, color: "#1f2937" }}>
                                  {inst.nombre} <small style={{ color: "#9ca3af" }}> · ver detalle</small>
                                </span>
                              </div>
                            </td>
                            <td style={{ padding: "14px", textAlign: "center" }}>
                              <span
                                style={{
                                  display: "inline-block",
                                  padding: "6px 14px",
                                  borderRadius: "20px",
                                  fontSize: "0.85rem",
                                  fontWeight: 700,
                                  ...badgeStyle,
                                }}
                              >
                                {promedioFormateado}
                              </span>
                            </td>
                            <td style={{ padding: "14px", textAlign: "center", color: "#6b7280", fontWeight: 500 }}>
                              {inst.respuestas}
                            </td>
                            <td style={{ padding: "14px" }}>
                              <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                                <div
                                  style={{
                                    flex: 1,
                                    height: "10px",
                                    background: "#e5e7eb",
                                    borderRadius: "5px",
                                    overflow: "hidden",
                                  }}
                                >
                                  <div
                                    style={{
                                      height: "100%",
                                      width: `${porcentajeBarra}%`,
                                      background: barGradient,
                                      borderRadius: "5px",
                                      transition: "width 0.6s ease",
                                    }}
                                  />
                                </div>
                                <span style={{ fontSize: "0.75rem", fontWeight: 700, color: "#6b7280", minWidth: "36px", textAlign: "right" }}>
                                  {porcentajeBarra.toFixed(0)}%
                                </span>
                              </div>
                            </td>
                            <td style={{ padding: "14px", textAlign: "center" }} onClick={(e) => e.stopPropagation()}>
                              <button
                                type="button"
                                title="Descargar PDF del instructor"
                                onClick={() => onDescargarPdfInstructor(inst)}
                                style={{
                                  border: "1px solid #dc2626",
                                  background: "#fff",
                                  color: "#dc2626",
                                  borderRadius: 8,
                                  padding: "6px 10px",
                                  cursor: "pointer",
                                  fontWeight: 600,
                                  fontSize: "0.8rem",
                                }}
                              >
                                <i className="bi bi-file-earmark-pdf"></i> PDF
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>

          {/* ── Detalle por pregunta al oprimir un instructor ── */}
          {instructorSeleccionado && (
            <div className="home-card" style={{ marginTop: "24px" }}>
              <div className="home-card-header" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                <h3><i className="bi bi-list-check"></i> Detalle: {instructorSeleccionado.nombre}</h3>
                <div style={{ display: "flex", gap: 8 }}>
                  <button
                    type="button"
                    onClick={() => onDescargarPdfInstructor(instructorSeleccionado)}
                    style={{ width: "auto", margin: 0, padding: "6px 14px", border: "1px solid #dc2626", background: "#fff", color: "#dc2626", borderRadius: 8, fontWeight: 600 }}
                  >
                    <i className="bi bi-file-earmark-pdf"></i> Descargar PDF
                  </button>
                  <button onClick={() => setInstructorSeleccionado(null)} style={{ width: "auto", margin: 0, padding: "6px 14px" }}>Cerrar</button>
                </div>
              </div>
              <div className="home-card-body">
                {cargandoDetalle && <p>Cargando detalle...</p>}
                {!cargandoDetalle && detallePreguntas.length === 0 && (
                  <p style={{ color: "#6b7280" }}>No hay respuestas registradas para este instructor.</p>
                )}
                {!cargandoDetalle && detallePreguntas.map((p) => {
                  const colores = {
                    verde: { fondo: "#d1fae5", texto: "#065f46", borde: "#a7f3d0", barra: "linear-gradient(90deg,#39a900,#2d7a4f)" },
                    amarillo: { fondo: "#fef3c7", texto: "#92400e", borde: "#fde68a", barra: "linear-gradient(90deg,#f59e0b,#d97706)" },
                    rojo: { fondo: "#fee2e2", texto: "#991b1b", borde: "#fecaca", barra: "linear-gradient(90deg,#ef4444,#b91c1c)" },
                  };
                  const c = colores[p.color] || colores.verde;
                  return (
                    <div key={p.id_pregunta} style={{ padding: "14px 0", borderBottom: "1px solid #f3f4f6" }}>
                      <div style={{ display: "flex", justifyContent: "space-between", gap: "10px", marginBottom: "6px" }}>
                        <p style={{ margin: 0, fontWeight: 600 }}>{p.orden}. {p.pregunta}</p>
                        <span style={{ padding: "4px 12px", borderRadius: "20px", fontWeight: 700, fontSize: "0.85rem", background: c.fondo, color: c.texto, border: `1px solid ${c.borde}` }}>
                          {p.porcentaje}%
                        </span>
                      </div>
                      <div style={{ height: "10px", background: "#e5e7eb", borderRadius: "5px", overflow: "hidden", marginBottom: "6px" }}>
                        <div style={{ height: "100%", width: `${Math.min(p.porcentaje, 100)}%`, background: c.barra }} />
                      </div>
                      <small style={{ color: "#6b7280" }}>Fichas que evaluaron: {p.fichas.join(", ") || "—"}</small>
                      {/* 3.0–4.0: advertencia de mejora · <3.0: alerta roja */}
                      {p.color !== "verde" && (
                        <p style={{ margin: "6px 0 0", fontSize: "0.82rem", fontWeight: 600, color: c.texto }}>
                          {p.mensaje}
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </>
      )}

      {/* ── Pendientes de evaluación y sin foto ── */}
      <div className="home-card" style={{ marginTop: "28px" }}>
        <div className="home-card-header">
          <h3><i className="bi bi-clipboard-check"></i> Aprendices pendientes por evaluar y control de subida de fotos instructores</h3>
        </div>
        <div className="home-card-body">
          <p style={{ color: "#6b7280", marginTop: 0 }}>
            Consulta aprendices que aún no evalúan, descarga reportes en Excel y envía recordatorios (24 h) o advertencias de foto.
            Usa los filtros de periodo / ficha de arriba cuando aplique.
          </p>
          {msgAccion && (
            <div style={{ marginBottom: 12, padding: "10px 12px", borderRadius: 8, background: "#ecfdf5", color: "#065f46", border: "1px solid #a7f3d0" }}>
              {msgAccion}
            </div>
          )}
          <div style={{ display: "flex", flexWrap: "wrap", gap: 10, marginBottom: 16 }}>
            <button type="button" onClick={cargarPendientes} disabled={cargandoPend}
              style={{ padding: "8px 14px", borderRadius: 8, border: "none", background: "#39a900", color: "#fff", fontWeight: 600, cursor: "pointer" }}>
              Ver aprendices con evaluaciones pendientes
            </button>
            <button type="button" onClick={onDescargarPendientes}
              style={{ padding: "8px 14px", borderRadius: 8, border: "1px solid #39a900", background: "#fff", color: "#39a900", fontWeight: 600, cursor: "pointer" }}>
              <i className="bi bi-file-earmark-excel"></i> Descargar Excel evaluaciones pendientes
            </button>
            <button type="button" onClick={onEnviarRecordatorio}
              style={{ padding: "8px 14px", borderRadius: 8, border: "1px solid #d97706", background: "#fff7ed", color: "#92400e", fontWeight: 600, cursor: "pointer" }}>
              Enviar recordatorio evaluacion al aprendiz
            </button>
            <button type="button" onClick={cargarSinFoto} disabled={cargandoPend}
              style={{ padding: "8px 14px", borderRadius: 8, border: "none", background: "#1f2937", color: "#fff", fontWeight: 600, cursor: "pointer" }}>
              Ver instructores aun sin foto
            </button>
            <button type="button" onClick={onDescargarSinFoto}
              style={{ padding: "8px 14px", borderRadius: 8, border: "1px solid #1f2937", background: "#fff", color: "#1f2937", fontWeight: 600, cursor: "pointer" }}>
              <i className="bi bi-file-earmark-excel"></i> Descargar Excel sin foto
            </button>
            <button type="button" onClick={onEnviarAdvertenciaFoto}
              style={{ padding: "8px 14px", borderRadius: 8, border: "1px solid #b91c1c", background: "#fef2f2", color: "#991b1b", fontWeight: 600, cursor: "pointer" }}>
              Enviar advertencia de sin foto a instructor
            </button>
          </div>

          {pendientes && (
            <div style={{ marginBottom: 20 }}>
              <h4 style={{ margin: "0 0 8px" }}>Pendientes: {pendientes.total ?? (pendientes.pendientes || []).length}</h4>
              <div style={{ maxHeight: 280, overflow: "auto", border: "1px solid #e5e7eb", borderRadius: 8 }}>
                <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.88rem" }}>
                  <thead>
                    <tr style={{ background: "#f9fafb", textAlign: "left" }}>
                      <th style={{ padding: 8 }}>Aprendiz</th>
                      <th style={{ padding: 8 }}>Correo</th>
                      <th style={{ padding: 8 }}>Instructores pendientes</th>
                      <th style={{ padding: 8 }}>Total</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(pendientes.pendientes || []).map((p, idx) => (
                      <tr key={idx} style={{ borderTop: "1px solid #f3f4f6" }}>
                        <td style={{ padding: 8 }}>{p.nombre}</td>
                        <td style={{ padding: 8 }}>{p.correo}</td>
                        <td style={{ padding: 8 }}>
                          {(p.instructores_pendientes || []).map((i) => i.nombre).join(", ")}
                        </td>
                        <td style={{ padding: 8 }}>{p.total_pendientes}</td>
                      </tr>
                    ))}
                    {(pendientes.pendientes || []).length === 0 && (
                      <tr><td colSpan={4} style={{ padding: 12, color: "#6b7280" }}>No hay pendientes con el filtro actual.</td></tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {sinFoto && (
            <div>
              <h4 style={{ margin: "0 0 8px" }}>Sin foto de perfil: {sinFoto.total ?? (sinFoto.instructores || []).length}</h4>
              <div style={{ maxHeight: 240, overflow: "auto", border: "1px solid #e5e7eb", borderRadius: 8 }}>
                <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.88rem" }}>
                  <thead>
                    <tr style={{ background: "#f9fafb", textAlign: "left" }}>
                      <th style={{ padding: 8 }}>Nombre</th>
                      <th style={{ padding: 8 }}>Correo</th>
                      <th style={{ padding: 8 }}>Teléfono</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(sinFoto.instructores || []).map((i) => (
                      <tr key={i.id_instructor} style={{ borderTop: "1px solid #f3f4f6" }}>
                        <td style={{ padding: 8 }}>{i.nombre}</td>
                        <td style={{ padding: 8 }}>{i.correo}</td>
                        <td style={{ padding: 8 }}>{i.telefono || "—"}</td>
                      </tr>
                    ))}
                    {(sinFoto.instructores || []).length === 0 && (
                      <tr><td colSpan={3} style={{ padding: 12, color: "#6b7280" }}>Todos tienen foto.</td></tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      </div>

    </div>
  );
}

export default Reportes;