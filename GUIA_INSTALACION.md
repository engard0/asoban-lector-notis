# Guia de Instalacion - Lector de Notificaciones Judiciales

## Indice

1. [Requisitos previos](#1-requisitos-previos)
2. [Crear un servidor en la nube](#2-crear-un-servidor-en-la-nube)
3. [Conectarse al servidor](#3-conectarse-al-servidor)
4. [Instalar el software necesario](#4-instalar-el-software-necesario)
5. [Subir el codigo al servidor](#5-subir-el-codigo-al-servidor)
6. [Configurar las variables de entorno](#6-configurar-las-variables-de-entorno)
7. [Configurar Google Cloud (Sheets y Drive)](#7-configurar-google-cloud-sheets-y-drive)
8. [Arrancar la aplicacion](#8-arrancar-la-aplicacion)
9. [Configurar un dominio y HTTPS](#9-configurar-un-dominio-y-https)
10. [Primera configuracion de la aplicacion](#10-primera-configuracion-de-la-aplicacion)
11. [Copias de seguridad](#11-copias-de-seguridad)
12. [Mantenimiento y resolucion de problemas](#12-mantenimiento-y-resolucion-de-problemas)

---

## 1. Requisitos previos

Antes de comenzar, necesitas lo siguiente:

- **Una cuenta en un proveedor de nube.** Recomendamos usar una de estas opciones:
  - [DigitalOcean](https://www.digitalocean.com) (mas sencillo, recomendado para principiantes)
  - [AWS (Amazon Web Services)](https://aws.amazon.com)
  - [Google Cloud Platform](https://cloud.google.com)
  - [Microsoft Azure](https://azure.microsoft.com)

- **Un dominio** (opcional pero recomendado). Ejemplo: `notificaciones.tubufete.com`

- **Una cuenta de Google** con acceso a Google Sheets y Google Drive donde estan los expedientes del bufete.

- **Las credenciales del correo IMAP** de los buzones de notificaciones (servidor, puerto, usuario y contrasena).

- **Un ordenador** con Windows, Mac o Linux para conectarse al servidor.

---

## 2. Crear un servidor en la nube

### Opcion A: DigitalOcean (Recomendado para principiantes)

1. Ve a [digitalocean.com](https://www.digitalocean.com) y crea una cuenta.

2. Haz clic en **"Create"** > **"Droplets"**.

3. Configura el servidor con estas opciones:
   - **Imagen:** Ubuntu 22.04 LTS
   - **Plan:** Basic > Regular > **$12/mes** (2 GB RAM, 1 CPU, 50 GB disco)
     - Para un bufete con mas de 50 correos diarios, elige el plan de **$24/mes** (4 GB RAM)
   - **Region:** Frankfurt o Amsterdam (los mas cercanos a Espana)
   - **Autenticacion:** Elige **"SSH Key"** (mas seguro) o **"Password"** (mas facil)
     - Si eliges password: anota la contrasena que establezcas
   - Haz clic en **"Create Droplet"**

4. Anota la **direccion IP** que aparece junto a tu droplet (ejemplo: `164.90.123.45`).

### Opcion B: AWS (Amazon)

1. Ve a [aws.amazon.com](https://aws.amazon.com) y crea una cuenta.

2. Ve a **EC2** > **"Launch Instance"**.

3. Configura:
   - **Nombre:** `court-notification-reader`
   - **AMI:** Ubuntu Server 22.04 LTS
   - **Tipo de instancia:** `t3.small` (2 GB RAM) o `t3.medium` (4 GB RAM)
   - **Key pair:** Crea un nuevo par de claves y descarga el archivo `.pem`
   - **Security Group:** Permite los puertos 22 (SSH), 80 (HTTP) y 443 (HTTPS)

4. Haz clic en **"Launch Instance"** y anota la IP publica.

---

## 3. Conectarse al servidor

### Desde Windows

1. Descarga e instala [PuTTY](https://www.putty.org/) (es gratuito).

2. Abre PuTTY:
   - En **"Host Name"** escribe la IP del servidor (ejemplo: `164.90.123.45`)
   - En **"Port"** deja `22`
   - Haz clic en **"Open"**

3. Cuando pregunte por el usuario, escribe `root` y pulsa Enter.

4. Escribe la contrasena y pulsa Enter (no se ven los caracteres al escribir, es normal).

### Desde Mac o Linux

1. Abre la aplicacion **Terminal**.

2. Escribe este comando (cambia la IP por la de tu servidor):

```bash
ssh root@164.90.123.45
```

3. Escribe `yes` si pregunta por la autenticidad, y luego la contrasena.

---

## 4. Instalar el software necesario

Una vez conectado al servidor, ejecuta estos comandos **uno por uno** (copia y pega cada linea):

### 4.1 Actualizar el sistema

```bash
apt update && apt upgrade -y
```

Este comando actualiza todos los programas del servidor. Tarda unos minutos.

### 4.2 Instalar Docker

Docker es el programa que ejecutara nuestra aplicacion. Ejecuta estos comandos:

```bash
curl -fsSL https://get.docker.com -o get-docker.sh
sh get-docker.sh
```

Espera a que termine. Luego verifica que funciona:

```bash
docker --version
```

Deberia mostrar algo como: `Docker version 24.x.x`

### 4.3 Instalar Docker Compose

```bash
apt install docker-compose-plugin -y
```

Verifica:

```bash
docker compose version
```

Deberia mostrar algo como: `Docker Compose version v2.x.x`

### 4.4 Instalar Git

```bash
apt install git -y
```

---

## 5. Subir el codigo al servidor

Hay dos formas de hacerlo:

### Opcion A: Usando Git (Recomendado)

Si has subido el codigo a un repositorio Git (GitHub, GitLab, etc.):

```bash
cd /opt
git clone https://github.com/tu-usuario/court-notification-reader.git
cd court-notification-reader
```

### Opcion B: Subir archivos manualmente

Si no usas Git, puedes subir los archivos usando SFTP.

**Desde Windows:**
1. Descarga [WinSCP](https://winscp.net/) (gratuito).
2. Conéctate con la IP, usuario `root` y contrasena.
3. Navega a `/opt/` en el servidor.
4. Arrastra la carpeta `court-notification-reader` desde tu ordenador.

**Desde Mac/Linux:**

```bash
scp -r court-notification-reader root@164.90.123.45:/opt/
```

Luego, en el servidor:

```bash
cd /opt/court-notification-reader
```

---

## 6. Configurar las variables de entorno

### 6.1 Crear el archivo de configuracion

```bash
cp .env.example .env
```

### 6.2 Generar claves secretas

Ejecuta estos comandos para generar claves seguras:

```bash
echo "JWT_SECRET=$(openssl rand -hex 32)" >> /tmp/keys.txt
echo "ENCRYPTION_KEY=$(openssl rand -hex 32)" >> /tmp/keys.txt
echo "DB_PASSWORD=$(openssl rand -hex 16)" >> /tmp/keys.txt
cat /tmp/keys.txt
```

Anota las claves que aparecen en pantalla.

### 6.3 Editar el archivo .env

```bash
nano .env
```

Esto abre un editor de texto. Modifica el archivo con tus datos:

```
# Contrasena de la base de datos (pega la que generaste arriba)
DB_PASSWORD=pega_aqui_la_clave_DB_PASSWORD

# Clave JWT (pega la que generaste arriba)
JWT_SECRET=pega_aqui_la_clave_JWT_SECRET

# Clave de encriptacion (pega la que generaste arriba)
ENCRYPTION_KEY=pega_aqui_la_clave_ENCRYPTION_KEY

# Google OAuth (lo configuras en el paso 7)
GOOGLE_CLIENT_ID=
GOOGLE_CLIENT_SECRET=

# Tu dominio (o la IP del servidor si no tienes dominio)
FRONTEND_URL=http://164.90.123.45
```

Para guardar y salir del editor:
1. Pulsa `Ctrl + X`
2. Pulsa `Y` (para confirmar)
3. Pulsa `Enter`

Luego elimina el archivo temporal de claves:

```bash
rm /tmp/keys.txt
```

---

## 7. Configurar Google Cloud (Sheets y Drive)

Esta seccion explica como crear las credenciales de Google para que la aplicacion pueda leer los Google Sheets con los expedientes y subir archivos a Google Drive.

### 7.1 Crear un proyecto en Google Cloud

1. Ve a [console.cloud.google.com](https://console.cloud.google.com/)
2. Inicia sesion con la cuenta de Google del bufete.
3. Haz clic en **"Select a project"** (arriba) > **"New Project"**.
4. Nombre: `Notificaciones Judiciales`
5. Haz clic en **"Create"**.

### 7.2 Activar las APIs necesarias

1. En el menu lateral, ve a **"APIs & Services"** > **"Library"**.
2. Busca y activa estas dos APIs (haz clic en cada una y pulsa **"Enable"**):
   - **Google Sheets API**
   - **Google Drive API**

### 7.3 Crear una cuenta de servicio

1. Ve a **"APIs & Services"** > **"Credentials"**.
2. Haz clic en **"+ CREATE CREDENTIALS"** > **"Service account"**.
3. Nombre: `notificaciones-reader`
4. Haz clic en **"Create and Continue"** > **"Done"**.
5. En la lista de cuentas de servicio, haz clic en la que acabas de crear.
6. Ve a la pestana **"Keys"**.
7. Haz clic en **"Add Key"** > **"Create new key"** > **"JSON"** > **"Create"**.
8. Se descargara un archivo JSON. **Guarda este archivo de forma segura.**

### 7.4 Compartir acceso con la cuenta de servicio

El archivo JSON contiene un campo `"client_email"` con una direccion tipo:
`notificaciones-reader@tu-proyecto.iam.gserviceaccount.com`

**Debes compartir con esta direccion:**

1. **Google Sheets:** Abre el Google Sheet de expedientes y comparte la hoja con el email de la cuenta de servicio (permisos de "Lector").

2. **Google Drive:** Comparte la carpeta raiz de los expedientes con el email de la cuenta de servicio (permisos de "Editor").

### 7.5 Subir las credenciales al servidor

Sube el archivo JSON de credenciales al servidor:

```bash
mkdir -p /opt/court-notification-reader/credentials
```

Luego sube el archivo JSON a esa carpeta (usando WinSCP o scp). Renombralo para mayor claridad:

```bash
mv /opt/court-notification-reader/credentials/*.json /opt/court-notification-reader/credentials/google-credentials.json
```

---

## 8. Arrancar la aplicacion

### 8.1 Construir e iniciar los contenedores

Desde la carpeta del proyecto:

```bash
cd /opt/court-notification-reader
docker compose up -d --build
```

Este comando:
- Descarga las imagenes base (PostgreSQL, Redis, Node.js, Nginx)
- Construye la aplicacion
- Inicia todos los servicios

**La primera vez tarda entre 5 y 15 minutos.** Espera hasta que termine.

### 8.2 Verificar que todo esta funcionando

```bash
docker compose ps
```

Deberias ver algo como:

```
NAME              STATUS      PORTS
court-backend     Up          0.0.0.0:3001->3001/tcp
court-db          Up          0.0.0.0:5432->5432/tcp
court-frontend    Up          0.0.0.0:80->80/tcp
court-redis       Up          0.0.0.0:6379->6379/tcp
court-worker      Up
```

Todos deben mostrar `Up`. Si alguno muestra `Restarting` o `Exit`, consulta la seccion de problemas.

### 8.3 Ejecutar las migraciones de base de datos

Esto crea las tablas necesarias en la base de datos:

```bash
docker compose exec backend node dist/db/migrate.js
```

### 8.4 Crear los datos iniciales

Esto crea los departamentos de ejemplo y los usuarios iniciales:

```bash
docker compose exec backend node dist/db/seed.js
```

Anota las credenciales que aparecen:
- **Admin:** `admin@bufete.com` / `admin123`
- **Abogado:** `abogado@bufete.com` / `lawyer123`

> **IMPORTANTE:** Cambia estas contrasenas desde la aplicacion lo antes posible.

### 8.5 Verificar el acceso

Abre un navegador web y escribe la IP de tu servidor:

```
http://164.90.123.45
```

Deberia aparecer la pagina de login. Inicia sesion con `admin@bufete.com` / `admin123`.

---

## 9. Configurar un dominio y HTTPS

### 9.1 Apuntar el dominio al servidor

1. Entra en el panel de tu proveedor de dominio (GoDaddy, Namecheap, etc.).
2. Ve a la configuracion DNS.
3. Crea un registro **tipo A**:
   - **Nombre:** `notificaciones` (o el subdominio que quieras)
   - **Valor:** `164.90.123.45` (la IP de tu servidor)
   - **TTL:** 300

4. Espera unos minutos a que se propague el DNS.

### 9.2 Instalar certificado HTTPS (SSL)

Para que la conexion sea segura (candado verde en el navegador):

```bash
apt install certbot python3-certbot-nginx -y
```

Antes de continuar, necesitas modificar la configuracion de nginx para que funcione desde el servidor. Primero, para el contenedor del frontend:

```bash
docker compose stop frontend
```

Instala nginx directamente en el servidor:

```bash
apt install nginx -y
```

Crea la configuracion de nginx:

```bash
cat > /etc/nginx/sites-available/court-notifications << 'EOF'
server {
    listen 80;
    server_name notificaciones.tubufete.com;

    location / {
        proxy_pass http://localhost:3000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }

    location /api/ {
        proxy_pass http://localhost:3001/api/;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        client_max_body_size 25M;
    }
}
EOF
```

Activa la configuracion:

```bash
ln -sf /etc/nginx/sites-available/court-notifications /etc/nginx/sites-enabled/
rm -f /etc/nginx/sites-enabled/default
nginx -t && systemctl restart nginx
```

Ahora obtiene el certificado SSL (cambia `notificaciones.tubufete.com` por tu dominio real):

```bash
certbot --nginx -d notificaciones.tubufete.com
```

Sigue las instrucciones:
- Introduce tu correo electronico
- Acepta los terminos
- Elige redirigir HTTP a HTTPS (opcion 2)

Certbot renovara automaticamente el certificado cada 90 dias.

### 9.3 Actualizar la configuracion

Edita el archivo `.env` y cambia `FRONTEND_URL`:

```bash
nano /opt/court-notification-reader/.env
```

Cambia:
```
FRONTEND_URL=https://notificaciones.tubufete.com
```

Reinicia los servicios:

```bash
cd /opt/court-notification-reader
docker compose down
docker compose up -d
```

---

## 10. Primera configuracion de la aplicacion

### 10.1 Iniciar sesion como administrador

1. Abre `https://notificaciones.tubufete.com` en el navegador.
2. Inicia sesion con `admin@bufete.com` / `admin123`.

### 10.2 Configurar el correo IMAP de cada departamento

Para cada departamento, necesitas configurar el buzon de correo donde llegan las notificaciones.

Haz una peticion a la API (puedes usar un navegador o una herramienta como Postman):

**Endpoint:** `POST /api/admin/imap-config`

Ejemplo de configuracion:

```json
{
  "department_id": "id-del-departamento",
  "host": "imap.gmail.com",
  "port": 993,
  "secure": true,
  "username": "notificaciones.civil@tubufete.com",
  "password": "tu-contrasena-del-correo",
  "poll_interval": 300000,
  "search_criteria": "UNSEEN"
}
```

> **Nota sobre Gmail:** Si usas Gmail, necesitas crear una "contrasena de aplicacion" en la configuracion de seguridad de Google. No uses la contrasena normal del correo.

### 10.3 Configurar Google Sheets

Necesitas el ID del Google Sheet. Lo encuentras en la URL de la hoja de calculo:
`https://docs.google.com/spreadsheets/d/ESTE_ES_EL_ID/edit`

**Endpoint:** `POST /api/admin/sheet-config`

```json
{
  "department_id": "id-del-departamento",
  "spreadsheet_id": "ESTE_ES_EL_ID",
  "sheet_name": "Hoja 1",
  "range_address": "A:H",
  "credentials_json": "contenido-del-archivo-google-credentials.json"
}
```

> **Formato del Google Sheet:** La primera fila debe ser la cabecera con estas columnas (en este orden):
> | A | B | C | D | E | F | G | H |
> |---|---|---|---|---|---|---|---|
> | N. Expediente | Nombre Caso | Tipo de Organo | Partido Judicial | Tipo Procedimiento | Nombre Cliente | Enlace Carpeta Drive | Estado |

### 10.4 Configurar Google Drive

**Endpoint:** `POST /api/admin/drive-config`

```json
{
  "department_id": "id-del-departamento",
  "root_folder_id": "ID_DE_LA_CARPETA_RAIZ",
  "credentials_json": "contenido-del-archivo-google-credentials.json"
}
```

El ID de la carpeta raiz lo encuentras en la URL de Google Drive:
`https://drive.google.com/drive/folders/ESTE_ES_EL_ID`

### 10.5 Crear usuarios adicionales

**Endpoint:** `POST /api/admin/users`

```json
{
  "email": "abogado.perez@tubufete.com",
  "name": "Juan Perez",
  "password": "contrasena-temporal",
  "role": "lawyer",
  "department_ids": ["id-departamento-civil", "id-departamento-penal"]
}
```

Roles disponibles:
- `admin`: Puede configurar todo el sistema
- `lawyer`: Puede revisar notificaciones y crear tareas
- `viewer`: Solo puede ver las notificaciones (sin modificar)

### 10.6 Sincronizar expedientes

Para cargar los expedientes desde Google Sheets por primera vez:

**Endpoint:** `POST /api/admin/sync-cases/{departmentId}`

Esto leera el Google Sheet y creara los registros de expedientes en la base de datos. Se ejecuta automaticamente cada hora, pero puedes lanzarlo manualmente la primera vez.

---

## 11. Copias de seguridad

### 11.1 Configurar copias de seguridad automaticas

Crea un script de backup:

```bash
cat > /opt/court-notification-reader/backup.sh << 'SCRIPT'
#!/bin/bash
BACKUP_DIR="/opt/backups"
DATE=$(date +%Y%m%d_%H%M%S)
mkdir -p $BACKUP_DIR

# Backup de la base de datos
docker compose -f /opt/court-notification-reader/docker-compose.yml exec -T postgres pg_dump -U courtreader court_notifications > $BACKUP_DIR/db_$DATE.sql

# Comprimir
gzip $BACKUP_DIR/db_$DATE.sql

# Eliminar backups de mas de 30 dias
find $BACKUP_DIR -name "*.gz" -mtime +30 -delete

echo "Backup completado: $BACKUP_DIR/db_$DATE.sql.gz"
SCRIPT

chmod +x /opt/court-notification-reader/backup.sh
```

Programa el backup diario a las 2:00 AM:

```bash
(crontab -l 2>/dev/null; echo "0 2 * * * /opt/court-notification-reader/backup.sh") | crontab -
```

### 11.2 Restaurar un backup

```bash
gunzip /opt/backups/db_20240115_020000.sql.gz
docker compose exec -T postgres psql -U courtreader court_notifications < /opt/backups/db_20240115_020000.sql
```

---

## 12. Mantenimiento y resolucion de problemas

### Comandos utiles

| Que quieres hacer | Comando |
|-------------------|---------|
| Ver estado de los servicios | `docker compose ps` |
| Ver logs del backend | `docker compose logs backend --tail=100` |
| Ver logs del worker | `docker compose logs worker --tail=100` |
| Ver todos los logs | `docker compose logs --tail=100` |
| Reiniciar todo | `docker compose restart` |
| Parar todo | `docker compose down` |
| Arrancar todo | `docker compose up -d` |
| Reconstruir despues de cambios | `docker compose up -d --build` |
| Ver uso de disco | `df -h` |
| Ver uso de memoria | `free -h` |

### Problemas comunes

#### "No puedo acceder a la web"

1. Verifica que los contenedores estan corriendo:
   ```bash
   docker compose ps
   ```
2. Verifica que el firewall permite el trafico:
   ```bash
   ufw allow 80
   ufw allow 443
   ```
3. Revisa los logs:
   ```bash
   docker compose logs frontend --tail=50
   ```

#### "Las notificaciones no se reciben"

1. Verifica que el worker esta corriendo:
   ```bash
   docker compose logs worker --tail=50
   ```
2. Verifica la configuracion IMAP:
   - Comprueba que el host, puerto, usuario y contrasena son correctos
   - Si usas Gmail, asegurate de usar una "contrasena de aplicacion"
3. Verifica que la cuenta de correo permite acceso IMAP

#### "No se vinculan los expedientes"

1. Verifica que el Google Sheet tiene el formato correcto (ver seccion 10.3)
2. Verifica que se han sincronizado los expedientes:
   ```bash
   docker compose exec backend node -e "require('./dist/db/pool').query('SELECT COUNT(*) FROM case_files').then(r => console.log('Expedientes:', r.rows[0].count)).finally(() => process.exit())"
   ```
3. Lanza una sincronizacion manual desde la API

#### "No se suben los PDFs a Drive"

1. Verifica los permisos de la cuenta de servicio en la carpeta de Drive
2. Revisa los logs del worker:
   ```bash
   docker compose logs worker --tail=50 | grep "upload"
   ```

#### "El servidor va lento"

1. Verifica el uso de recursos:
   ```bash
   docker stats
   ```
2. Si la memoria esta al limite, considera aumentar el tamano del servidor
3. Limpia imagenes Docker antiguas:
   ```bash
   docker system prune -af
   ```

### Actualizar la aplicacion

Cuando haya una nueva version:

```bash
cd /opt/court-notification-reader
git pull
docker compose down
docker compose up -d --build
docker compose exec backend node dist/db/migrate.js
```

---

## Resumen de puertos utilizados

| Puerto | Servicio | Descripcion |
|--------|----------|-------------|
| 80 | Nginx/Frontend | Interfaz web (HTTP) |
| 443 | Nginx/Frontend | Interfaz web (HTTPS) |
| 3001 | Backend API | API REST (interno) |
| 5432 | PostgreSQL | Base de datos (interno) |
| 6379 | Redis | Cache y colas (interno) |

> **Nota de seguridad:** Los puertos 5432 y 6379 solo deben ser accesibles desde el servidor local, no desde internet. Si usas DigitalOcean o AWS, configura el firewall para bloquear el acceso externo a estos puertos.

---

## Contacto y soporte

Si necesitas ayuda con la instalacion o tienes problemas, contacta al equipo de desarrollo con la siguiente informacion:

1. Que paso (descripcion del problema)
2. La salida del comando: `docker compose logs --tail=200`
3. La salida del comando: `docker compose ps`
4. El sistema operativo y version del servidor

---

*Documento generado para el Lector de Notificaciones Judiciales v1.0*
