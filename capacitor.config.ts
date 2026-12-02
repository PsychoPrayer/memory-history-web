import type { CapacitorConfig } from '@capacitor/cli'

/**
 * Native shell for App Store / Play Store.
 *
 * iOS Bundle ID: com.pancitogames.memoryhistory (Unity / App Store).
 * Android applicationId: com.pancitogames.memoryhistory2 (live Play listing).
 * After `cap sync android`, run tools/patch-android-package.mjs (cap:android does it).
 */
const config: CapacitorConfig = {
  appId: 'com.pancitogames.memoryhistory',
  appName: 'Memory History',
  webDir: 'dist',
  server: {
    androidScheme: 'https',
    iosScheme: 'https',
  },
  ios: {
    /* The CSS handles the notch (env(safe-area-inset-*)): iOS must not inset it twice. */
    contentInset: 'never',
    preferredContentMode: 'mobile',
    backgroundColor: '#e8dcc0',
  },
  plugins: {
    SplashScreen: {
      backgroundColor: '#e8dcc0',
      launchAutoHide: true,
      showSpinner: false,
    },
    /* Google (Drive save copy) and Apple (iPhone sign-in). Facebook off keeps its SDK and AD_ID out. */
    SocialLogin: {
      providers: {
        google: true,
        facebook: false,
        apple: true,
        twitter: false,
      },
      logLevel: 1,
    },
  },
}

export default config
