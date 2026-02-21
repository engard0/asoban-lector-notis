# Documentación - Lector de Notificaciones Judiciales

Este directorio contiene la documentación del proyecto **Court Notification Reader**: una aplicación para leer notificaciones judiciales desde buzones de correo (IMAP), vincularlas con expedientes en Google Sheets y subir adjuntos a Google Drive.

## Índice de documentación

| Documento | Descripción |
|-----------|-------------|
| [README.md](README.md) | Este índice y visión general |
| [arquitectura.md](arquitectura.md) | Arquitectura del sistema, servicios y flujo de datos |
| [despliegue-fly.md](despliegue-fly.md) | Cómo desplegar y ejecutar la aplicación en **Fly.io** |
| [despliegue-sprites.md](despliegue-sprites.md) | Uso de **Sprites API** (https://sprites.dev/api) para despliegues |
| [requisitos-ejecucion.md](requisitos-ejecucion.md) | Qué hace falta para ejecutar: **Postgres o Supabase**, **Redis opcional** (primera prueba sin Redis) |

## Resumen del proyecto

- **Backend**: API REST en Node.js (Express), TypeScript. Gestiona auth (JWT), departamentos, notificaciones, tareas, expedientes y panel admin. Usa PostgreSQL y Redis (BullMQ).
- **Worker**: Proceso en segundo plano que consulta IMAP, extrae datos de PDFs, hace matching con expedientes y sube archivos a Drive.
- **Frontend**: SPA en React (TypeScript) con Material UI. Páginas: Login, Bandeja de notificaciones, Detalle, Expedientes, Tareas.

Para instalación en un VPS (Docker Compose), consulta la [Guía de instalación](../GUIA_INSTALACION.md) en la raíz del proyecto.

**Despliegues**: además de Fly.io, en este proyecto se utiliza la [Sprites API](https://sprites.dev/api) para despliegues (sandboxes Linux, ejecución de comandos, servicios). Ver [despliegue-sprites.md](despliegue-sprites.md).
