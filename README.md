<p align="center">
  <img src="scripts/thetime-descargas/assets/logo.png" width="100" alt="Logotipo de The Time">
</p>

<h1 align="center">The Time</h1>
<p align="center"><strong>Tu tiempo, tus recuerdos, tu vida.</strong></p>

<p align="center">
  <a href="https://github.com/JurgensAlemy/the_time/releases/tag/v1.0.1">Versión Android v1.0.1</a> ·
  <a href="https://github.com/JurgensAlemy/the_time/releases/download/v1.0.1/TheTime-1.0.1.apk">Descargar APK</a> ·
  <a href="#iphone-y-web">iPhone / PWA</a>
</p>

## Acerca del proyecto

The Time es una aplicación de organización personal desarrollada por **Jeremy Kalheb Jurgens Davila**, estudiante de Ingeniería de Sistemas e Informática de la Universidad Tecnológica del Perú (UTP). Integra agenda, notas, gestión académica, recuerdos y un asistente inteligente llamado JK. Prioriza el almacenamiento local para las funciones personales y ofrece sincronización opcional para las funciones compartidas.

Es un proyecto personal de desarrollo de software. La aplicación Android v1.0.1 está disponible como APK en GitHub Releases. La adaptación web instalable (PWA) permite utilizar la aplicación en navegadores compatibles, incluido Safari en iPhone. No constituye una aplicación iOS nativa ni una publicación en App Store.

## Vistas de la aplicación

<p align="center">
<img src="scripts/thetime-descargas/assets/the-time-agenda.webp" alt="Agenda" width="220">
<img src="scripts/thetime-descargas/assets/the-time-jk.webp" alt="Asistente JK" width="220">
<img src="scripts/thetime-descargas/assets/the-time-notas.webp" alt="Notas" width="220">
</p>

## Funcionalidades

- **Agenda:** organización de actividades, calendario y seguimiento de pendientes y completadas.
- **Notas:** creación, edición, búsqueda, clasificación, fijación y favoritos.
- **Estudios:** organización académica, horarios y tareas.
- **Espacio especial y compartido:** momentos, deseos, fechas especiales y cartas; funciones de vinculación y sincronización mediante Supabase.
- **Inicio y estadísticas:** resumen diario, próximas actividades y seguimiento del progreso.
- **Perfil y ajustes:** personalización, administración de almacenamiento y respaldo de datos.
- **JK:** asistente de la aplicación por texto, con motor generativo, reconocimiento de voz y síntesis neuronal locales en Android.
- **Integraciones Android:** notificaciones y widgets nativos.

## Plataformas

| Función | Android | Web / iPhone |
|---|---|---|
| Organización personal y datos locales | Sí | Sí, según capacidades del navegador |
| Vinculación y sincronización de pareja | Sí, con conexión | Disponible en la aplicación web; validar en Safari |
| JK por texto basado en funciones locales | Sí | Sí |
| Motor generativo GGUF local | Sí (ARM64) | No incluido |
| Reconocimiento Zipformer y voz Supertonic local | Sí | No incluido |
| Widgets y notificaciones nativas Android | Sí | No incluidos |
| Instalación | APK | PWA, mediante Safari en iPhone |

La PWA fue compilada y comprobada en la vista previa del escritorio. La validación de instalación, almacenamiento, sincronización y funcionamiento sin conexión en Safari de iPhone sigue siendo necesaria. El primer acceso requiere conexión para preparar la caché de recursos estáticos. Las funciones de red no se convierten en funciones offline por instalar la PWA.

## Android

1. Descarga [TheTime-1.0.1.apk](https://github.com/JurgensAlemy/the_time/releases/download/v1.0.1/TheTime-1.0.1.apk).
2. Espera que termine la descarga (aproximadamente 1,6 GiB).
3. Abre el archivo en Android y permite la instalación de esa fuente si el sistema lo solicita.
4. Revisa los requisitos del dispositivo: Android 8.0 o posterior (minSdk 26), espacio adicional para instalación y ejecución, y compatibilidad ARM64 para el motor local de JK. No se garantiza compatibilidad ni rendimiento en todos los modelos.

La versión publicada fue generada como APK de depuración para uso personal. La lista de archivos y el manifiesto SHA-256 se encuentran en el [release v1.0.1](https://github.com/JurgensAlemy/the_time/releases/tag/v1.0.1). No desinstales una versión existente sin conservar un respaldo de tus datos.

## iPhone y web

La versión PWA se genera por separado en `dist-pwa/`. Tras publicar esa carpeta en un alojamiento HTTPS, abre el dominio en Safari y utiliza **Compartir → Añadir a pantalla de inicio**. Activa la opción de abrir como aplicación web si aparece.

El portal de descarga está en `/descargar/index.html` del mismo alojamiento; desde allí se accede a ambas plataformas. La dirección final de producción se registrará después de desplegarla.

La PWA no incorpora los modelos nativos de Android. JK conserva sus operaciones locales por texto; el motor generativo, los recursos de voz neuronal y el widget no están disponibles en esta versión.

## Tecnologías y arquitectura

| Capa | Tecnologías y responsabilidad |
|---|---|
| Interfaz | React, Vite, CSS, Motion, Lucide; FullCalendar para vistas de agenda |
| Datos locales | IndexedDB mediante Dexie; servicios de dominio y respaldos |
| Sincronización compartida | Supabase para autenticación, persistencia y funciones compartidas; requiere políticas y recursos de backend configurados |
| Integración móvil | Capacitor, Java y APIs de Android |
| Inferencia Android | C++ / JNI, llama.cpp y modelo GGUF |
| Voz Android | sherpa-onnx, Zipformer para reconocimiento y Supertonic para síntesis |
| Distribución web | Manifest, iconos y service worker con precaché explícita de recursos estáticos |
| Distribución Android | APK y recursos pesados en GitHub Releases |

```mermaid
flowchart TD
  UI["React: interfaz y componentes"] --> S["Servicios de aplicación"]
  S --> DB["Dexie / IndexedDB"]
  S --> Cloud["Supabase: funciones compartidas"]
  S --> Cap["Capacitor: Android"]
  Cap --> Native["Java y C++: motor, voz y widget"]
  Native --> Models["GGUF / Zipformer / Supertonic"]
  UI --> PWA["PWA: navegador y caché de recursos"]
```

## Estructura principal

```text
src/
  components/                  Componentes y pantallas
  services/                    Servicios de dominio, datos y JK
  styles/                      Estilos de la aplicación
android/
  app/src/main/java/           Integraciones nativas, voz y widget
  app/src/main/cpp/            Motor C++ / JNI
  app/src/main/assets/         Recursos del aplicativo
  third_party/llama.cpp/       Submódulo del motor
scripts/
  build-pwa.mjs               Compilación web instalable
  verify-pwa.mjs              Verificación de artefactos
  thetime-pwa/                 Manifest, iconos y service worker
  thetime-descargas/           Portal de descarga multiplataforma
```

## Desarrollo local

Requisitos: Git, Node.js y npm compatibles con las versiones de las dependencias declaradas en `package.json`; para Android, JDK, Android SDK/NDK y herramientas de compilación configuradas de acuerdo con Gradle.

```bash
git clone --recurse-submodules https://github.com/JurgensAlemy/the_time.git
cd the_time
git switch ios-pwa
git submodule update --init --recursive
npm ci
npm run dev
```

La rama `main` conserva la versión Android base; la rama `ios-pwa` contiene la adaptación web y el portal de descargas.

Para usar las funciones compartidas, configura localmente `.env.local`:

```ini
VITE_SUPABASE_URL=https://TU-PROYECTO.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_TU_CLAVE
```

Utiliza exclusivamente la clave publicable del proyecto correspondiente. El backend debe contar con el esquema, funciones, políticas RLS y recursos de almacenamiento requeridos por la aplicación. No incluyas claves secretas, claves privadas, tokens de servicio ni datos de usuarios en el repositorio ni en la compilación web. Las variables VITE son visibles en la aplicación web.

### Compilar y probar la versión web

```bash
npm run build:pwa
npm run verify:pwa
npm run preview:pwa
```

La aplicación se abre en `http://127.0.0.1:4173/` y el portal en `http://127.0.0.1:4173/descargar/index.html`.

El despliegue manual previsto utiliza Vercel y publica exclusivamente la carpeta `dist-pwa`:

```bash
cd dist-pwa
npx vercel@latest deploy --prod
```

La dirección debe probarse en Safari, además de verificar autenticación y redirecciones en la configuración de Supabase. No ejecutar `cap sync android` utilizando `dist-pwa`.

### Recuperar los recursos Android y compilar

Los modelos pesados no se encuentran dentro de Git normal. Descarga `jk-model.tar`, `jk-asr.tar`, `jk-voice.tar` y `SHA256.txt` desde el release Android; verifica sus hashes antes de extraerlos en `android/app/src/main/assets/`, conservando las carpetas originales. Inicializa también el submódulo de llama.cpp.

Cuando el entorno Android esté preparado, desde la raíz del proyecto:

```powershell
npm ci
npm run build
npx cap sync android
cd android
.\gradlew.bat assembleDebug
```

El resultado se encuentra en `android/app/build/outputs/apk/debug/app-debug.apk`. La firma de depuración y los recursos nativos requieren configuración apropiada; una compilación en otro equipo no necesariamente podrá actualizar una instalación existente si la firma cambia.

## Publicación y resguardo

Repositorio público: [JurgensAlemy/the_time](https://github.com/JurgensAlemy/the_time).

- Git conserva el código y el historial de cambios.
- GitHub Releases conserva la APK, los tres archivos TAR de recursos de JK y el manifiesto de integridad SHA-256.
- Los archivos privados, configuraciones locales, respaldos de usuario y salidas de compilación deben permanecer fuera del repositorio.

## Autoría y dependencias

**Jeremy Kalheb Jurgens Davila** — Ingeniería de Sistemas e Informática, UTP.

El proyecto utiliza dependencias y modelos de terceros, cada uno sujeto a sus condiciones de licencia. La disponibilidad pública del repositorio no constituye por sí misma una licencia de redistribución del código ni de los modelos; revisa los términos aplicables. No se declaran derechos sobre recursos de terceros.
