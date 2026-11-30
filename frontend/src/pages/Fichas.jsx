import { useEffect, useState } from "react";
import {
  listarFichas,
  crearFicha,
  actualizarFicha,
  eliminarFicha,
  reactivarFicha,
} from "../services/FichaServices";
import { mensajeError } from "../api/axiosConfig";
import {
  listarAprendices,
  listarAprendicesPorFicha,
  cargaMasivaAprendices,
  actualizarAprendiz,
  desactivarAprendiz,
  reactivarAprendiz,
  reenviarCorreosFicha,
  reenviarCorreoAprendiz,
  crearAprendiz,
} from "../services/Aprendizservice";
import {
  listarInstructoresPorFicha,
  crearFichaInstructor,
  actualizarFichaInstructor,
  desactivarFichaInstructor,
  reactivarFichaInstructor,
  eliminarFichaInstructor,
} from "../services/Fichainstructorservice";
import { listarInstructores } from "../services/instructorService";
import { listarPeriodos } from "../services/PeriodoService";
import { obtenerInstructor } from "../services/instructorService";
import { listarResultadosAprendizaje } from "../services/resultadoAprendizajeService";
import "../styles/Fichas.css";

function Fichas() {
  const [fichas, setFichas] = useState([]);
  const [aprendices, setAprendices] = useState([]);
  const [instructores, setInstructores] = useState([]);
  const [periodos, setPeriodos] = useState([]);
  const [resultadosRA, setResultadosRA] = useState([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState("");
  const [busqueda, setBusqueda] = useState("");
  // Filtro de estado de fichas: activas | inactivas | todas
  const [filtroEstado, setFiltroEstado] = useState("activas");
  const [avisoFichas, setAvisoFichas] = useState(null); // { tipo: "exito"|"error", texto }
  const [errorCarga, setErrorCarga] = useState("");

  const [mostrarModal, setMostrarModal] = useState(false);
  const [editando, setEditando] = useState(null);
  const [formulario, setFormulario] = useState({
    numero_ficha: "",
    programa: "",
    descripcion: "",
  });
  const [guardando, setGuardando] = useState(false);

  const [fichaSeleccionada, setFichaSeleccionada] = useState(null);
  const [instructoresFicha, setInstructoresFicha] = useState([]);
  const [cargandoDetalle, setCargandoDetalle] = useState(false);

  const [mostrarAsignar, setMostrarAsignar] = useState(false);
  const [idsInstructoresSeleccionados, setIdsInstructoresSeleccionados] = useState([]);
  // Config por instructor: { [id_instructor]: { id_resultado: "", busquedaRA: "" } }
  const [configPorInstructor, setConfigPorInstructor] = useState({});
  // Periodo único para toda la asignación
  const [periodoAsignacion, setPeriodoAsignacion] = useState("");
  const [guardandoAsignacion, setGuardandoAsignacion] = useState(false);
  // Edición de asignación existente: { id_relacion, id_instructor, id_periodo, id_resultado, nombre }
  const [editandoAsignacion, setEditandoAsignacion] = useState(null);
  const [guardandoEdicion, setGuardandoEdicion] = useState(false);
  const [archivoCarga, setArchivoCarga] = useState(null);
  const [periodoCarga, setPeriodoCarga] = useState("");
  const [enviandoCarga, setEnviandoCarga] = useState(false);
  const [resultadoCarga, setResultadoCarga] = useState(null);
  const [aprendicesFicha, setAprendicesFicha] = useState([]);
  const [editAprendiz, setEditAprendiz] = useState(null);
  const [formAprendiz, setFormAprendiz] = useState({ nombre: "", apellido: "", correo: "" });
  const [guardandoAprendiz, setGuardandoAprendiz] = useState(false);
  const [enviandoCorreosFicha, setEnviandoCorreosFicha] = useState(false);
  const [busquedaInstructorAsignar, setBusquedaInstructorAsignar] = useState("");
  const [mostrarCrearAprendiz, setMostrarCrearAprendiz] = useState(false);
  const [formNuevoAprendiz, setFormNuevoAprendiz] = useState({
    nombre: "",
    apellido: "",
    correo: "",
    enviar_correo: true,
  });
  const [guardandoNuevoAprendiz, setGuardandoNuevoAprendiz] = useState(false);
  const [enviandoCorreoUno, setEnviandoCorreoUno] = useState(null);



  const cargarDatos = async () => {
    try {
      setCargando(true);
      setError("");
      const [fichasData, aprendicesData, instructoresData, periodosData, raData] =
        await Promise.all([
          listarFichas(),
          listarAprendices(),
          listarInstructores(),
          listarPeriodos(),
          listarResultadosAprendizaje().catch(() => []),
        ]);
      setFichas(fichasData);
      setAprendices(aprendicesData);
      setInstructores(instructoresData);
      setPeriodos(periodosData);
      setResultadosRA(
        (raData || []).filter((r) => r.estado !== false && r.estado !== 0)
      );
    } catch (err) {
      console.error(err);
      setError("No se pudieron cargar las fichas.");
    } finally {
      setCargando(false);
    }
  };

  useEffect(() => {
    cargarDatos();
  }, []);

  const contarAprendices = (idFicha) =>
    aprendices.filter((a) => a.id_ficha === idFicha).length;

  const fichaActiva = (f) => f.activo !== false;
  const texto = busqueda.toLowerCase().trim();
  const fichasFiltradas = fichas.filter((f) => {
    if (filtroEstado === "activas" && !fichaActiva(f)) return false;
    if (filtroEstado === "inactivas" && fichaActiva(f)) return false;
    if (!texto) return true;
    return (
      String(f.numero_ficha || "").toLowerCase().includes(texto) ||
      String(f.programa || "").toLowerCase().includes(texto)
    );
  });
  const totalInactivas = fichas.filter((f) => !fichaActiva(f)).length;

  const abrirCrear = () => {
    setEditando(null);
    setFormulario({ numero_ficha: "", programa: "", descripcion: "" });
    setError("");
    setMostrarModal(true);
  };

  const abrirEditar = (ficha) => {
    setEditando(ficha);
    setFormulario({
      numero_ficha: ficha.numero_ficha,
      programa: ficha.programa,
      descripcion: ficha.descripcion || "",
    });
    setError("");
    setMostrarModal(true);
  };

  const cerrarModal = () => {
    setMostrarModal(false);
    setEditando(null);
    setFormulario({ numero_ficha: "", programa: "", descripcion: "" });
    setError("");
  };

  const manejarCambio = (e) => {
    const { name, value } = e.target;
    setFormulario((prev) => ({ ...prev, [name]: value }));
  };

  const manejarGuardar = async (e) => {
    e.preventDefault();
    setError("");
    if (!formulario.numero_ficha.trim() || !formulario.programa.trim()) {
      setError("Numero de ficha y programa son obligatorios.");
      return;
    }
    try {
      setGuardando(true);
      if (editando) {
        await actualizarFicha(editando.id_ficha, formulario);
      } else {
        await crearFicha(formulario);
      }
      cerrarModal();
      await cargarDatos();
    } catch (err) {
      const detalle = err.response?.data?.detail;
      setError(typeof detalle === "string" ? detalle : "Error al guardar la ficha.");
    } finally {
      setGuardando(false);
    }
  };

  const manejarEliminar = async (ficha) => {
    const conDatos = contarAprendices(ficha.id_ficha) > 0;
    const pregunta = conDatos
      ? `¿Eliminar la ficha ${ficha.numero_ficha}?\n\n` +
        "Tiene aprendices asociados, por eso se DESACTIVARÁ (no se borra el historial de evaluaciones). " +
        "Podrás reactivarla después desde el filtro «Inactivas»."
      : `¿Eliminar la ficha ${ficha.numero_ficha}?\n\n` +
        "Si no tiene aprendices ni instructores se eliminará definitivamente; " +
        "si tiene datos asociados se desactivará.";
    if (!window.confirm(pregunta)) return;
    try {
      setAvisoFichas(null);
      const res = await eliminarFicha(ficha.id_ficha);
      // Actualizar la lista de inmediato (sin esperar recarga)
      if (res?.accion === "desactivada") {
        setFichas((prev) =>
          prev.map((f) => (f.id_ficha === ficha.id_ficha ? { ...f, activo: false } : f))
        );
      } else {
        setFichas((prev) => prev.filter((f) => f.id_ficha !== ficha.id_ficha));
      }
      setAvisoFichas({
        tipo: "exito",
        texto:
          res?.mensaje ||
          (res?.accion === "desactivada" ? "Ficha desactivada." : "Ficha eliminada correctamente."),
      });
      cargarDatos();
    } catch (err) {
      setAvisoFichas({ tipo: "error", texto: mensajeError(err, "No se pudo eliminar la ficha.") });
    }
  };

  const manejarReactivarFicha = async (ficha) => {
    if (!window.confirm(`¿Reactivar la ficha ${ficha.numero_ficha}?`)) return;
    try {
      setAvisoFichas(null);
      await reactivarFicha(ficha.id_ficha);
      setFichas((prev) =>
        prev.map((f) => (f.id_ficha === ficha.id_ficha ? { ...f, activo: true } : f))
      );
      setAvisoFichas({ tipo: "exito", texto: `Ficha ${ficha.numero_ficha} reactivada.` });
    } catch (err) {
      setAvisoFichas({ tipo: "error", texto: mensajeError(err, "No se pudo reactivar la ficha.") });
    }
  };

  const abrirDetalle = async (ficha) => {
    setFichaSeleccionada(ficha);
    setInstructoresFicha([]);
    setAprendicesFicha([]);
    setEditAprendiz(null);
    setCargandoDetalle(true);
    setMostrarAsignar(false);
    setIdsInstructoresSeleccionados([]);
    setConfigPorInstructor({});
    setPeriodoAsignacion("");
    setEditandoAsignacion(null);
    try {
      const aprs = await listarAprendicesPorFicha(ficha.id_ficha).catch(() => []);
      setAprendicesFicha(Array.isArray(aprs) ? aprs : []);
      const relacionesRaw = await listarInstructoresPorFicha(ficha.id_ficha);
      const relaciones = Array.isArray(relacionesRaw) ? relacionesRaw : [];

      // Resolver datos del instructor desde el listado local (ya cargado)
      // y solo llamar a la API si no está en memoria.
      const mapeados = await Promise.all(
        relaciones.map(async (rel) => {
          const idInst = Number(rel.id_instructor);
          let inst =
            instructores.find((i) => Number(i.id_instructor) === idInst) || null;
          if (!inst) {
            inst = await obtenerInstructor(idInst).catch(() => null);
          }
          // Aunque no se encuentre el instructor, no descartar la asignación:
          // se muestra con datos mínimos para que no "desaparezca".
          const base = inst || {
            id_instructor: idInst,
            nombre: `Instructor`,
            apellido: `#${idInst}`,
            correo: "",
          };
          const periodo = periodos.find(
            (p) => Number(p.id_periodo) === Number(rel.id_periodo)
          );
          const ra = resultadosRA.find(
            (r) => Number(r.id_resultado) === Number(rel.id_resultado)
          );
          const idRel =
            rel.id ?? rel.id_relacion ?? rel.id_ficha_instructor ?? null;
          const activoAsig =
            rel.activo !== false &&
            rel.activo !== 0 &&
            rel.activo !== "false" &&
            rel.activo !== "0";
          return {
            ...base,
            id_relacion: idRel,
            id_periodo: rel.id_periodo,
            id_resultado: rel.id_resultado ?? null,
            activo_asignacion: activoAsig,
            nombre_periodo:
              periodo?.nombre ||
              (rel.id_periodo != null ? `Periodo #${rel.id_periodo}` : "—"),
            nombre_resultado:
              (ra
                ? `${ra.codigo ? ra.codigo + " — " : ""}${ra.nombre}`
                : null) ||
              (rel.id_resultado ? `RA #${rel.id_resultado}` : null),
          };
        })
      );
      setInstructoresFicha(mapeados);
    } catch (err) {
      console.error("No se pudieron cargar los instructores de la ficha", err);
      setError(
        "No se pudieron cargar los instructores asignados. Revisa la consola o recarga."
      );
    } finally {
      setCargandoDetalle(false);
    }
  };

  const cerrarDetalle = () => {
    setFichaSeleccionada(null);
    setInstructoresFicha([]);
    setAprendicesFicha([]);
    setEditAprendiz(null);
    setMostrarAsignar(false);
    setIdsInstructoresSeleccionados([]);
    setConfigPorInstructor({});
    setEditandoAsignacion(null);
  };

  const abrirEditarAprendiz = (a) => {
    setEditAprendiz(a);
    setFormAprendiz({
      nombre: a.nombre || "",
      apellido: a.apellido || "",
      correo: a.correo || "",
    });
  };

  const guardarAprendiz = async (e) => {
    e.preventDefault();
    if (!editAprendiz) return;
    try {
      setGuardandoAprendiz(true);
      setError("");
      await actualizarAprendiz(editAprendiz.id_aprendiz, {
        nombre: formAprendiz.nombre.trim(),
        apellido: formAprendiz.apellido.trim(),
        correo: formAprendiz.correo.trim().toLowerCase(),
      });
      const aprs = await listarAprendicesPorFicha(fichaSeleccionada.id_ficha);
      setAprendicesFicha(aprs);
      setEditAprendiz(null);
      await cargarDatos();
    } catch (err) {
      const detalle = err.response?.data?.detail;
      setError(typeof detalle === "string" ? detalle : "No se pudo actualizar el aprendiz.");
    } finally {
      setGuardandoAprendiz(false);
    }
  };


    const recargarAprendicesFicha = async () => {
    if (!fichaSeleccionada) return;
    const aprs = await listarAprendicesPorFicha(fichaSeleccionada.id_ficha).catch(() => []);
    setAprendicesFicha(Array.isArray(aprs) ? aprs : []);
  };

  /** soloPendientes=true: solo quienes no han recibido; false: reenvía a todos los activos */
  const reenviarCorreos = async (soloPendientes = true) => {
    if (!fichaSeleccionada) return;
    const activos = aprendicesFicha.filter((a) => a.activo !== false);
    const pendientes = activos.filter((a) => !a.credenciales_enviadas).length;
    const yaEnviados = activos.filter((a) => a.credenciales_enviadas).length;

    if (soloPendientes) {
      if (pendientes === 0) {
        alert("No hay aprendices activos pendientes de recibir correo en esta ficha.");
        return;
      }
      if (
        !window.confirm(
          `¿Enviar usuario y contraseña a ${pendientes} aprendiz(ces) ACTIVO(S) que aún no han recibido correo?\n\nLos inactivos y quienes ya recibieron se omiten.`
        )
      )
        return;
    } else {
      if (activos.length === 0) {
        alert("No hay aprendices activos en esta ficha.");
        return;
      }
      if (
        !window.confirm(
          `¿Reenviar credenciales a TODOS los ${activos.length} aprendiz(ces) activos de esta ficha?\n\n` +
            `(${yaEnviados} ya habían recibido correo; ${pendientes} están pendientes.)\n` +
            `Se generará/enviará de nuevo la contraseña temporal.`
        )
      )
        return;
    }
    try {
      setEnviandoCorreosFicha(true);
      const res = await reenviarCorreosFicha(fichaSeleccionada.id_ficha, {
        solo_pendientes: !!soloPendientes,
      });
      alert(res.mensaje || `Enviados: ${res.enviados}`);
      await recargarAprendicesFicha();
    } catch (e) {
      alert(e.response?.data?.detail || "No se pudieron enviar los correos.");
    } finally {
      setEnviandoCorreosFicha(false);
    }
  };

  const enviarCorreoUnAprendiz = async (a) => {
    if (!fichaSeleccionada || !a?.id_aprendiz) return;
    const yaEnviado = !!a.credenciales_enviadas;
    if (
      !window.confirm(
        yaEnviado
          ? `Ya se envió correo a ${a.nombre} ${a.apellido}.\n¿Reenviar credenciales de acceso a ${a.correo}?`
          : `¿Enviar usuario y contraseña solo a ${a.nombre} ${a.apellido} (${a.correo})?`
      )
    )
      return;
    try {
      setEnviandoCorreoUno(a.id_aprendiz);
      const res = await reenviarCorreoAprendiz(
        fichaSeleccionada.id_ficha,
        a.id_aprendiz
      );
      alert(res.mensaje || "Correo enviado.");
      await recargarAprendicesFicha();
    } catch (e) {
      alert(e.response?.data?.detail || "No se pudo enviar el correo.");
    } finally {
      setEnviandoCorreoUno(null);
    }
  };

  const guardarNuevoAprendiz = async (e) => {
    e.preventDefault();
    if (!fichaSeleccionada) return;
    const { nombre, apellido, correo, enviar_correo } = formNuevoAprendiz;
    if (!nombre.trim() || !apellido.trim() || !correo.trim()) {
      alert("Nombre, apellido y correo son obligatorios.");
      return;
    }
    try {
      setGuardandoNuevoAprendiz(true);
      // Periodo activo o el de la carga
      const periodoActivo =
        periodos.find(
          (p) => String(p.estado || "").toLowerCase() === "activo"
        ) || periodos[0];
      await crearAprendiz({
        nombre: nombre.trim(),
        apellido: apellido.trim(),
        correo: correo.trim().toLowerCase(),
        id_ficha: fichaSeleccionada.id_ficha,
        id_periodo: periodoActivo?.id_periodo,
        enviar_correo: !!enviar_correo,
      });
      setFormNuevoAprendiz({
        nombre: "",
        apellido: "",
        correo: "",
        enviar_correo: true,
      });
      setMostrarCrearAprendiz(false);
      const lista = await listarAprendicesPorFicha(fichaSeleccionada.id_ficha);
      setAprendicesFicha(lista);
      alert(
        enviar_correo
          ? "Aprendiz creado y correo enviado."
          : "Aprendiz creado. Puedes enviarle el correo después con el botón del sobre."
      );
    } catch (err) {
      const d = err.response?.data?.detail;
      alert(typeof d === "string" ? d : "No se pudo crear el aprendiz.");
    } finally {
      setGuardandoNuevoAprendiz(false);
    }
  };


  const toggleActivoAprendiz = async (a) => {
    const accion = a.activo ? "desactivar" : "reactivar";
    const msg = a.activo
      ? `¿Desactivar a ${a.nombre} ${a.apellido}? No podrá iniciar sesión (desertor/baja).`
      : `¿Reactivar a ${a.nombre} ${a.apellido}?`;
    if (!window.confirm(msg)) return;
    try {
      if (a.activo) await desactivarAprendiz(a.id_aprendiz);
      else await reactivarAprendiz(a.id_aprendiz);
      const aprs = await listarAprendicesPorFicha(fichaSeleccionada.id_ficha);
      setAprendicesFicha(aprs);
      await cargarDatos();
    } catch (err) {
      const detalle = err.response?.data?.detail;
      alert(typeof detalle === "string" ? detalle : `No se pudo ${accion} el aprendiz.`);
    }
  };


  const toggleInstructorCheck = (id) => {
    setIdsInstructoresSeleccionados((prev) => {
      if (prev.includes(id)) {
        setConfigPorInstructor((cfg) => {
          const next = { ...cfg };
          delete next[id];
          return next;
        });
        return prev.filter((x) => x !== id);
      }
      setConfigPorInstructor((cfg) => ({
        ...cfg,
        [id]: { id_resultado: "", busquedaRA: "" },
      }));
      return [...prev, id];
    });
  };

  const actualizarConfigInstructor = (idInstructor, campo, valor) => {
    setConfigPorInstructor((prev) => ({
      ...prev,
      [idInstructor]: {
        ...(prev[idInstructor] || { id_resultado: "", busquedaRA: "" }),
        [campo]: valor,
      },
    }));
  };

  const manejarAsignarInstructor = async (e) => {
    e.preventDefault();
    setError("");
    if (!idsInstructoresSeleccionados.length) {
      setError("Debes seleccionar al menos un instructor.");
      return;
    }

    if (!periodoAsignacion) {
      setError("Debes seleccionar el periodo de la asignación.");
      return;
    }

    const periodoSel = periodos.find(
      (p) => String(p.id_periodo) === String(periodoAsignacion)
    );
    if (
      periodoSel &&
      String(periodoSel.estado || "").toLowerCase() !== "activo"
    ) {
      setError(
        "No se puede asignar: el periodo está desactivado. Elige un periodo activo."
      );
      return;
    }

    // Cada instructor debe tener un RA seleccionado
    const sinRA = [];
    for (const idInst of idsInstructoresSeleccionados) {
      const cfg = configPorInstructor[idInst] || {};
      if (!cfg.id_resultado) {
        const nombre =
          instructores.find((i) => Number(i.id_instructor) === Number(idInst))
            ?.nombre || `ID ${idInst}`;
        sinRA.push(nombre);
      }
    }
    if (sinRA.length) {
      setError(
        `Debes seleccionar un resultado de aprendizaje para: ${sinRA.join(", ")}.`
      );
      return;
    }

    // No permitir el mismo RA en dos instructores del lote
    const raUsados = {};
    for (const idInst of idsInstructoresSeleccionados) {
      const cfg = configPorInstructor[idInst] || {};
      const idRa = String(cfg.id_resultado);
      if (raUsados[idRa]) {
        const nombre1 = raUsados[idRa];
        const nombre2 =
          instructores.find((i) => Number(i.id_instructor) === Number(idInst))
            ?.nombre || `ID ${idInst}`;
        const ra = resultadosRA.find(
          (r) => String(r.id_resultado) === idRa
        );
        const nombreRa = ra
          ? `${ra.codigo ? ra.codigo + " — " : ""}${ra.nombre}`
          : `RA #${idRa}`;
        setError(
          `El resultado de aprendizaje "${nombreRa}" ya está seleccionado para ${nombre1}. ` +
            `No se puede asignar el mismo RA a ${nombre2}. Cada RA solo puede ir a un instructor.`
        );
        return;
      }
      raUsados[idRa] =
        instructores.find((i) => Number(i.id_instructor) === Number(idInst))
          ?.nombre || `ID ${idInst}`;
    }

    // RAs ya asignados en esta ficha+periodo (activos)
    const rasYaAsignados = new Set(
      (instructoresFicha || [])
        .filter(
          (inst) =>
            inst.activo !== false &&
            String(inst.id_periodo) === String(periodoAsignacion) &&
            inst.id_resultado
        )
        .map((inst) => String(inst.id_resultado))
    );
    for (const idInst of idsInstructoresSeleccionados) {
      const cfg = configPorInstructor[idInst] || {};
      if (rasYaAsignados.has(String(cfg.id_resultado))) {
        const ra = resultadosRA.find(
          (r) => String(r.id_resultado) === String(cfg.id_resultado)
        );
        const nombreRa = ra
          ? `${ra.codigo ? ra.codigo + " — " : ""}${ra.nombre}`
          : `RA #${cfg.id_resultado}`;
        setError(
          `El resultado de aprendizaje "${nombreRa}" ya está asignado a otro instructor en esta ficha y periodo.`
        );
        return;
      }
    }

    try {
      setGuardandoAsignacion(true);
      const errores = [];
      for (const idInst of idsInstructoresSeleccionados) {
        const cfg = configPorInstructor[idInst] || {};
        try {
          await crearFichaInstructor({
            id_ficha: fichaSeleccionada.id_ficha,
            id_instructor: Number(idInst),
            id_periodo: Number(periodoAsignacion),
            id_resultado: Number(cfg.id_resultado),
          });
        } catch (err) {
          const detalle = err.response?.data?.detail;
          const nombre =
            instructores.find((i) => Number(i.id_instructor) === Number(idInst))
              ?.nombre || `ID ${idInst}`;
          let msg = "error";
          if (typeof detalle === "string") msg = detalle;
          else if (Array.isArray(detalle))
            msg = detalle
              .map((d) => d.msg || d.message || JSON.stringify(d))
              .join("; ");
          else if (!err.response)
            msg =
              "Sin respuesta del servidor. Reinicia el backend (posible columna 'activo' faltante).";
          errores.push(`${nombre}: ${msg}`);
        }
      }
      if (errores.length) {
        setError(
          errores.length === idsInstructoresSeleccionados.length
            ? errores.join(" · ")
            : `Algunos no se asignaron: ${errores.join(" · ")}`
        );
      } else {
        setMostrarAsignar(false);
        setIdsInstructoresSeleccionados([]);
        setConfigPorInstructor({});
        setPeriodoAsignacion("");
      }
      await abrirDetalle(fichaSeleccionada);
      await cargarDatos();
    } catch (err) {
      const detalle = err.response?.data?.detail;
      if (!err.response) {
        setError(
          "No hay conexión con el backend. Detén y vuelve a iniciar el servidor FastAPI."
        );
      } else {
        setError(
          typeof detalle === "string" ? detalle : "Error al asignar instructor."
        );
      }
    } finally {
      setGuardandoAsignacion(false);
    }
  };

  const manejarCargaMasiva = async (e) => {
    e.preventDefault();
    if (!archivoCarga) {
      setError("Selecciona un archivo Excel (.xlsx) o CSV.");
      return;
    }
    const antes = aprendices.length;
    try {
      setEnviandoCarga(true);
      setError("");
      setErrorCarga("");
      setResultadoCarga(null);
      const fd = new FormData();
      fd.append("archivo", archivoCarga);
      if (periodoCarga) fd.append("id_periodo", periodoCarga);
      fd.append("enviar_correo", "false");
      if (fichaSeleccionada?.id_ficha) {
        fd.append("id_ficha", fichaSeleccionada.id_ficha);
      }
      const res = await cargaMasivaAprendices(fd);
      setResultadoCarga(res);
      setArchivoCarga(null);
      if (e.target?.reset) e.target.reset();
      await cargarDatos();
    } catch (err) {
      if (!err.response) {
        // Sin respuesta (tiempo agotado / red): la carga pudo terminar en el servidor.
        // Se consulta de nuevo para informar el resultado real.
        try {
          const lista = await listarAprendices();
          setAprendices(lista);
          const nuevos = (lista?.length || 0) - antes;
          if (nuevos > 0) {
            setResultadoCarga({
              mensaje: `Carga completada: se registraron ${nuevos} aprendiz(ces). ` +
                "(El servidor tardó en responder, pero los datos sí se guardaron.)",
            });
            setArchivoCarga(null);
            await cargarDatos();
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

  const manejarDesasignarInstructor = async (idRelacion) => {
    if (!idRelacion) {
      alert("No se pudo identificar la asignación (id faltante). Recarga el detalle e intenta de nuevo.");
      return;
    }
    if (
      !window.confirm(
        "¿Desactivar este instructor en la ficha para este periodo?\n" +
          "No se borra: quedará en la lista de desactivados y podrás reactivarlo después."
      )
    )
      return;
    try {
      await desactivarFichaInstructor(idRelacion);
      setEditandoAsignacion(null);
      await abrirDetalle(fichaSeleccionada);
      await cargarDatos();
    } catch (err) {
      // fallback a DELETE (también soft en backend)
      try {
        await eliminarFichaInstructor(idRelacion);
        setEditandoAsignacion(null);
        await abrirDetalle(fichaSeleccionada);
        await cargarDatos();
      } catch (err2) {
        alert(
          err2.response?.data?.detail ||
            err.response?.data?.detail ||
            "Error al desactivar la asignación."
        );
      }
    }
  };

  const manejarReactivarAsignacion = async (idRelacion) => {
    if (!idRelacion) return;
    try {
      await reactivarFichaInstructor(idRelacion);
      await abrirDetalle(fichaSeleccionada);
      await cargarDatos();
    } catch (err) {
      alert(err.response?.data?.detail || "Error al reactivar la asignación.");
    }
  };

  const iniciarEditarAsignacion = (inst) => {
    setEditandoAsignacion({
      id_relacion: inst.id_relacion,
      id_instructor: inst.id_instructor,
      id_periodo: inst.id_periodo ? String(inst.id_periodo) : "",
      id_resultado: inst.id_resultado ? String(inst.id_resultado) : "",
      nombre: `${inst.nombre || ""} ${inst.apellido || ""}`.trim(),
    });
    setError("");
  };

  const manejarGuardarEdicionAsignacion = async (e) => {
    e.preventDefault();
    if (!editandoAsignacion?.id_relacion) return;
    try {
      setGuardandoEdicion(true);
      setError("");
      const idRel = Number(editandoAsignacion.id_relacion);
      if (!idRel) {
        setError("Id de asignación inválido. Cierra el detalle y ábrelo de nuevo.");
        return;
      }
      // Solo se permite editar el Resultado de Aprendizaje (RA); el periodo se conserva.
      await actualizarFichaInstructor(idRel, {
        id_resultado: editandoAsignacion.id_resultado
          ? Number(editandoAsignacion.id_resultado)
          : null,
        activo: true,
      });
      setEditandoAsignacion(null);
      await abrirDetalle(fichaSeleccionada);
      await cargarDatos();
    } catch (err) {
      const detalle = err.response?.data?.detail;
      setError(
        typeof detalle === "string"
          ? detalle
          : "Error al actualizar la asignación."
      );
    } finally {
      setGuardandoEdicion(false);
    }
  };

  return (
    <div className="pagina-fichas">
      <div className="encabezado">
        <div>
          <h1 className="titulo">Gestion de Fichas</h1>
          <p className="subtitulo">
            Consulta y administra las fichas de formacion registradas en el sistema
          </p>
        </div>
        <button className="btn btn-success" onClick={abrirCrear}>
          <i className="bi bi-plus-circle"></i> Nueva Ficha
        </button>
      </div>


      <div className="form-inline-card" style={{ marginBottom: "1.5rem" }}>
        <h4><i className="bi bi-upload"></i> Carga masiva de aprendices (coordinación)</h4>
        <p className="subtitulo" style={{ marginBottom: 12 }}>
          Sube el <strong>Reporte de Aprendices</strong> SENA (.xlsx) con columnas: <code>Tipo de Documento, Número de Documento, Nombre, Apellidos, Celular, Correo Electrónico, Estado</code>. La ficha se lee de «Ficha de Caracterización» del archivo (o formato CSV simple).
          Cada aprendiz queda asignado a su ficha. Los correos se envían después desde el detalle de la ficha con el botón de enviar correos.
        </p>
        <form onSubmit={manejarCargaMasiva} className="form-inline-row" style={{ flexWrap: "wrap", gap: 12 }}>
          <div>
            <label>Archivo Excel / CSV</label>
            <input
              type="file"
              accept=".xlsx,.xls,.csv,.txt,.tsv"
              onChange={(e) => setArchivoCarga(e.target.files?.[0] || null)}
            />
          </div>
          <div>
            <label>Periodo (opcional)</label>
            <select value={periodoCarga} onChange={(e) => setPeriodoCarga(e.target.value)}>
              <option value="">Periodo activo</option>
              {periodos.filter((p) => String(p.estado).toLowerCase() === "activo").map((p) => (
                <option key={p.id_periodo} value={p.id_periodo}>{p.nombre}</option>
              ))}
            </select>
          </div>
          <div style={{ alignSelf: "flex-end" }}>
            <button type="submit" className="btn btn-success" disabled={enviandoCarga}>
              {enviandoCarga ? (
                <>
                  <span className="spinner-border spinner-border-sm me-2" role="status" aria-hidden="true"></span>
                  Cargando... no cierres la página
                </>
              ) : (
                "Subir aprendices"
              )}
            </button>
          </div>
        </form>
        {enviandoCarga && (
          <div className="aviso-carga aviso-carga-info" role="status">
            <i className="bi bi-hourglass-split"></i> Procesando el archivo. Con muchas filas puede
            tardar unos segundos; te avisaremos cuando termine.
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
              <ul style={{ marginTop: 8 }}>
                {resultadoCarga.detalle_errores.slice(0, 10).map((er, idx) => (
                  <li key={idx}>Fila {er.fila} ({er.correo}): {er.error}</li>
                ))}
              </ul>
            )}
          </div>
        )}
      </div>

      <div className="barra-superior">
        <div className="buscador">
          <span className="buscador-icono"><i className="bi bi-search"></i></span>
          <input
            type="text"
            placeholder="Buscar por numero de ficha o programa..."
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
          />
        </div>
        <div className="filtro-estado-fichas" role="group" aria-label="Filtrar por estado">
          {[
            { id: "activas", label: "Activas" },
            { id: "inactivas", label: `Inactivas${totalInactivas ? ` (${totalInactivas})` : ""}` },
            { id: "todas", label: "Todas" },
          ].map((op) => (
            <button
              key={op.id}
              type="button"
              className={filtroEstado === op.id ? "activo" : ""}
              onClick={() => setFiltroEstado(op.id)}
            >
              {op.label}
            </button>
          ))}
        </div>
      </div>

      {avisoFichas && (
        <div className={`aviso-carga aviso-carga-${avisoFichas.tipo}`} role="status">
          <i className={`bi ${avisoFichas.tipo === "error" ? "bi-exclamation-triangle-fill" : "bi-check-circle-fill"}`}></i>{" "}
          {avisoFichas.texto}
          <button type="button" className="aviso-cerrar" onClick={() => setAvisoFichas(null)} aria-label="Cerrar">
            <i className="bi bi-x-lg"></i>
          </button>
        </div>
      )}

      {!cargando && !error && (
        <p className="contador-resultados">
          {fichasFiltradas.length}{" "}
          {fichasFiltradas.length === 1 ? "ficha encontrada" : "fichas encontradas"}
        </p>
      )}

      {cargando && <p className="text-muted">Cargando fichas...</p>}
      {error && !mostrarModal && <p className="text-danger">{error}</p>}

      {!cargando && !error && fichasFiltradas.length === 0 && (
        <div className="estado-vacio">
          <i className="bi bi-search"></i>
          <h4>No se encontraron fichas</h4>
          <p>
            {fichas.length === 0
              ? "Aun no hay fichas registradas. Crea una nueva ficha para comenzar."
              : "Intenta con otro termino de busqueda"}
          </p>
        </div>
      )}

      {!cargando && fichasFiltradas.length > 0 && (
        <div className="grid-fichas">
          {fichasFiltradas.map((ficha) => (
            <div
              className={`ficha-card ficha-item ${fichaActiva(ficha) ? "" : "ficha-inactiva"}`}
              key={ficha.id_ficha}
            >
              <div className="ficha-encabezado-card">
                <div className="ficha-numero">
                  <i className="bi bi-hash"></i>
                  {ficha.numero_ficha}
                  {!fichaActiva(ficha) && <span className="badge-ficha-inactiva">Inactiva</span>}
                </div>
                <span className="badge-aprendices">
                  <i className="bi bi-people"></i> {contarAprendices(ficha.id_ficha)}
                </span>
              </div>
              <p className="ficha-programa">{ficha.programa}</p>
              <hr />
              <p>
                <i className="bi bi-card-text"></i>
                {ficha.descripcion || "Sin descripcion registrada."}
              </p>
              <p>
                <i className="bi bi-people"></i>
                {contarAprendices(ficha.id_ficha)} aprendiz(ces) asociado(s)
              </p>
              <div className="acciones">
                <button onClick={() => abrirDetalle(ficha)}>
                  <i className="bi bi-eye"></i> Ver detalle
                </button>
                <button className="btn-outline-primary" onClick={() => abrirEditar(ficha)}>
                  <i className="bi bi-pencil"></i> Editar
                </button>
                {fichaActiva(ficha) ? (
                  <button className="btn-outline-danger" onClick={() => manejarEliminar(ficha)}>
                    <i className="bi bi-trash"></i> Eliminar
                  </button>
                ) : (
                  <button className="btn-outline-success" onClick={() => manejarReactivarFicha(ficha)}>
                    <i className="bi bi-arrow-counterclockwise"></i> Reactivar
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {mostrarModal && (
        <div className="modal-overlay" onClick={cerrarModal}>
          <div className="modal-caja" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h5>
                <i className={`bi ${editando ? "bi-pencil-square" : "bi-plus-circle"} me-2`}></i>
                {editando ? "Editar Ficha" : "Nueva Ficha"}
              </h5>
              <button onClick={cerrarModal} aria-label="Cerrar"><i className="bi bi-x-lg"></i></button>
            </div>
            <div className="modal-body">
              {error && <div className="alert alert-danger">{error}</div>}
              <form onSubmit={manejarGuardar}>
                <div className="mb-3">
                  <label className="form-label">Numero de Ficha *</label>
                  <input type="text" name="numero_ficha" className="form-control"
                    placeholder="Ej: 2876543" value={formulario.numero_ficha}
                    onChange={manejarCambio} required />
                </div>
                <div className="mb-3">
                  <label className="form-label">Programa *</label>
                  <input type="text" name="programa" className="form-control"
                    placeholder="Ej: Analisis y Desarrollo de Software" value={formulario.programa}
                    onChange={manejarCambio} required />
                </div>
                <div className="mb-3">
                  <label className="form-label">Descripcion</label>
                  <textarea name="descripcion" className="form-control" rows={3}
                    placeholder="Descripcion opcional de la ficha..."
                    value={formulario.descripcion} onChange={manejarCambio} />
                </div>
                <div className="d-flex justify-content-end gap-2">
                  <button type="button" className="btn btn-secondary" onClick={cerrarModal}>Cancelar</button>
                  <button type="submit" className="btn btn-success" disabled={guardando}>
                    <i className="bi bi-check-circle"></i>{" "}
                    {guardando ? "Guardando..." : editando ? "Actualizar" : "Crear"}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}

      {fichaSeleccionada && (
        <div className="modal-overlay" onClick={cerrarDetalle}>
          <div className="modal-caja modal-caja-grande" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h5><i className="bi bi-card-text me-2"></i> Detalle de la Ficha</h5>
              <button onClick={cerrarDetalle} aria-label="Cerrar"><i className="bi bi-x-lg"></i></button>
            </div>
            <div className="modal-body detalle-body">
              <h3>Ficha {fichaSeleccionada.numero_ficha}</h3>
              <span className="badge-aprendices">
                {contarAprendices(fichaSeleccionada.id_ficha)} aprendices
              </span>
              <hr />
              <p><i className="bi bi-mortarboard"></i><span><strong>Programa:</strong> {fichaSeleccionada.programa}</span></p>
              <p><i className="bi bi-card-text"></i><span><strong>Descripcion:</strong> {fichaSeleccionada.descripcion || "Sin descripcion registrada."}</span></p>
              <p><i className="bi bi-people"></i><span><strong>Aprendices:</strong> {aprendicesFicha.length}</span></p>

              <div className="detalle-aprendices" style={{ marginBottom: 20 }}>
                <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", alignItems: "center", gap: 8, marginBottom: 8 }}>
                  <p style={{ marginBottom: 0 }}>
                    <i className="bi bi-people-fill"></i>
                    <span><strong>Lista de aprendices</strong> (editar / desactivar)</span>
                  </p>
                  <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                    <button
                      type="button"
                      className="btn btn-outline-success btn-sm"
                      onClick={() => setMostrarCrearAprendiz((v) => !v)}
                      title="Registrar un aprendiz nuevo en esta ficha"
                    >
                      <i className="bi bi-person-plus"></i>{" "}
                      {mostrarCrearAprendiz ? "Cancelar" : "Nuevo aprendiz"}
                    </button>
                    {(() => {
                      const activosApr = aprendicesFicha.filter((a) => a.activo !== false);
                      const pendientesApr = activosApr.filter((a) => !a.credenciales_enviadas).length;
                      const yaEnviadosApr = activosApr.filter((a) => a.credenciales_enviadas).length;
                      return (
                        <>
                          <button
                            type="button"
                            className="btn btn-success btn-sm"
                            disabled={enviandoCorreosFicha || pendientesApr === 0}
                            onClick={() => reenviarCorreos(true)}
                            title={
                              pendientesApr > 0
                                ? `Solo activos que aún no han recibido correo (${pendientesApr})`
                                : "No hay aprendices pendientes de correo"
                            }
                          >
                            <i className="bi bi-envelope-arrow-up"></i>{" "}
                            {enviandoCorreosFicha
                              ? "Enviando..."
                              : `Pendientes: ${pendientesApr}`}
                          </button>
                          <button
                            type="button"
                            className="btn btn-outline-secondary btn-sm"
                            disabled={enviandoCorreosFicha || yaEnviadosApr === 0}
                            onClick={() => reenviarCorreos(false)}
                            title={
                              yaEnviadosApr > 0
                                ? `Reenviar credenciales a los ${activosApr.length} activos (incluye los que ya recibieron)`
                                : "Aún no hay correos enviados para reenviar"
                            }
                          >
                            <i className="bi bi-envelope-check"></i>{" "}
                            {enviandoCorreosFicha
                              ? "Enviando..."
                              : yaEnviadosApr > 0
                                ? `Reenviar a todos (${yaEnviadosApr} ya enviados)`
                                : "Reenviar a todos"}
                          </button>
                        </>
                      );
                    })()}
                  </div>
                </div>
                {mostrarCrearAprendiz && (
                  <form
                    onSubmit={guardarNuevoAprendiz}
                    style={{
                      marginBottom: 12,
                      padding: 12,
                      background: "#f0fdf4",
                      borderRadius: 8,
                      border: "1px solid #bbf7d0",
                    }}
                  >
                    <p style={{ marginBottom: 8, fontWeight: 600, fontSize: "0.9rem" }}>
                      Agregar aprendiz a esta ficha
                    </p>
                    <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
                      <input
                        className="form-control form-control-sm"
                        placeholder="Nombre *"
                        value={formNuevoAprendiz.nombre}
                        onChange={(e) =>
                          setFormNuevoAprendiz((f) => ({ ...f, nombre: e.target.value }))
                        }
                        required
                      />
                      <input
                        className="form-control form-control-sm"
                        placeholder="Apellido *"
                        value={formNuevoAprendiz.apellido}
                        onChange={(e) =>
                          setFormNuevoAprendiz((f) => ({ ...f, apellido: e.target.value }))
                        }
                        required
                      />
                      <input
                        className="form-control form-control-sm"
                        type="email"
                        placeholder="Correo *"
                        style={{ gridColumn: "1 / -1" }}
                        value={formNuevoAprendiz.correo}
                        onChange={(e) =>
                          setFormNuevoAprendiz((f) => ({ ...f, correo: e.target.value }))
                        }
                        required
                      />
                    </div>
                    <label
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: 6,
                        marginTop: 8,
                        fontSize: "0.85rem",
                      }}
                    >
                      <input
                        type="checkbox"
                        checked={formNuevoAprendiz.enviar_correo}
                        onChange={(e) =>
                          setFormNuevoAprendiz((f) => ({
                            ...f,
                            enviar_correo: e.target.checked,
                          }))
                        }
                      />
                      Enviar correo de acceso al crear
                    </label>
                    <button
                      type="submit"
                      className="btn btn-success btn-sm mt-2"
                      disabled={guardandoNuevoAprendiz}
                    >
                      {guardandoNuevoAprendiz ? "Guardando..." : "Crear aprendiz"}
                    </button>
                  </form>
                )}
                {cargandoDetalle && <p className="text-muted">Cargando aprendices...</p>}
                {!cargandoDetalle && aprendicesFicha.length === 0 && (
                  <p className="text-muted">Esta ficha no tiene aprendices. Usa la carga masiva CSV.</p>
                )}
                {!cargandoDetalle && aprendicesFicha.length > 0 && (
                  <div style={{ maxHeight: 320, overflowY: "auto", overflowX: "hidden", border: "1px solid #e5e7eb", borderRadius: 8 }}>
                    <table className="tabla-simple" style={{ width: "100%", margin: 0 }}>
                      <thead>
                        <tr>
                          <th>Nombre</th>
                          <th>Correo</th>
                          <th>Estado</th>
                          <th>Correo acceso</th>
                          <th>Acciones</th>
                        </tr>
                      </thead>
                      <tbody>
                        {aprendicesFicha.map((a) => (
                          <tr key={a.id_aprendiz} style={{ opacity: a.activo ? 1 : 0.65 }}>
                            <td>{a.nombre} {a.apellido}</td>
                            <td style={{ fontSize: "0.85rem" }}>{a.correo}</td>
                            <td>
                              <span className={`estado-badge ${a.activo ? "activo" : "inactivo"}`}>
                                {a.activo ? "Activo" : "Inactivo"}
                              </span>
                            </td>
                            <td style={{ fontSize: "0.8rem" }}>
                              {a.credenciales_enviadas ? (
                                <span style={{ color: "#15803d", fontWeight: 600 }} title="Ya se enviaron credenciales">
                                  <i className="bi bi-envelope-check-fill"></i> Enviado
                                </span>
                              ) : (
                                <span style={{ color: "#b45309", fontWeight: 600 }} title="Aún no se ha enviado correo de acceso">
                                  <i className="bi bi-envelope-exclamation"></i> Pendiente
                                </span>
                              )}
                            </td>
                            <td className="acciones-tabla" style={{ whiteSpace: "nowrap" }}>
                              <button
                                type="button"
                                className="btn btn-sm btn-outline-primary"
                                title="Editar datos"
                                onClick={() => abrirEditarAprendiz(a)}
                              >
                                <i className="bi bi-pencil"></i>
                              </button>{" "}
                              {a.activo && (
                                <>
                                  <button
                                    type="button"
                                    className={`btn btn-sm ${a.credenciales_enviadas ? "btn-outline-secondary" : "btn-outline-success"}`}
                                    title={
                                      a.credenciales_enviadas
                                        ? "Correo ya enviado. Clic para reenviar"
                                        : "Enviar correo solo a este aprendiz"
                                    }
                                    disabled={enviandoCorreoUno === a.id_aprendiz}
                                    onClick={() => enviarCorreoUnAprendiz(a)}
                                  >
                                    <i className={`bi ${a.credenciales_enviadas ? "bi-envelope-check-fill" : "bi-envelope"}`}></i>
                                    {enviandoCorreoUno === a.id_aprendiz
                                      ? " Enviando..."
                                      : a.credenciales_enviadas
                                        ? " Reenviar"
                                        : " Enviar"}
                                  </button>{" "}
                                </>
                              )}
                              <button
                                type="button"
                                className={`btn btn-sm ${a.activo ? "btn-outline-danger" : "btn-outline-success"}`}
                                title={a.activo ? "Desactivar (desertor)" : "Reactivar"}
                                onClick={() => toggleActivoAprendiz(a)}
                              >
                                <i className={`bi ${a.activo ? "bi-person-x" : "bi-person-check"}`}></i>
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                {editAprendiz && (
                  <form
                    onSubmit={guardarAprendiz}
                    style={{ marginTop: 12, padding: 12, background: "#f0fdf4", borderRadius: 8 }}
                  >
                    <h5 style={{ marginTop: 0 }}>Editar aprendiz</h5>
                    {error && <div className="alert alert-danger">{error}</div>}
                    <div style={{ display: "flex", flexWrap: "wrap", gap: 10 }}>
                      <div>
                        <label className="form-label">Nombre</label>
                        <input
                          className="form-control"
                          value={formAprendiz.nombre}
                          onChange={(e) => setFormAprendiz({ ...formAprendiz, nombre: e.target.value })}
                          required
                        />
                      </div>
                      <div>
                        <label className="form-label">Apellido</label>
                        <input
                          className="form-control"
                          value={formAprendiz.apellido}
                          onChange={(e) => setFormAprendiz({ ...formAprendiz, apellido: e.target.value })}
                          required
                        />
                      </div>
                      <div style={{ flex: 1, minWidth: 200 }}>
                        <label className="form-label">Correo</label>
                        <input
                          type="email"
                          className="form-control"
                          value={formAprendiz.correo}
                          onChange={(e) => setFormAprendiz({ ...formAprendiz, correo: e.target.value })}
                          required
                        />
                      </div>
                    </div>
                    <div style={{ marginTop: 10, display: "flex", gap: 8 }}>
                      <button type="submit" className="btn btn-success" disabled={guardandoAprendiz}>
                        {guardandoAprendiz ? "Guardando..." : "Guardar cambios"}
                      </button>
                      <button type="button" className="btn btn-secondary" onClick={() => setEditAprendiz(null)}>
                        Cancelar
                      </button>
                    </div>
                  </form>
                )}
              </div>

              <div className="detalle-instructores">
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  <p style={{ marginBottom: 4 }}>
                    <i className="bi bi-person-badge"></i>
                    <span><strong>Instructores asignados:</strong></span>
                  </p>
                  <button
                    className="btn btn-sm btn-success"
                    onClick={() => {
                      if (mostrarAsignar) {
                        setIdsInstructoresSeleccionados([]);
                        setConfigPorInstructor({});
                        setPeriodoAsignacion("");
                        setError("");
                      }
                      setMostrarAsignar(!mostrarAsignar);
                    }}
                  >
                    <i className="bi bi-plus-circle"></i>{" "}
                    {mostrarAsignar ? "Cancelar" : "Asignar instructor"}
                  </button>
                </div>

                {mostrarAsignar && (
                  <form onSubmit={manejarAsignarInstructor}
                    style={{ marginBottom: 16, padding: 12, background: "#f8f9fa", borderRadius: 8 }}>
                    {error && <div className="alert alert-danger">{error}</div>}
                    <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                      {/* Periodo único para toda la asignación */}
                      <div>
                        <label className="form-label">
                          Periodo <span className="text-danger">*</span>
                        </label>
                        <select
                          className="form-select form-select-sm"
                          value={periodoAsignacion}
                          onChange={(e) => setPeriodoAsignacion(e.target.value)}
                          required
                          style={{ maxWidth: 320 }}
                        >
                          <option value="">Selecciona periodo</option>
                          {periodos.map((p) => {
                            const activo =
                              String(p.estado || "").toLowerCase() === "activo";
                            return (
                              <option
                                key={p.id_periodo}
                                value={p.id_periodo}
                                disabled={!activo}
                              >
                                {p.nombre} {activo ? "(Activo)" : "(No activo)"}
                              </option>
                            );
                          })}
                        </select>
                        <small className="text-muted d-block mt-1">
                          Todos los instructores se asignan al mismo periodo. Cada uno con un RA distinto.
                        </small>
                      </div>

                      <div>
                        <label className="form-label">
                          Instructores y Resultado de aprendizaje
                          {idsInstructoresSeleccionados.length > 0 && (
                            <span style={{ marginLeft: 8, fontWeight: 400, color: "#0d6efd" }}>
                              {idsInstructoresSeleccionados.length} seleccionado(s)
                            </span>
                          )}
                        </label>
                        <small className="text-muted d-block" style={{ marginBottom: 6 }}>
                          Marca el instructor y elige su RA (puedes buscar por código o nombre). Un RA solo puede asignarse a un instructor.
                        </small>
                        <input
                          type="search"
                          className="form-control form-control-sm"
                          placeholder="Buscar instructor por nombre o correo..."
                          value={busquedaInstructorAsignar}
                          onChange={(e) => setBusquedaInstructorAsignar(e.target.value)}
                          style={{ marginBottom: 8, maxWidth: 360 }}
                        />
                        <div
                          style={{
                            maxHeight: 320,
                            overflowY: "auto",
                            border: "1px solid #ced4da",
                            borderRadius: 6,
                            padding: "8px 12px",
                            background: "#fff",
                          }}
                        >
                          {instructores.length === 0 && (
                            <span className="text-muted">No hay instructores registrados</span>
                          )}
                          {[...instructores]
                            .filter((inst) => {
                              const q = busquedaInstructorAsignar.trim().toLowerCase();
                              if (!q) return true;
                              const nom = `${inst.nombre || ""} ${inst.apellido || ""}`.toLowerCase();
                              const cor = (inst.correo || "").toLowerCase();
                              return nom.includes(q) || cor.includes(q);
                            })
                            .sort((a, b) => {
                              const na = `${a.nombre || ""} ${a.apellido || ""}`.toLowerCase();
                              const nb = `${b.nombre || ""} ${b.apellido || ""}`.toLowerCase();
                              return na.localeCompare(nb, "es");
                            })
                            .map((inst) => {
                            const seleccionado = idsInstructoresSeleccionados.includes(
                              inst.id_instructor
                            );
                            const cfg = configPorInstructor[inst.id_instructor] || {
                              id_resultado: "",
                              busquedaRA: "",
                            };
                            const textoBusq = (cfg.busquedaRA || "").toLowerCase().trim();
                            const rasFiltrados = resultadosRA.filter((r) => {
                              if (!textoBusq) return true;
                              const cod = (r.codigo || "").toLowerCase();
                              const nom = (r.nombre || "").toLowerCase();
                              return cod.includes(textoBusq) || nom.includes(textoBusq);
                            });
                            // RAs ya tomados por otros instructores del lote
                            const rasOcupadosLote = new Set(
                              idsInstructoresSeleccionados
                                .filter((id) => Number(id) !== Number(inst.id_instructor))
                                .map((id) => String((configPorInstructor[id] || {}).id_resultado || ""))
                                .filter(Boolean)
                            );
                            // RAs ya asignados en ficha+periodo
                            const rasOcupadosFicha = new Set(
                              (instructoresFicha || [])
                                .filter(
                                  (fi) =>
                                    fi.activo !== false &&
                                    String(fi.id_periodo) === String(periodoAsignacion) &&
                                    fi.id_resultado
                                )
                                .map((fi) => String(fi.id_resultado))
                            );

                            return (
                              <div
                                key={inst.id_instructor}
                                style={{
                                  display: "flex",
                                  flexDirection: "column",
                                  gap: 6,
                                  padding: "8px 0",
                                  borderBottom: "1px solid #f0f0f0",
                                }}
                              >
                                <label
                                  style={{
                                    display: "flex",
                                    alignItems: "center",
                                    gap: 8,
                                    cursor: "pointer",
                                    margin: 0,
                                  }}
                                >
                                  <input
                                    type="checkbox"
                                    checked={seleccionado}
                                    onChange={() =>
                                      toggleInstructorCheck(inst.id_instructor)
                                    }
                                  />
                                  <span style={{ fontWeight: seleccionado ? 600 : 400 }}>
                                    {inst.nombre} {inst.apellido}
                                  </span>
                                </label>

                                {seleccionado && (
                                  <div
                                    style={{
                                      marginLeft: 28,
                                      display: "flex",
                                      flexDirection: "column",
                                      gap: 6,
                                    }}
                                  >
                                    <input
                                      type="text"
                                      className="form-control form-control-sm"
                                      placeholder="Buscar RA por código o nombre..."
                                      value={cfg.busquedaRA || ""}
                                      onChange={(e) =>
                                        actualizarConfigInstructor(
                                          inst.id_instructor,
                                          "busquedaRA",
                                          e.target.value
                                        )
                                      }
                                    />
                                    <select
                                      className="form-select form-select-sm"
                                      value={cfg.id_resultado || ""}
                                      onChange={(e) =>
                                        actualizarConfigInstructor(
                                          inst.id_instructor,
                                          "id_resultado",
                                          e.target.value
                                        )
                                      }
                                      required
                                    >
                                      <option value="">Selecciona resultado de aprendizaje</option>
                                      {rasFiltrados.map((r) => {
                                        const idStr = String(r.id_resultado);
                                        const ocupado =
                                          rasOcupadosLote.has(idStr) ||
                                          rasOcupadosFicha.has(idStr);
                                        return (
                                          <option
                                            key={r.id_resultado}
                                            value={r.id_resultado}
                                            disabled={ocupado}
                                          >
                                            {r.codigo ? `${r.codigo} — ` : ""}
                                            {r.nombre}
                                            {ocupado ? " (ya asignado)" : ""}
                                          </option>
                                        );
                                      })}
                                    </select>
                                    {cfg.id_resultado && (
                                      <small className="text-success">
                                        <i className="bi bi-check-circle"></i> RA seleccionado
                                      </small>
                                    )}
                                  </div>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      </div>

                      <div>
                        <button
                          type="submit"
                          className="btn btn-success"
                          disabled={
                            guardandoAsignacion ||
                            idsInstructoresSeleccionados.length === 0 ||
                            !periodoAsignacion
                          }
                        >
                          {guardandoAsignacion
                            ? "Guardando..."
                            : `Asignar${
                                idsInstructoresSeleccionados.length > 1
                                  ? ` (${idsInstructoresSeleccionados.length})`
                                  : ""
                              }`}
                        </button>
                      </div>
                    </div>
                  </form>
                )}

                {cargandoDetalle && (
                  <p className="text-muted" style={{ paddingLeft: 30 }}>Cargando instructores...</p>
                )}

                {!cargandoDetalle && instructoresFicha.length === 0 && (
                  <p className="text-muted" style={{ paddingLeft: 30 }}>Esta ficha no tiene instructores asignados.</p>
                )}

                {!cargandoDetalle && instructoresFicha.filter((i) => i.activo_asignacion !== false).length > 0 && (
                  <ul style={{ listStyle: "none", padding: 0, margin: 0 }}>
                    {instructoresFicha
                      .filter((i) => i.activo_asignacion !== false)
                      .map((inst) => {
                      const key = `${inst.id_instructor}-${inst.id_periodo || inst.id_relacion}`;
                      const estaEditando =
                        editandoAsignacion &&
                        Number(editandoAsignacion.id_relacion) ===
                          Number(inst.id_relacion);

                      if (estaEditando) {
                        return (
                          <li
                            key={key}
                            style={{
                              marginBottom: 10,
                              padding: 12,
                              background: "#f0f7f4",
                              borderRadius: 8,
                              border: "1px solid #198754",
                            }}
                          >
                            <form onSubmit={manejarGuardarEdicionAsignacion}>
                              <div
                                style={{
                                  fontWeight: 600,
                                  marginBottom: 8,
                                  color: "#198754",
                                }}
                              >
                                <i className="bi bi-pencil-square"></i>{" "}
                                Editando: {editandoAsignacion.nombre}
                              </div>
                              <div
                                style={{
                                  display: "flex",
                                  gap: 10,
                                  flexWrap: "wrap",
                                  alignItems: "flex-end",
                                }}
                              >
                                <div style={{ flex: 1, minWidth: 220 }}>
                                  <label className="form-label" style={{ fontSize: 13 }}>
                                    Resultado de aprendizaje
                                  </label>
                                  <select
                                    className="form-select form-select-sm"
                                    value={editandoAsignacion.id_resultado}
                                    onChange={(e) =>
                                      setEditandoAsignacion((prev) => ({
                                        ...prev,
                                        id_resultado: e.target.value,
                                      }))
                                    }
                                  >
                                    <option value="">Sin RA</option>
                                    {resultadosRA.map((r) => (
                                      <option
                                        key={r.id_resultado}
                                        value={r.id_resultado}
                                      >
                                        {r.codigo ? `${r.codigo} — ` : ""}
                                        {r.nombre}
                                      </option>
                                    ))}
                                  </select>
                                </div>
                                <div style={{ display: "flex", gap: 6 }}>
                                  <button
                                    type="submit"
                                    className="btn btn-sm btn-success"
                                    disabled={guardandoEdicion}
                                  >
                                    {guardandoEdicion ? "..." : "Guardar"}
                                  </button>
                                  <button
                                    type="button"
                                    className="btn btn-sm btn-outline-secondary"
                                    onClick={() => setEditandoAsignacion(null)}
                                    disabled={guardandoEdicion}
                                  >
                                    Cancelar
                                  </button>
                                </div>
                              </div>
                            </form>
                          </li>
                        );
                      }

                      return (
                        <li
                          key={key}
                          style={{
                            display: "flex",
                            justifyContent: "space-between",
                            alignItems: "center",
                            gap: 12,
                            flexWrap: "wrap",
                            padding: "8px 10px",
                            marginBottom: 6,
                            background: "#f8f9fa",
                            borderRadius: 8,
                          }}
                        >
                          <span>
                            <i className="bi bi-person-fill"></i>{" "}
                            {inst.nombre} {inst.apellido} —{" "}
                            {inst.nombre_resultado || "sin RA"} ·{" "}
                            {inst.nombre_periodo || ""}
                          </span>
                          <div style={{ display: "flex", gap: 6 }}>
                            <button
                              type="button"
                              className="btn btn-sm btn-outline-primary"
                              title="Editar periodo / RA"
                              onClick={() => iniciarEditarAsignacion(inst)}
                            >
                              <i className="bi bi-pencil"></i>
                            </button>
                            <button
                              type="button"
                              className="btn btn-sm btn-outline-danger"
                              onClick={() =>
                                manejarDesasignarInstructor(inst.id_relacion)
                              }
                              title="Desactivar de esta ficha / periodo"
                            >
                              <i className="bi bi-trash"></i>
                            </button>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                )}

                {/* Instructores desactivados de esta ficha */}
                {!cargandoDetalle &&
                  instructoresFicha.filter((i) => i.activo_asignacion === false)
                    .length > 0 && (
                    <div style={{ marginTop: 16 }}>
                      <p
                        style={{
                          marginBottom: 8,
                          fontWeight: 600,
                          color: "#6c757d",
                        }}
                      >
                        <i className="bi bi-person-x"></i> Instructores
                        desactivados de esta ficha
                      </p>
                      <ul style={{ listStyle: "none", padding: 0, margin: 0 }}>
                        {instructoresFicha
                          .filter((i) => i.activo_asignacion === false)
                          .map((inst) => (
                            <li
                              key={`off-${inst.id_relacion}-${inst.id_periodo}`}
                              style={{
                                display: "flex",
                                justifyContent: "space-between",
                                alignItems: "center",
                                gap: 12,
                                flexWrap: "wrap",
                                padding: "8px 10px",
                                marginBottom: 6,
                                background: "#fff3cd",
                                borderRadius: 8,
                                opacity: 0.95,
                              }}
                            >
                              <span style={{ color: "#856404" }}>
                                <i className="bi bi-person-dash"></i>{" "}
                                {inst.nombre} {inst.apellido} —{" "}
                                {inst.nombre_resultado || "sin RA"} ·{" "}
                                {inst.nombre_periodo || ""}
                              </span>
                              <button
                                type="button"
                                className="btn btn-sm btn-outline-success"
                                title="Reactivar en esta ficha / periodo"
                                onClick={() =>
                                  manejarReactivarAsignacion(inst.id_relacion)
                                }
                              >
                                <i className="bi bi-person-check"></i> Reactivar
                              </button>
                            </li>
                          ))}
                      </ul>
                    </div>
                  )}

              </div>
            </div>
            <div className="modal-footer">
              <button onClick={cerrarDetalle}>Cerrar</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default Fichas;