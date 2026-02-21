---
name: deployment-sprites-fly
description: Despliegue del proyecto: uso de Sprites API (https://sprites.dev/api) para despliegues y referencia a Fly.io. Usar cuando se configure o automatice despliegue, CI/CD, o se pregunte por Sprites o Fly.
---
# Despliegue: Sprites y Fly.io

## Sprites (sprites.dev) – Uso para despliegues

En este proyecto **se usa la API de Sprites para despliegues**: https://sprites.dev/api

- **Sprites**: sandboxes Linux aislados con sistema de archivos persistente. Crear con `POST /v1/sprites` (body: `{"name":"my-sprite"}`), autenticación `Authorization: Bearer $SPRITES_TOKEN`.
- **Exec**: ejecutar comandos dentro del sprite (WebSocket o POST con `cmd` y opcionalmente `stdin=true`). Útil para desplegar (ej. clonar repo, `npm install`, `npm run build`, arrancar proceso).
- **Services**: servicios en segundo plano dentro del sprite (List/Create/Get/Logs/Start/Stop).
- **Checkpoints**: snapshots y restauración del estado del sprite.
- **Proxy**: tunelar TCP a puertos dentro del sprite (WSS).

SDKs: Node (`@fly/sprites`), Go, Python, Elixir. Documentación: https://sprites.dev/api

## Fly.io

Para despliegue en Fly.io (Postgres/Redis gestionados, apps HTTP), seguir `docs/despliegue-fly.md`. No sustituye el uso de Sprites; son opciones distintas: Fly para apps web en su plataforma, Sprites para orquestar sandboxes y ejecución de comandos/servicios en despliegues.
