import React, { useState } from 'react';
import {
  View,
  TextInput,
  TouchableOpacity,
  Text,
  StyleSheet,
  KeyboardAvoidingView,
  Platform,
  Alert,
  ActivityIndicator,
  ScrollView,
} from 'react-native';
import { auth } from '../../../firebase';
import { signInWithEmailAndPassword } from 'firebase/auth';

interface LoginScreenProps {
  onLoginSuccess: () => void;
  onNavigateToRegister: () => void;
}

export const LoginScreen: React.FC<LoginScreenProps> = ({ onLoginSuccess, onNavigateToRegister }) => {
  const [emailOrUsername, setEmailOrUsername] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);

  const handleLogin = async () => {
    if (!emailOrUsername.trim() || !password.trim()) {
      Alert.alert('Error', 'Masukkan username/email dan password');
      return;
    }

    setLoading(true);
    try {
      let emailToUse = emailOrUsername;
      
      // Check jika input adalah username (tidak ada @)
      if (!emailOrUsername.includes('@')) {
        console.log('🔍 Input adalah username, cari email di database...');
        
        // Fetch username mapping dari Realtime Database
        const usernameUrl = https://chatapp-a670f-default-rtdb.asia-southeast1.firebasedatabase.app/usernames/${emailOrUsername.toLowerCase()}.json;
        const response = await fetch(usernameUrl);
        
        if (!response.ok) {
          throw new Error('Username tidak ditemukan');
        }
        
        const usernameData = await response.json();
        if (!usernameData || !usernameData.email) {
          throw new Error('Username tidak ditemukan');
        }
        
        emailToUse = usernameData.email;
        console.log('✓ Username found, email:', emailToUse);
      }
      
      const userCredential = await signInWithEmailAndPassword(auth, emailToUse, password);
      console.log('✓ Login successful:', userCredential.user.email);
      
      onLoginSuccess();
    } catch (error: any) {
      console.error('Login error:', error);
      console.error('Error code:', error?.code);
      console.error('Error message:', error?.message);
      
      let errorMessage = 'Terjadi kesalahan';
      const errorCode = error?.code || '';
      const errorMsg = error?.message || '';
      
      // Check if it's actually a network error
      const isNetworkError = 
        errorCode === 'auth/network-request-failed' ||
        errorMsg?.toLowerCase().includes('network') ||
        errorMsg?.toLowerCase().includes('cannot connect') ||
        errorMsg?.toLowerCase().includes('offline');
      
      switch (errorCode) {
        case 'auth/invalid-email':
          errorMessage = 'Format email tidak valid';
          break;
        case 'auth/user-not-found':
          errorMessage = 'Username/email belum terdaftar';
          break;
        case 'auth/wrong-password':
          errorMessage = 'Password salah';
          break;
        case 'auth/invalid-credential':
          errorMessage = 'Username/email atau password salah';
          break;
        case 'auth/too-many-requests':
          errorMessage = 'Terlalu banyak percobaan login. Coba lagi nanti';
          break;
        case 'auth/network-request-failed':
          errorMessage = 'Koneksi internet gagal. Periksa koneksi Anda';
          break;
        default:
          if (errorMsg === 'Username tidak ditemukan') {
            errorMessage = 'Username tidak terdaftar';
          } else if (isNetworkError) {
            errorMessage = 'Koneksi internet gagal. Periksa koneksi Anda';
          } else {
            // Fallback to error message or code
            errorMessage = error?.message || Error: ${errorCode} || 'Terjadi kesalahan tidak diketahui';
          }
      }
      Alert.alert('Login Gagal', errorMessage);
    } finally {
      setLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView 
        style={styles.scrollContainer}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={true}
      >
        <View style={styles.content}>
          <Text style={styles.title}>ChatApp</Text>
          <Text style={styles.subtitle}>Masuk ke Akun Anda</Text>

          <View style={styles.form}>
          <Text style={styles.label}>Username atau Email</Text>
          <TextInput
            style={styles.input}
            placeholder="username atau email@contoh.com"
            placeholderTextColor="#999"
            value={emailOrUsername}
            onChangeText={setEmailOrUsername}
            keyboardType="email-address"
            editable={!loading}
            autoCapitalize="none"
          />

          <Text style={styles.label}>Password</Text>
          <TextInput
            style={styles.input}
            placeholder="Masukkan password"
            placeholderTextColor="#999"
            value={password}
            onChangeText={setPassword}
            secureTextEntry
            editable={!loading}
          />

          <TouchableOpacity
            style={[styles.loginButton, loading && styles.loginButtonDisabled]}
            onPress={handleLogin}
            disabled={loading}
          >
            {loading ? (
              <ActivityIndicator size="small" color="#fff" />
            ) : (
              <Text style={styles.loginButtonText}>Masuk</Text>
            )}
          </TouchableOpacity>

          <View style={styles.divider}>
            <View style={styles.dividerLine} />
            <Text style={styles.dividerText}>atau</Text>
            <View style={styles.dividerLine} />
          </View>

          <TouchableOpacity
            style={styles.registerButton}
            onPress={onNavigateToRegister}
            disabled={loading}
          >
            <Text style={styles.registerButtonText}>Buat Akun Baru</Text>
          </TouchableOpacity>
        </View>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f5f5f5',
  },
  scrollContainer: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingHorizontal: 20,
    paddingVertical: 20,
  },
  content: {
    justifyContent: 'center',
    paddingHorizontal: 0,
  },
  title: {
    fontSize: 28,
    fontWeight: 'bold',
    color: '#3498db',
    marginBottom: 8,
    textAlign: 'center',
  },
  subtitle: {
    fontSize: 14,
    color: '#666',
    marginBottom: 40,
    textAlign: 'center',
  },
  form: {
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  label: {
    fontSize: 14,
    fontWeight: '600',
    color: '#333',
    marginBottom: 8,
  },
  input: {
    borderWidth: 1,
    borderColor: '#ddd',
    borderRadius: 8,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 14,
    marginBottom: 20,
    color: '#000',
  },
  loginButton: {
    backgroundColor: '#3498db',
    borderRadius: 8,
    paddingVertical: 14,
    alignItems: 'center',
    marginBottom: 16,
  },
  loginButtonDisabled: {
    opacity: 0.6,
  },
  loginButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: 'bold',
  },
  divider: {
    flexDirection: 'row',
    alignItems: 'center',
    marginVertical: 16,
  },
  dividerLine: {
    flex: 1,
    height: 1,
    backgroundColor: '#ddd',
  },
  dividerText: {
    marginHorizontal: 10,
    color: '#999',
    fontSize: 12,
  },
  registerButton: {
    borderWidth: 2,
    borderColor: '#3498db',
    borderRadius: 8,
    paddingVertical: 12,
    alignItems: 'center',
  },
  registerButtonText: {
    color: '#3498db',
    fontSize: 14,
    fontWeight: 'bold',
  },
});