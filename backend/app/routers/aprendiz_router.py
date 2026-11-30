from fastapi import APIRouter, Depends, HTTPException, Query, UploadFile, File, Form
from sqlmodel import Session
from typing import Optional

from app.config.database import get_session
from app.config.auth_dependencies import require_roles
from app.schemas.aprendiz import (
    AprendizCreate,
    AprendizRead,
    AprendizUpdate
)
from app.services.aprendiz_service import AprendizService
from app.services.carga_aprendices_service import parsear_archivo, cargar_desde_filas
from starlette.concurrency import run_in_threadpool

router = APIRouter(
    prefix="/aprendices",
    tags=["Aprendices"]
)


@router.post(
    "/",
    response_model=AprendizRead,
    dependencies=[Depends(require_roles("Administrador", "Coordinador"))],
)
def crear_aprendiz(
    aprendiz: AprendizCreate,
    session: Session = Depends(get_session)
):
    """Creación individual. Preferible usar carga masiva CSV desde coordinación."""
    try:
        return AprendizService.crear(session, aprendiz)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


EXTENSIONES_CARGA = (".csv", ".txt", ".tsv", ".xlsx", ".xls")
TIPOS_CARGA = ("csv", "text", "spreadsheet", "excel")


def _formato_permitido(filename: Optional[str], content_type: Optional[str]) -> bool:
    """Acepta Excel/CSV/TXT por extensión o por tipo de contenido."""
    if (filename or "").lower().endswith(EXTENSIONES_CARGA):
        return True
    tipo = content_type or ""
    return any(t in tipo for t in TIPOS_CARGA)


@router.post(
    "/carga-masiva",
    dependencies=[Depends(require_roles("Administrador", "Coordinador"))],
)
async def carga_masiva_aprendices(
    archivo: UploadFile = File(...),
    id_periodo: Optional[int] = Form(None),
    enviar_correo: bool = Form(False),  # carga solo; correos se envían con el botón
    id_ficha: Optional[int] = Form(None),
    session: Session = Depends(get_session),
):
    """
    Sube el «Reporte de Aprendices» SENA (.xlsx) o CSV.

    Columnas esperadas (Excel oficial):
      Tipo de Documento | Número de Documento | Nombre | Apellidos |
      Celular | Correo Electrónico | Estado

    La ficha se toma de «Ficha de Caracterización: NNNNNN» en el archivo,
    o del parámetro id_ficha si se envía (al subir desde una ficha concreta).

    Por cada fila: crea usuario+aprendiz, genera contraseña temporal
    y envía correo si enviar_correo=true.
    """
    if not _formato_permitido(archivo.filename, archivo.content_type):
        raise HTTPException(
            status_code=400,
            detail="Sube un Excel (.xlsx) del Reporte de Aprendices o un CSV/TXT.",
        )

    contenido = await archivo.read()
    if not contenido or not contenido.strip():
        raise HTTPException(status_code=400, detail="El archivo está vacío.")

    try:
        filas = await run_in_threadpool(parsear_archivo, contenido, archivo.filename or "")
    except Exception as e:
        raise HTTPException(
            status_code=400,
            detail=f"No se pudo leer el archivo: {type(e).__name__}: {e}",
        )

    if not filas:
        raise HTTPException(status_code=400, detail="No hay filas de datos en el archivo.")

    # El trabajo pesado (BD + hash) corre en un hilo para no bloquear el servidor
    # mientras se procesa la carga (antes congelaba todas las demás peticiones).
    try:
        resultado = await run_in_threadpool(
            cargar_desde_filas,
            session,
            filas,
            id_periodo_default=id_periodo,
            enviar_correo=enviar_correo,
            id_ficha_forzada=id_ficha,
        )
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    return resultado


@router.get(
    "/",
    dependencies=[Depends(require_roles("Administrador", "Coordinador"))],
)
def listar_aprendices(
    offset: int = Query(0, ge=0),
    limit: int = Query(100, ge=1, le=5000),
    session: Session = Depends(get_session)
):
    items = AprendizService.listar(session, offset, limit)
    return [AprendizService.to_read(session, a) for a in items]


@router.get(
    "/por-ficha/{id_ficha}",
    dependencies=[Depends(require_roles("Administrador", "Coordinador"))],
)
def listar_por_ficha(id_ficha: int, session: Session = Depends(get_session)):
    items = AprendizService.listar_por_ficha(session, id_ficha)
    return [AprendizService.to_read(session, a) for a in items]


@router.post(
    "/por-ficha/{id_ficha}/reenviar-correos",
    dependencies=[Depends(require_roles("Administrador", "Coordinador"))],
)
def reenviar_correos_ficha(
    id_ficha: int,
    solo_pendientes: bool = Query(True, description="Solo quienes aún no recibieron correo"),
    id_aprendiz: Optional[int] = Query(None, description="Enviar solo a este aprendiz"),
    session: Session = Depends(get_session),
):
    """
    Genera contraseña temporal nueva y envía correo a todos los aprendices
    activos de la ficha (útil después de editar correos).
    """
    try:
        return AprendizService.reenviar_credenciales_ficha(
            session,
            id_ficha,
            solo_activos=True,
            solo_pendientes=solo_pendientes if id_aprendiz is None else False,
            id_aprendiz=id_aprendiz,
        )
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


@router.get(
    "/{aprendiz_id}",
    dependencies=[Depends(require_roles("Administrador", "Coordinador", "Aprendiz"))],
)
def buscar_aprendiz(
    aprendiz_id: int,
    session: Session = Depends(get_session)
):
    aprendiz = AprendizService.buscar(session, aprendiz_id)
    if not aprendiz:
        raise HTTPException(status_code=404, detail="Aprendiz no encontrado")
    return AprendizService.to_read(session, aprendiz)


@router.put(
    "/{aprendiz_id}",
    response_model=AprendizRead,
    dependencies=[Depends(require_roles("Administrador", "Coordinador"))],
)
def actualizar_aprendiz(
    aprendiz_id: int,
    aprendiz_update: AprendizUpdate,
    session: Session = Depends(get_session)
):
    try:
        aprendiz = AprendizService.actualizar(
            session,
            aprendiz_id,
            aprendiz_update
        )
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))

    if not aprendiz:
        raise HTTPException(
            status_code=404,
            detail="Aprendiz no encontrado"
        )

    return AprendizService.to_read(session, aprendiz)


@router.post(
    "/{aprendiz_id}/desactivar",
    dependencies=[Depends(require_roles("Administrador", "Coordinador"))],
)
def desactivar_aprendiz(aprendiz_id: int, session: Session = Depends(get_session)):
    """Desertor / baja: no puede iniciar sesión. Se puede reactivar después."""
    try:
        ok = AprendizService.desactivar(session, aprendiz_id)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    if not ok:
        raise HTTPException(status_code=404, detail="Aprendiz no encontrado")
    return {"mensaje": "Aprendiz desactivado. No podrá iniciar sesión hasta reactivarlo."}


@router.post(
    "/{aprendiz_id}/reactivar",
    dependencies=[Depends(require_roles("Administrador", "Coordinador"))],
)
def reactivar_aprendiz(aprendiz_id: int, session: Session = Depends(get_session)):
    try:
        ok = AprendizService.reactivar(session, aprendiz_id)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    if not ok:
        raise HTTPException(status_code=404, detail="Aprendiz no encontrado")
    return {"mensaje": "Aprendiz reactivado correctamente."}


@router.delete(
    "/{aprendiz_id}",
    dependencies=[Depends(require_roles("Administrador", "Coordinador"))],
)
def eliminar_aprendiz(
    aprendiz_id: int,
    session: Session = Depends(get_session)
):
    eliminado = AprendizService.eliminar(
        session,
        aprendiz_id
    )

    if not eliminado:
        raise HTTPException(
            status_code=404,
            detail="Aprendiz no encontrado"
        )

    return {
        "mensaje": "Aprendiz eliminado correctamente"
    }
