# iOS (App Store) — Capacitor

This web remake ships as a native shell with [Capacitor](https://capacitorjs.com/).
The `ios/` project is already in the repo. **Signing, Simulator, and Archive still require a Mac with Xcode.**

## Store identity (matches Unity listing)

| Field | Value |
|-------|--------|
| Bundle ID | `com.pancitogames.memoryhistory` |
| App name | Memory History |
| Company | PancitoGames |
| Marketing version | `1.5.0` (Unity live was `1.3.0`; `1.4.0` was used on TestFlight) |
| Build | `14` (must always increase; uploaded 2026-12-02. Build 13 lacks the story close bar; builds 11–12 were 1.4.1 from an outdated checkout: do not submit them) |

Same Bundle ID → same App Store listing. New version + higher build → update over Unity.

## On a Mac (first open)

```bash
git pull
npm install
npm run cap:ios
```

In Xcode:

1. Target **App** → **Signing & Capabilities** → PancitoGames Team. Check that **Sign in with Apple** and **iCloud → Key-value storage** are listed (both come from `App.entitlements`).
2. Confirm Bundle Identifier is `com.pancitogames.memoryhistory`.
3. Run on Simulator / device.
4. **Product → Archive** → upload to App Store Connect (existing Memory History app).

## Every web change

```bash
npm run cap:ios
```

Then Archive again (bump build number each upload).

## Notes

- Vite uses `base: './'` so assets load inside the native WebView.
- Do not leave a `server.url` live-reload IP in production config.
- Privacy labels: progress stays on the device and in the player's own iCloud, and there are no ads for now: declare no data collected. When ads come back, see docs/anuncios.md.
- iCloud: in Xcode → Signing & Capabilities, add **iCloud** and tick **Key-value storage** (see `ios/App/App/App.entitlements`).
- Android Play package is `com.pancitogames.memoryhistory2` (legacy listing). iOS stays `com.pancitogames.memoryhistory`. `npm run cap:android` patches the Android id after sync.

## Before sending to review

- **Test on a real iPhone (TestFlight):** Sign in with Apple, iCloud between two devices, the notch (`contentInset: never`), iPad layout.
- **Upload without the Organizer:** `xcodebuild -exportArchive` with `method app-store-connect` and `destination upload` works when Distribute App is stuck.
- **Xcode:** use a current release; Apple only accepts builds made with its recent SDKs.
- **Screenshots:** iPhone 6.9" and iPad 13" (the app runs on iPad).
- **Privacy policy URL:** `https://<web domain>/terms`.
- **App Privacy:** no data collected (`PrivacyInfo.xcprivacy`). If the Google button is turned on for iPhone, add name and email.
- **Age rating:** answer the questionnaire; the app has no ads for now.
- **Review notes:** "Sign in with Apple is optional. It requests no name or email and no account is created on our side; progress is stored in the player's iCloud. No server is used, so no Apple tokens are obtained or stored. Settings → Erase all my data deletes everything the game keeps."
