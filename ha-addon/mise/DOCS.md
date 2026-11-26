# Mise add-on

Antes de iniciar:

1. Añadir este repositorio en Home Assistant: `https://github.com/afr981/mise`.
2. Instalar el add-on `Postgres 17` del repositorio comunitario de `alexbelgium`.
3. Configurar Postgres con base `mise`, usuario `mise` y password guardada en `secrets.yaml`.
4. Copiar el hostname interno del add-on de Postgres, por ejemplo `<repo-id>-postgres-latest`.
5. Configurar Mise con ese hostname en `postgres_host`.
6. Opcionalmente usar `!secret anthropic_api_key` para OCR multimodal; sin clave se usa Tesseract local.
7. Añadir el vhost de `ha-addon/nginx/mise.afr-home.duckdns.org.conf` y recargar Nginx.
8. Abrir `https://mise.afr-home.duckdns.org/` y crear el usuario dueño.

Las fotos de tickets se guardan en `/data/storage/receipts` y entran en los backups del add-on.
La base de datos se gestiona y respalda en el add-on de Postgres.

Privacidad: telemetría de Next.js desactivada (`NEXT_TELEMETRY_DISABLED=1`), `DO_NOT_TRACK=1` y notificador de actualizaciones de npm desactivado. El add-on no solicita la API de Home Assistant. Anthropic y Open Food Facts quedan desactivados salvo que configures explícitamente `anthropic_api_key` o `feature_off_lookup`.

MariaDB no es sustituto directo: el código usa `pg_trgm`, `similarity()`, índices GIN, migraciones PostgreSQL y `@prisma/adapter-pg`. Cambiar a MariaDB exigiría reescribir la capa de datos y las migraciones.
