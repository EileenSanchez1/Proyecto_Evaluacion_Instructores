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

