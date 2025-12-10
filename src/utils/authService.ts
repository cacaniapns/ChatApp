import AsyncStorage from '@react-native-async-storage/async-storage';
import auth from '@react-native-firebase/auth';

// Cache user session di AsyncStorage untuk offline access
const AUTH_CACHE_KEY = '@chatapp_auth_session';

export interface CachedAuthSession {
  uid: string;
  email: string;
  displayName: string;
  lastLoginTime: number;
}

/**
 * Save auth session locally untuk offline use
 */
export const cacheAuthSession = async (user: any): Promise<void> => {
  try {
    const session: CachedAuthSession = {
      uid: user.uid,
      email: user.email || '',
      displayName: user.displayName || 'User',
      lastLoginTime: Date.now(),
    };
    
    await AsyncStorage.setItem(AUTH_CACHE_KEY, JSON.stringify(session));
    console.log('✓ Auth session cached:', session.email);
  } catch (error) {
    console.error('Failed to cache auth session:', error);
  }
};

/**
 * Load cached auth session (untuk offline mode)
 */
export const loadCachedAuthSession = async (): Promise<CachedAuthSession | null> => {
  try {
    const cached = await AsyncStorage.getItem(AUTH_CACHE_KEY);
    if (cached) {
      const session: CachedAuthSession = JSON.parse(cached);
      console.log('✓ Loaded cached auth session:', session.email);
      return session;
    }
    return null;
  } catch (error) {
    console.error('Failed to load cached auth session:', error);
    return null;
  }
};

/**
 * Clear cached auth session (on logout) */
export const clearCachedAuthSession = async (): Promise<void> => {
  try {
    await AsyncStorage.removeItem(AUTH_CACHE_KEY);
    console.log('✓ Auth session cleared');
  } catch (error) {
    console.error('Failed to clear auth session:', error);
  }
};

/**
 * Check if session is still valid (not too old)
 * Sessions valid for 30 days
 */
export const isSessionValid = (session: CachedAuthSession): boolean => {
  const thirtyDaysMs = 30 * 24 * 60 * 60 * 1000;
  const age = Date.now() - session.lastLoginTime;
  return age < thirtyDaysMs;
};