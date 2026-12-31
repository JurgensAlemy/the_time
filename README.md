<p align="center">
  <img src="scripts/thetime-descargas/assets/logo.png" width="100" alt="Logotipo de The Time">
</p>

<h1 align="center">The Time</h1>
<p align="center"><strong>Tu tiempo, tus recuerdos, tu vida.</strong></p>

<p align="center">
  <a href="https://github.com/JurgensAlemy/the_time/releases/latest">Última release Android</a> ·
  <a href="https://the-time-app-umber.vercel.app/descargar/index.html">Portal de descargas</a> ·
  <a href="#iphone-y-web">iPhone / PWA</a>
</p>

## Acerca del proyecto

The Time es una aplicación de organización personal desarrollada por **Jeremy Kalheb Jurgens Davila**, estudiante de Ingeniería de Sistemas e Informática de la Universidad Tecnológica del Perú (UTP). Integra agenda, notas, gestión académica, recuerdos y un asistente inteligente llamado JK. Prioriza el almacenamiento local para las funciones personales y ofrece sincronización opcional para las funciones compartidas.

Es un proyecto personal de desarrollo de software. La primera versión Android, v1.0.1, fue publicada en GitHub Releases el 30 de diciembre de 2026. La v1.0.2 se compiló e instaló como actualización sobre un dispositivo Android real el 31 de diciembre; el enlace de la última release identifica la APK publicada. La PWA v1.0.2 ya se desplegó en Vercel. La adaptación web instalable (PWA) permite utilizar la aplicación en navegadores compatibles, incluido Safari en iPhone. No constituye una aplicación iOS nativa ni una publicación en App Store.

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
- **Perfil y ajustes:** personalización, selector Español / English, consulta de actualizaciones, administración de almacenamiento y respaldo de datos.
- **JK:** asistente de la aplicación por texto, con motor generativo, reconocimiento de voz y síntesis neuronal locales en Android. Incluye conversación y voz en español e inglés; las acciones inteligentes de la aplicación siguen en español.
- **Integraciones Android:** notificaciones y widgets nativos.

## Plataformas

| Función | Android | Web / iPhone |
|---|---|---|
| Organización personal y datos locales | Sí | Sí, según capacidades del navegador |
| Vinculación y sincronización de pareja | Sí, con conexión | Disponible en la aplicación web; requiere conexión para sincronizar |
| JK por texto basado en funciones locales | Sí | Sí |
| Selector de idioma de la interfaz | Español / English | Español / English |
| Motor generativo GGUF local | Sí (ARM64) | No incluido |
| Reconocimiento Zipformer y voz Supertonic local | Español e inglés | No incluido |
| Widgets y notificaciones nativas Android | Sí | No incluidos |
| Instalación | APK | PWA, mediante Safari en iPhone |

La PWA se compiló, verificó y publicó en Vercel. El acceso y la instalación desde Safari en un iPhone real fueron observados; la corrección visual y el cambio de idioma también se probaron según el autor. La validación exhaustiva de cada función y del modo avión en distintos dispositivos iOS sigue siendo necesaria. El primer acceso requiere conexión para preparar la caché de recursos estáticos. Las funciones de red no se convierten en funciones offline por instalar la PWA.

## Android

1. Descarga el APK desde el [portal oficial](https://the-time-app-umber.vercel.app/descargar/index.html) o la [última release estable](https://github.com/JurgensAlemy/the_time/releases/latest).
2. Espera que termine la descarga; la APK autónoma incluye modelos de IA y requiere espacio suficiente.
3. Abre el archivo en Android y permite la instalación de esa fuente si el sistema lo solicita.
4. Revisa los requisitos del dispositivo: Android 8.0 o posterior (minSdk 26), espacio adicional para instalación y ejecución, y compatibilidad ARM64 para el motor local de JK. No se garantiza compatibilidad ni rendimiento en todos los modelos.

La distribución utiliza una APK de depuración para uso personal. La versión 1.0.2 conserva el identificador com.kalheb.thetime, aumenta versionCode a 3 y se verificó su instalación mediante ADB con -r. Si ya tienes la v1.0.1, descarga una vez el nuevo APK, abre el archivo y acepta Actualizar. No desinstales: una firma diferente no puede actualizarse directamente. Conserva un respaldo antes de instalar.

## iPhone y web

La versión PWA se genera por separado en `dist-pwa/`. Tras publicar esa carpeta en un alojamiento HTTPS, abre el dominio en Safari y utiliza **Compartir → Añadir a pantalla de inicio**. Activa la opción de abrir como aplicación web si aparece.

El portal de descarga está en `/descargar/index.html` del mismo alojamiento; desde allí se accede a ambas plataformas. Portal publicado: [The Time](https://the-time-app-umber.vercel.app/descargar/index.html).

La PWA no incorpora los modelos nativos de Android. JK conserva sus operaciones locales por texto; el motor generativo, los recursos de voz neuronal y el widget Android no están disponibles. El selector de idioma se guarda por dispositivo. Algunos mensajes dinámicos y las operaciones de JK conservan el español.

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
git submodule update --init --recursive
npm ci
npm run dev
```

La adaptación web se desarrolló en la rama `ios-pwa`. La revisión de distribución se integra en `main` antes de crear su nueva release. Las etiquetas de versión identifican los estados reproducibles.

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

El despliegue de producción utiliza Vercel (proyecto `the-time-app`, URL estable [the-time-app-umber.vercel.app](https://the-time-app-umber.vercel.app/)) y publica exclusivamente `dist-pwa`:

```bash
cd dist-pwa
npx vercel@latest deploy --prod
```

La dirección debe probarse en Safari, además de verificar autenticación y redirecciones en la configuración de Supabase. No ejecutar `cap sync android` utilizando `dist-pwa`.

### Recuperar los recursos Android y compilar

Los modelos pesados no se encuentran dentro de Git normal. La [release v1.0.1](https://github.com/JurgensAlemy/the_time/releases/tag/v1.0.1) conserva `jk-model.tar`, `jk-asr.tar`, `jk-voice.tar` y `SHA256.txt`. Para v1.0.2 conserva los recursos GGUF, voz y ASR español; añade ASR inglés mediante `node scripts/preparar-jk-ingles.mjs` o restaura el TAR bilingüe de la nueva release si está publicado. Verifica los hashes antes de extraer en `android/app/src/main/assets/`, conservando las carpetas originales. Inicializa también el submódulo de llama.cpp.

Cuando el entorno Android esté preparado, desde la raíz del proyecto:

```powershell
npm ci
node scripts/preparar-jk-ingles.mjs --check
node --test scripts/test-idioma.mjs scripts/test-updates.mjs
npm run build
npx cap sync android
cd android
.\gradlew.bat assembleDebug
```

El resultado se encuentra en `android/app/build/outputs/apk/debug/app-debug.apk`. La firma de depuración y los recursos nativos requieren configuración apropiada; una compilación en otro equipo no necesariamente podrá actualizar una instalación existente si la firma cambia.

## Publicación y resguardo

Repositorio público: [JurgensAlemy/the_time](https://github.com/JurgensAlemy/the_time).

- Git conserva el código y el historial de cambios.
- GitHub Releases conserva la APK y los recursos pesados asociados: los TAR de v1.0.1 se mantienen y el respaldo de ASR actualizado acompaña la nueva release. Los respectivos manifiestos SHA-256 permiten comprobar su integridad.
- Los archivos privados, configuraciones locales, respaldos de usuario y salidas de compilación deben permanecer fuera del repositorio.

## Autoría y dependencias

**Jeremy Kalheb Jurgens Davila** — Ingeniería de Sistemas e Informática, UTP.

El proyecto utiliza dependencias y modelos de terceros, cada uno sujeto a sus condiciones de licencia. La disponibilidad pública del repositorio no constituye por sí misma una licencia de redistribución del código ni de los modelos; revisa los términos aplicables. No se declaran derechos sobre recursos de terceros.

## Actualizaciones (a partir de la compilación 1.0.2)

En Ajustes → Actualizaciones puedes consultar la versión disponible con conexión.
Android consulta el último release estable de GitHub y abre su APK en el navegador, si existe
un archivo `TheTime-X.Y.Z.apk` que coincida con la etiqueta `vX.Y.Z`.
No desinstales la aplicación: utiliza el mismo applicationId y certificado de firma;
cada APK nueva debe aumentar versionCode. Haz una copia de seguridad primero.
La publicación solo se confirma cuando aparece la APK de la etiqueta correspondiente en GitHub Releases. No existe instalación silenciosa ni aviso push de actualización en la v1.0.1.

En iPhone / web, conserva el mismo dominio de producción. La comprobación del build
consulta un fichero de versión no precacheado y solicita al navegador comprobar el service worker.
Guarda los cambios pendientes, cierra todas las ventanas de The Time y ábrela de nuevo con conexión.
No borres datos del navegador ni desinstales la PWA.

Para actualizar el portal tras publicar un APK real, modifica `publishedAndroidVersion` en
`src/config/release.json`, vuelve a compilar la PWA y publica en el mismo proyecto de Vercel.
No actualices ese valor antes de que exista el archivo de descarga.

## Idioma e IA local

En Ajustes → Idioma se puede cambiar la interfaz entre Español y English. La preferencia vive en el almacenamiento local del dispositivo y el cambio reinicia la interfaz sin borrar datos. En Android también selecciona el idioma de JK; su configuración permite ajustarlo. El inglés usa Zipformer inglés y Supertonic (parámetro de idioma); mantiene un historial de conversación separado. La operación de agenda, notas y otras acciones del agente sigue en español. En iPhone el modo web no incorpora los motores nativos ni sus modelos.

`scripts/test-idioma.mjs` verifica el cambio de idioma y la conservación de valores; `scripts/test-updates.mjs` verifica la comparación de versiones y los enlaces de release. `scripts/preparar-jk-ingles.mjs --check` comprueba los cuatro recursos ASR de inglés y la licencia. Estos controles se complementan con las pruebas físicas del dispositivo.

## Estado y datos

- Aplicación web: [The Time](https://the-time-app-umber.vercel.app/).
- Portal: [Instalación Android / iPhone](https://the-time-app-umber.vercel.app/descargar/index.html).
- Código y releases: [GitHub](https://github.com/JurgensAlemy/the_time).
- Datos personales: IndexedDB (local en cada instalación), no almacenados por Vercel.
- Datos colaborativos: Supabase, acceso autenticado y políticas RLS. Vercel aloja archivos web, no la base de datos ni el modelo de JK.
