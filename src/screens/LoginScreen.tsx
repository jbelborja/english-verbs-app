import React, { useState } from 'react';
import { Alert, Text, View, TouchableOpacity, ActivityIndicator, TextInput, KeyboardAvoidingView, ScrollView, Platform, useWindowDimensions } from 'react-native';
import { useAuth } from '../context/AuthContext';
import { GoogleAuthProvider, signInWithPopup } from 'firebase/auth';
import { auth } from '../config/firebase';
import * as AuthSession from 'expo-auth-session';
import * as WebBrowser from 'expo-web-browser';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { RootStackParamList } from '../navigation/types';

import tw from 'twrnc';

type Props = NativeStackScreenProps<RootStackParamList, 'Login'>;

const MOBILE_GOOGLE_CLIENT_ID = '364645965860-j2m30laq1notojgupjhqmuchq60q5n3p.apps.googleusercontent.com';
const MOBILE_GOOGLE_REDIRECT_URI = 'com.googleusercontent.apps.364645965860-j2m30laq1notojgupjhqmuchq60q5n3p:/oauth2redirect';

WebBrowser.maybeCompleteAuthSession();

export default function LoginScreen({ navigation }: Props) {
  const { signInAnonymously, signInWithGoogleCredential, signInWithEmail, loading } = useAuth();
  const { width } = useWindowDimensions();
  const isWide = width >= 760;
  const discovery = AuthSession.useAutoDiscovery('https://accounts.google.com');
  const [googleRequest, , promptGoogleSignIn] = AuthSession.useAuthRequest({
    clientId: MOBILE_GOOGLE_CLIENT_ID,
    redirectUri: MOBILE_GOOGLE_REDIRECT_URI,
    responseType: AuthSession.ResponseType.Code,
    scopes: ['openid', 'email', 'profile'],
    usePKCE: true,
  }, discovery);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [authLoading, setAuthLoading] = useState(false);
  const [error, setError] = useState('');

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
    if (Platform.OS === 'web') {
      setError('');
      setAuthLoading(true);
      try {
        await signInWithPopup(auth, new GoogleAuthProvider());
      } catch (error: any) {
        console.error('Error with Google sign in:', error);
        setError(`Error al iniciar con Google: ${error.message || error}`);
      } finally {
        setAuthLoading(false);
      }
      return;
    }

    if (!googleRequest || !discovery) {
      setError('El inicio de sesión con Google aún no está listo. Inténtalo de nuevo.');
      return;
    }

    setError('');
    setAuthLoading(true);
    try {
      const result = await promptGoogleSignIn();
      if (result.type !== 'success') {
        return;
      }

      const code = result.params.code;
      if (!code || !googleRequest.codeVerifier) {
        throw new Error('Google no devolvió un código de autorización válido.');
      }

      const tokens = await AuthSession.exchangeCodeAsync({
        clientId: MOBILE_GOOGLE_CLIENT_ID,
        code,
        redirectUri: MOBILE_GOOGLE_REDIRECT_URI,
        extraParams: { code_verifier: googleRequest.codeVerifier },
      }, discovery);
      if (!tokens.idToken) {
        throw new Error('Google no devolvió un token de identidad.');
      }

      await signInWithGoogleCredential(
        GoogleAuthProvider.credential(tokens.idToken, tokens.accessToken),
      );
    } catch (error: any) {
      console.error('Error with Google sign in:', error);
      setError(`Error al iniciar con Google: ${error.message || error}`);
    } finally {
      setAuthLoading(false);
    }
  };

  const handleAnonymousSignIn = async () => {
    try {
      await signInAnonymously();
    } catch (error: any) {
      console.error('Anonymous sign in failed', error);
      Alert.alert('Error', `Error de inicio anónimo: ${error.message}`);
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
