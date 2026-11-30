import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { listarInstructores, eliminarInstructor, obtenerInstructor, reactivarInstructor, cargaMasivaInstructores, reenviarCorreosInstructores, reenviarCorreoInstructor } from "../services/instructorService";
import { listarResultadosAprendizaje } from "../services/resultadoAprendizajeService";
import { resolverPeriodoOperativoAprendiz } from "../utils/periodoAprendiz";
import { esAdmin as esAdminSesion, obtenerUsuarioSesion } from "../utils/sesion";
import { mediaUrl } from "../utils/mediaUrl";
import { mensajeError } from "../api/axiosConfig";
import "../styles/Instructores.css";

function Instructores() {
  const navigate = useNavigate();
  const esAdmin = esAdminSesion();

  const [instructores, setInstructores] = useState([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState("");
  const [mostrarInactivos, setMostrarInactivos] = useState(false);
  const [busqueda, setBusqueda] = useState("");
  const [archivoCarga, setArchivoCarga] = useState(null);
  const [enviandoCarga, setEnviandoCarga] = useState(false);
  const [resultadoCarga, setResultadoCarga] = useState(null);
  const [errorCarga, setErrorCarga] = useState("");
  const [mapaRA, setMapaRA] = useState({}); // id_resultado -> nombre
  const [enviandoCorreosInst, setEnviandoCorreosInst] = useState(false);
  const [enviandoCorreoUnoInst, setEnviandoCorreoUnoInst] = useState(null);

  const enviarCorreosPendientes = async () => {
    const pendientes = instructores.filter(
      (i) => i.activo !== false && !i.credenciales_enviadas
    ).length;
    if (pendientes === 0) {
      alert("No hay instructores activos pendientes de recibir correo.");
      return;
    }
    if (
      !window.confirm(
        `¿Enviar usuario y contraseña a ${pendientes} instructor(es) ACTIVO(S) que aún no han recibido correo?\n\nQuienes ya recibieron credenciales se omiten.`
      )
    )
      return;
    try {
      setEnviandoCorreosInst(true);
      const res = await reenviarCorreosInstructores({ solo_pendientes: true });
      alert(res.mensaje || `Enviados: ${res.enviados}`);
      await cargarInstructores();
    } catch (e) {
      alert(e.response?.data?.detail || "No se pudieron enviar los correos.");
    } finally {
      setEnviandoCorreosInst(false);
    }
  };

  const enviarCorreoUnInstructor = async (inst) => {
    if (!inst?.id_instructor) return;
    const yaEnviado = !!inst.credenciales_enviadas;
    if (
      !window.confirm(
        yaEnviado
          ? `Ya se envió correo a ${inst.nombre} ${inst.apellido}.\n¿Reenviar credenciales de acceso a ${inst.correo}?`
          : `¿Enviar correo de acceso solo a ${inst.nombre} ${inst.apellido} (${inst.correo})?`
      )
    )
      return;
    try {
      setEnviandoCorreoUnoInst(inst.id_instructor);
      const res = await reenviarCorreoInstructor(inst.id_instructor);
      alert(res.mensaje || "Correo enviado.");
      await cargarInstructores();
    } catch (e) {
      alert(e.response?.data?.detail || "No se pudo enviar el correo.");
    } finally {
      setEnviandoCorreoUnoInst(null);
    }
  };

  const manejarCargaMasiva = async (e) => {
    e.preventDefault();
    if (!archivoCarga) {
      alert("Selecciona un archivo CSV.");
      return;
    }
    let antes = null;
    try {
      setEnviandoCarga(true);
      setResultadoCarga(null);
      setErrorCarga("");
      antes = (await listarInstructores(true).catch(() => null))?.length ?? null;
      const fd = new FormData();
      fd.append("archivo", archivoCarga);
      const res = await cargaMasivaInstructores(fd);
      setResultadoCarga(res);
      setArchivoCarga(null);
      if (e.target?.reset) e.target.reset();
      await cargarInstructores();
    } catch (err) {
      if (!err.response && antes != null) {
        // Sin respuesta (tiempo agotado / red): verificar si el servidor sí guardó
        try {
          const despues = (await listarInstructores(true))?.length ?? 0;
          if (despues > antes) {
            setResultadoCarga({
              mensaje: `Carga completada: se registraron ${despues - antes} instructor(es). ` +
                "(El servidor tardó en responder, pero los datos sí se guardaron.)",
            });
            setArchivoCarga(null);
            await cargarInstructores();
            return;
          }
        } catch {
          /* se informa abajo */
        }
      }
      setErrorCarga(mensajeError(err, "Error en la carga masiva."));
    } finally {
      setEnviandoCarga(false);
    }
  };

  const cargarInstructores = async () => {
    try {
      setCargando(true);
      setError("");

      if (esAdmin) {
        // Trae todos; la vista muestra solo activos o solo inactivos
        const datos = await listarInstructores(true);
        const filtrados = (datos || []).filter((inst) =>
          mostrarInactivos ? inst.activo === false : inst.activo !== false
        );
        setInstructores(filtrados);
      } else {
        const usuario = obtenerUsuarioSesion();
        if (!usuario || !usuario.id_ficha) {
          setError("No se encontró la ficha del aprendiz.");
          setCargando(false);
          return;
        }
        const contexto = await resolverPeriodoOperativoAprendiz(
          usuario.id_ficha,
          usuario.id_periodo
        );
        if (contexto.sinPeriodoActivo) {
          setError(contexto.mensaje || "No hay periodo activo.");
          setInstructores([]);
          setCargando(false);
          return;
        }
        const asignaciones = contexto.asignaciones || [];
        // Cargar catálogo de RA para mostrar nombres
        const ras = await listarResultadosAprendizaje().catch(() => []);
        const mapa = {};
        (ras || []).forEach((r) => {
          mapa[r.id_resultado] = r.nombre || r.codigo || `RA #${r.id_resultado}`;
        });
        setMapaRA(mapa);

        const detalles = await Promise.all(
          asignaciones.map(async (a) => {
            const inst = await obtenerInstructor(a.id_instructor).catch(() => null);
            if (!inst) return null;
            return {
              ...inst,
              id_resultado_asignado: a.id_resultado ?? null,
              id_periodo_asignado: a.id_periodo ?? null,
              id_relacion: a.id ?? a.id_ficha_instructor ?? null,
            };
          })
        );
        setInstructores(detalles.filter(Boolean));
      }
    } catch (err) {
      console.error(err);
      setError("No se pudieron cargar los instructores.");
    } finally {
      setCargando(false);
    }
  };

  useEffect(() => {
    cargarInstructores();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mostrarInactivos]);

  const manejarEliminar = async (id) => {
    if (
      window.confirm(
        "¿Desactivar este instructor?\nNo se borrarán sus datos ni evaluaciones. Podrás reactivarlo cuando regrese."
      )
    ) {
      try {
        await eliminarInstructor(id);
        await cargarInstructores();
      } catch (err) {
        const d = err.response?.data?.detail;
        const msg = Array.isArray(d)
          ? d[0]?.msg || JSON.stringify(d)
          : d || "Error al desactivar el instructor.";
        alert(msg);
      }
    }
  };

  const manejarReactivar = async (id, nombre) => {
    if (!window.confirm(`¿Reactivar a ${nombre}? Volverá a aparecer y podrá iniciar sesión.`)) {
      return;
    }
    try {
      await reactivarInstructor(id);
      await cargarInstructores();
      alert("Instructor reactivado.");
    } catch (err) {
      const d = err.response?.data?.detail;
      alert(typeof d === "string" ? d : "No se pudo reactivar.");
    }
  };

  
  const texto = busqueda.toLowerCase().trim();
  const instructoresFiltrados = [...instructores]
    .filter((inst) => {
    if (!texto) return true;
    const nombresCompetencias = (inst.competencias || [])
      .map((c) => c.nombre)
      .join(" ")
      .toLowerCase();
    return (
      `${inst.nombre} ${inst.apellido}`.toLowerCase().includes(texto) ||
      nombresCompetencias.includes(texto) ||
      (inst.correo || "").toLowerCase().includes(texto)
    );
  });

  return (
    <div className="pagina-instructores">
      <div className="encabezado">
        <div>
          <h1 className="titulo">Gestión de Instructores</h1>
          <p className="subtitulo">
            Administra, consulta y actualiza los instructores registrados
          </p>
          {esAdmin && (
            <div
              style={{
                display: "inline-flex",
                marginTop: 12,
                borderRadius: 10,
                overflow: "hidden",
                border: "1px solid #d1d5db",
              }}
            >
              <button
                type="button"
                onClick={() => setMostrarInactivos(false)}
                style={{
                  padding: "8px 16px",
                  border: "none",
                  cursor: "pointer",
                  fontWeight: 600,
                  background: !mostrarInactivos ? "#39a900" : "#fff",
                  color: !mostrarInactivos ? "#fff" : "#374151",
                }}
              >
                <i className="bi bi-person-check"></i> Activos
              </button>
              <button
                type="button"
                onClick={() => setMostrarInactivos(true)}
                style={{
                  padding: "8px 16px",
                  border: "none",
                  borderLeft: "1px solid #d1d5db",
                  cursor: "pointer",
                  fontWeight: 600,
                  background: mostrarInactivos ? "#6b7280" : "#fff",
                  color: mostrarInactivos ? "#fff" : "#374151",
                }}
              >
                <i className="bi bi-person-x"></i> Inactivos
              </button>
            </div>
          )}
        </div>
        {esAdmin && (
          <button className="btn-nuevo" onClick={() => navigate("/instructores/crear")}>
            <i className="bi bi-plus-circle"></i> Nuevo Instructor
          </button>
        )}
      </div>

      {esAdmin && (
        <div
          style={{
            margin: "16px 0",
            padding: 16,
            background: "#f8fafc",
            borderRadius: 10,
            border: "1px solid #e5e7eb",
          }}
        >
          <h3 style={{ margin: "0 0 8px", fontSize: 16 }}>
            <i className="bi bi-upload"></i> Carga masiva de instructores (sin foto)
          </h3>
          <p style={{ margin: "0 0 12px", color: "#6b7280", fontSize: 14 }}>
            Sube el Excel de planta (<code>.xlsx</code>) con columnas:
            <br />
            <code>NOMBRES Y APELLIDOS COMPLETOS | NUMERO DOCUMENTO | PLANTA / CONTRATO | CORREO ELECTRÓNICO PERSONAL | CORREO ELECTRÓNICO @SENA.EDU.CO</code>
            <br />
            También se acepta CSV. La foto la sube cada instructor en su perfil. La carga NO envía correos: usa el botón «Enviar correos» después.
          </p>
          <form onSubmit={manejarCargaMasiva} style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
            <input
              type="file"
              accept=".xlsx,.xls,.csv,.txt"
              onChange={(e) => setArchivoCarga(e.target.files?.[0] || null)}
            />
            <button type="submit" className="btn-nuevo" disabled={enviandoCarga || !archivoCarga}>
              {enviandoCarga ? (
                <>
                  <span className="spinner-border spinner-border-sm me-2" role="status" aria-hidden="true"></span>
                  Cargando... no cierres la página
                </>
              ) : (
                "Subir archivo"
              )}
            </button>
          </form>
          {enviandoCarga && (
            <div className="aviso-carga aviso-carga-info" role="status">
              <i className="bi bi-hourglass-split"></i> Procesando el archivo; te avisaremos cuando termine.
            </div>
          )}
          {errorCarga && (
            <div className="aviso-carga aviso-carga-error" role="alert">
              <i className="bi bi-exclamation-triangle-fill"></i> {errorCarga}
            </div>
          )}
          {resultadoCarga && (
            <div className="aviso-carga aviso-carga-exito" role="status">
              <i className="bi bi-check-circle-fill"></i> <strong>{resultadoCarga.mensaje}</strong>
              {resultadoCarga.detalle_errores?.length > 0 && (
                <ul style={{ marginTop: 6 }}>
                  {resultadoCarga.detalle_errores.slice(0, 8).map((er, idx) => (
                    <li key={idx}>
                      Fila {er.fila} ({er.correo}): {er.error}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </div>
      )}

      {esAdmin && (
        <div style={{ marginBottom: 12 }}>
          {(() => {
            const pendientesCount = instructores.filter(
              (i) => i.activo !== false && !i.credenciales_enviadas
            ).length;
            return (
              <button
                type="button"
                className="btn-nuevo"
                style={{ background: pendientesCount > 0 ? "#15803d" : "#6b7280" }}
                disabled={enviandoCorreosInst || pendientesCount === 0}
                onClick={enviarCorreosPendientes}
                title={
                  pendientesCount > 0
                    ? `Solo activos pendientes de recibir credenciales (${pendientesCount})`
                    : "No hay instructores pendientes de correo"
                }
              >
                <i className="bi bi-envelope-arrow-up"></i>{" "}
                {enviandoCorreosInst
                  ? "Enviando..."
                  : pendientesCount > 0
                    ? `Enviar correos (pendientes: ${pendientesCount})`
                    : "Enviar correos (0 pendientes)"}
              </button>
            );
          })()}
        </div>
      )}

      <div className="barra-superior">
        <div className="buscador">
          <span className="buscador-icono"><i className="bi bi-search"></i></span>
          <input
            type="text"
            placeholder="Buscar instructor..."
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
          />
        </div>
      </div>

      {cargando && <p className="text-muted">Cargando instructores...</p>}
      {error && <p className="form-mensaje-error">{error}</p>}

      {!cargando && !error && instructoresFiltrados.length === 0 && (
        <div className="estado-vacio">
          <i className="bi bi-search"></i>
          <h4>No se encontraron instructores</h4>
          <p>{instructores.length === 0
            ? (mostrarInactivos ? "No hay instructores inactivos." : "Aún no hay instructores activos.")
            : "Intenta con otro término de búsqueda"}</p>
        </div>
      )}

      {!cargando && instructoresFiltrados.length > 0 && (
        <div className="grid-instructores">
          {[...instructoresFiltrados]
            .sort((a, b) =>
              `${a.nombre || ""} ${a.apellido || ""}`.localeCompare(
                `${b.nombre || ""} ${b.apellido || ""}`,
                "es"
              )
            )
            .map((inst) => (
            <div className="instructor-card" key={inst.id_instructor}>
              <div className="perfil">
                {inst.foto ? (
                  <img
                    className="foto"
                    src={mediaUrl(inst.foto)}
                    alt={inst.nombre}
                    onError={(e) => {
                      e.target.style.display = "none";
                      e.target.parentElement.innerHTML = '<div class="foto-placeholder"><i class="bi bi-person-fill"></i></div>';
                    }}
                  />
                ) : (
                  <div className="foto-placeholder"><i className="bi bi-person-fill"></i></div>
                )}
                <div>
                  <h4>{inst.nombre} {inst.apellido}</h4>
                  <div className="badges-competencias">
                    {(inst.competencias || []).map((c) => (
                      <span className="badge-competencia" key={c.id_competencia}>{c.nombre}</span>
                    ))}
                  </div>
                </div>
              </div>
              <hr />
              <p><i className="bi bi-envelope"></i> {inst.correo}</p>
              {esAdmin && inst.activo !== false && (
                <button
                  type="button"
                  className={`btn btn-sm ${inst.credenciales_enviadas ? "btn-outline-secondary" : "btn-outline-success"}`}
                  style={{ marginBottom: 8 }}
                  disabled={enviandoCorreoUnoInst === inst.id_instructor}
                  onClick={() => enviarCorreoUnInstructor(inst)}
                  title={
                    inst.credenciales_enviadas
                      ? "Correo ya enviado. Clic para reenviar"
                      : "Enviar correo solo a este instructor"
                  }
                >
                  <i className={`bi ${inst.credenciales_enviadas ? "bi-envelope-check-fill" : "bi-envelope-check"}`}></i>{" "}
                  {enviandoCorreoUnoInst === inst.id_instructor
                    ? "Enviando..."
                    : inst.credenciales_enviadas
                      ? "Correo enviado · Reenviar"
                      : "Enviar correo"}
                </button>
              )}
              {esAdmin ? (
                <p title="N° Documento"><i className="bi bi-person-vcard"></i> {inst.telefono}</p>
              ) : (
                <p style={{ marginTop: 6 }}>
                  <i className="bi bi-bookmark-check"></i>{" "}
                  {inst.id_resultado_asignado
                    ? (mapaRA[inst.id_resultado_asignado] || `RA #${inst.id_resultado_asignado}`)
                    : "Sin resultado de aprendizaje asignado"}
                </p>
              )}
              {esAdmin && (
                <div className="acciones">
                  <button className="btn-editar" title="Editar" onClick={() => navigate(`/instructores/editar/${inst.id_instructor}`)}>
                    <i className="bi bi-pencil"></i>
                  </button>
                  
                  {inst.activo === false ? (
                    <button
                      className="btn-editar-icon"
                      title="Reactivar"
                      onClick={() => manejarReactivar(inst.id_instructor, `${inst.nombre} ${inst.apellido}`)}
                    >
                      <i className="bi bi-person-check"></i>
                    </button>
                  ) : (
                    <button
                      className="btn-eliminar-icon"
                      title="Desactivar"
                      onClick={() => manejarEliminar(inst.id_instructor)}
                    >
                      <i className="bi bi-person-x"></i>
                    </button>
                  )}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export default Instructores;