import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Modal, Platform, Pressable, Text, View } from 'react-native';
import tw from 'twrnc';
import {
  AndroidReleaseInfo,
  AndroidUpdateDownloader,
  DownloadProgress,
  checkForAndroidUpdate,
  createAndroidUpdateDownloader,
  getInstalledAppVersion,
  openApkInBrowser,
} from '../services/appUpdate';

type UpdateStatus = 'available' | 'downloading' | 'installing' | 'error';

function formatMegabytes(bytes: number): string {
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export default function AndroidUpdateModal() {
  const [release, setRelease] = useState<AndroidReleaseInfo | null>(null);
  const [status, setStatus] = useState<UpdateStatus>('available');
  const [progress, setProgress] = useState<DownloadProgress | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const downloaderRef = useRef<AndroidUpdateDownloader | null>(null);
  const mountedRef = useRef(true);

  useEffect(() => {
    if (Platform.OS !== 'android') {
      return;
    }

    mountedRef.current = true;
    void checkForAndroidUpdate().then((update) => {
      if (mountedRef.current && update) {
        setRelease(update);
        setStatus('available');
      }
    });

    return () => {
      mountedRef.current = false;
      const active = downloaderRef.current;
      downloaderRef.current = null;
      if (active) {
        void active.cancel();
      }
    };
  }, []);

  if (Platform.OS !== 'android' || !release) {
    return null;
  }

  const installedVersion = getInstalledAppVersion();
  const percent =
    progress?.progress !== null && progress?.progress !== undefined
      ? Math.round(progress.progress * 100)
      : null;

  const handleClose = () => {
    if (status === 'downloading') {
      return;
    }
    setRelease(null);
  };

  const handleCancelDownload = async () => {
    const active = downloaderRef.current;
    downloaderRef.current = null;
    if (active) {
      await active.cancel();
    }
    if (mountedRef.current) {
      setProgress(null);
      setStatus('available');
    }
  };

  const handleStartDownload = async () => {
    setErrorMessage(null);
    setProgress(null);
    setStatus('downloading');

    const downloader = createAndroidUpdateDownloader(
      release.apkUrl,
      (nextProgress) => {
        if (mountedRef.current) {
          setProgress(nextProgress);
        }
      },
      () => {
        if (mountedRef.current) {
          setStatus('installing');
        }
      }
    );

    downloaderRef.current = downloader;

    try {
      const outcome = await downloader.start();
      if (!mountedRef.current) return;
      if (outcome === 'installed') {
        setRelease(null);
      } else {
        setProgress(null);
        setStatus('available');
      }
    } catch (error) {
      if (!mountedRef.current) return;
      const message =
        error instanceof Error && error.message
          ? error.message
          : 'No se pudo descargar o abrir el instalador.';
      setErrorMessage(message);
      setStatus('error');
    } finally {
      if (downloaderRef.current === downloader) {
        downloaderRef.current = null;
      }
    }
  };

  const handleOpenBrowser = async () => {
    try {
      await openApkInBrowser(release.apkUrl);
      if (mountedRef.current) {
        setRelease(null);
      }
    } catch {
      if (mountedRef.current) {
        setErrorMessage('No se pudo abrir el navegador para descargar la actualización.');
        setStatus('error');
      }
    }
  };

  return (
    <Modal
      visible
      transparent
      animationType="fade"
      onRequestClose={status === 'downloading' ? () => void handleCancelDownload() : handleClose}
    >
      <View style={styles.backdrop}>
        <View style={styles.card}>
          <Text style={styles.title}>Nueva versión disponible</Text>
          <Text style={styles.subtitle}>
            v{installedVersion} → v{release.version}
          </Text>

          {status === 'available' && (
            <>
              <Text style={styles.body}>
                Hay una actualización disponible. Puedes descargarla e instalarla directamente desde la app.
              </Text>
              <View style={styles.buttonRow}>
                <Pressable style={styles.secondaryButton} onPress={handleClose}>
                  <Text style={styles.secondaryButtonText}>Más tarde</Text>
                </Pressable>
                <Pressable style={styles.primaryButton} onPress={() => void handleStartDownload()}>
                  <Text style={styles.primaryButtonText}>Descargar e instalar</Text>
                </Pressable>
              </View>
            </>
          )}

          {status === 'downloading' && (
            <>
              <Text style={styles.body}>
                {percent !== null
                  ? `Descargando actualización… ${percent}%`
                  : 'Descargando actualización…'}
              </Text>
              {percent !== null ? (
                <View style={styles.progressTrack}>
                  <View style={[styles.progressFill, { width: `${percent}%` }]} />
                </View>
              ) : (
                <View style={styles.spinnerRow}>
                  <ActivityIndicator size="small" color="#4f46e5" />
                </View>
              )}
              {progress && progress.bytesWritten > 0 && (
                <Text style={styles.caption}>
                  {progress.totalBytes > 0
                    ? `${formatMegabytes(progress.bytesWritten)} / ${formatMegabytes(progress.totalBytes)}`
                    : `${formatMegabytes(progress.bytesWritten)} descargados`}
                </Text>
              )}
              <View style={styles.singleButtonRow}>
                <Pressable style={styles.secondaryButton} onPress={() => void handleCancelDownload()}>
                  <Text style={styles.secondaryButtonText}>Cancelar</Text>
                </Pressable>
              </View>
            </>
          )}

          {status === 'installing' && (
            <View style={styles.installingContainer}>
              <ActivityIndicator size="small" color="#4f46e5" />
              <Text style={styles.body}>Abriendo el instalador de Android…</Text>
            </View>
          )}

          {status === 'error' && (
            <>
              <Text style={styles.errorText}>
                {errorMessage ?? 'Ocurrió un error al actualizar la aplicación.'}
              </Text>
              <View style={styles.stackedButtons}>
                <Pressable style={styles.primaryButtonFull} onPress={() => void handleOpenBrowser()}>
                  <Text style={styles.primaryButtonText}>Abrir en navegador</Text>
                </Pressable>
                <View style={styles.buttonRow}>
                  <Pressable style={styles.secondaryButton} onPress={handleClose}>
                    <Text style={styles.secondaryButtonText}>Cerrar</Text>
                  </Pressable>
                  <Pressable style={styles.outlineButton} onPress={() => void handleStartDownload()}>
                    <Text style={styles.outlineButtonText}>Reintentar</Text>
                  </Pressable>
                </View>
              </View>
            </>
          )}
        </View>
      </View>
    </Modal>
  );
}

const styles = {
  backdrop: tw`flex-1 items-center justify-center bg-black/45 px-6`,
  card: tw`w-full max-w-[360px] rounded-2xl border border-[#e7ecf6] bg-white p-6`,
  title: tw`text-lg font-black text-[#172554]`,
  subtitle: tw`mt-1 text-xs font-bold text-[#4f46e5]`,
  body: tw`mt-3 text-sm leading-5 text-[#65718a]`,
  errorText: tw`mt-3 text-sm leading-5 text-[#dc2626]`,
  progressTrack: tw`mt-4 h-2.5 w-full overflow-hidden rounded-full bg-[#e7ecf6]`,
  progressFill: tw`h-full rounded-full bg-[#4f46e5]`,
  spinnerRow: tw`mt-4 items-center`,
  caption: tw`mt-2 text-center text-xs text-[#65718a]`,
  installingContainer: tw`mt-4 flex-row items-center gap-3`,
  buttonRow: tw`mt-5 flex-row flex-wrap justify-end gap-2.5`,
  singleButtonRow: tw`mt-5 flex-row justify-end`,
  stackedButtons: tw`mt-4 gap-2`,
  primaryButton: tw`rounded-xl bg-[#4f46e5] px-4 py-2.5`,
  primaryButtonFull: tw`items-center rounded-xl bg-[#4f46e5] px-4 py-2.5`,
  primaryButtonText: tw`text-sm font-bold text-white`,
  secondaryButton: tw`rounded-xl border border-[#e7ecf6] bg-[#f5f8ff] px-4 py-2.5`,
  secondaryButtonText: tw`text-sm font-bold text-[#65718a]`,
  outlineButton: tw`rounded-xl border border-[#4f46e5] bg-white px-4 py-2.5`,
  outlineButtonText: tw`text-sm font-bold text-[#4f46e5]`,
};
