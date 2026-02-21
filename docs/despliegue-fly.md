# Despliegue en Fly.io

## Cómo se ejecuta en Fly.io (resumen)

En Fly.io no usas `docker-compose`: creas una **app para el backend** (API + worker), otra **app para el frontend**, un **Postgres** (`fly postgres create` + `fly postgres attach`) y un **Redis** (`fly redis create`). Luego:

- **Backend**: `cd backend && fly deploy --app court-notifications-api`
- **Frontend**: `cd frontend && fly deploy --app court-notifications-web` (con `REACT_APP_API_URL` apuntando a la URL del backend en el build)

La primera vez también: crear Postgres y Redis, adjuntar Postgres al backend, configurar secretos (`JWT_SECRET`, `ENCRYPTION_KEY`, `REDIS_URL`, `FRONTEND_URL`) y ejecutar migraciones y seed por SSH. Los pasos detallados están debajo.

---

Fly.io no ejecuta `docker-compose` directamente. Se despliegan **varias aplicaciones** (apps) y se usan **Postgres** y **Redis** gestionados por Fly. Esta guía indica cómo subir el proyecto a Fly.io.

## Requisitos

- Cuenta en [Fly.io](https://fly.io)
- [flyctl](https://fly.io/docs/hubctl/installing/) instalado y logueado: `fly auth login`

## Esquema de despliegue

1. **Postgres**: cluster con `fly postgres create`; luego se asocia al backend con `fly postgres attach`.
2. **Redis**: con `fly redis create` (Upstash); la URL se configura como secreto en el backend.
3. **Backend**: una app que expone la API (puerto 3001) y opcionalmente un **worker** como segundo proceso.
4. **Frontend**: una app que sirve el build de React y redirige `/api/` al backend.

El backend ya soporta `DATABASE_URL` (inyectada por Fly al hacer attach de Postgres).

---

## 1. Crear Postgres

```bash
fly postgres create --name court-notifications-db --region mad
```

Elige región (p. ej. `mad` para Madrid). Anota el nombre de la app Postgres (ej. `court-notifications-db`).

## 2. Crear Redis

```bash
fly redis create --name court-notifications-redis --region mad
```

Al finalizar te darán una URL (p. ej. `rediss://default:xxx@xxx.upstash.io:6379`). Guárdala para el paso del backend.

## 3. Desplegar el backend

Desde la raíz del proyecto:

```bash
cd backend
fly launch --name court-notifications-api --region mad --no-deploy
```

- Si pregunta por Dockerfile, confirma que use `./backend/Dockerfile` (o ejecuta desde `backend/` y usa el Dockerfile local).
- `--no-deploy` evita desplegar hasta tener configurados Postgres y secretos.

### Adjuntar Postgres al backend

```bash
fly postgres attach court-notifications-db --app court-notifications-api
```

Esto crea en Postgres una base y usuario para la app e inyecta **DATABASE_URL** en `court-notifications-api`. No hace falta definir `DB_HOST`, etc., si el backend usa `DATABASE_URL` (ya soportado en el pool).

### Secretos del backend

```bash
fly secrets set JWT_SECRET="$(openssl rand -hex 32)" --app court-notifications-api
fly secrets set ENCRYPTION_KEY="$(openssl rand -hex 32)" --app court-notifications-api
fly secrets set REDIS_URL="rediss://..." --app court-notifications-api
fly secrets set FRONTEND_URL="https://court-notifications-web.fly.dev" --app court-notifications-api
```

Sustituye `REDIS_URL` por la URL que te dio `fly redis create` y `FRONTEND_URL` por la URL que tendrá tu app frontend en Fly (ver siguiente paso).

Opcional (si usas login con Google):

```bash
fly secrets set GOOGLE_CLIENT_ID="..." GOOGLE_CLIENT_SECRET="..." --app court-notifications-api
```

### Configurar proceso worker en la misma app

Para que el mismo app ejecute API y worker, usa **process groups**. Crea o edita `backend/fly.toml`:

```toml
app = "court-notifications-api"

[build]

[http_service]
  internal_port = 3001
  force_https = true
  auto_stop_machines = true
  auto_start_machines = true
  min_machines_running = 0
  processes = ["api"]

[processes]
api = "node dist/index.js"
worker = "node dist/worker.js"

[[vm]]
  memory = "1gb"
  cpu_kind = "shared"
  cpus = 1
  process_group = "api"

[[vm]]
  memory = "512mb"
  cpu_kind = "shared"
  cpus = 1
  process_group = "worker"
```

Ajusta memoria/CPU si lo necesitas. Luego despliega:

```bash
fly deploy --app court-notifications-api
```

Cuando el backend esté arriba, ejecuta migraciones y seed (solo la primera vez):

```bash
fly ssh console --app court-notifications-api -C "node dist/db/migrate.js"
fly ssh console --app court-notifications-api -C "node dist/db/seed.js"
```

Anota la URL del backend (ej. `https://court-notifications-api.fly.dev`).

---

## 4. Desplegar el frontend

El frontend debe llamar a la API del backend. En build time se usa `REACT_APP_API_URL`. Lo más simple es que el frontend use la URL pública del backend y en producción las peticiones vayan a `https://court-notifications-api.fly.dev/api`.

Desde la raíz del proyecto:

```bash
cd frontend
fly launch --name court-notifications-web --region mad --no-deploy
```

Edita `frontend/fly.toml` (o créalo si no existe) para exponer el puerto 80 y construir con la URL del backend:

```toml
app = "court-notifications-web"

[build]
  [build.args]
    REACT_APP_API_URL = "https://court-notifications-api.fly.dev/api"

[http_service]
  internal_port = 80
  force_https = true
  auto_stop_machines = true
  auto_start_machines = true
  min_machines_running = 0
```

El Dockerfile del frontend ya usa `ARG REACT_APP_API_URL`; si en `fly.toml` pasas ese build arg, el build de React quedará con la API correcta.

Despliega:

```bash
fly deploy --app court-notifications-web
```

Si en el frontend las peticiones van a rutas relativas (`/api/...`), entonces necesitas que el frontend haga de proxy hacia el backend (por ejemplo con Nginx sirviendo el SPA y haciendo `proxy_pass` de `/api/` al backend). El Dockerfile actual del frontend usa `backend:3001` en `nginx.conf`, válido solo en Docker Compose. Para Fly hay que cambiar esa configuración para que `/api/` apunte a la URL pública del backend (p. ej. `https://court-notifications-api.fly.dev`). En ese caso, en **runtime** Nginx redirige `/api/` al backend; `REACT_APP_API_URL` puede ser vacío o `/api` para que el cliente use rutas relativas.

**Resumen práctico para Fly:**

- Opción A: **REACT_APP_API_URL = "https://court-notifications-api.fly.dev/api"** en el build del frontend. El cliente llama directamente al backend; CORS debe permitir el origen del frontend (`FRONTEND_URL` en el backend).
- Opción B: Mantener `REACT_APP_API_URL = "/api"` y en el `fly.toml` del frontend usar un [proxy](https://fly.io/docs/reference/configuration/#proxy) o Nginx en la imagen apuntando `/api/` a `https://court-notifications-api.fly.dev/api/`.

Con la opción A basta con tener bien configurado `FRONTEND_URL` en el backend.

---

## 5. Cómo ejecutarlo / resumen de comandos

Una vez configurado:

1. **Solo desplegar después de cambios**
   - Backend: `cd backend && fly deploy --app court-notifications-api`
   - Frontend: `cd frontend && fly deploy --app court-notifications-web`

2. **Ver logs**
   - `fly logs --app court-notifications-api`
   - `fly logs --app court-notifications-web`

3. **Migraciones** (tras cambios en esquema)
   - `fly ssh console --app court-notifications-api -C "node dist/db/migrate.js"`

4. **Abrir la app**
   - Frontend: `https://court-notifications-web.fly.dev` (o el nombre que hayas usado)
   - Backend (salud): `https://court-notifications-api.fly.dev/api/health`

---

## Notas

- **Volúmenes**: Si el backend guarda adjuntos o logs en disco, en Fly necesitas [volúmenes](https://fly.io/docs/reference/volumes/) y montarlos en la app. Por defecto el sistema de archivos es efímero.
- **Credenciales Google**: Las cuentas de servicio (JSON) se suelen configurar por departamento vía API admin; no es obligatorio ponerlas en secretos de Fly si se suben por la aplicación.
- **Coste**: Postgres, Redis y las máquinas de las apps tienen coste según uso; revisa la [página de precios](https://fly.io/docs/about/pricing/) de Fly.
