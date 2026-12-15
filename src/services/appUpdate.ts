import Constants from 'expo-constants';
import { Alert, Linking, Platform } from 'react-native';

const VERSION_MANIFEST_URL =
  'https://github.com/jbelborja17/english-verbs-app/releases/download/latest-build/version.json';
const REQUEST_TIMEOUT_MS = 5000;

export interface AndroidReleaseInfo {
  version: string;
  versionCode?: number;
  apkUrl: string;
}

function parseSemver(version: string): number[] {
  return version
    .trim()
    .replace(/^v/i, '')
    .split('-')[0]
    .split('.')
    .map((part) => {
      const n = Number.parseInt(part, 10);
      return Number.isFinite(n) && n >= 0 ? n : 0;
    });
}

function compareSemver(a: string, b: string): number {
  const partsA = parseSemver(a);
  const partsB = parseSemver(b);
  const maxLen = Math.max(partsA.length, partsB.length);

  for (let i = 0; i < maxLen; i += 1) {
    const valA = partsA[i] ?? 0;
    const valB = partsB[i] ?? 0;
    if (valA > valB) return 1;
    if (valA < valB) return -1;
  }
  return 0;
}

/**
 * Returns true if the remote release is newer than the installed Android app,
 * checking both `versionCode` (when both are available) and semver `version`.
 */
export function isNewerVersion(
  currentVersion: string,
  remoteVersion: string,
  currentVersionCode?: number,
  remoteVersionCode?: number
): boolean {
  if (
    typeof currentVersionCode === 'number' &&
    typeof remoteVersionCode === 'number' &&
    currentVersionCode > 0 &&
    remoteVersionCode > 0 &&
    remoteVersionCode > currentVersionCode
  ) {
    return true;
  }

  return compareSemver(remoteVersion, currentVersion) > 0;
}

/**
 * Checks the latest Android release manifest on GitHub Releases.
 * Returns release metadata if a newer version is available, or null otherwise.
 */
export async function checkForAndroidUpdate(): Promise<AndroidReleaseInfo | null> {
  if (Platform.OS !== 'android') {
    return null;
  }

  const currentVersion = Constants.expoConfig?.version ?? '1.0.0';
  const currentVersionCode = Constants.expoConfig?.android?.versionCode;

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const response = await fetch(VERSION_MANIFEST_URL, {
      signal: controller.signal,
      headers: {
        'Cache-Control': 'no-cache',
      },
    });

    if (!response.ok) {
      return null;
    }

    const data = (await response.json()) as Partial<AndroidReleaseInfo>;
    if (
      typeof data.version !== 'string' ||
      typeof data.apkUrl !== 'string' ||
      !data.apkUrl.startsWith('https://')
    ) {
      return null;
    }

    const remoteVersionCode =
      typeof data.versionCode === 'number' ? data.versionCode : undefined;

    if (!isNewerVersion(currentVersion, data.version, currentVersionCode, remoteVersionCode)) {
      return null;
    }

    return {
      version: data.version,
      versionCode: remoteVersionCode,
      apkUrl: data.apkUrl,
    };
  } catch {
    // Fail open when offline, timed out, or if version.json is not yet published.
    return null;
  } finally {
    clearTimeout(timeoutId);
  }
}

/**
 * Checks for a newer Android release and prompts the user with an upgrade link.
 */
export async function promptForAndroidUpdate(): Promise<void> {
  const update = await checkForAndroidUpdate();
  if (!update) {
    return;
  }

  Alert.alert(
    'Nueva versión disponible',
    `Hay una nueva versión disponible (${update.version}). ¿Quieres descargarla ahora?`,
    [
      {
        text: 'Más tarde',
        style: 'cancel',
      },
      {
        text: 'Actualizar',
        onPress: () => {
          Linking.openURL(update.apkUrl).catch(() => {});
        },
      },
    ]
  );
}
