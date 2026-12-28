# MiBarcito 🍸

**MiBarcito** es una aplicación diseñada para gestionar de forma inteligente el inventario personal de bebidas y botellas en despensa, junto con un recetario dinámico de coctelería asistido por Inteligencia Artificial.

---

## 🎯 Objetivos Principales

1. **Gestión de Despensa e Inventario**: Llevar un registro claro y detallado de las bebidas disponibles en el hogar, controlando stock, volúmenes y niveles de reposición.
2. **Recetario Inteligente de Cócteles**: Sugerir tragos y recetas que pueden prepararse directamente con las bebidas e ingredientes que se tienen en inventario.
3. **Asistencia de IA Multimodal**:
   - Reconocimiento visual de etiquetas y botellas a partir de fotos para carga rápida de información.
   - Búsqueda web para enriquecer datos y precios estimados de mercado.
4. **Métricas y Valoración**: Conocer el costo total actualizado del bar hogareño y seguir la evolución de la inversión en el tiempo.

---

## 📋 Historias de Usuario Clave

- **Carga de Bebidas**:
  - Carga manual detallada (nombre, marca, tipo, graduación, volumen, costo).
  - Carga automática mediante fotografía de la botella/etiqueta analizada por IA.
  - Enriquecimiento con búsqueda web automática para obtener precios y datos complementarios.
- **Gestión de Stock y Favoritos**:
  - CRUD completo: edición, actualización de nivel de líquido y eliminación de ítems.
  - Marcado de bebidas y tragos favoritos.
  - Filtros y ordenamientos múltiples en el inventario (por tipo, volumen restante, precio, fecha de ingreso).
  - Notificaciones y alertas de stock bajo cuando una bebida desciende de su umbral mínimo.
- **Coctelería Dinámica**:
  - Recomendación de tragos posibles de preparar con las botellas en inventario ("¿Qué puedo armar hoy?").
  - Ideas de ingredientes faltantes para desbloquear nuevas recetas.
- **Métricas**:
  - Panel con el valor total actualizado del bar y estadísticas de consumo/reposición.

---

## ☁️ Sincronización en la Nube (Google Cloud + Firestore) y Modo Local

**MiBarcito** funciona bajo una arquitectura **Local-First + Cloud Sync** a costo **$0.00 USD/mes**:
- **Sin configuración cloud**: Opera 100% sobre `IndexedDB` local en el navegador sin requerir cuenta ni variables de entorno.
- **Con cuenta de Google**: Permite iniciar sesión (`⚙️ Configuración -> 💾 Respaldo & Nube`), fusionar automáticamente las botellas ya cargadas en el dispositivo (`IndexedDB -> Firestore`) sin perder datos, sincronizar entre celular y PC, descargar/importar copias de seguridad en `.json` y cerrar sesión en cualquier momento.

📚 **Documentación de Infraestructura y Verificación en GCP**:
- **[Guía APB de Verificación y Monitoreo en GCP / Firebase (`docs/guia-verificacion-gcp.md`)](docs/guia-verificacion-gcp.md)**: Incluye todos los enlaces directos a la consola de Firebase y GCP (`mibarcito-app`), el paso a paso para verificar/activar el proveedor de Google OAuth, cómo configurar `.env.local` y las variables `VITE_FIREBASE_*` en GitHub Actions, y cómo auditar tus datos y cuotas gratuitas.
- **[Guía de Infraestructura Terraform (`infra/README.md`)](infra/README.md)**: Aprovisionamiento declarativo de Firestore, Identity Platform, Security Rules y CI/CD con OIDC.

---

## 🛠️ Desarrollo Local y Dev Containers con Antigravity IDE (Windows)

El proyecto incluye una receta portable en [`.devcontainer/devcontainer.json`](.devcontainer/devcontainer.json) (Node 22 Bookworm, `gcloud`, Terraform `1.17.1`, GitHub CLI, Google Chrome headless para `/browser`, ESLint, Prettier, Tailwind CSS y Terraform) compatible tanto con **Antigravity IDE de escritorio** como con **VS Code**.

Las variables `GITHUB_PERSONAL_ACCESS_TOKEN` y `GEMINI_API_KEY` se reenvían opcionalmente desde Windows al contenedor mediante `containerEnv` (al agregarlas o rotarlas en Windows, recrear el contenedor con `-Rebuild`).

Los plugins globales de Antigravity se montan en el volumen nombrado `antigravity-plugins` (`/root/.gemini/config/plugins`) y [`.devcontainer/setup.sh`](.devcontainer/setup.sh) instala automáticamente [AgentToolkit](https://github.com/augustohassel/AgentToolkit) (`skills-personales`) la primera vez que el volumen está vacío, conservándolo entre reconstrucciones (si falló por estar offline, ejecutar `bash .devcontainer/setup.sh` dentro del contenedor al recuperar conexión).

### 1. Preparación única de `@devcontainers/cli` (PowerShell 7)

Desde la raíz del repositorio en PowerShell 7 (la carpeta `/local/` está excluida de Git en `.gitignore`):

```powershell
$ErrorActionPreference = 'Stop'
$dir = Join-Path $PWD 'local/devcontainers-0.92.0'
if (Test-Path $dir) { throw 'El destino ya existe.' }
New-Item -ItemType Directory -Path $dir -Force | Out-Null
$pkg = Join-Path $dir 'cli.tgz'
Invoke-WebRequest 'https://registry.npmjs.org/@devcontainers/cli/-/cli-0.92.0.tgz' -OutFile $pkg
$hash = [Convert]::ToBase64String([Security.Cryptography.SHA512]::HashData([IO.File]::ReadAllBytes($pkg)))
if ($hash -cne 'rk3jJsealrtyrS7gl3tRFamgWHY9NHGxBcrHbszrJtJuT0rpXPaM+/Ko9fc1uJAv+yhq/BODW/OZupCJd7+pCA==') { throw 'Paquete inesperado.' }
tar.exe -xf $pkg -C $dir
if ($LASTEXITCODE) { throw 'Fallo al extraer la CLI.' }
```

### 2. Abrir MiBarcito en Antigravity IDE

Con **Docker Desktop** activo en modo Linux y el puerto `127.0.0.1:5173` libre, hacé doble clic en [`abrir-devcontainer.cmd`](abrir-devcontainer.cmd) en la raíz del repositorio (invoca [`scripts/windows/Open-DevContainer.ps1`](scripts/windows/Open-DevContainer.ps1) con `-InstallExtensions -ApplyEditorSettings`).

También podés invocarlo desde PowerShell 7:

```powershell
.\abrir-devcontainer.cmd
```

### 3. Comandos dentro del contenedor

Una vez abierto Antigravity IDE conectado a `/workspaces/MiBarcito`, abrir una terminal integrada y ejecutar:

```bash
npm run dev       # Servidor local Vite en http://127.0.0.1:5173/
npm test          # Tests unitarios (Vitest)
npm run build     # Typecheck + build de producción
```

### 4. Recrear o reconstruir el contenedor

Cerrar la ventana remota antes de recrear o reconstruir (el script pedirá escribir `REBUILD` para confirmar):

```powershell
# Con caché de Docker (cambios en devcontainer.json, containerEnv o puertos)
.\scripts\windows\Open-DevContainer.ps1 -Project $PWD.Path -InstallExtensions -ApplyEditorSettings -Rebuild

# Sin caché de Docker (cambios en Dockerfile o Features)
.\scripts\windows\Open-DevContainer.ps1 -Project $PWD.Path -InstallExtensions -ApplyEditorSettings -RebuildWithoutCache
```

### 5. Navegador headless (`/browser`)

[`.devcontainer/Dockerfile`](.devcontainer/Dockerfile) instala `google-chrome-stable` y `postStartCommand` ejecuta [`.devcontainer/start-chrome.sh`](.devcontainer/start-chrome.sh) automáticamente al iniciar el contenedor, dejando Chrome headless en `127.0.0.1:9222` con `~/.config/google-chrome/DevToolsActivePort` sincronizado.

Verificación rápida dentro del contenedor:

```bash
curl -sf http://127.0.0.1:9222/json/version
```

Si no responde, revisar `/tmp/chrome-headless.log` o relanzar manualmente con `bash .devcontainer/start-chrome.sh`.

### 6. Diagnóstico rápido

- Si [`abrir-devcontainer.cmd`](abrir-devcontainer.cmd) falla, la ventana queda pausada mostrando el código de error (revisar también **Show Antigravity Dev Containers Log**).
- Si las extensiones ya aparecen instaladas en el contenedor pero no se activan, ejecutar **Developer: Reload Window**.
- Si faltan dependencias (`node_modules`), revisar la salida de `postCreateCommand` y ejecutar `npm install` dentro del contenedor.

---

## 🛠️ Convenciones y Flujo de Desarrollo

El proyecto opera bajo el flujo estricto de desarrollo para agentes y colaboradores:
- **Rama base**: `dev`
- **Ramas de tareas**: `issue/<n>` originadas desde `dev`
- **Integración**: Pull Requests dirigidos hacia `dev`
- **Producción**: Merge a `master` mediante PR desde `dev`
- **Glosario del Dominio**: Documentado y mantenido en [docs/glosario.md](docs/glosario.md).
- **Decisiones Técnicas**: Registradas en [docs/decisiones/](docs/decisiones/).
