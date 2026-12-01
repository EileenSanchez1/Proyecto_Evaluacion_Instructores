# 📚 Sistema de Evaluación de Instructores

Sistema web para la evaluación de instructores del SENA, desarrollado con **FastAPI (Backend), React + Vite (Frontend) y PostgreSQL (Base de Datos).**

Permite a los aprendices evaluar a sus instructores mediante encuestas estructuradas, gestionar fichas de formación, instructores y competencias, y generar reportes de evaluación.

---

## 🛠️ 1. Requisitos previos

Antes de comenzar, asegúrate de tener instaladas las siguientes herramientas:

| Herramienta | Versión recomendada | Enlace |
|:---|:---|:---|
| 🐍 **Python** | 3.11 o superior | [Descargar](https://www.python.org/downloads/) |
| 🟢 **Node.js** | 22 LTS o superior | [Descargar](https://nodejs.org/en/download) |
| 📦 **npm** | Incluido con Node.js | — |
| 🔧 **Git** | Última versión | [Descargar](https://git-scm.com/downloads) |
| 🐘 **PostgreSQL** | 15 o superior (opcional si se usa SQLite) | [Descargar](https://www.postgresql.org/download/) |

### Verificar las instalaciones

Para comprobar que las herramientas están instaladas, ejecuta los siguientes comandos en la terminal:

```bash
python --version
node --version
npm --version
git --version
```

---

## 📥 2. Clonar el repositorio

Abre una terminal y ejecuta:

```bash
git clone https://github.com/EileenSanchez1/Proyecto_Evaluacion_Instructores.git
```

Ingresa a la carpeta del proyecto:

```bash
cd Proyecto_Evaluacion_Instructores
```

---

## 📂 3. Estructura del proyecto

La estructura general del repositorio es:

```text
Proyecto_Evaluacion_Instructores/
│
├── backend/
│   ├── main.py
│   ├── app/
│   ├── Dockerfile
│   └── ...
│
├── frontend/
│   ├── src/
│   ├── package.json
│   ├── vite.config.js
│   └── vercel.json
│
├── requirements.txt
├── docker-compose.yml
└── README.md
```

### 📌 Descripción de las carpetas principales

| Archivo o carpeta | Descripción |
|:---|:---|
| `backend/` | Contiene el servidor, las rutas, los modelos y la lógica del sistema. |
| `frontend/` | Contiene la interfaz gráfica desarrollada con React y Vite. |
| `requirements.txt` | Contiene las dependencias de Python. |
| `docker-compose.yml` | Permite levantar los servicios configurados mediante Docker. |
| `README.md` | Documentación del proyecto. |

---

## ⚙️ 4. Configuración y ejecución del Backend

El backend está desarrollado con **FastAPI** y se encarga de procesar las solicitudes, gestionar la información y comunicarse con la base de datos.

### 4.1. Crear el entorno virtual

Desde la carpeta principal del proyecto, ejecuta:

**Windows:**

```bash
cd backend
python -m venv venv
```

### 4.2. Activar el entorno virtual

**Windows PowerShell:**

```powershell
.\venv\Scripts\Activate.ps1
```

**CMD:**

```cmd
venv\Scripts\activate
```

### 4.3. Instalar las dependencias

Desde la carpeta `backend`, ejecuta:

```bash
pip install -r ..\requirements.txt
```

### 4.4. Configurar las variables de entorno

El proyecto permite configurar la conexión a PostgreSQL mediante un archivo `.env`.

Crea un archivo llamado `.env` dentro de la carpeta `backend`:

`backend/.env`

Agrega las siguientes variables y reemplaza los valores por los datos de tu instalación:

```env
DB_HOST=localhost
DB_PORT=5432
DB_NAME=evaluacion_instructores
DB_USER=postgres
DB_PASSWORD=********
DB_SSLMODE=prefer
SQL_ECHO=false

ADMIN_EMAIL=********
ADMIN_INITIAL_PASSWORD=********
```

> **⚠️ Importante**
>
> - La base de datos debe existir previamente en PostgreSQL.
> - Los datos de conexión deben coincidir con los configurados en tu equipo.
> - No compartas el archivo `.env` ni subas contraseñas al repositorio.
> - Si no están configuradas todas las variables principales de PostgreSQL, el proyecto utiliza SQLite como alternativa para desarrollo.

### 4.5. Ejecutar el servidor

Desde la carpeta `backend`, con el entorno virtual activado:

```bash
uvicorn main:app --reload
```

Si todo funciona correctamente, el servidor estará disponible en:

| Servicio | Dirección |
|:---|:---|
| Backend | http://127.0.0.1:8000 |
| Documentación de la API | http://127.0.0.1:8000/docs |
| Estado del servidor | http://127.0.0.1:8000/health |

La documentación de FastAPI permite consultar y probar los endpoints disponibles.

---

## 💻 5. Configuración y ejecución del Frontend

El frontend está desarrollado con **React y Vite**. Se encarga de mostrar la interfaz con la que interactúan los usuarios.

Abre una segunda terminal, sin cerrar el backend.

### 5.1. Ingresar a la carpeta

Desde la carpeta principal:

```bash
cd frontend
```

### 5.2. Instalar las dependencias

```bash
npm install
```

### 5.3. Configurar la dirección del backend

Crea un archivo `.env` dentro de la carpeta `frontend` con el siguiente contenido:

```env
VITE_API_URL=http://127.0.0.1:8000
```

Esta variable indica al frontend dónde se encuentra el servidor backend.

### 5.4. Ejecutar el frontend

```bash
npm run dev
```

Vite mostrará una dirección local. Generalmente será:

**http://localhost:5173**

Abre esa dirección en el navegador para utilizar el sistema.

### 5.5. Otros comandos disponibles

| Acción | Comando |
|:---|:---|
| Generar la versión de producción | `npm run build` |
| Ejecutar el análisis del código | `npm run lint` |
| Previsualizar la versión de producción | `npm run preview` |

---

## 🔐 6. Configuración del administrador

El sistema contempla un proceso de autenticación para el administrador que incluye la verificación mediante un código enviado por correo electrónico.

### 6.1. Variables iniciales de administración

Las variables iniciales de administración son:

env
ADMIN_EMAIL=********
ADMIN_INITIAL_PASSWORD=********


En desarrollo, el proyecto contempla valores predeterminados para el administrador. Se recomienda configurar credenciales propias y no publicar las contraseñas.

### 6.2. Ejemplos de acceso por rol

El sistema contempla los siguientes roles de acceso:

| Rol | Correo o usuario | Contraseña |
|:---|:---|:---|
| 👤 Administrador 1 | ******** | ******** |
| 👤 Administrador 2 | ******** | ******** |
| 👨‍🏫 Instructor | ******** | ******** |
| 🎓 Aprendiz | ******** | ******** |

> *⚠️ Importante*
>
> Los correos de instructor y aprendiz son ilustrativos; deben sustituirse por cuentas de prueba autorizadas. Las contraseñas reales se consultan únicamente en el canal privado del equipo. No se garantiza el acceso con los datos ilustrativos.

### 6.3. Verificación por correo electrónico

El sistema contempla diferentes alternativas para el envío de códigos:

- Google Apps Script.
- SMTP de Gmail.
- Resend.

*Configuración de SMTP*

Para utilizar SMTP se deben configurar las siguientes variables:

env
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_USER=********
SMTP_PASSWORD=********
SMTP_FROM=********
SMTP_FROM_NAME=Sistema de Evaluación de Instructores


El correo remitente corresponde a la cuenta oficial de Evaluación de Instructores. Sustituye el marcador por la dirección exacta compartida por el equipo (pendiente de confirmar).

> *📌 Nota*
>
> En Gmail se recomienda utilizar una contraseña de aplicación, no la contraseña habitual de la cuenta.

*Modo de depuración*

Para pruebas locales existe una opción de depuración que permite mostrar códigos cuando el envío de correo falla:

env
ALLOW_SHOW_ADMIN_CODE=true


> *⚠️ Advertencia de seguridad*
>
> Esta opción debe utilizarse únicamente en desarrollo y nunca dejarse habilitada en producción.

---

## ▶️ 7. Ejecución del proyecto

Para trabajar con el sistema, se necesitan dos terminales abiertas.

### Terminal 1: Backend

Ejecuta los siguientes comandos:

powershell
cd backend
.\venv\Scripts\Activate.ps1
uvicorn main:app --reload


### Terminal 2: Frontend

Abre una segunda terminal y ejecuta:

bash
cd frontend
npm run dev


### Verificación del funcionamiento

Después de iniciar ambos servicios:

1. Abre [http://localhost:5173](http://localhost:5173) en el navegador.
2. Verifica que el backend esté activo en [http://127.0.0.1:8000/health](http://127.0.0.1:8000/health).
3. Utiliza la interfaz del sistema.
4. Si necesitas consultar o probar las rutas de la API, ingresa a [http://127.0.0.1:8000/docs](http://127.0.0.1:8000/docs).

---

## 🐘 8. Configuración de PostgreSQL

Para utilizar PostgreSQL, sigue los siguientes pasos:

1. Instala PostgreSQL.
2. Abre pgAdmin o la consola de PostgreSQL.
3. Crea una base de datos llamada evaluacion_instructores.
4. Configura las variables de conexión en backend/.env.
5. Inicia el backend.

### Ejemplo de configuración

Agrega los siguientes datos al archivo backend/.env:

env
DB_HOST=localhost
DB_PORT=5432
DB_NAME=evaluacion_instructores
DB_USER=postgres
DB_PASSWORD=********


> *📌 Nota*
>
> Si no se configura correctamente la conexión a PostgreSQL, el proyecto puede utilizar SQLite como alternativa de desarrollo.

---

## 🐳 9. Ejecución mediante Docker

El repositorio incluye configuración para Docker Compose.

### Pasos para ejecutar Docker

1. Instala Docker Desktop.
2. Asegúrate de que Docker esté iniciado.
3. Configura las variables de entorno requeridas en backend/.env.
4. Desde la carpeta principal del proyecto, ejecuta:

bash
docker compose up --build


### Detener los servicios

Para detener los servicios ejecuta:

bash
docker compose down


### Eliminar los servicios y volúmenes de datos

Para detener los servicios y eliminar también los volúmenes de datos, ejecuta:

bash
docker compose down -v


> *⚠️ Importante*
>
> La configuración de Docker Compose contempla los servicios de backend y PostgreSQL. El frontend debe ejecutarse por separado con Vite, siguiendo los pasos de la sección 5.

---

## ⚠️ 10. Solución de problemas frecuentes

A continuación, se presentan algunos problemas comunes durante la instalación y ejecución del proyecto, junto con sus posibles soluciones.

| Problema | Posible solución |
|:---|:---|
| python no se reconoce | Verifica que Python esté instalado y agregado al PATH. |
| npm no se reconoce | Instala Node.js y reinicia la terminal. |
| Error al activar el entorno virtual | Ejecuta PowerShell como usuario y revisa la política de ejecución de scripts. |
| Error al instalar dependencias | Verifica que el entorno virtual esté activado y que exista requirements.txt. |
| Error de conexión con PostgreSQL | Revisa el nombre de la base de datos, usuario, contraseña y puerto. |
| El frontend no se conecta al backend | Comprueba que el backend esté activo y que VITE_API_URL tenga la dirección correcta. |
| No se reciben códigos por correo | Revisa la configuración SMTP o el proveedor de correo. |
| El puerto está ocupado | Cierra el proceso que lo utiliza o configura otro puerto. |

---

## 💻 11. Tecnologías utilizadas

El proyecto utiliza diferentes tecnologías para el desarrollo del backend, frontend, gestión de datos y control de versiones.

| Tecnología | Descripción |
|:---|:---|
| 🐍 *Python* | Lenguaje del backend. |
| ⚡ *FastAPI* | Desarrollo de servicios y API REST. |
| 🗃️ *SQLModel* | Modelado y manejo de datos. |
| 🐘 *PostgreSQL* | Sistema de gestión de bases de datos. |
| 📦 *SQLite* | Alternativa de almacenamiento para desarrollo. |
| ⚛️ *React* | Construcción de la interfaz de usuario. |
| ⚡ *Vite* | Herramienta de desarrollo del frontend. |
| 🟨 *JavaScript* | Lenguaje de programación del frontend. |
| 🐳 *Docker* | Contenedorización y ejecución de servicios. |
| 🔧 *Git y GitHub* | Control de versiones y alojamiento del código. |

---

## 🛡️ 12. Seguridad

Para mantener la seguridad del proyecto, se deben tener en cuenta las siguientes recomendaciones:

- No publiques archivos .env.
- Las credenciales reales y los datos sensibles se comparten únicamente por el canal privado autorizado del equipo.
- No compartas contraseñas ni credenciales de administrador.
- Utiliza contraseñas seguras.
- Configura correctamente los orígenes permitidos en CORS para producción.
- No habilites las opciones de depuración de códigos en producción.
- Desactiva RESET_ADMIN_PASSWORD después de utilizarlo, si fue necesario para restablecer la contraseña.
- Utiliza credenciales y configuraciones diferentes para desarrollo y producción.

> *🔒 Recomendación*
>
> Mantén protegidas las credenciales y variables de entorno para evitar exponer información sensible del sistema.

---

## 🔗 13. Repositorio

Puedes consultar el código fuente y los archivos del proyecto en el siguiente repositorio:

<https://github.com/EileenSanchez1/Proyecto_Evaluacion_Instructores.git>

*Proyecto desarrollado como parte del proceso formativo del SENA.* 💚
