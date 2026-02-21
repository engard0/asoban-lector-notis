# Arquitectura del proyecto

## Vista general

El proyecto está dividido en:

- **backend**: API REST + lógica de negocio (Node.js/Express, TypeScript)
- **worker**: proceso que ejecuta tareas en segundo plano (IMAP, extracción, Drive)
- **frontend**: interfaz web (React, Material UI)

Persistencia y colas:

- **PostgreSQL**: datos de usuarios, departamentos, notificaciones, expedientes, tareas, configuración IMAP/Sheets/Drive
- **Redis**: cola de trabajos (BullMQ) y caché

## Servicios

| Servicio | Descripción | Puerto (Docker) |
|----------|-------------|-----------------|
| **postgres** | Base de datos PostgreSQL 15 | 5432 |
| **redis** | Redis 7 para colas y caché | 6379 |
| **backend** | API REST (`/api/*`) | 3001 |
| **worker** | Consumidor de cola: IMAP, extracción, matching, Drive | — |
| **frontend** | Nginx sirviendo el build de React; proxy `/api/` al backend | 80 |

## Flujo de datos

1. **Configuración (admin)**  
   Se configuran por departamento: buzón IMAP, Google Sheet de expedientes, carpeta raíz en Drive y credenciales (cuenta de servicio Google).

2. **Recepción de notificaciones**  
   El worker, según un cron, conecta por IMAP a cada buzón configurado, lee correos no leídos y encola trabajos (por correo o por lote).

3. **Procesamiento de cada correo**  
   - Descarga adjuntos (PDFs).  
   - Extrae texto de los PDFs (y metadatos si aplica).  
   - Intenta emparejar con expedientes del Sheet (p. ej. por número de expediente).  
   - Crea o actualiza la notificación en la base de datos.  
   - Sube adjuntos a la carpeta del expediente en Google Drive (si hay matching).

4. **Uso en la aplicación**  
   Los usuarios (abogados/admin) ven la bandeja de notificaciones, detalle, expedientes y tareas a través del frontend, que llama al backend vía `/api/`.

## Estructura del repositorio

```
court-notification-reader/
├── backend/           # API y worker
│   ├── src/
│   │   ├── config/    # Configuración y logger
│   │   ├── db/        # Pool PostgreSQL, Redis, migraciones, seed
│   │   ├── jobs/      # Scheduler (cron) y cola BullMQ
│   │   ├── middleware/# Auth, validación, manejo de errores
│   │   ├── routes/    # auth, departments, notifications, tasks, cases, admin
│   │   ├── services/  # IMAP, extracción PDF, matching, Drive
│   │   ├── utils/
│   │   ├── index.ts   # Servidor HTTP
│   │   └── worker.ts  # Proceso worker
│   ├── Dockerfile
│   └── package.json
├── frontend/          # React SPA
│   ├── src/
│   │   ├── components/
│   │   ├── pages/
│   │   ├── services/  # Cliente API
│   │   ├── store/     # Redux
│   │   ├── App.tsx
│   │   └── index.tsx
│   ├── nginx.conf     # Proxy /api/ al backend
│   ├── Dockerfile
│   └── package.json
├── docs/              # Documentación
├── docker-compose.yml
└── GUIA_INSTALACION.md
```

## Variables de entorno relevantes

- **Base de datos**: `DATABASE_URL` (preferida en Fly.io) o `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, `DB_PASSWORD`
- **Redis**: `REDIS_URL`
- **Auth**: `JWT_SECRET`, `JWT_EXPIRES_IN`, `ENCRYPTION_KEY`
- **Google**: `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` (y credenciales por departamento vía API admin)
- **Frontend**: `FRONTEND_URL` (origen permitido en CORS)

Ver `.env.example` y `backend/.env.example` para la lista completa.
