import type { ExpoConfig } from 'expo/config';

const config: ExpoConfig = {
  name: 'English Verbs',
  slug: 'english-verbs-app',
  version: '1.0.2',
  orientation: 'portrait',
  icon: './assets/icon.png',
  scheme: [
    'englishverbs',
    'com.googleusercontent.apps.364645965860-j2m30laq1notojgupjhqmuchq60q5n3p',
  ],
  userInterfaceStyle: 'light',
  platforms: ['ios', 'android', 'web'],
  web: {
    bundler: 'metro',
    favicon: './assets/favicon.png',
  },
  experiments: {
    baseUrl: '/english-verbs-app',
  },
  ios: {
    supportsTablet: true,
    bundleIdentifier: 'com.jbelborja.englishverbsapp',
  },
  android: {
    package: 'com.jbelborja.englishverbsapp',
    versionCode: 3,
    permissions: ['android.permission.REQUEST_INSTALL_PACKAGES'],
    adaptiveIcon: {
      foregroundImage: './assets/adaptive-icon.png',
      backgroundColor: '#ffffff',
    },
  },
  splash: {
    image: './assets/splash-icon.png',
    resizeMode: 'contain',
    backgroundColor: '#f5f8ff',
  },
  plugins: [
    [
      '@jbelborja/expo-kit/plugin',
      {
        // Expo 54 / React Native 0.81 uses Kotlin 2.x; do not force Kotlin 1.9.25.
        fixKotlin: false,
        // Uses the Firebase JS SDK rather than @react-native-firebase/*.
        patchPodfile: false,
        iosDeploymentTarget: '15.1',
        firebaseNativePods: false,
        swiftVersion: '5.0',
      },
    ],
  ],
};

export default config;
