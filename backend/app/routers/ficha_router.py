from fastapi import APIRouter, Depends, HTTPException, Query
from sqlmodel import Session
from typing import List

from app.config.database import get_session
from app.config.auth_dependencies import require_roles
from app.schemas.ficha import FichaCreate, FichaRead, FichaUpdate
from app.services.ficha_service import FichaService

router = APIRouter(prefix="/fichas", tags=["Fichas"])


# GET público: cualquiera puede ver las fichas (necesario para el registro de aprendices)
@router.get("/", response_model=List[FichaRead])
def listar_fichas(
    offset: int = Query(0, ge=0),
    limit: int = Query(1000, ge=1, le=5000),
    solo_activas: bool = Query(False, description="true = solo fichas activas"),
    session: Session = Depends(get_session)
):
    return FichaService.listar(session, offset, limit, solo_activas)


@router.get("/{ficha_id}", response_model=FichaRead)
def buscar_ficha(ficha_id: int, session: Session = Depends(get_session)):
    ficha = FichaService.buscar(session, ficha_id)
    if not ficha:
        raise HTTPException(status_code=404, detail="Ficha no encontrada")
    return ficha


# POST/PUT/DELETE protegidos: solo admin/coordinador
@router.post(
    "/",
    response_model=FichaRead,
    status_code=201,
    dependencies=[Depends(require_roles("Administrador", "Coordinador"))],
)
def crear_ficha(ficha: FichaCreate, session: Session = Depends(get_session)):
    try:
        return FichaService.crear(session, ficha)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


@router.put(
    "/{ficha_id}",
    response_model=FichaRead,
    dependencies=[Depends(require_roles("Administrador", "Coordinador"))],
)
def actualizar_ficha(ficha_id: int, ficha: FichaUpdate, session: Session = Depends(get_session)):
    try:
        actualizada = FichaService.actualizar(session, ficha_id, ficha)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    if not actualizada:
        raise HTTPException(status_code=404, detail="Ficha no encontrada")
    return actualizada


@router.delete("/{ficha_id}", dependencies=[Depends(require_roles("Administrador", "Coordinador"))])
def eliminar_ficha(ficha_id: int, session: Session = Depends(get_session)):
    """
    Si la ficha no tiene aprendices ni instructores se elimina.
    Si tiene datos asociados se DESACTIVA (se conserva el historial).
    """
    try:
        resultado = FichaService.eliminar(session, ficha_id)
    except Exception as e:
        session.rollback()
        raise HTTPException(
            status_code=400, detail=f"No se pudo eliminar la ficha: {type(e).__name__}"
        )
    if resultado is None:
        raise HTTPException(status_code=404, detail="Ficha no encontrada")
    if resultado == "desactivada":
        return {
            "mensaje": (
                "La ficha tiene aprendices o instructores asociados, por eso se DESACTIVÓ "
                "(se conserva el historial). Puedes reactivarla cuando quieras."
            ),
            "accion": "desactivada",
        }
    return {"mensaje": "Ficha eliminada correctamente.", "accion": "eliminada"}


@router.post(
    "/{ficha_id}/desactivar",
    response_model=FichaRead,
    dependencies=[Depends(require_roles("Administrador", "Coordinador"))],
)
def desactivar_ficha(ficha_id: int, session: Session = Depends(get_session)):
    ficha = FichaService.cambiar_estado(session, ficha_id, False)
    if not ficha:
        raise HTTPException(status_code=404, detail="Ficha no encontrada")
    return ficha


@router.post(
    "/{ficha_id}/reactivar",
    response_model=FichaRead,
    dependencies=[Depends(require_roles("Administrador", "Coordinador"))],
)
def reactivar_ficha(ficha_id: int, session: Session = Depends(get_session)):
    ficha = FichaService.cambiar_estado(session, ficha_id, True)
    if not ficha:
        raise HTTPException(status_code=404, detail="Ficha no encontrada")
    return ficha
