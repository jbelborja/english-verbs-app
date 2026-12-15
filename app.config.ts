import type { ExpoConfig } from 'expo/config';

const config: ExpoConfig = {
  name: 'English Verbs',
  slug: 'english-verbs-app',
  version: '1.0.0',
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
    versionCode: 1,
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
};

export default config;
