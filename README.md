# Práctica Bajo — Biblioteca y Estudio Personal

Aplicación web local (y lista para auto-hospedar con Docker/NAS) pensada para organizar y estudiar todo tu material de bajo eléctrico: **ejercicios prácticos, PDFs de teoría, tablaturas, backing tracks y clases en video**.

La interfaz está **100% en español** y usa **modo oscuro por defecto** para cuidar la vista durante sesiones largas de práctica.

---

## Características principales

- **Video 100% opcional y vista de estudio adaptativa:**
  - Si un material **no tiene video** (por ejemplo un PDF de teoría o un ejercicio con diagrama), el visor ocupa el espacio principal en grande junto al panel de BPM, metrónomo y apuntes.
  - Si **tiene video** (archivo local o link de YouTube), la vista se divide automáticamente con el reproductor a la izquierda y los materiales/herramientas a la derecha.
- **Streaming local instantáneo (`206 Partial Content`):** los videos y audios locales se sirven con soporte completo de *HTTP Range Requests* desde `/api/files/[slug]/[filename]`.
- **Reproductor de estudio para video:**
  - Velocidades `0.5x`, `0.65x`, `0.75x`, `0.85x`, `1x`, `1.25x` y saltos `±5s`.
  - **Loop A–B** para repetir un compás o pasaje difícil en bucle.
  - **Timestamps clickeables** con descripción y atajos de teclado:
    - `Espacio`: Play / Pausa
    - `←` / `→`: Retroceder / Adelantar 5 segundos
    - `A` / `B`: Marcar inicio y fin del Loop
    - `L`: Activar / desactivar Loop
- **Herramientas de práctica integradas (`Metrónomo` | `Batería` | `Afinador`):**
  - Accesibles desde cualquier pantalla con el botón **Herramientas** en la barra superior y desde el panel lateral de la Vista de Estudio, compartiendo el **BPM** (con botón rápido `"Usar X BPM"` del ejercicio actual).
  - **Registro rápido de BPM actual / objetivo** con barra de progreso.
  - **Metrónomo liviano en Web Audio API** (`4/4`, `3/4`, `6/8`) con acento en el tiempo 1 y Tap Tempo.
  - **Batería / Drum Machine (100% Web Audio API):** sintetiza Bombo, Redoblante, Hi-Hat cerrado y abierto con scheduler *lookahead*. Incluye 7 ritmos (`Rock básico`, `Funk / Groove`, `Pop`, `Blues / Shuffle`, `Jazz / Swing`, `Reggae (One Drop)` y `Vals (3/4)`) y secuenciador editable de 16 pasos (12 en Vals).
  - **Afinador para bajo eléctrico:** detección de pitch **YIN** con buffer de `8192` muestras (preciso desde `B0 ~30.87 Hz` y `E1 ~41.2 Hz`), medidor en cents (`±4 cents` en verde), presets (`4 cuerdas`, `5 cuerdas`, `Drop D`, `Cromático`) y tonos de referencia sintetizados por cuerda.
- **Login y soporte multiusuario:**
  - Registro, inicio y cierre de sesión con contraseñas hasheadas (`crypto.scrypt` con salt) y cookie de sesión `HttpOnly`.
  - Aislamiento completo por usuario: cada usuario ve y accede únicamente a sus propios ítems, apuntes, progreso de BPM y archivos (incluyendo streaming de video/PDF).
- **Apuntes en Markdown con autoguardado:** incluye inserción de timestamps clickeables `[MM:SS]` cuando el ítem tiene video.
- **Almacenamiento simple y portable:** todo vive en la carpeta `./data/` (`db.sqlite` + `/data/items/<slug>/`), sin servicios externos.

---

## Cómo correrla en local

### Requisitos
- **Node.js 22.13+ o 24+ LTS** (incluye `node:sqlite` nativo, sin compilación extra).

### Pasos

```bash
# 1. Instalar dependencias
npm install

# 2. Iniciar en modo desarrollo
npm run dev
```

Luego abrí **[http://localhost:3000](http://localhost:3000)** en tu navegador.

> **Nota para Windows PowerShell:** si PowerShell bloquea `npm.ps1` por política de ejecución, usá `npm.cmd install` y `npm.cmd run dev`.

### Primer acceso y usuarios (Login multiusuario)
- Al abrir la app por primera vez sin usuarios creados, te redirige automáticamente a **`/registro`**.
- **Migración automática:** el **primer usuario que se registre** obtiene rol `admin` y hereda automáticamente cualquier material que ya existiera en la base de datos previa (no se pierde ningún dato).
- Cualquier persona adicional puede crear su propia cuenta en `/registro` y tendrá su biblioteca completamente separada.
- Para usar el **afinador con micrófono** fuera de `localhost`, es necesario acceder mediante **HTTPS** (por ejemplo `https://bajo.tiagonatale.com`).

### Datos iniciales de ejemplo
Al iniciar por primera vez con la carpeta `data/` vacía, la app crea automáticamente 3 ítems de ejemplo para probar todas las vistas de inmediato:
1. **Teoría (sin video):** *Modos de la Escala Mayor y Tríadas en el Diapasón* (con PDF real embebido).
2. **Ejercicio (con BPM, sin video):** *Independencia 1-2-3-4 y Permutaciones* (`80 / 120 BPM`, diagrama SVG y loop de batería WAV).
3. **Clase (con video):** *Groove de Funk en Mi Menor* (video MP4 local con Range 206, timestamps clickeables, PDF y archivo `.gp5`).

---

## Cómo correrla en Docker / TrueNAS SCALE

### Opción A: Docker Compose directo (por SSH en TrueNAS o cualquier servidor Linux)

1. Copiá la carpeta del proyecto a un dataset en tu TrueNAS, por ejemplo `/mnt/<tu-pool>/apps/practica-bajo`.
2. (Opcional) Si querés conservar tus datos actuales de tu PC, copiá también la carpeta `./data` dentro de ese directorio.
3. En TrueNAS por SSH, entrá a la carpeta y levantala:

```bash
cd /mnt/<tu-pool>/apps/practica-bajo
docker compose up -d --build
```

La app quedará disponible en `http://<IP-DE-TRUENAS>:3080` (podés cambiar el puerto `3080` en `docker-compose.yml`).

### Opción B: Desde la UI de TrueNAS SCALE (*Apps → Discover Apps → Install via YAML*)
1. Primero compilá la imagen una vez por SSH dentro de la carpeta del proyecto:
   ```bash
   docker build -t practica-bajo:latest .
   ```
2. Luego en TrueNAS SCALE → **Apps → Custom App (Install via YAML)** pegá el contenido de `docker-compose.yml` (quitando la línea `build: .`) y apuntando el volumen a tu dataset, por ejemplo `/mnt/<tu-pool>/apps/practica-bajo/data:/data`.

### Healthcheck y monitoreo
- Endpoint de salud integrado: `GET /api/health` (devuelve `{"ok":true,"items":...}`).

### Respaldo y migración
Todos tus metadatos y archivos subidos se guardan en `./data` (montado como `/data` dentro del contenedor):
- `./data/db.sqlite`: base de datos SQLite (modo WAL con `busy_timeout`).
- `./data/items/<slug>/`: PDFs, imágenes, audios, tablaturas y videos locales.

Para hacer backup o mover tu biblioteca a otro equipo/NAS, alcanza con copiar esa carpeta `data/`.
