import { getApp, getApps, initializeApp, type FirebaseApp, type FirebaseOptions } from 'firebase/app'
import { getAuth, type Auth } from 'firebase/auth'
import { getFirestore, type Firestore } from 'firebase/firestore'

function readEnv(key: string): string {
  try {
    const env = (import.meta as unknown as { env?: Record<string, string | undefined> }).env
    return (env?.[key] || '').trim()
  } catch {
    return ''
  }
}

function isRealValue(val: string): boolean {
  return Boolean(val) && !val.startsWith('your_')
}

export function getFirebaseConfig(): FirebaseOptions | null {
  const apiKey = readEnv('VITE_FIREBASE_API_KEY')
  const authDomain = readEnv('VITE_FIREBASE_AUTH_DOMAIN')
  const projectId = readEnv('VITE_FIREBASE_PROJECT_ID')
  const storageBucket = readEnv('VITE_FIREBASE_STORAGE_BUCKET')
  const messagingSenderId = readEnv('VITE_FIREBASE_MESSAGING_SENDER_ID')
  const appId = readEnv('VITE_FIREBASE_APP_ID')

  if (!isRealValue(apiKey) || !isRealValue(projectId) || !isRealValue(appId)) {
    return null
  }

  return {
    apiKey,
    authDomain: authDomain || `${projectId}.firebaseapp.com`,
    projectId,
    storageBucket: storageBucket || undefined,
    messagingSenderId: isRealValue(messagingSenderId) ? messagingSenderId : undefined,
    appId,
  }
}

export function isFirebaseConfigured(): boolean {
  return getFirebaseConfig() !== null
}

let cachedApp: FirebaseApp | null = null
let cachedAuth: Auth | null = null
let cachedDb: Firestore | null = null
let initAttempted = false

export function getFirebaseApp(): FirebaseApp | null {
  if (cachedApp) return cachedApp
  if (initAttempted) return null
  initAttempted = true

  const config = getFirebaseConfig()
  if (!config) return null

  try {
    cachedApp = getApps().length > 0 ? getApp() : initializeApp(config)
    return cachedApp
  } catch (err) {
    console.warn('[Firebase] Initialization failed; running in offline/guest mode:', err)
    return null
  }
}

export function getFirebaseAuth(): Auth | null {
  if (cachedAuth) return cachedAuth
  const app = getFirebaseApp()
  if (!app) return null
  try {
    cachedAuth = getAuth(app)
    return cachedAuth
  } catch (err) {
    console.warn('[Firebase] Auth initialization failed:', err)
    return null
  }
}

export function getFirebaseDb(): Firestore | null {
  if (cachedDb) return cachedDb
  const app = getFirebaseApp()
  if (!app) return null
  try {
    cachedDb = getFirestore(app)
    return cachedDb
  } catch (err) {
    console.warn('[Firebase] Firestore initialization failed:', err)
    return null
  }
}
