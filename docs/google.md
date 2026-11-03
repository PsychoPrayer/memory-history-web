# Copia del progreso en la cuenta de Google

El jugador puede conectar su cuenta de Google y su progreso se guarda en ella. No hay
servidor nuestro: el juego habla directamente con Google y no cuesta nada.

| Plataforma | Dónde se guarda |
|---|---|
| **Android** | **Google Play Juegos** (partidas guardadas), como en Tavern Golf. Si Play Juegos no está configurado, usa Drive. |
| **Web e iPhone** | **Google Drive**, en la carpeta oculta de la app (`appDataFolder`). |

La copia de Play Juegos y la de Drive son distintas: el progreso pasa de la web al
iPhone, pero no de esos a Android (para eso haría falta un servidor).

- Código: `src/lib/googleDrive.ts` (sincronización y Drive), `src/lib/playGames.ts`
  (Play Juegos) y `src/components/GoogleSave.tsx` (aviso al entrar y Configuración).
- Android: `PlayGamesPlugin.java` (copiado de Tavern Golf; partida guardada
  "memory-history"), registrado en `MainActivity.java`. El ID del proyecto de Play
  Juegos va en `android/app/src/main/res/values/games.xml`.
- Drive usa el plugin `@capgo/capacitor-social-login` (solo Google; Facebook, Apple y X
  desactivados en `capacitor.config.ts`) y pide `https://www.googleapis.com/auth/drive.appdata`
  (más nombre y correo). El juego no puede ver los demás archivos del Drive.

## Activar Play Juegos en Android (igual que en Tavern Golf)

1. **Play Console → Memory History → Aumentar el crecimiento → Servicios de juego de
   Play → Configuración:** crear el proyecto ("No, mi juego no usa API de Google").
2. **Propiedades:** nombre y icono. Activar **Partidas guardadas**.
3. **Credenciales → Añadir credencial → Android:** crear el ID de cliente de OAuth que
   ofrece (paquete `com.pancitogames.memoryhistory2`, con la huella de la firma de
   apps de Google Play; y otra con la de depuración para probar desde Android Studio).
4. **Verificadores:** añadir las cuentas de prueba mientras no esté publicado.
5. Copiar el **ID del proyecto** (unos 12 dígitos) en `games.xml`. Revisar y publicar.

## Qué ve el jugador

- **Al entrar por primera vez** en cada dispositivo (después de conocer a Pancito y antes
  del perfil): "¿Guardamos tu progreso en Google?" con "Continuar con Google" y "Ahora
  no". Si ya jugó en otro sitio, recupera su nombre, avatar y progreso.
- **Configuración → Copia en Google:** cuenta conectada, cuándo se guardó, "Guardar
  ahora" y "Desconectar".
- El progreso de los dos lados se fusiona (lo mejor de cada uno) con
  `mergeSavedStates()`. Cada cambio se sube a los 4 segundos, y al volver al juego se
  descarga lo último.
- **Web:** Google da un permiso de 1 hora y sin servidor no se puede renovar sin un
  toque. Pasada la hora, Configuración muestra "Volver a conectar". El progreso nunca
  se pierde: queda en el navegador hasta la siguiente conexión.
- **Borrar todos mis datos** también borra la copia de Drive y desconecta la cuenta.

## Activar Drive en la web y el iPhone (una vez)

Mientras `WEB_CLIENT_ID` esté vacío en `src/lib/googleDrive.ts`, el botón no aparece en
la web ni en el iPhone.

1. **console.cloud.google.com** con la cuenta de PancitoGames → crear un proyecto
   "Memory History".
2. **APIs y servicios → Biblioteca:** activar **Google Drive API**.
3. **Pantalla de consentimiento de OAuth (Google Auth Platform):**
   - Tipo **Externo**. Nombre "Memory History", logo, correo de asistencia
     pancitogamesdev@gmail.com.
   - Dominio autorizado: el dominio de la web en Vercel.
   - Enlaces de privacidad y términos: la página de términos de la web.
   - Permisos (scopes): `drive.appdata`, `userinfo.email`, `userinfo.profile`, `openid`.
     `drive.appdata` es un permiso **no sensible**, así que no hace falta auditoría de
     seguridad; solo la verificación de marca.
   - **Publicar la app** (pasar de "Prueba" a "Producción"). En modo prueba solo pueden
     entrar las cuentas añadidas como usuarios de prueba.
4. **Credenciales → Crear ID de cliente de OAuth**, dos veces:
   - **Aplicación web:** orígenes autorizados `https://<dominio-web>` y
     `http://localhost:5173`; URI de redirección autorizados `https://<dominio-web>/` y
     `http://localhost:5173/`. Este es el `WEB_CLIENT_ID`.
   - **iOS:** ID del paquete `com.pancitogames.memoryhistory`. Este es el
     `IOS_CLIENT_ID`.
5. Pasarle a Claude el ID web y el de iOS (no son secretos). Claude los pone en
   `src/lib/googleDrive.ts` y añade en `ios/App/App/Info.plist` el esquema de URL que
   pide Google en iPhone (el ID de iOS al revés: `com.googleusercontent.apps.XXXX`).

## Tiendas

- **Google Play → Seguridad de los datos:** declarar "Nombre" (el de Play Juegos;
  funcionalidad de la app, opcional, no compartido) además de lo de AdMob.
- **App Store → Privacidad:** "Información de contacto: nombre y correo" vinculados a la
  identidad, uso "Funcionalidad de la app", no usados para rastreo.
- **Apple (norma 4.8):** si una app usa inicio de sesión de terceros, Apple puede pedir
  también "Iniciar sesión con Apple". Aquí Google no crea una cuenta en el juego: solo da
  acceso a la copia en el Drive del propio jugador, y en iPhone el progreso ya se guarda
  en iCloud sin cuenta. Si Apple lo pidiera en la revisión, se puede ocultar el botón de
  Google en iPhone (`googleAvailable()`) sin tocar lo demás.
