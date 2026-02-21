# Requisitos para ejecutar el proyecto

## Resumen

Para ejecutar el código necesitas:

1. **PostgreSQL** (o **Supabase**, que es Postgres compatible)
2. **Redis** (opcional para una primera prueba: se puede desactivar)

El backend usa Postgres para todos los datos (usuarios, notificaciones, expedientes, configuración IMAP/Sheets/Drive). Redis se usa para la cola de trabajos (BullMQ) y opcionalmente para caché; si lo desactivas, la API funciona pero no se procesarán correos ni el pipeline de extracción/matching/Drive en segundo plano.

---

## Base de datos: PostgreSQL o Supabase

### PostgreSQL local o en servidor

Configura una de estas opciones:

- **`DATABASE_URL`**: URI de conexión, por ejemplo  
  `postgresql://usuario:password@host:5432/nombre_db`
- O variables sueltas: `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, `DB_PASSWORD`

### Supabase (PostgreSQL gestionado)

[Supabase](https://supabase.com) ofrece Postgres. Puedes usarlo como base de datos sin cambiar código:

1. Crea un proyecto en [Supabase](https://app.supabase.com).
2. En **Project Settings → Database** copia la **Connection string** (URI).
   - Para Node/backend suele usarse la **Transaction pooler** (puerto 6543) o la conexión directa (5432).
   - Formato típico:  
     `postgresql://postgres.[ref]:[password]@aws-0-[region].pooler.supabase.com:6543/postgres`
3. En tu `.env` del backend define solo:
   ```env
   DATABASE_URL=postgresql://postgres.[tu-ref]:[tu-password]@...pooler.supabase.com:6543/postgres
   ```
   Supabase suele incluir `?sslmode=require` en la URL; si no, añádelo si la conexión lo pide.

4. Ejecuta las migraciones contra esa base (desde el backend):
   ```bash
   npm run migrate
   npm run seed
   ```

No hace falta instalar Postgres localmente si usas solo Supabase.

---

## Redis: opcional para la primera prueba

Por defecto el backend espera Redis para la cola de trabajos (IMAP, extracción, matching, subida a Drive). Para una **primera prueba solo con la API** (login, departamentos, notificaciones ya guardadas, etc.) puedes desactivar Redis:

En tu `.env` del backend:

```env
REDIS_ENABLED=false
```

Comportamiento con `REDIS_ENABLED=false`:

- La **API arranca** y responde (auth, rutas, health).
- No se conecta a Redis; caché y cola desactivados.
- El **worker** (`node dist/worker.js`) también arranca pero no procesa jobs (los `enqueue*` son no-op).
- El cron de sincronización con Google Sheets sigue ejecutándose (usa solo Postgres), pero el poll de correo IMAP no encola trabajos.

Para tener el flujo completo (recibir correo → extraer → matching → Drive) necesitas Redis activo y `REDIS_ENABLED` distinto de `false` (o no definido), con `REDIS_URL` apuntando a tu Redis.

---

## Ejemplo mínimo para “solo API + DB” (primera prueba)

- **Base de datos**: Supabase con `DATABASE_URL` y migraciones/seed hechas.
- **Redis**: desactivado con `REDIS_ENABLED=false`.

```env
DATABASE_URL=postgresql://postgres.xxx:yyy@...pooler.supabase.com:6543/postgres
REDIS_ENABLED=false
JWT_SECRET=alguna-clave-secreta-min-32-chars
ENCRYPTION_KEY=0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef
FRONTEND_URL=http://localhost:3000
```

Luego:

```bash
cd backend
npm install
npm run build
npm run migrate
npm run seed
npm start
```

Frontend por separado (otra terminal):

```bash
cd frontend
npm install
REACT_APP_API_URL=http://localhost:3001/api npm run build && npm start
# o en dev: REACT_APP_API_URL=http://localhost:3001/api npm run dev
```

Con eso puedes probar login, bandeja y resto de la API sin Redis.
