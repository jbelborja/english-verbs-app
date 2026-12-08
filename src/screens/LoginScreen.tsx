import React, { useEffect, useState } from 'react';
import { Text, View, TouchableOpacity, ActivityIndicator, TextInput, KeyboardAvoidingView, ScrollView, Platform, useWindowDimensions } from 'react-native';
import { useAuth } from '../context/AuthContext';
import { GoogleAuthProvider, signInWithPopup } from 'firebase/auth';
import { auth } from '../config/firebase';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { RootStackParamList } from '../navigation/types';

import tw from 'twrnc';

type Props = NativeStackScreenProps<RootStackParamList, 'Login'>;

const MOBILE_GOOGLE_CLIENT_ID = '364645965860-j2m30laq1notojgupjhqmuchq60q5n3p.apps.googleusercontent.com';
const MOBILE_GOOGLE_REDIRECT_URI = 'com.googleusercontent.apps.364645965860-j2m30laq1notojgupjhqmuchq60q5n3p:/oauth2redirect';
const MOBILE_GOOGLE_REDIRECT_SCHEME = 'com.googleusercontent.apps.364645965860-j2m30laq1notojgupjhqmuchq60q5n3p:';
const GOOGLE_OAUTH_TRANSACTION_KEY = 'googleOAuthTransaction';

export default function LoginScreen({ navigation }: Props) {
  const { signInAnonymously, signInWithGoogleCredential, signInWithEmail, loading } = useAuth();
  const { width } = useWindowDimensions();
  const isWide = width >= 760;
  const isTauri = typeof window !== 'undefined' && Boolean((window as any).__TAURI_INTERNALS__);
  const isMobile = typeof window !== 'undefined'
    && /Android|iPhone|iPad/.test(window.navigator.userAgent);
  const isTauriMobile = isTauri && isMobile;
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [authLoading, setAuthLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!isTauriMobile) {
      return;
    }

    let isCancelled = false;
    let unlisten: (() => void) | undefined;
    const handledUrls = new Set<string>();

    const handleGoogleRedirect = async (url: string) => {
      if (handledUrls.has(url)) {
        return;
      }

      let callback: URL;
      try {
        callback = new URL(url);
      } catch {
        return;
      }

      if (callback.protocol !== MOBILE_GOOGLE_REDIRECT_SCHEME) {
        return;
      }
      handledUrls.add(url);

      const params = new URLSearchParams(callback.search);
      new URLSearchParams(callback.hash.slice(1)).forEach((value, key) => {
        if (!params.has(key)) {
          params.set(key, value);
        }
      });

      const transactionValue = window.localStorage.getItem(GOOGLE_OAUTH_TRANSACTION_KEY);
      if (!transactionValue) {
        return;
      }

      let parsedTransaction: unknown;
      try {
        parsedTransaction = JSON.parse(transactionValue);
      } catch {
        window.localStorage.removeItem(GOOGLE_OAUTH_TRANSACTION_KEY);
        setError('No se pudo recuperar el inicio de sesión. Inténtalo de nuevo.');
        return;
      }

      if (
        typeof parsedTransaction !== 'object'
        || parsedTransaction === null
        || !('state' in parsedTransaction)
        || !('codeVerifier' in parsedTransaction)
        || typeof parsedTransaction.state !== 'string'
        || typeof parsedTransaction.codeVerifier !== 'string'
      ) {
        window.localStorage.removeItem(GOOGLE_OAUTH_TRANSACTION_KEY);
        setError('No se pudo recuperar el inicio de sesión. Inténtalo de nuevo.');
        return;
      }
      const transaction = {
        state: parsedTransaction.state,
        codeVerifier: parsedTransaction.codeVerifier,
      };

      if (params.get('state') !== transaction.state) {
        console.warn('Ignoring Google OAuth redirect with an unexpected state');
        return;
      }

      setAuthLoading(true);
      setError('');
      window.localStorage.removeItem(GOOGLE_OAUTH_TRANSACTION_KEY);

      try {
        const oauthError = params.get('error');
        if (oauthError) {
          throw new Error(params.get('error_description') || oauthError);
        }

        const code = params.get('code');
        if (!code) {
          throw new Error('Google no devolvió un código de autorización.');
        }

        const tokenResponse = await fetch('https://oauth2.googleapis.com/token', {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body: new URLSearchParams({
            client_id: MOBILE_GOOGLE_CLIENT_ID,
            code,
            code_verifier: transaction.codeVerifier,
            grant_type: 'authorization_code',
            redirect_uri: MOBILE_GOOGLE_REDIRECT_URI,
          }).toString(),
        });
        const tokens: { id_token?: string; access_token?: string; error_description?: string } =
          await tokenResponse.json();

        if (!tokenResponse.ok) {
          throw new Error(tokens.error_description || 'No se pudieron verificar las credenciales de Google.');
        }
        if (!tokens.id_token) {
          throw new Error('Google no devolvió un token de identidad.');
        }

        await signInWithGoogleCredential(
          GoogleAuthProvider.credential(tokens.id_token, tokens.access_token),
        );
      } catch (callbackError) {
        console.error('Failed to handle Google OAuth redirect', callbackError);
        setError(`Error al iniciar con Google: ${callbackError instanceof Error ? callbackError.message : String(callbackError)}`);
      } finally {
        setAuthLoading(false);
      }
    };

    const registerDeepLinkHandler = async () => {
      try {
        const { getCurrent, onOpenUrl } = await import('@tauri-apps/plugin-deep-link');
        unlisten = await onOpenUrl((urls) => {
          urls.forEach((url) => void handleGoogleRedirect(url));
        });
        if (isCancelled) {
          unlisten();
          return;
        }

        const currentUrls = await getCurrent();
        currentUrls?.forEach((url) => void handleGoogleRedirect(url));
      } catch (callbackError) {
        console.error('Failed to listen for Google OAuth redirects', callbackError);
        setError('No se pudo preparar el inicio de sesión con Google.');
      }
    };

    void registerDeepLinkHandler();

    return () => {
      isCancelled = true;
      unlisten?.();
    };
  }, [isTauriMobile, signInWithGoogleCredential]);

  const handleEmailSignIn = async () => {
    if (!email || !password) {
      setError('Por favor, ingresa tu correo y contraseña.');
      return;
    }

    setError('');
    setAuthLoading(true);
    try {
      await signInWithEmail(email, password);
    } catch (err: any) {
      console.error(err);
      if (err.code === 'auth/invalid-credential' || err.code === 'auth/user-not-found' || err.code === 'auth/wrong-password') {
        setError('Correo o contraseña incorrectos.');
      } else {
        setError('Error al iniciar sesión: ' + (err.message || 'Error desconocido'));
      }
    } finally {
      setAuthLoading(false);
    }
  };

  const handleGoogleSignIn = async () => {
    try {
      if (isTauri) {
        if (isMobile) {
          const { openUrl } = await import('@tauri-apps/plugin-opener');
          const randomBytes = (length: number) => {
            const bytes = new Uint8Array(length);
            window.crypto.getRandomValues(bytes);
            return btoa(String.fromCharCode(...bytes))
              .replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
          };
          const codeVerifier = randomBytes(32);
          const state = randomBytes(16);
          const challengeBytes = await window.crypto.subtle.digest(
            'SHA-256',
            new TextEncoder().encode(codeVerifier),
          );
          const codeChallenge = btoa(String.fromCharCode(...new Uint8Array(challengeBytes)))
            .replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

          window.localStorage.setItem(
            GOOGLE_OAUTH_TRANSACTION_KEY,
            JSON.stringify({ state, codeVerifier }),
          );

          const authUrl = new URL('https://accounts.google.com/o/oauth2/v2/auth');
          authUrl.search = new URLSearchParams({
            client_id: MOBILE_GOOGLE_CLIENT_ID,
            redirect_uri: MOBILE_GOOGLE_REDIRECT_URI,
            response_type: 'code',
            scope: 'email profile openid',
            state,
            code_challenge: codeChallenge,
            code_challenge_method: 'S256',
          }).toString();

          await openUrl(authUrl.toString());
          return;
        }

        const { start, onUrl } = await import('@fabianlars/tauri-plugin-oauth');
        const { openUrl } = await import('@tauri-apps/plugin-opener');

        const clientId = "364645965860-sjietr9u3dcdvt8ieecekga0jp7ul37g.apps.googleusercontent.com";

        const unlisten = await onUrl(async (url: string) => {
          try {
            const params = new URLSearchParams(url.split('#')[1] || url.split('?')[1]);
            const accessToken = params.get('access_token');
            const idToken = params.get('id_token');

            if (accessToken || idToken) {
              const credential = GoogleAuthProvider.credential(idToken, accessToken);
              await signInWithGoogleCredential(credential);
            }
            unlisten();
          } catch (e) {
            console.error('Failed to handle OAuth redirect', e);
          }
        });

        const port = await start({ ports: [14200, 14201, 14202] });
        const redirectUri = `http://localhost:${port}`;
        const authUrl = `https://accounts.google.com/o/oauth2/v2/auth?client_id=${clientId}&redirect_uri=${redirectUri}&response_type=token&scope=email%20profile%20openid`;

        await openUrl(authUrl);
        return;
      }

      // Web flow
      const provider = new GoogleAuthProvider();
      await signInWithPopup(auth, provider);
    } catch (error: any) {
      console.error('Error with Google sign in:', error);
      setError(`Error al iniciar con Google: ${error.message || error}`);
    }
  };

  const handleAnonymousSignIn = async () => {
    try {
      await signInAnonymously();
    } catch (error: any) {
      console.error('Anonymous sign in failed', error);
      alert(`Error de inicio anónimo: ${error.message}`);
    }
  };

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color="#4f6df5" />
      </View>
    );
  }

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      style={styles.container}
    >
      <ScrollView contentContainerStyle={styles.scrollContent}>
        <View style={[styles.page, isWide && styles.pageWide]}>
        <View style={[styles.header, isWide && styles.headerWide]}>
          <View style={styles.logoContainer}>
            <Text style={styles.logoEmoji}>🦸‍♀️</Text>
          </View>
          <Text style={styles.eyebrow}>¡LISTO PARA JUGAR!</Text>
          <Text style={styles.title}>¡Hola, héroe!</Text>
          <Text style={styles.subtitle}>Entra y sigue aprendiendo inglés.</Text>
        </View>

        <View style={[styles.formCard, isWide && styles.formCardWide]}>
          <Text style={styles.formTitle}>Entra a tu cuenta</Text>

          {error ? <Text style={styles.errorText}>{error}</Text> : null}

          <View style={styles.inputGroup}>
            <Text style={styles.label}>Correo Electrónico</Text>
            <TextInput
              style={styles.input}
              placeholder="tu@correo.com"
              value={email}
              onChangeText={setEmail}
              keyboardType="email-address"
              autoCapitalize="none"
            />
          </View>

          <View style={styles.inputGroup}>
            <Text style={styles.label}>Contraseña</Text>
            <TextInput
              style={styles.input}
              placeholder="Tu contraseña"
              value={password}
              onChangeText={setPassword}
              secureTextEntry
              autoCapitalize="none"
            />
          </View>

          <TouchableOpacity
            style={styles.forgotPassword}
            onPress={() => navigation.navigate('ForgotPassword')}
          >
            <Text style={styles.forgotPasswordText}>¿Olvidaste tu contraseña?</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.button, styles.primaryButton, authLoading && styles.buttonDisabled]}
            onPress={handleEmailSignIn}
            disabled={authLoading}
          >
            {authLoading ? (
              <ActivityIndicator color="#ffffff" />
            ) : (
              <Text style={styles.buttonText}>Entrar</Text>
            )}
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.registerLink}
            onPress={() => navigation.navigate('Register')}
          >
            <Text style={styles.registerLinkText}>¿Primera vez por aquí? <Text style={styles.registerHighlight}>Crea tu cuenta</Text></Text>
          </TouchableOpacity>

          <View style={styles.dividerContainer}>
            <View style={styles.divider} />
            <Text style={styles.dividerText}>o continúa con</Text>
            <View style={styles.divider} />
          </View>

          <View style={styles.socialButtons}>
            <TouchableOpacity
              style={[styles.button, styles.googleButton]}
              onPress={handleGoogleSignIn}
            >
              <Text style={styles.googleButtonText}>Google</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.button, styles.anonymousButton]}
              onPress={handleAnonymousSignIn}
            >
              <Text style={styles.anonymousButtonText}>Probar</Text>
            </TouchableOpacity>
          </View>
        </View>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = {
  container: tw`flex-1 bg-[#f5f8ff]`,
  scrollContent: tw`min-h-full justify-center px-4 py-6`,
  page: [tw`w-full self-center`, { maxWidth: 480 }],
  pageWide: [tw`flex-row items-center`, { maxWidth: 940 }],
  loadingContainer: tw`flex-1 items-center justify-center bg-[#f5f8ff]`,
  header: tw`mb-5 items-center rounded-3xl bg-[#e7f1ff] px-5 py-5`,
  headerWide: tw`mr-6 flex-1 px-8 py-12`,
  logoContainer: tw`mb-2 h-[64px] w-[64px] items-center justify-center rounded-2xl bg-white`,
  logoEmoji: tw`text-[40px]`,
  eyebrow: tw`mt-1 text-[10px] font-black tracking-widest text-[#7046d8]`,
  title: tw`mt-1 text-center text-[30px] font-black text-[#172554]`,
  subtitle: tw`mt-1 text-center text-sm text-[#52617f]`,
  formCard: tw`rounded-3xl border border-[#e7ecf6] bg-white p-5 shadow-sm`,
  formCardWide: tw`flex-1 p-7`,
  formTitle: tw`mb-5 text-center text-xl font-black text-[#172554]`,
  errorText: tw`mb-4 text-center font-semibold text-[#ef4444]`,
  inputGroup: tw`mb-4`,
  label: tw`mb-1 text-sm font-bold text-[#4b5563]`,
  input: tw`min-h-[52px] rounded-xl border border-[#dce4f2] bg-[#fbfcff] px-4 py-3 text-base text-[#172554]`,
  forgotPassword: tw`mb-4 self-end px-1 py-1`,
  forgotPasswordText: tw`text-sm font-semibold text-[#4f46e5]`,
  button: tw`min-h-[52px] items-center justify-center rounded-xl py-3 shadow-sm`,
  primaryButton: tw`bg-[#168f68]`,
  buttonDisabled: tw`opacity-70`,
  buttonText: tw`text-base font-bold text-white`,
  registerLink: tw`mt-4 items-center py-2`,
  registerLinkText: tw`text-sm text-[#4b5563]`,
  registerHighlight: tw`font-bold text-[#4f46e5]`,
  dividerContainer: tw`my-5 flex-row items-center`,
  divider: tw`h-px flex-1 bg-[#e5e7eb]`,
  dividerText: tw`mx-2.5 text-xs text-[#9ca3af]`,
  socialButtons: tw`flex-row gap-3`,
  googleButton: tw`min-h-[50px] flex-1 border border-[#dce4f2] bg-white`,
  googleButtonText: tw`font-semibold text-[#111827]`,
  anonymousButton: tw`min-h-[50px] flex-1 bg-[#7154d9]`,
  anonymousButtonText: tw`font-semibold text-white`,
};
