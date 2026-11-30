"""
Carga masiva de instructores desde CSV o Excel (.xlsx) sin foto.

Formato oficial (Excel de planta SENA):

  NOMBRES Y APELLIDOS COMPLETOS | NUMERO DOCUMENTO | PLANTA / CONTRATO |
  CORREO ELECTRÓNICO PERSONAL | CORREO ELECTRÓNICO @SENA.EDU.CO

También se acepta el formato antiguo CSV:
  nombre,apellido,correo,telefono

La foto la sube el instructor al entrar (perfil / primer acceso).
Cada fila crea instructor + usuario en modo primer acceso.
"""

from __future__ import annotations

import csv
import io
import re
from typing import Any

from sqlmodel import Session

from app.schemas.instructor import InstructorCreate
from app.services.instructor_service import InstructorService


def _normalizar_cabecera(nombre: str) -> str:
    n = (nombre or "").strip().lower()
    n = (
        n.replace(" ", "_")
        .replace("-", "_")
        .replace(".", "")
        .replace("á", "a")
        .replace("é", "e")
        .replace("í", "i")
        .replace("ó", "o")
        .replace("ú", "u")
        .replace("ñ", "n")
    )
    n = re.sub(r"[^a-z0-9_]", "", n)

    alias = {
        "email": "correo",
        "mail": "correo",
        "e_mail": "correo",
        "correo_electronico": "correo",
        "correo_electronico_personal": "correo_personal",
        "correo_electronico_senaeduco": "correo",
        "correo_electronico_sena": "correo",
        "correo_sena": "correo",
        "correoelectronico": "correo",
        "nombres": "nombre",
        "apellidos": "apellido",
        "nombres_y_apellidos_completos": "nombre_completo",
        "nombresyapellidoscompletos": "nombre_completo",
        "nombre_completo": "nombre_completo",
        "numero_documento": "documento",
        "numerodocumento": "documento",
        "documento": "documento",
        "cedula": "documento",
        "planta_contrato": "planta_contrato",
        "plantacontrato": "planta_contrato",
        "planta": "planta_contrato",
        "contrato": "planta_contrato",
        "celular": "telefono",
        "tel": "telefono",
        "telefono": "telefono",
        "phone": "telefono",
    }
    return alias.get(n, n)


def _dividir_nombre_completo(completo: str) -> tuple[str, str]:
    """Divide 'Adriana Maritza Vega' en nombre y apellido de forma razonable.

    1 palabra: solo nombre; 2: nombre + apellido; 3: dos nombres + apellido;
    4 o más: los dos últimos son los apellidos.
    """
    partes = (completo or "").split()
    if len(partes) < 2:
        return (partes[0] if partes else ""), ""
    corte = -2 if len(partes) >= 4 else -1
    return " ".join(partes[:corte]), " ".join(partes[corte:])


def _texto(valor) -> str:
    return str(valor).strip() if valor is not None else ""


def parsear_csv(contenido: bytes | str) -> list[dict[str, str]]:
    if isinstance(contenido, bytes):
        if contenido.startswith(b"\xef\xbb\xbf"):
            contenido = contenido[3:]
        contenido = contenido.decode("utf-8", errors="replace")

    primera = contenido.splitlines()[0] if contenido.strip() else ""
    delimiter = ";" if primera.count(";") > primera.count(",") else ","

    reader = csv.DictReader(io.StringIO(contenido), delimiter=delimiter)
    return [
        {_normalizar_cabecera(k): (v or "").strip() for k, v in row.items() if k is not None}
        for row in reader
    ]


def _fila_vacia(row) -> bool:
    return not row or all(_texto(c) == "" for c in row)


def _normalizar_celdas(headers: list[str], row) -> dict[str, str]:
    return {key: _texto(cell) for key, cell in zip(headers, row) if key}


def parsear_xlsx(contenido: bytes) -> list[dict[str, str]]:
    try:
        from openpyxl import load_workbook
    except ImportError as e:
        raise RuntimeError(
            "openpyxl no está instalado. Ejecuta: pip install openpyxl"
        ) from e

    wb = load_workbook(io.BytesIO(contenido), read_only=True, data_only=True)
    rows = list(wb.active.iter_rows(values_only=True))
    if not rows:
        return []
    headers = [_normalizar_cabecera(_texto(h)) for h in rows[0]]
    filas = [_normalizar_celdas(headers, row) for row in rows[1:] if not _fila_vacia(row)]
    wb.close()
    return filas


def parsear_archivo(contenido: bytes, filename: str) -> list[dict[str, str]]:
    if (filename or "").lower().endswith((".xlsx", ".xls")):
        return parsear_xlsx(contenido)
    return parsear_csv(contenido)


def _primero(fila: dict[str, str], *claves: str) -> str:
    """Primer valor no vacío de las claves indicadas, sin espacios."""
    return next((fila.get(k) for k in claves if fila.get(k)), "").strip()


def _nombre_y_apellido(fila: dict[str, str]) -> tuple[str, str]:
    nombre_completo = _primero(fila, "nombre_completo")
    if nombre_completo:
        return _dividir_nombre_completo(nombre_completo)
    return _primero(fila, "nombre"), _primero(fila, "apellido")


def _planta_contrato(valor: str) -> str | None:
    pc_raw = valor.upper()
    if not pc_raw:
        return None
    if "PLANTA" in pc_raw:
        return "PLANTA"
    if "CONTRAT" in pc_raw:
        return "CONTRATO"
    return pc_raw[:20]


def _extraer_campos(fila: dict[str, str]) -> tuple[str, str, str, str, str | None]:
    correo = _primero(fila, "correo", "correo_electronico", "correo_sena").lower()
    nombre, apellido = _nombre_y_apellido(fila)
    telefono = _primero(fila, "telefono", "documento") or "0000000000"
    planta_contrato = _planta_contrato(_primero(fila, "planta_contrato"))
    return nombre, apellido, correo, telefono, planta_contrato


MSG_FALTAN = "Faltan nombre completo o correo institucional @sena.edu.co."
MSG_CORREO = (
    "El correo debe ser institucional (@sena.edu.co). Columna: CORREO "
    "ELECTRÓNICO @SENA.EDU.CO"
)


def _validar(nombre: str, correo: str) -> tuple[str, str] | None:
    """(correo_a_mostrar, mensaje) si la fila no es válida; None si está bien."""
    if not nombre or not correo:
        return correo or "(vacío)", MSG_FALTAN
    if not correo.endswith("@sena.edu.co"):
        return correo, MSG_CORREO
    return None


def _es_duplicado(msg: str) -> bool:
    return "ya existe" in msg.lower()


def _crear_instructor(session: Session, i: int, campos: tuple, resultado: dict) -> None:
    nombre, apellido, correo, telefono, planta_contrato = campos
    try:
        data = InstructorCreate(
            nombre=nombre,
            apellido=apellido,
            correo=correo,
            telefono=telefono,
            foto=None,
            planta_contrato=planta_contrato,
            resultados_aprendizaje=[],
        )
        # Correos se envían después con el botón «Enviar correos»
        inst = InstructorService.crear(session, data, enviar_correo=False)
        resultado["creados"].append({
            "fila": i,
            "correo": correo,
            "nombre": f"{nombre} {apellido}",
            "id_instructor": inst.id_instructor,
        })
    except ValueError as e:
        msg = str(e)
        if _es_duplicado(msg):
            resultado["omitidos"].append({"fila": i, "correo": correo, "motivo": msg})
        else:
            resultado["errores"].append({"fila": i, "correo": correo, "error": msg})
    except Exception as e:
        resultado["errores"].append(
            {"fila": i, "correo": correo, "error": f"{type(e).__name__}: {e}"}
        )


def _correos_existentes(session: Session, correos: set[str]) -> dict[str, str]:
    """{correo: motivo} para correos ya registrados (pocas consultas en total)."""
    from sqlmodel import select

    from app.models.instructor import Instructor
    from app.models.usuario import Usuario

    existentes: dict[str, str] = {}
    lista = sorted(c for c in correos if c)
    for inicio in range(0, len(lista), 500):
        bloque = lista[inicio:inicio + 500]
        for c in session.exec(select(Instructor.correo).where(Instructor.correo.in_(bloque))).all():
            existentes[(c or "").lower()] = "Ya existe un instructor con ese correo."
        for c in session.exec(select(Usuario.correo).where(Usuario.correo.in_(bloque))).all():
            existentes.setdefault((c or "").lower(), "Ya existe un usuario con ese correo.")
    return existentes


def _insertar_en_bloque(session: Session, validas: list) -> list | None:
    """
    Inserta usuarios + instructores en UNA transacción.
    Las credenciales reales se generan al usar «Enviar correos» (crea una contraseña
    nueva), así que todas las cuentas reciben el hash de una contraseña aleatoria
    que nadie conoce: un único cálculo Argon2 en vez de uno por fila.
    Devuelve los instructores creados o None si falló (se reintenta fila por fila).
    """
    from app.models.instructor import Instructor
    from app.models.usuario import Usuario
    from app.services.instructor_credenciales_service import generar_password_temporal
    from app.services.instructor_service import _normalizar_planta, _rol_instructor
    from app.services.login_service import LoginService

    rol = _rol_instructor(session)
    pwd = LoginService.hash_password(generar_password_temporal(24))
    try:
        usuarios = []
        for _, (nombre, apellido, correo, _tel, _pc) in validas:
            u = Usuario(
                nombre=nombre.strip(),
                apellido=apellido.strip(),
                correo=correo,
                contrasena=pwd,
                id_rol=rol.id_rol,
                activo=True,
            )
            session.add(u)
            usuarios.append(u)
        session.flush()
        instructores = []
        for (_, (nombre, apellido, correo, telefono, pc)), u in zip(validas, usuarios):
            inst = Instructor(
                nombre=nombre.strip(),
                apellido=apellido.strip(),
                correo=correo,
                telefono=(telefono or "").strip(),
                foto=None,
                planta_contrato=_normalizar_planta(pc),
                id_usuario=u.id_usuario,
            )
            session.add(inst)
            instructores.append(inst)
        session.commit()
        return instructores
    except Exception as e:
        session.rollback()
        print(f"[CARGA] Inserción en bloque de instructores falló ({type(e).__name__}).")
        return None


def cargar_desde_filas(session: Session, filas: list[dict[str, str]]) -> dict[str, Any]:
    resultado: dict[str, list] = {"creados": [], "omitidos": [], "errores": []}

    candidatas = []
    for i, fila in enumerate(filas, start=2):
        nombre, apellido, correo, telefono, planta_contrato = _extraer_campos(fila)
        invalido = _validar(nombre, correo)
        if invalido:
            resultado["errores"].append({"fila": i, "correo": invalido[0], "error": invalido[1]})
            continue
        candidatas.append((i, (nombre, apellido or "-", correo, telefono, planta_contrato)))

    existentes = _correos_existentes(session, {c[1][2] for c in candidatas})
    vistos: set[str] = set()
    validas = []
    for i, campos in candidatas:
        correo = campos[2]
        if correo in existentes:
            resultado["omitidos"].append({"fila": i, "correo": correo, "motivo": existentes[correo]})
            continue
        if correo in vistos:
            resultado["omitidos"].append(
                {"fila": i, "correo": correo, "motivo": "Correo repetido en el archivo."}
            )
            continue
        vistos.add(correo)
        validas.append((i, campos))

    creados_bloque = _insertar_en_bloque(session, validas) if validas else []
    if creados_bloque is None:
        # Respaldo: fila por fila para aislar la que falla
        for i, campos in validas:
            _crear_instructor(session, i, campos, resultado)
    else:
        for (i, (nombre, apellido, correo, _t, _p)), inst in zip(validas, creados_bloque):
            resultado["creados"].append({
                "fila": i,
                "correo": correo,
                "nombre": f"{nombre} {apellido}",
                "id_instructor": inst.id_instructor,
            })

    creados, omitidos, errores = (resultado[k] for k in ("creados", "omitidos", "errores"))
    return {
        "ok": True,
        "total_filas": len(filas),
        "creados": len(creados),
        "omitidos": len(omitidos),
        "errores": len(errores),
        "detalle_creados": creados,
        "detalle_omitidos": omitidos,
        "detalle_errores": errores,
        "mensaje": (
            f"Carga completada: {len(creados)} creados, "
            f"{len(omitidos)} omitidos (ya existían), "
            f"{len(errores)} con error. "
            "Sin foto: cada instructor la sube al iniciar sesión en su perfil. "
            "No se enviaron correos: usa el botón Enviar correos en la lista de instructores."
        ),
    }
