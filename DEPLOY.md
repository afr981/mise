# Deploy en Easypanel

La imagen se construye con el `Dockerfile` de la raíz. Al arrancar, el contenedor
aplica las migraciones pendientes (`prisma migrate deploy`) y levanta el server,
así que cada redeploy migra solo.

## Pasos

1. **Postgres**: en tu proyecto de Easypanel creá un servicio **Postgres**
   (por ejemplo con nombre `mise-db`, base `mise`). Anotá usuario y contraseña.

2. **App**: creá un servicio **App**:
   - **Source**: GitHub → este repo, rama `main`.
   - **Build**: Dockerfile (ruta `./Dockerfile`).

3. **Variables de entorno** del servicio App:

   | Variable | Valor |
   |---|---|
   | `DATABASE_URL` | `postgresql://USUARIO:PASSWORD@mise-db:5432/mise` (host = nombre interno del servicio Postgres) |
   | `ANTHROPIC_API_KEY` | tu clave (opcional; sin ella el OCR de tickets usa Tesseract local) |
   | `RECEIPT_PARSER_MODEL` | `claude-opus-5` (opcional) |
   | `FEATURE_OFF_LOOKUP` | `1` para enriquecer códigos de barras con Open Food Facts |

4. **Volumen persistente** (fotos de tickets): en Mounts agregá un
   *Volume Mount* con destino **`/app/storage`**.

5. **Red**: el contenedor escucha en el puerto **3000**. Configurá el dominio
   con HTTPS (la cookie de sesión es `secure` en producción).

6. **Deploy**. En los logs tenés que ver las migraciones aplicándose y luego
   `▲ Next.js … Ready`.

7. **Primer ingreso**: abrí la URL → te recibe "creá tu usuario" (email +
   contraseña). Esa pantalla existe solo mientras ningún usuario tenga
   contraseña; después desaparece para siempre.

## Notas

- La base arranca vacía (sin datos de ejemplo): cargás ingredientes/recetas
  desde la app, o importás precios con tickets/escáner.
- Usuarios extra (sin registro público): desde la consola del contenedor no hay
  `tsx`, así que crealos desde tu máquina apuntando `DATABASE_URL` a la base de
  producción: `npm run user:create -- correo "contraseña" "Nombre"`.
- Backups: con dumpear el Postgres alcanza; las fotos de tickets viven en el
  volumen de `/app/storage`.
