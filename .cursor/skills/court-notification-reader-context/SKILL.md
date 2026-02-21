---
name: court-notification-reader-context
description: Contexto del proyecto Lector de Notificaciones Judiciales: stack (Node/React, Postgres, Redis), estructura, documentación y opciones de despliegue (Fly.io, Sprites). Usar cuando se trabaje en este repo o se pregunte por arquitectura o despliegue.
---

# Court Notification Reader – Contexto del proyecto

## Stack

- **Backend**: Node.js 20, Express, TypeScript. API en `/api/*` (auth, departments, notifications, tasks, cases, admin). PostgreSQL (pool con `DATABASE_URL` o DB_*), Redis (BullMQ).
- **Worker**: mismo código que backend, `node dist/worker.js` (IMAP, extracción PDF, matching, Google Drive).
- **Frontend**: React 18, TypeScript, Redux Toolkit, Material UI. `REACT_APP_API_URL` para la base URL de la API.

## Estructura relevante

- `backend/src`: config, db (pool, redis, migrate, seed), jobs (scheduler, queue), routes, services (imap, extraction, matching, drive).
- `frontend/src`: pages, components/layout, services/api.ts, store.
- `docs/`: README, arquitectura, despliegue Fly.io. Raíz: `GUIA_INSTALACION.md` (VPS + Docker Compose).

## Despliegue

- **Fly.io**: ver `docs/despliegue-fly.md`. Apps separadas para API (+ worker), frontend; Postgres y Redis gestionados por Fly (attach + Upstash).
- **Sprites (sprites.dev)**: se usa para despliegues. API: https://sprites.dev/api — Sprites (sandboxes Linux persistentes), Exec (comandos), Services, Checkpoints, Proxy. Auth: `Authorization: Bearer $SPRITES_TOKEN`.
