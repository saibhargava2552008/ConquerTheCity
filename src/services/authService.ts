import {
  createUserWithEmailAndPassword,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  type User,
} from 'firebase/auth'
import { getFirebaseAuth } from './firebase'

export interface AuthUserSummary {
  uid: string
  email: string | null
  displayName: string | null
  providerId: string
}

function toSummary(user: User): AuthUserSummary {
  return {
    uid: user.uid,
    email: user.email,
    displayName: user.displayName || (user.email ? user.email.split('@')[0] : null),
    providerId: user.providerData[0]?.providerId || 'password',
  }
}

function formatAuthError(err: unknown): string {
  const code = (err as { code?: string })?.code || ''
  switch (code) {
    case 'auth/invalid-email':
      return 'Please enter a valid email address.'
    case 'auth/user-disabled':
      return 'This account has been disabled.'
    case 'auth/user-not-found':
    case 'auth/wrong-password':
    case 'auth/invalid-credential':
      return 'Invalid email or password.'
    case 'auth/email-already-in-use':
      return 'An account with this email already exists.'
    case 'auth/weak-password':
      return 'Password must be at least 6 characters.'
    case 'auth/popup-closed-by-user':
      return 'Google sign-in popup was closed before completing.'
    case 'auth/network-request-failed':
      return 'Network error while contacting Firebase Authentication.'
    default:
      return err instanceof Error ? err.message : 'Authentication failed.'
  }
}

export function subscribeToAuthState(callback: (user: AuthUserSummary | null) => void): () => void {
  const auth = getFirebaseAuth()
  if (!auth) {
    callback(null)
    return () => {}
  }
  return onAuthStateChanged(auth, user => {
    callback(user ? toSummary(user) : null)
  })
}

export async function signInWithGoogle(): Promise<AuthUserSummary> {
  const auth = getFirebaseAuth()
  if (!auth) {
    throw new Error('Firebase Authentication is not configured. You can continue playing as Guest.')
  }
  try {
    const provider = new GoogleAuthProvider()
    const cred = await signInWithPopup(auth, provider)
    return toSummary(cred.user)
  } catch (err) {
    throw new Error(formatAuthError(err))
  }
}

export async function registerWithEmail(
  email: string,
  password: string,
  displayName?: string
): Promise<AuthUserSummary> {
  const auth = getFirebaseAuth()
  if (!auth) {
    throw new Error('Firebase Authentication is not configured. You can continue playing as Guest.')
  }
  const cleanEmail = email.trim()
  if (!cleanEmail || !password) {
    throw new Error('Email and password are required.')
  }
  try {
    const cred = await createUserWithEmailAndPassword(auth, cleanEmail, password)
    const cleanName = displayName?.trim()
    if (cleanName) {
      await updateProfile(cred.user, { displayName: cleanName.slice(0, 80) })
    }
    return toSummary(cred.user)
  } catch (err) {
    throw new Error(formatAuthError(err))
  }
}

export async function loginWithEmail(email: string, password: string): Promise<AuthUserSummary> {
  const auth = getFirebaseAuth()
  if (!auth) {
    throw new Error('Firebase Authentication is not configured. You can continue playing as Guest.')
  }
  const cleanEmail = email.trim()
  if (!cleanEmail || !password) {
    throw new Error('Email and password are required.')
  }
  try {
    const cred = await signInWithEmailAndPassword(auth, cleanEmail, password)
    return toSummary(cred.user)
  } catch (err) {
    throw new Error(formatAuthError(err))
  }
}

export async function signOutUser(): Promise<void> {
  const auth = getFirebaseAuth()
  if (!auth) return
  await signOut(auth)
}
