import Constants from 'expo-constants';
import * as FileSystem from 'expo-file-system/legacy';
import * as IntentLauncher from 'expo-intent-launcher';
import { Alert, Linking, Platform } from 'react-native';

const VERSION_MANIFEST_URL =
  'https://github.com/jbelborja/english-verbs-app/releases/download/latest-build/version.json';
const REQUEST_TIMEOUT_MS = 5000;
const APK_CACHE_FILENAME = 'EnglishVerbs-update.apk';
const APK_MIME_TYPE = 'application/vnd.android.package-archive';
const FLAG_GRANT_READ_URI_PERMISSION = 1;
const FLAG_ACTIVITY_NEW_TASK = 0x10000000;

export interface AndroidReleaseInfo {
  version: string;
  versionCode?: number;
  apkUrl: string;
}

export interface DownloadProgress {
  bytesWritten: number;
  totalBytes: number;
  /** Value between 0 and 1, or null when the server omits Content-Length. */
  progress: number | null;
}

export interface AndroidUpdateDownloader {
  start: () => Promise<'installed' | 'cancelled'>;
  cancel: () => Promise<void>;
}

export function getInstalledAppVersion(): string {
  return Constants.expoConfig?.version ?? '1.0.0';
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
 * Returns true if the remote release is newer than the installed Android app.
 * When both version codes are positive and differ, `versionCode` takes precedence
 * over semver comparison.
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
    remoteVersionCode !== currentVersionCode
  ) {
    return remoteVersionCode > currentVersionCode;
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

  const currentVersion = getInstalledAppVersion();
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

export async function openApkInBrowser(apkUrl: string): Promise<void> {
  await Linking.openURL(apkUrl);
}

/**
 * Creates a cancellable APK downloader that saves the update to cache
 * and launches the Android package installer.
 */
export function createAndroidUpdateDownloader(
  apkUrl: string,
  onProgress?: (progress: DownloadProgress) => void,
  onInstalling?: () => void
): AndroidUpdateDownloader {
  let cancelled = false;
  let activeTask: FileSystem.DownloadResumable | null = null;

  const targetUri = FileSystem.cacheDirectory
    ? `${FileSystem.cacheDirectory}${APK_CACHE_FILENAME}`
    : null;

  const cleanup = async () => {
    if (!targetUri) return;
    await FileSystem.deleteAsync(targetUri, { idempotent: true }).catch(() => {});
  };

  return {
    async start(): Promise<'installed' | 'cancelled'> {
      if (Platform.OS !== 'android') {
        throw new Error('La instalación directa solo está disponible en Android.');
      }
      if (!apkUrl.startsWith('https://')) {
        throw new Error('La URL de descarga no es válida.');
      }
      if (!targetUri) {
        throw new Error('No se pudo acceder a la caché del dispositivo.');
      }

      cancelled = false;
      await cleanup();

      activeTask = FileSystem.createDownloadResumable(
        apkUrl,
        targetUri,
        {},
        ({ totalBytesWritten, totalBytesExpectedToWrite }) => {
          if (cancelled || !onProgress) return;
          const hasTotal = totalBytesExpectedToWrite > 0;
          const ratio = hasTotal
            ? Math.min(1, Math.max(0, totalBytesWritten / totalBytesExpectedToWrite))
            : null;
          onProgress({
            bytesWritten: totalBytesWritten,
            totalBytes: hasTotal ? totalBytesExpectedToWrite : 0,
            progress: ratio,
          });
        }
      );

      try {
        const result = await activeTask.downloadAsync();
        if (cancelled || !result) {
          await cleanup();
          return 'cancelled';
        }

        if (result.status < 200 || result.status >= 300) {
          await cleanup();
          throw new Error(`Error al descargar la actualización (HTTP ${result.status}).`);
        }

        if (cancelled) {
          await cleanup();
          return 'cancelled';
        }

        onInstalling?.();
        const contentUri = await FileSystem.getContentUriAsync(result.uri);
        await IntentLauncher.startActivityAsync('android.intent.action.VIEW', {
          data: contentUri,
          type: APK_MIME_TYPE,
          flags: FLAG_GRANT_READ_URI_PERMISSION | FLAG_ACTIVITY_NEW_TASK,
        });

        return 'installed';
      } catch (error) {
        if (cancelled) {
          await cleanup();
          return 'cancelled';
        }
        await cleanup();
        throw error;
      } finally {
        activeTask = null;
      }
    },

    async cancel(): Promise<void> {
      cancelled = true;
      const task = activeTask;
      activeTask = null;
      if (task) {
        await task.cancelAsync().catch(() => {});
      }
      await cleanup();
    },
  };
}

/**
 * Checks for a newer Android release and prompts the user to download and install it.
 */
export async function promptForAndroidUpdate(): Promise<void> {
  const update = await checkForAndroidUpdate();
  if (!update) {
    return;
  }

  Alert.alert(
    'Nueva versión disponible',
    `Hay una nueva versión disponible (${update.version}). ¿Quieres descargarla e instalarla ahora?`,
    [
      {
        text: 'Más tarde',
        style: 'cancel',
      },
      {
        text: 'Actualizar',
        onPress: () => {
          const downloader = createAndroidUpdateDownloader(update.apkUrl);
          void downloader.start().catch(() => {
            openApkInBrowser(update.apkUrl).catch(() => {});
          });
        },
      },
    ]
  );
}
