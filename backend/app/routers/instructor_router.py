from fastapi import Query,  APIRouter, Depends, HTTPException, UploadFile, File, Form
from sqlmodel import Session
from typing import List, Optional
import os
import shutil
import json
import time

from app.config.database import get_session
from app.config.auth_dependencies import require_roles
from app.schemas.instructor import InstructorCreate, InstructorRead, InstructorUpdate
from app.services.instructor_service import InstructorService
from app.services.carga_instructores_service import parsear_archivo, cargar_desde_filas
from starlette.concurrency import run_in_threadpool

router = APIRouter(prefix="/instructores", tags=["Instructores"])

UPLOAD_DIR = os.path.join(os.path.dirname(os.path.dirname(__file__)), "uploads")
os.makedirs(UPLOAD_DIR, exist_ok=True)


@router.post(
    "/",
    response_model=InstructorRead,
    dependencies=[Depends(require_roles("Administrador", "Coordinador"))],
)
async def crear_instructor(
    nombre: str = Form(...),
    apellido: str = Form(...),
    correo: str = Form(...),
    telefono: str = Form(...),
    planta_contrato: str = Form(""),
    competencias: str = Form("[]"),
    resultados_aprendizaje: str = Form("[]"),
    session: Session = Depends(get_session),
):
    """Crea instructor sin foto. La foto la sube el instructor en su primer acceso.
    Se envía correo con acceso provisional."""
    correo = correo.strip().lower()
    if not correo.endswith("@sena.edu.co"):
        raise HTTPException(
            status_code=400,
            detail="El correo del instructor debe ser institucional (@sena.edu.co).",
        )

    def _parse_ids(raw: str) -> list:
        try:
            lista = json.loads(raw) if raw else []
            if not isinstance(lista, list):
                return []
            return [int(x) for x in lista]
        except (json.JSONDecodeError, TypeError, ValueError):
            return []

    lista_ra = _parse_ids(resultados_aprendizaje) or _parse_ids(competencias)

    pc = (planta_contrato or "").strip().upper()
    if pc:
        if "PLANTA" in pc:
            pc = "PLANTA"
        elif "CONTRAT" in pc:
            pc = "CONTRATO"

    datos = InstructorCreate(
        nombre=nombre.strip(),
        apellido=apellido.strip(),
        correo=correo,
        telefono=telefono.strip(),
        foto=None,
        planta_contrato=pc or None,
        resultados_aprendizaje=lista_ra,
    )

    try:
        inst = InstructorService.crear(session, datos)
        # El servicio genera contraseña temporal y envía correo con credenciales
        return InstructorService.to_read(session, inst)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


@router.post(
    "/carga-masiva",
    dependencies=[Depends(require_roles("Administrador", "Coordinador"))],
)
async def carga_masiva_instructores(
    archivo: UploadFile = File(...),
    session: Session = Depends(get_session),
):
    """
    Carga masiva de instructores (sin foto).
    Acepta .xlsx (formato planta SENA) o .csv/.txt.

    Excel esperado:
      NOMBRES Y APELLIDOS COMPLETOS | NUMERO DOCUMENTO | PLANTA / CONTRATO |
      CORREO ELECTRÓNICO PERSONAL | CORREO ELECTRÓNICO @SENA.EDU.CO
    """
    if not archivo.filename:
        raise HTTPException(status_code=400, detail="Debes subir un archivo.")
    nombre = archivo.filename.lower()
    if not (
        nombre.endswith(".csv")
        or nombre.endswith(".txt")
        or nombre.endswith(".xlsx")
        or nombre.endswith(".xls")
    ):
        raise HTTPException(
            status_code=400,
            detail="Sube un archivo Excel (.xlsx) o CSV (.csv / .txt).",
        )
    contenido = await archivo.read()
    try:
        filas = await run_in_threadpool(parsear_archivo, contenido, archivo.filename)
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"No se pudo leer el archivo: {e}")
    if not filas:
        raise HTTPException(status_code=400, detail="El archivo no tiene filas de datos.")
    try:
        # En un hilo: no bloquea el servidor mientras se procesa la carga
        return await run_in_threadpool(cargar_desde_filas, session, filas)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


@router.get(
    "/",
    response_model=List[InstructorRead],
    dependencies=[Depends(require_roles("Administrador", "Coordinador", "Aprendiz", "Instructor"))],
)
def listar_instructores(
    incluir_inactivos: bool = False,
    session: Session = Depends(get_session),
):
    """Por defecto solo activos. Admin puede pasar incluir_inactivos=true."""
    items = InstructorService.listar(session, incluir_inactivos=incluir_inactivos)
    return [InstructorService.to_read(session, i) for i in items]


@router.get(
    "/{instructor_id}",
    response_model=InstructorRead,
    dependencies=[Depends(require_roles("Administrador", "Coordinador", "Aprendiz", "Instructor"))],
)
def buscar_instructor(instructor_id: int, session: Session = Depends(get_session)):
    inst = InstructorService.buscar(session, instructor_id)
    if not inst:
        raise HTTPException(status_code=404, detail="Instructor no encontrado")
    return InstructorService.to_read(session, inst)


@router.put(
    "/{instructor_id}",
    response_model=InstructorRead,
    dependencies=[Depends(require_roles("Administrador", "Coordinador"))],
)
def actualizar_instructor(
    instructor_id: int,
    datos: InstructorUpdate,
    session: Session = Depends(get_session),
):
    """Actualiza datos del instructor (JSON). La foto se sube en POST /{id}/foto."""
    try:
        inst = InstructorService.actualizar(session, instructor_id, datos)
        if not inst:
            raise HTTPException(status_code=404, detail="Instructor no encontrado")
        return InstructorService.to_read(session, inst)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


@router.post(
    "/{instructor_id}/reset-primer-acceso",
    dependencies=[Depends(require_roles("Administrador", "Coordinador"))],
)
def reset_primer_acceso(instructor_id: int, session: Session = Depends(get_session)):
    """
    Pone al instructor en modo primer acceso:
    al entrar con su correo pedirá código + crear contraseña.
    Útil para instructores creados/migrados antes del flujo actual.
    """
    ok = InstructorService.resetear_primer_acceso(session, instructor_id)
    if not ok:
        raise HTTPException(status_code=404, detail="Instructor no encontrado")
    return {
        "mensaje": "Instructor en modo primer acceso. Debe ingresar con código y crear contraseña."
    }


@router.delete(
    "/{instructor_id}",
    dependencies=[Depends(require_roles("Administrador", "Coordinador"))],
)
def eliminar_instructor(instructor_id: int, session: Session = Depends(get_session)):
    """Desactiva (no borra) al instructor. Puede reactivarse después."""
    try:
        ok = InstructorService.eliminar(session, instructor_id)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    if not ok:
        raise HTTPException(status_code=404, detail="Instructor no encontrado")
    return {"mensaje": "Instructor desactivado correctamente. Puedes reactivarlo cuando regrese."}


@router.post(
    "/{instructor_id}/reactivar",
    dependencies=[Depends(require_roles("Administrador", "Coordinador"))],
)
def reactivar_instructor(instructor_id: int, session: Session = Depends(get_session)):
    try:
        ok = InstructorService.reactivar(session, instructor_id)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    if not ok:
        raise HTTPException(status_code=404, detail="Instructor no encontrado")
    return {"mensaje": "Instructor reactivado correctamente."}


@router.post(
    "/{instructor_id}/foto",
    response_model=InstructorRead,
    dependencies=[Depends(require_roles("Instructor", "Administrador", "Coordinador"))],
)
def subir_foto_instructor(
    instructor_id: int,
    foto: UploadFile = File(...),
    session: Session = Depends(get_session),
):
    instructor = InstructorService.buscar(session, instructor_id)
    if not instructor:
        raise HTTPException(status_code=404, detail="Instructor no encontrado")

    ext = os.path.splitext(foto.filename)[1].lower()
    if ext not in [".jpg", ".jpeg", ".png", ".webp"]:
        raise HTTPException(
            status_code=400, detail="Solo se permiten imágenes JPG, PNG o WEBP."
        )

    filename = f"instructor_{instructor_id}_{int(time.time())}{ext}"
    filepath = os.path.join(UPLOAD_DIR, filename)

    with open(filepath, "wb") as buffer:
        shutil.copyfileobj(foto.file, buffer)

    foto_url = f"/uploads/{filename}"
    actualizado = InstructorService.actualizar_foto(session, instructor_id, foto_url)
    return actualizado


@router.post(
    "/reenviar-correos",
    dependencies=[Depends(require_roles("Administrador", "Coordinador"))],
)
def reenviar_correos_instructores(
    solo_pendientes: bool = Query(True),
    id_instructor: Optional[int] = Query(None),
    session: Session = Depends(get_session),
):
    """
    Envía credenciales a instructores pendientes (o a uno específico).
    No envía a inactivos. Con solo_pendientes=true omite quienes ya recibieron correo.
    """
    try:
        return InstructorService.reenviar_credenciales(
            session,
            solo_activos=True,
            solo_pendientes=solo_pendientes if id_instructor is None else False,
            id_instructor=id_instructor,
        )
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
