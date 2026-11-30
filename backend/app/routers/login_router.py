import os
from fastapi import APIRouter, Depends, HTTPException, Request
from sqlmodel import Session, select
from app.config.database import get_session
from app.config.security import (
    crear_access_token, verificar_codigo, limpiar_codigo,
)
from app.schemas.login import (
    LoginRequest, LoginResponse, SolicitarRecuperacionRequest,
    VerificarCodigoRequest, RestablecerPasswordRequest,
    LoginInstructorRequest,
    InstructorCorreoRequest, InstructorCrearPasswordRequest,
    CambiarPasswordRequest,
)
from app.services.login_service import LoginService
from app.models.aprendiz import Aprendiz
from app.models.usuario import Usuario
from app.config.auth_dependencies import get_current_user
from app.config.rate_limit import (
    LIMITE_CODIGO,
    LIMITE_CORREO_NO_REGISTRADO,
    LIMITE_LOGIN_CORREO,
    LIMITE_LOGIN_IP,
    LIMITE_RECUPERAR,
    error_bloqueo,
    id_dispositivo,
    ip_cliente,
)

router = APIRouter(prefix="/login", tags=["Login"])


# =========================
# Seguridad: límite de intentos
# =========================
MSG_CREDENCIALES = "Correo o contraseña incorrectos."
MSG_BLOQUEO_LOGIN = (
    "Demasiados intentos fallidos de inicio de sesión. "
    "Por seguridad el acceso se bloqueó temporalmente."
)
MSG_NO_REGISTRADO = (
    "Este correo no está registrado como instructor en el sistema. "
    "Pídele al coordinador o al administrador que te registre y te entregue "
    "tus credenciales de ingreso."
)
MSG_BLOQUEO_NO_REGISTRADO = (
    "Demasiados intentos con correos que no están registrados. Por seguridad el acceso "
    "se bloqueó temporalmente. Pídele al coordinador o al administrador que te registre "
    "en el sistema y te entregue tus credenciales de ingreso."
)
MSG_BLOQUEO_CODIGO = (
    "Demasiados códigos incorrectos. Por seguridad se bloqueó la verificación temporalmente."
)


def _texto_restantes(restantes: int) -> str:
    if restantes <= 0:
        return ""
    return f" Te queda{'' if restantes == 1 else 'n'} {restantes} intento" + (
        "" if restantes == 1 else "s"
    ) + "."


def _exigir_no_bloqueado_login(ip: str, correo: str) -> None:
    for limitador, clave in ((LIMITE_LOGIN_IP, ip), (LIMITE_LOGIN_CORREO, f"{ip}|{correo}")):
        seg = limitador.segundos_bloqueo(clave)
        if seg:
            raise error_bloqueo(seg, MSG_BLOQUEO_LOGIN)


def _fallo_login(ip: str, correo: str, mensaje: str = MSG_CREDENCIALES) -> HTTPException:
    """Registra un intento fallido y devuelve la excepción a lanzar (401 o 429)."""
    _, seg_ip = LIMITE_LOGIN_IP.registrar_fallo(ip)
    restantes, seg = LIMITE_LOGIN_CORREO.registrar_fallo(f"{ip}|{correo}")
    if seg or seg_ip:
        return error_bloqueo(max(seg, seg_ip), MSG_BLOQUEO_LOGIN)
    return HTTPException(status_code=401, detail=mensaje + _texto_restantes(restantes))


def _login_exitoso(ip: str, correo: str) -> None:
    LIMITE_LOGIN_CORREO.reiniciar(f"{ip}|{correo}")


def _exigir_no_bloqueado_instructor(ip: str, dispositivo: str) -> None:
    seg = LIMITE_CORREO_NO_REGISTRADO.segundos_bloqueo(dispositivo)
    if seg:
        raise error_bloqueo(seg, MSG_BLOQUEO_NO_REGISTRADO)
    seg = LIMITE_LOGIN_IP.segundos_bloqueo(ip)
    if seg:
        raise error_bloqueo(seg, MSG_BLOQUEO_LOGIN)


def _fallo_correo_no_registrado(ip: str, dispositivo: str) -> HTTPException:
    LIMITE_LOGIN_IP.registrar_fallo(ip)
    restantes, seg = LIMITE_CORREO_NO_REGISTRADO.registrar_fallo(dispositivo)
    if seg:
        return error_bloqueo(seg, MSG_BLOQUEO_NO_REGISTRADO)
    return HTTPException(status_code=404, detail=MSG_NO_REGISTRADO + _texto_restantes(restantes))


def _exigir_codigo_no_bloqueado(ip: str, correo: str) -> None:
    seg = LIMITE_CODIGO.segundos_bloqueo(f"{ip}|{correo}")
    if seg:
        raise error_bloqueo(seg, MSG_BLOQUEO_CODIGO)


def _fallo_codigo(ip: str, correo: str, mensaje: str) -> HTTPException:
    restantes, seg = LIMITE_CODIGO.registrar_fallo(f"{ip}|{correo}")
    if seg:
        return error_bloqueo(seg, MSG_BLOQUEO_CODIGO)
    return HTTPException(status_code=400, detail=mensaje + _texto_restantes(restantes))


def _usuario_a_dict(usuario):
    return {
        "id_usuario": usuario.id_usuario,
        "nombre": usuario.nombre,
        "apellido": usuario.apellido,
        "correo": usuario.correo,
        "rol": usuario.rol.nombre,
        "foto": usuario.foto
    }


@router.post("/", response_model=LoginResponse)
def login(datos: LoginRequest, request: Request, session: Session = Depends(get_session)):
    """
    Portal APRENDIZ únicamente.
    Instructor / Admin / Coordinador deben usar su propio acceso.
    """
    ip = ip_cliente(request)
    correo = (datos.correo or "").strip().lower()
    _exigir_no_bloqueado_login(ip, correo)
    # NO validar fortaleza aquí: las contraseñas temporales del cartero
    # (carga masiva) deben poder usarse para el primer ingreso.
    usuario, mensaje = LoginService.validar_login(session, correo, datos.contrasena)
    if usuario is None:
        raise _fallo_login(ip, correo, (mensaje or MSG_CREDENCIALES).rstrip(".") + ".")
    _login_exitoso(ip, correo)

    nombre_rol = (usuario.rol.nombre if usuario.rol else "") or ""
    if nombre_rol != "Aprendiz":
        # Credenciales válidas pero portal incorrecto: no entregar token
        if nombre_rol in ("Instructor",):
            raise HTTPException(
                status_code=403,
                detail="Esta cuenta es de instructor. Usa el acceso «Soy instructor».",
            )
        if nombre_rol in ("Administrador", "Admin", "Coordinador"):
            raise HTTPException(
                status_code=403,
                detail="Esta cuenta es de administración. Usa el acceso de administrador.",
            )
        raise HTTPException(
            status_code=403,
            detail="Esta cuenta no corresponde al acceso de aprendiz.",
        )

    aprendiz = session.exec(
        select(Aprendiz).where(Aprendiz.id_usuario == usuario.id_usuario)
    ).first()
    if not aprendiz:
        raise HTTPException(
            status_code=403,
            detail="Tu usuario no está vinculado a un aprendiz. Contacta a coordinación.",
        )

    token = crear_access_token(
        id_usuario=usuario.id_usuario,
        correo=usuario.correo,
        rol="Aprendiz",
    )

    usuario_data = _usuario_a_dict(usuario)
    usuario_data["id_aprendiz"] = aprendiz.id_aprendiz
    usuario_data["id_ficha"] = aprendiz.id_ficha
    usuario_data["id_periodo"] = getattr(aprendiz, "id_periodo", None)

    return LoginResponse(access_token=token, token_type="bearer", usuario=usuario_data)


# =========================
# RECUPERACIÓN POR CÓDIGO
# =========================
@router.post("/recuperar", response_model=dict)
def solicitar_recuperacion(
    datos: SolicitarRecuperacionRequest,
    request: Request,
    session: Session = Depends(get_session),
):
    """
    Recuperación para CUALQUIER rol (Admin, Instructor, Aprendiz, Coordinador).
    Siempre responde 200 (no revela si el correo existe). Limitado por IP.
    """
    ip = ip_cliente(request)
    seg = LIMITE_RECUPERAR.segundos_bloqueo(ip)
    if seg:
        raise error_bloqueo(
            seg, "Demasiadas solicitudes de recuperación desde este dispositivo."
        )
    LIMITE_RECUPERAR.registrar_fallo(ip)
    correo = (datos.correo or "").strip().lower()
    try:
        usuario = LoginService.buscar_por_correo(session, correo)
        if usuario and getattr(usuario, "activo", True):
            LoginService.enviar_codigo_recuperacion(usuario.correo.strip().lower())
        else:
            print(f"[RECUPERAR] Correo no registrado o inactivo: {correo}")
    except Exception as e:
        print(f"[RECUPERAR] Error interno: {type(e).__name__}: {e}")
    return {
        "mensaje": (
            "Si el correo está registrado, recibirás un código de verificación "
            "en unos minutos. Revisa tu bandeja de entrada y spam."
        )
    }


@router.post("/verificar-codigo", response_model=dict)
def verificar_codigo_recuperacion(datos: VerificarCodigoRequest, request: Request):
    # Solo valida; NO consume el código (se consume al restablecer)
    ip = ip_cliente(request)
    correo = datos.correo.strip().lower()
    _exigir_codigo_no_bloqueado(ip, correo)
    if not verificar_codigo(correo, datos.codigo.strip(), tipo="recuperacion", consumir=False):
        raise _fallo_codigo(ip, correo, "Código inválido o expirado.")
    return {"mensaje": "Código verificado correctamente.", "valido": True}


@router.post("/restablecer", response_model=dict)
def restablecer_password(
    datos: RestablecerPasswordRequest,
    request: Request,
    session: Session = Depends(get_session),
):
    es_segura, msg = LoginService.validar_contrasena_segura(datos.nueva_contrasena)
    if not es_segura:
        raise HTTPException(status_code=400, detail=f"La contraseña no es segura: {msg}")

    ip = ip_cliente(request)
    correo = datos.correo.strip().lower()
    codigo = datos.codigo.strip()
    _exigir_codigo_no_bloqueado(ip, correo)

    if not verificar_codigo(correo, codigo, tipo="recuperacion", consumir=True):
        raise _fallo_codigo(ip, correo, "Código inválido o expirado. Solicita uno nuevo.")

    usuario = LoginService.buscar_por_correo(session, correo)
    if not usuario:
        raise HTTPException(status_code=404, detail="Usuario no encontrado.")

    _, mensaje = LoginService.restablecer_password(session, usuario, datos.nueva_contrasena)
    limpiar_codigo(correo, tipo="recuperacion")
    return {"mensaje": mensaje}


@router.post("/cambiar-password")
def cambiar_password(
    datos: CambiarPasswordRequest,
    session: Session = Depends(get_session),
    usuario: Usuario = Depends(get_current_user),
):
    """Cambio de contraseña estando autenticado (aprendiz/instructor/admin)."""
    if not LoginService.verificar_password(datos.contrasena_actual, usuario.contrasena):
        raise HTTPException(status_code=400, detail="La contraseña actual no es correcta.")
    es_segura, msg = LoginService.validar_contrasena_segura(datos.nueva_contrasena)
    if not es_segura:
        raise HTTPException(status_code=400, detail=msg)
    LoginService.restablecer_password(session, usuario, datos.nueva_contrasena)
    # Sincronizar hash en tabla aprendices si aplica
    aprendiz = session.exec(
        select(Aprendiz).where(Aprendiz.id_usuario == usuario.id_usuario)
    ).first()
    if aprendiz:
        aprendiz.contrasena = usuario.contrasena
        session.add(aprendiz)
        session.commit()
    return {"mensaje": "Contraseña actualizada correctamente."}


# =========================
# LOGIN INSTRUCTOR
# =========================
def _exigir_usuario_instructor(session: Session, correo: str, ip: str, dispositivo: str):
    """Valida que el correo sea instructor real (tabla + rol).
    Los correos no registrados cuentan para el límite de intentos del dispositivo."""
    instructor = LoginService.buscar_instructor_por_correo(session, correo)
    if not instructor:
        raise _fallo_correo_no_registrado(ip, dispositivo)

    usuario = session.exec(select(Usuario).where(Usuario.correo == correo)).first()
    if not usuario or not usuario.activo:
        raise HTTPException(status_code=401, detail="Cuenta de instructor no activa.")

    nombre_rol = (usuario.rol.nombre if usuario.rol else "") or ""
    if nombre_rol != "Instructor":
        raise HTTPException(
            status_code=403,
            detail=(
                "Esta cuenta no tiene rol de instructor. Usa el acceso que corresponde a tu rol."
            ),
        )

    # Coherencia: el usuario del instructor debe coincidir
    if instructor.id_usuario and instructor.id_usuario != usuario.id_usuario:
        raise HTTPException(
            status_code=403,
            detail=(
                "La cuenta de instructor no está vinculada correctamente. Contacta a coordinación."
            ),
        )

    return instructor, usuario


@router.post("/instructor/iniciar", response_model=dict)
def instructor_iniciar(
    datos: InstructorCorreoRequest, request: Request, session: Session = Depends(get_session)
):
    """Portal INSTRUCTOR: solo correo; detecta primer acceso o login normal."""
    ip = ip_cliente(request)
    disp = id_dispositivo(request)
    _exigir_no_bloqueado_instructor(ip, disp)
    correo = datos.correo.strip().lower()
    if not correo.endswith("@sena.edu.co"):
        raise HTTPException(
            status_code=400, detail="El correo debe ser institucional (@sena.edu.co)."
        )

    _exigir_usuario_instructor(session, correo, ip, disp)

    if LoginService.instructor_necesita_crear_password(session, correo):
        LoginService.enviar_codigo_instructor(correo)
        return {
            "mensaje": (
                "Primer acceso: se envió un código a tu correo institucional. Revisa bandeja de "
                "entrada y spam. Luego crea tu contraseña."
            ),
            "requiere_crear_password": True,
            "email_enviado": True,
        }

    return {
        "mensaje": "Ingresa tu contraseña para continuar.",
        "requiere_crear_password": False,
    }


@router.post("/instructor/crear-password", response_model=LoginResponse)
def instructor_crear_password(
    datos: InstructorCrearPasswordRequest,
    request: Request,
    session: Session = Depends(get_session),
):
    """Portal INSTRUCTOR — primer acceso: código + nueva contraseña."""
    ip = ip_cliente(request)
    disp = id_dispositivo(request)
    _exigir_no_bloqueado_instructor(ip, disp)
    correo = datos.correo.strip().lower()
    if not correo.endswith("@sena.edu.co"):
        raise HTTPException(status_code=400, detail="Correo inválido.")

    instructor, _usuario_prev = _exigir_usuario_instructor(session, correo, ip, disp)

    _exigir_codigo_no_bloqueado(ip, correo)
    if not verificar_codigo(correo, datos.codigo, tipo="instructor"):
        raise _fallo_codigo(ip, correo, "Código inválido o expirado.")

    if not LoginService.instructor_necesita_crear_password(session, correo):
        raise HTTPException(status_code=400, detail="Esta cuenta ya tiene contraseña.")

    usuario, mensaje = LoginService.establecer_password_instructor(
        session, correo, datos.nueva_contrasena
    )
    if not usuario:
        raise HTTPException(status_code=400, detail=mensaje)

    limpiar_codigo(correo, tipo="instructor")

    # Revalidar rol tras establecer password
    nombre_rol = (usuario.rol.nombre if usuario.rol else "") or ""
    if nombre_rol != "Instructor":
        raise HTTPException(status_code=403, detail="Esta cuenta no tiene rol de instructor.")

    token = crear_access_token(
        id_usuario=usuario.id_usuario, correo=usuario.correo, rol="Instructor"
    )
    usuario_data = _usuario_a_dict(usuario)
    usuario_data["id_instructor"] = instructor.id_instructor
    if instructor.foto:
        usuario_data["foto"] = instructor.foto

    return LoginResponse(access_token=token, token_type="bearer", usuario=usuario_data)


@router.post("/instructor", response_model=LoginResponse)
def login_instructor_directo(
    datos: LoginInstructorRequest, request: Request, session: Session = Depends(get_session)
):
    """Portal INSTRUCTOR — login normal: correo + contraseña."""
    ip = ip_cliente(request)
    disp = id_dispositivo(request)
    _exigir_no_bloqueado_instructor(ip, disp)
    correo = datos.correo.strip().lower()
    _exigir_no_bloqueado_login(ip, correo)
    if not correo.endswith("@sena.edu.co"):
        raise HTTPException(
            status_code=400, detail="El correo debe ser institucional (@sena.edu.co)."
        )

    instructor, usuario = _exigir_usuario_instructor(session, correo, ip, disp)

    if LoginService.instructor_necesita_crear_password(session, correo):
        raise HTTPException(
            status_code=400, detail="Debes crear tu contraseña primero (primer acceso)."
        )

    if not LoginService.verificar_password(datos.contrasena, usuario.contrasena):
        raise _fallo_login(ip, correo)
    _login_exitoso(ip, correo)

    token = crear_access_token(
        id_usuario=usuario.id_usuario, correo=usuario.correo, rol="Instructor"
    )
    usuario_data = _usuario_a_dict(usuario)
    usuario_data["id_instructor"] = instructor.id_instructor
    if instructor.foto:
        usuario_data["foto"] = instructor.foto

    return LoginResponse(access_token=token, token_type="bearer", usuario=usuario_data)


# =========================
# ADMIN: segundo factor por código al Gmail
# =========================
MSG_ROL_NO_ADMIN = {
    "Instructor": "Esta cuenta es de instructor. Usa el acceso «Soy instructor».",
    "Aprendiz": "Esta cuenta es de aprendiz. Usa el acceso «Soy aprendiz».",
}
MSG_CODIGO_ENVIADO = (
    "Se envió un código de verificación a tu correo. "
    "Revisa bandeja de entrada y spam; es válido unos 10 minutos."
)
MSG_CODIGO_NO_ENVIADO = (
    "No se pudo enviar el correo de verificación. "
    "Revisa SMTP en Render (Gmail App Password) o configura Resend."
)


def _exigir_rol_admin(usuario) -> None:
    nombre_rol = (usuario.rol.nombre if usuario.rol else "") or ""
    if nombre_rol in ("Administrador", "Admin"):
        return
    raise HTTPException(
        status_code=403,
        detail=MSG_ROL_NO_ADMIN.get(nombre_rol, "Esta cuenta no tiene rol de administrador."),
    )


def _codigo_emergencia_permitido() -> bool:
    """Emergencia si SMTP falla: ALLOW_SHOW_ADMIN_CODE o ALLOW_DEBUG_CODES=true."""
    return any(
        (os.getenv(k) or "").strip().lower() in ("1", "true", "yes", "on")
        for k in ("ALLOW_SHOW_ADMIN_CODE", "ALLOW_DEBUG_CODES")
    )


@router.post("/admin/iniciar")
def admin_iniciar(datos: LoginRequest, request: Request, session: Session = Depends(get_session)):
    """
    Valida correo + contraseña de un Administrador y, si es correcto,
    envía un código de verificación al correo (Gmail) para segundo factor.
    """
    ip = ip_cliente(request)
    correo = datos.correo.strip().lower()
    _exigir_no_bloqueado_login(ip, correo)
    usuario, mensaje = LoginService.validar_login(session, correo, datos.contrasena)
    if usuario is None:
        raise _fallo_login(ip, correo, (mensaje or MSG_CREDENCIALES).rstrip(".") + ".")
    _login_exitoso(ip, correo)

    _exigir_rol_admin(usuario)
    codigo, email_ok = LoginService.enviar_codigo_admin(correo)
    # Flujo profesional: el código SOLO va al correo del admin (rol Administrador).
    # No se muestra en pantalla ni se autocompleta si el correo salió bien.
    respuesta = {
        "mensaje": MSG_CODIGO_ENVIADO if email_ok else MSG_CODIGO_NO_ENVIADO,
        "requiere_codigo": True,
        "correo": correo,
        "email_enviado": email_ok,
    }
    if not email_ok and _codigo_emergencia_permitido():
        respuesta["codigo_temporal"] = codigo
        respuesta["mensaje"] = (
            "No se pudo enviar el correo. Código temporal (solo recuperación): " + codigo
        )
        print(
            f"\n========== CODIGO ADMIN (emergencia) ==========\n"
            f"  Correo: {correo}\n"
            f"  Código: {codigo}\n"
            f"================================================\n"
        )
    return respuesta


@router.post("/admin/verificar", response_model=LoginResponse)
def admin_verificar(
    datos: VerificarCodigoRequest, request: Request, session: Session = Depends(get_session)
):
    """Verifica el código de admin y emite el token de sesión."""
    ip = ip_cliente(request)
    correo = datos.correo.strip().lower()
    _exigir_codigo_no_bloqueado(ip, correo)
    if not verificar_codigo(correo, datos.codigo.strip(), tipo="admin", consumir=True):
        raise _fallo_codigo(ip, correo, "Código inválido o expirado.")
    LIMITE_CODIGO.reiniciar(f"{ip}|{correo}")

    usuario = LoginService.buscar_por_correo(session, correo)
    if not usuario or not usuario.activo:
        raise HTTPException(status_code=401, detail="Cuenta no activa.")
    if not usuario.rol or usuario.rol.nombre not in ("Administrador", "Admin"):
        raise HTTPException(status_code=403, detail="No es administrador.")

    token = crear_access_token(
        id_usuario=usuario.id_usuario,
        correo=usuario.correo,
        rol=usuario.rol.nombre,
    )
    usuario_data = _usuario_a_dict(usuario)
    return LoginResponse(access_token=token, token_type="bearer", usuario=usuario_data)
