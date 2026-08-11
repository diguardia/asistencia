# Asistencia UPC

Aplicación Node.js + Express para registrar asistencia desde una URL corta por materia, por ejemplo:

```text
https://asistenciaupc.vercel.app/dad1
```

El alumno ingresa su DNI. La aplicación lo busca en la solapa de alumnos de Google Sheets y, si existe, agrega una fila en la solapa de asistencia. Un DNI solo puede quedar registrado una vez por materia y fecha.

También puede entregar evidencias de los trabajos semanales desde `/:sigla/tareas`. Los trabajos habilitados se leen desde la solapa `Trabajos` y cada envío se registra en `Entregas`.

## Estructura de las planillas

### 1. Planilla maestra de configuración

Creá una planilla vacía. La aplicación crea automáticamente la solapa `Materias` y sus encabezados. Su ID se configura en `CONFIG_SPREADSHEET_ID`.

Las materias se administran desde `/docentes`; no hace falta editar esta planilla a mano.

### 2. Planilla de cada materia

La solapa de alumnos (por defecto `Alumnos`) debe tener encabezados en la primera fila. La columna de documento puede llamarse `DNI`, `Documento`, `Nro documento` o `Numero documento`.

Para el nombre se admite cualquiera de estas opciones:

- Una columna `Nombre completo`, `Alumno` o `Estudiante`.
- Dos columnas separadas `Nombre` y `Apellido`.

Ejemplo:

| DNI | Nombre | Apellido |
| --- | --- | --- |
| 40123456 | Ana | Pérez |

La solapa de asistencia no necesita existir: la aplicación la crea con estas columnas:

| fechaHora | fecha | dni | nombre | materia | sigla |
| --- | --- | --- | --- | --- | --- |

### Trabajos semanales

La solapa `Trabajos` usa estas columnas:

| codigo | titulo | modalidad | activa |
| --- | --- | --- | --- |
| TS01 | Primer despliegue | Individual | TRUE |

- `codigo`: identificador como `TS01`, `TS02`, etc.
- `titulo`: descripción breve opcional.
- `modalidad`: debe ser `Individual` o `Grupal`.
- `activa`: casilla marcada para mostrar el trabajo en el formulario.

La aplicación crea la solapa `Entregas` automáticamente si no existe. Allí registra DNI, alumno, trabajo, modalidad, tipo de evidencia, enlaces, comentario, declaración de autoría, fecha y un identificador único del envío.

## Configurar Google Cloud

1. Creá o elegí un proyecto en [Google Cloud Console](https://console.cloud.google.com/).
2. Habilitá **Google Sheets API**.
3. Creá una **cuenta de servicio** y generá una clave JSON.
4. Compartí la planilla maestra y todas las planillas de materias con el email de la cuenta de servicio, con permiso de **Editor**.
5. Del JSON descargado usá `client_email` como `GOOGLE_SERVICE_ACCOUNT_EMAIL` y `private_key` como `GOOGLE_PRIVATE_KEY`.

No subas el archivo JSON ni las credenciales al repositorio.

## Desarrollo local

Requiere Node.js 20 o posterior.

```bash
npm install
copy .env.example .env
npm run dev
```

Completá `.env`:

```dotenv
GOOGLE_SERVICE_ACCOUNT_EMAIL=cuenta-de-servicio@proyecto.iam.gserviceaccount.com
GOOGLE_PRIVATE_KEY="-----BEGIN PRIVATE KEY-----\n...\n-----END PRIVATE KEY-----\n"
CONFIG_SPREADSHEET_ID=1abc123...
TEACHER_PASSWORD=
SESSION_SECRET=
APP_TIMEZONE=America/Argentina/Buenos_Aires
```

Luego abrí:

- Panel docente: <http://localhost:3000/docentes>
- Materia de ejemplo: <http://localhost:3000/dad1> (después de configurarla)
- Entrega de trabajos: <http://localhost:3000/dad1/tareas>

## Desplegar en Vercel

1. Subí este repositorio a GitHub, GitLab o Bitbucket.
2. Importalo desde el panel de Vercel como un nuevo proyecto.
3. En **Settings → Environment Variables**, agregá todas las variables indicadas arriba (excepto `PORT`).
4. Desplegá. `vercel.json` envía todas las rutas al handler Express de `api/index.js`.
5. Entrá a `https://tu-dominio.vercel.app/docentes`, iniciá sesión y cargá las materias.

Si Google devuelve un error de permisos, verificá que cada planilla esté compartida con el email exacto de la cuenta de servicio.

## Seguridad

- El panel usa una cookie `HttpOnly`, `SameSite=Strict`, firmada y válida por ocho horas.
- La contraseña y las credenciales viven únicamente en variables de entorno.
- En producción no se exponen detalles internos de errores de Google.
- Para un uso institucional grande conviene reemplazar la contraseña compartida por identidad institucional (Google/Microsoft SSO) y agregar límites de frecuencia externos.

## Comandos

```bash
npm run dev   # servidor local con recarga
npm test      # pruebas automáticas
npm start     # servidor local sin recarga
```
