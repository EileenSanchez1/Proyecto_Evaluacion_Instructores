from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
import os

from app.config.database import create_db_and_tables, engine

from app.routers.aprendiz_router import router as aprendiz_router
from app.routers.resultado_aprendizaje_router import router as resultado_aprendizaje_router
from app.routers.evaluacion_router import router as evaluacion_router
from app.routers.ficha_router import router as ficha_router
from app.routers.ficha_instructor_router import router as ficha_instructor_router
from app.routers.instructor_router import router as instructor_router
from app.routers.login_router import router as login_router
from app.routers.pregunta_router import router as pregunta_router
from app.routers.reporte_router import router as reporte_router
from app.routers.respuesta_router import router as respuesta_router
from app.routers.periodo_router import router as periodo_router
from app.routers.notificacion_router import router as notificacion_router
from app.routers.novedad_router import router as novedad_router
from app.routers.admin_usuario_router import router as admin_usuario_router


def ensure_extra_columns():
    """Columnas nuevas sin romper BD existente (Neon/local)."""
    from sqlalchemy import text
    from app.config.database import engine
    try:
        with engine.begin() as conn:
            conn.execute(
                text(
                    "ALTER TABLE evaluaciones ADD COLUMN IF NOT EXISTS observacion_general "
                    "VARCHAR(1000)"
                )
            )
            # Asignación ficha-instructor: RA que dicta en esa ficha/periodo
            conn.execute(text(
                "ALTER TABLE ficha_instructor ADD COLUMN IF NOT EXISTS id_resultado INTEGER"
            ))
            # Soft-delete de asignación instructor↔ficha (si falta, listar/crear falla y el
            # navegador lo reporta como CORS porque la respuesta 500 no trae headers CORS).
            conn.execute(text(
                "ALTER TABLE ficha_instructor ADD COLUMN IF NOT EXISTS activo BOOLEAN DEFAULT TRUE"
            ))
            # Rellenar nulos por si la columna existía sin default en filas viejas
            try:
                conn.execute(text(
                    "UPDATE ficha_instructor SET activo = TRUE WHERE activo IS NULL"
                ))
            except Exception:
                pass
            # Instructor: vinculación PLANTA / CONTRATO (Excel oficial SENA)
            try:
                conn.execute(text(
                    "ALTER TABLE instructores ADD COLUMN IF NOT EXISTS planta_contrato VARCHAR(20)"
                ))
            except Exception:
                # SQLite no soporta IF NOT EXISTS en ALTER: intentar sin él
                try:
                    conn.execute(text(
                        "ALTER TABLE instructores ADD COLUMN planta_contrato VARCHAR(20)"
                    ))
                except Exception:
                    pass

            # Índices de rendimiento (idempotentes en PostgreSQL)
            for stmt in (
                "CREATE INDEX IF NOT EXISTS ix_evaluaciones_aprendiz ON evaluaciones (id_aprendiz)",
                "CREATE INDEX IF NOT EXISTS ix_evaluaciones_instructor ON evaluaciones "
                "(id_instructor)",
                "CREATE INDEX IF NOT EXISTS ix_evaluaciones_periodo ON evaluaciones (id_periodo)",
                "CREATE INDEX IF NOT EXISTS ix_evaluaciones_estado ON evaluaciones (estado)",
                "CREATE INDEX IF NOT EXISTS ix_evaluaciones_aip ON evaluaciones (id_aprendiz, "
                "id_instructor, id_periodo)",
                "CREATE INDEX IF NOT EXISTS ix_respuestas_evaluacion ON respuestas (id_evaluacion)",
                "CREATE INDEX IF NOT EXISTS ix_respuestas_instructor ON respuestas (id_instructor)",
                "CREATE INDEX IF NOT EXISTS ix_ficha_instructor_activo ON ficha_instructor "
                "(id_ficha, id_periodo, activo)",
            ):
                try:
                    conn.execute(text(stmt))
                except Exception:
                    pass
    except Exception as e:
        print(f"[schema] Aviso ensure_extra_columns: {e}")


def ensure_ficha_activo():
    """Columna `activo` en fichas (soft-delete). Cada sentencia en su propia transacción
    para que un fallo (p. ej. SQLite sin IF NOT EXISTS) no aborte las demás."""
    from sqlalchemy import text

    for stmt in (
        "ALTER TABLE fichas ADD COLUMN IF NOT EXISTS activo BOOLEAN DEFAULT TRUE",
        "ALTER TABLE fichas ADD COLUMN activo BOOLEAN DEFAULT 1",  # SQLite local
    ):
        try:
            with engine.begin() as conn:
                conn.execute(text(stmt))
            break
        except Exception:
            continue
    try:
        with engine.begin() as conn:
            conn.execute(text("UPDATE fichas SET activo = TRUE WHERE activo IS NULL"))
    except Exception:
        try:
            with engine.begin() as conn:
                conn.execute(text("UPDATE fichas SET activo = 1 WHERE activo IS NULL"))
        except Exception as e:
            print(f"[schema] Aviso fichas.activo: {e}")


def _admin_initial_password() -> str:
    """Password del admin semilla. En producción debe venir de ADMIN_INITIAL_PASSWORD."""
    env = (os.getenv("APP_ENV") or os.getenv("ENVIRONMENT") or "development").strip().lower()
    pwd = (os.getenv("ADMIN_INITIAL_PASSWORD") or "").strip()
    if pwd:
        return pwd
    if env in ("production", "prod", "staging"):
        raise RuntimeError(
            "ADMIN_INITIAL_PASSWORD es obligatorio en producción/staging "
            "para crear el usuario admin inicial."
        )
    return "Admin123!"


app = FastAPI(
    title="Sistema de Evaluación de Instructores",
    version="1.0.0"
)

# =========================
# CORS (configurable por entorno)
# =========================
# CORS_ORIGINS = lista separada por comas; se UNE a los defaults locales.
# Ejemplo Railway/Vercel:
#   CORS_ORIGINS=https://tu-app.vercel.app,https://tu-app-git-main.vercel.app
_default_origins = [
    "http://localhost:5173",
    "http://127.0.0.1:5173",
    "http://localhost:3000",
    "http://127.0.0.1:3000",
]
_cors_env = os.getenv("CORS_ORIGINS", "").strip()
_extra = [o.strip() for o in _cors_env.split(",") if o.strip()] if _cors_env else []
if "*" in _extra:
    allow_origins = ["*"]
    _cors_credentials = False
else:
    allow_origins = list(dict.fromkeys(_default_origins + _extra))
    _cors_credentials = True

app.add_middleware(
    CORSMiddleware,
    allow_origins=allow_origins,
    allow_credentials=_cors_credentials,
    allow_methods=["*"],
    allow_headers=["*"],
    expose_headers=["*"],
)
print(f"[CORS] origins={allow_origins}")


# =========================
# Errores 500 con mensaje JSON
# =========================
# Sin esto, un error interno llega al navegador sin cabeceras CORS y el
# frontend solo ve "Network Error" (parece que no pasó nada).
from fastapi import Request  # noqa: E402
from fastapi.responses import JSONResponse  # noqa: E402


@app.exception_handler(Exception)
async def _error_no_controlado(request: Request, exc: Exception):
    print(f"[ERROR] {request.method} {request.url.path}: {type(exc).__name__}: {exc}")
    # El handler de Exception corre fuera de CORSMiddleware: añadir cabeceras a mano
    headers = {}
    origin = request.headers.get("origin")
    if origin and ("*" in allow_origins or origin in allow_origins):
        headers["Access-Control-Allow-Origin"] = origin
        headers["Vary"] = "Origin"
        if _cors_credentials:
            headers["Access-Control-Allow-Credentials"] = "true"
    return JSONResponse(
        headers=headers,
        status_code=500,
        content={
            "detail": (
                "Ocurrió un error interno en el servidor. Intenta de nuevo; "
                "si persiste, contacta al administrador."
            )
        },
    )


# =========================
# STARTUP - Auto seed roles + admin
# =========================
@app.on_event("startup")
def startup():
    create_db_and_tables()
    ensure_extra_columns()
    ensure_ficha_activo()
    _seed_roles_y_admin()


def _seed_roles_y_admin():
    from sqlmodel import Session, select
    from pwdlib import PasswordHash
    from app.models.rol import Rol
    from app.models.usuario import Usuario

    password_hash = PasswordHash.recommended()

    with Session(engine) as session:
        roles_requeridos = ["Administrador", "Coordinador", "Aprendiz", "Instructor"]
        for nombre in roles_requeridos:
            existe = session.exec(select(Rol).where(Rol.nombre == nombre)).first()
            if not existe:
                session.add(Rol(nombre=nombre, descripcion=f"Rol {nombre}", activo=True))
        session.commit()

        admin_rol = session.exec(select(Rol).where(Rol.nombre == "Administrador")).first()
        if admin_rol:
            admin_correo = (
                os.getenv("ADMIN_EMAIL") or "essg34682735@soy.sena.edu.co"
            ).strip().lower()
            admin = session.exec(
                select(Usuario).where(Usuario.correo == admin_correo)
            ).first()
            if not admin:
                session.add(Usuario(
                    nombre="Eileen",
                    apellido="Sanchez",
                    correo=admin_correo,
                    contrasena=password_hash.hash(_admin_initial_password()),
                    id_rol=admin_rol.id_rol,
                    activo=True,
                ))
                session.commit()
                print(f"[SEED] Admin creado: {admin_correo}")
            else:
                # Forzar reset de contraseña si RESET_ADMIN_PASSWORD=true
                # (útil cuando olvidaste la clave en producción)
                reset = (os.getenv("RESET_ADMIN_PASSWORD") or "").strip().lower() in (
                    "1", "true", "yes", "on"
                )
                if reset:
                    nueva = _admin_initial_password()
                    admin.contrasena = password_hash.hash(nueva)
                    admin.activo = True
                    admin.id_rol = admin_rol.id_rol
                    session.add(admin)
                    session.commit()
                    print(
                        f"[SEED] RESET_ADMIN_PASSWORD: contraseña de {admin_correo} "
                        f"restablecida a ADMIN_INITIAL_PASSWORD"
                    )


# =========================
# Healthcheck (datacenter / docker)
# =========================
@app.get("/health")
def health():
    return {"status": "ok", "service": "evaluacion-instructores", "version": "1.0.0"}


# =========================
# Routers
# =========================
app.include_router(login_router)
app.include_router(aprendiz_router)
app.include_router(resultado_aprendizaje_router)
app.include_router(evaluacion_router)
app.include_router(ficha_router)
app.include_router(ficha_instructor_router)
app.include_router(instructor_router)
app.include_router(pregunta_router)
app.include_router(reporte_router)
app.include_router(respuesta_router)
app.include_router(periodo_router)
app.include_router(notificacion_router)
app.include_router(novedad_router)
app.include_router(admin_usuario_router)

# =========================
# Static files
# =========================
UPLOAD_DIR = os.path.join(os.path.dirname(__file__), "app", "uploads")
os.makedirs(UPLOAD_DIR, exist_ok=True)
app.mount("/uploads", StaticFiles(directory=UPLOAD_DIR), name="uploads")
