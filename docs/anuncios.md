# Anuncios (Google AdMob)

> **Ahora mismo el juego no tiene anuncios.** Se quitaron para la primera publicación.
> Para volver a ponerlos:
>
> 1. `npm install @capacitor-community/admob`.
> 2. Copia `docs/anuncios-codigo/ads.ts.txt` a `src/lib/ads.ts`.
> 3. En `App.tsx`: `useEffect(() => initAds(), [])`.
> 4. En `screens/Game.tsx`, envuelve los botones de seguir jugando (siguiente nivel y
>    reintentar, nunca volver al mapa): `void afterMatch().then(go)`.
> 5. Vuelve a añadir el ID de app en `AndroidManifest.xml` e `Info.plist` (con
>    `SKAdNetworkItems`), y `npx cap sync`.
> 6. Sube `TERMS_VERSION` y recupera la sección de anuncios de los términos.
> 7. Actualiza las declaraciones de las tiendas (más abajo).
>
> El resto de esta guía describe cómo funcionarán.

Solo en las apps de Android e iOS; la web no tiene anuncios. El código está guardado en
`docs/anuncios-codigo/ads.ts.txt`.

## Qué ve el jugador

- **Un solo tipo de anuncio, a pantalla completa:** uno cada 4 niveles, solo al seguir
  jugando (siguiente nivel o reintentar). Volver al mapa no muestra anuncio ni cuenta.
  Nunca durante una partida. Se cambia en `MATCHES_BETWEEN_INTERSTITIALS`.
- **Sin anuncios para jugadores nuevos:** no aparecen hasta que el jugador gana los 10
  niveles de la primera sección (Aprendiz) en algún país. Se cambia en
  `LEVELS_BEFORE_INTERSTITIALS`.
- La pista (bombilla) es una por nivel y no tiene anuncios.

## Modo niños (siempre activo)

El juego es para todas las edades, así que todas las peticiones van marcadas como
dirigidas a niños:

- `tagForChildDirectedTreatment` y `tagForUnderAgeOfConsent` activados.
- Solo anuncios **G** (aptos para todos) y no personalizados (`npa`).
- Android: se elimina el permiso `AD_ID` (no se lee el identificador publicitario).
- iOS: no se pide permiso de rastreo (ATT).

## Pasos para activarlo de verdad

Ahora mismo usa los **identificadores de prueba de Google**: los anuncios que salen son
de prueba y no pagan.

1. Crea la cuenta en **admob.google.com** con la cuenta de Google de PancitoGames.
2. Añade dos apps: Android (`com.pancitogames.memoryhistory2`) e iOS
   (`com.pancitogames.memoryhistory`).
3. En cada app, en **Configuración de la app → Contenido para niños / COPPA**, marca que
   la app está dirigida a niños, y en **Bloqueo → Clasificación máxima** elige **G**.
4. Crea en cada app un **bloque de anuncios** "Intersticial".
5. Pásale a Claude los 4 identificadores (2 de app y 2 de bloques; no son secretos) para
   ponerlos en `src/lib/ads.ts`, `AndroidManifest.xml` e `Info.plist`, y poner
   `TESTING = false`.
6. **app-ads.txt:** AdMob te da una línea; hay que publicarla en
   `https://<dominio-de-la-web>/app-ads.txt` (en `public/app-ads.txt`) y poner ese
   dominio como web del desarrollador en Google Play y App Store.

## Tiendas

- **Google Play → Público objetivo:** incluye las franjas de niños (es lo honesto para
  este juego) y acepta la **Política de Familias**. AdMob está certificado para familias.
- **Google Play → Seguridad de los datos:** declara lo que recoge el SDK de AdMob
  (datos del dispositivo, diagnósticos e interacción con anuncios), sin identificador
  publicitario y sin compartir para publicidad personalizada.
- **Google Play → Contiene anuncios:** sí.
- **App Store → Privacidad:** declara los datos de AdMob ("Datos de uso / Publicidad",
  "Diagnóstico"), no vinculados a la identidad y no usados para rastrear. No pongas la
  app en la categoría Niños: esa categoría no permite anuncios de terceros.
- **Edad recomendada:** el cuestionario de cada tienda; los anuncios no la cambian,
  pero el alcohol de algunas cartas sí puede subirla.
