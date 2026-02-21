# Despliegue con Sprites API

En este proyecto **se usa la API de Sprites para despliegues**: [https://sprites.dev/api](https://sprites.dev/api).

Sprites permite provisionar sandboxes Linux aislados con sistema de archivos persistente, ejecutar comandos (Exec), gestionar servicios en segundo plano (Services), crear checkpoints y exponer puertos (Proxy). Es útil para orquestar despliegues, CI/CD o entornos de ejecución reproducibles.

## Autenticación

```bash
export SPRITES_TOKEN=acme/1ef8/...
```

Todas las peticiones requieren: `Authorization: Bearer $SPRITES_TOKEN`.

## Recursos principales

| Recurso | Uso en despliegue |
|---------|--------------------|
| **Sprites** | Crear/destruir sandbox (`POST/GET/DELETE /v1/sprites`). |
| **Exec** | Ejecutar comandos en el sprite (clonar repo, `npm install`, `npm run build`, arrancar backend/frontend). WebSocket o POST con `cmd` y `stdin`. |
| **Services** | Gestionar procesos en segundo plano (API, worker, nginx). |
| **Checkpoints** | Snapshot del estado del sprite; restaurar para rollback o clones. |
| **Proxy** | Tunelar TCP a puertos internos del sprite (p. ej. 3001, 80). |

## Ejemplo mínimo (API)

```bash
# Crear sprite
curl -X POST "https://api.sprites.dev/v1/sprites" \
  -H "Authorization: Bearer $SPRITES_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"name":"court-notification-reader"}'

# Ejecutar comando (ej. instalar y construir)
echo 'npm install && npm run build' | curl -X POST "https://api.sprites.dev/v1/sprites/court-notification-reader/exec?cmd=sh&stdin=true" \
  -H "Authorization: Bearer $SPRITES_TOKEN" \
  --data-binary @-

# Eliminar
curl -X DELETE "https://api.sprites.dev/v1/sprites/court-notification-reader" \
  -H "Authorization: Bearer $SPRITES_TOKEN"
```

## SDKs

- Node: `npm install @fly/sprites`
- Go: `github.com/superfly/sprites-go`
- Python: `pip install sprites-py`
- Elixir: `{:sprites, github: "superfly/sprites-ex"}`

Documentación completa: [https://sprites.dev/api](https://sprites.dev/api).
