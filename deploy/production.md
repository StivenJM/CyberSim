# CyberSim en producción (Ubuntu)

Despliegue manual desde Git. Docker construye las imágenes en el servidor;
no se publica en GHCR, no se usa un agente pull ni hay un temporizador.

## Primera instalación

1. Instalar Git, Docker Engine con Compose v2 compatible con `!override`
   (2.24.4 o superior), y OpenSSL. Reservar el puerto TCP 443 y una IP o
   nombre de host estable. n8n queda accesible solo por loopback (5678).
2. Clonar el repositorio en la rama que contiene el código validado. Actualmente
   el trabajo está en `develop`; no usar una rama antigua de `main`.

   ```bash
   git clone -b develop https://github.com/StivenJM/CyberSim.git
   cd CyberSim
   ```

3. Crear el entorno real **una sola vez**, sustituyendo el ejemplo por la IP
   o el nombre real del servidor:

   ```bash
   bash deploy/bootstrap-production.sh https://192.168.1.50
   nano deploy/env/production
   ```

   El generador usa `deploy/env/production.example`, genera secretos únicos
   y no sobrescribe un archivo existente. El archivo real queda ignorado por
   Git, fuera del contexto de Docker y con permisos restringidos.
   No copiar `.env` de desarrollo ni `deploy/env/staging`.

   - `SITE_ADDRESS`, `SITE_HOST`, `FRONTEND_URL`: origen/host real (generados).
   - `POSTGRES_*`, `JWT_SECRET`, `INTERNAL_SIGNING_KEY`, tokens internos y
     claves n8n: generados; mantenerlos iguales en futuras actualizaciones.
   - `OPENAI_API_KEY`: si se utiliza IA, añadir la clave real.
   - `OPENAI_*_MODEL`: valores configurados en la plantilla; ajustar si el
     proveedor no ofrece esos modelos a la cuenta.
   - `SMTP_*`, `FROM_EMAIL`: configurar el correo real si se usa registro por
     correo. `VERIFY_RECIPIENT` solo se utiliza para verificación externa.
   - `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_DRIVE_FOLDER_ID`:
     completar si se usa Drive.
   - `N8N_ADMIN_API_KEY`: inicialmente vacío; crear el owner y la clave real en
     n8n desde el host o un túnel SSH autorizado y añadirla después al archivo.
   - `SEED_DEMO_DATA=false`: el overlay de producción también lo impone.

4. Ejecutar el comando de despliegue que figura abajo. El certificado Caddy
   es de una CA interna: instalar su raíz en los clientes autorizados o usar
   un certificado institucional confiable antes de exponer credenciales reales.

## Desplegar/actualizar

Desde la raíz del repositorio, con el entorno real ya creado y conservado:

```bash
git pull --ff-only && \
RELEASE_VERSION=$(git rev-parse --short HEAD) BUILD_COMMIT=$(git rev-parse HEAD) \
  docker compose -f compose.yaml -f compose.deploy.yaml -f compose.production.yaml \
  --env-file deploy/env/production -p cybersim-prod up --build -d
```

Se reconstruyen los artefactos locales, incluido el catálogo de escenarios y
el de conocimiento. `migrate` aplica las migraciones y sincroniza las revisiones
antes de arrancar el backend. No se elimina ningún volumen ni se ejecuta el seed
de demostración. Una actualización puede interrumpir temporalmente el servicio.

## Comprobación manual en el servidor

```bash
docker compose -f compose.yaml -f compose.deploy.yaml -f compose.production.yaml \
  --env-file deploy/env/production -p cybersim-prod ps -a
docker compose -f compose.yaml -f compose.deploy.yaml -f compose.production.yaml \
  --env-file deploy/env/production -p cybersim-prod logs --tail 100 migrate backend frontend preparation
docker compose -f compose.yaml -f compose.deploy.yaml -f compose.production.yaml \
  --env-file deploy/env/production -p cybersim-prod exec backend \
  node -e "fetch('http://localhost:3000/health/ready').then(async r=>{console.log(r.status,await r.text());process.exitCode=r.ok?0:1})"
```

Esperar `migrate` terminado con código 0, backend saludable y readiness HTTP
200. Abrir el origen público y comprobar las funcionalidades necesarias. Las
integraciones sin credenciales se muestran como pendientes; no se crean cuentas
de demostración. Si falla la sincronización de un escenario, corregir su revisión
en Git, nunca editar las revisiones históricas ni ejecutar `down -v`.

El arranque de las imágenes en Ubuntu queda a cargo del propietario. No se han
implementado respaldos ni recuperación automatizada según su decisión; Git no
recupera los datos de PostgreSQL ni los volúmenes si se pierden. El uso de datos
reales sigue condicionado a la autorización de acceso RP-01 y a la aprobación
institucional de privacidad y retención.
