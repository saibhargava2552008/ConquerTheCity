import React, { useState } from 'react'
import { isFirebaseConfigured } from '../services/firebase'
import {
  loginWithEmail,
  registerWithEmail,
  signInWithGoogle,
  signOutUser,
  type AuthUserSummary,
} from '../services/authService'

interface AuthModalProps {
  open: boolean
  user: AuthUserSummary | null
  onClose: () => void
  onSuccess?: () => void
}

const backdropStyle: React.CSSProperties = {
  position: 'fixed',
  inset: 0,
  backgroundColor: 'rgba(6, 12, 22, 0.78)',
  backdropFilter: 'blur(6px)',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  zIndex: 80,
  pointerEvents: 'auto',
}

const cardStyle: React.CSSProperties = {
  width: 'min(440px, 92vw)',
  background: 'rgba(13, 21, 34, 0.96)',
  border: '1px solid rgba(255,255,255,0.16)',
  borderRadius: '14px',
  padding: '22px 24px',
  color: '#f1f5f9',
  fontFamily: 'system-ui, -apple-system, sans-serif',
  boxShadow: '0 24px 60px rgba(0,0,0,0.65)',
}

const inputStyle: React.CSSProperties = {
  width: '100%',
  boxSizing: 'border-box',
  padding: '9px 11px',
  borderRadius: '8px',
  border: '1px solid rgba(255,255,255,0.18)',
  background: 'rgba(255,255,255,0.06)',
  color: '#f8fafc',
  fontSize: '13px',
  marginBottom: '10px',
}

export const AuthModal: React.FC<AuthModalProps> = ({ open, user, onClose, onSuccess }) => {
  const [mode, setMode] = useState<'login' | 'register'>('login')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [displayName, setDisplayName] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  if (!open) return null
  const configured = isFirebaseConfigured()

  const handleGoogle = async () => {
    setError(null)
    setBusy(true)
    try {
      await signInWithGoogle()
      onSuccess?.()
      onClose()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Google sign-in failed.')
    } finally {
      setBusy(false)
    }
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    setBusy(true)
    try {
      if (mode === 'login') {
        await loginWithEmail(email, password)
      } else {
        await registerWithEmail(email, password, displayName)
      }
      onSuccess?.()
      onClose()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed.')
    } finally {
      setBusy(false)
    }
  }

  const handleSignOut = async () => {
    setError(null)
    setBusy(true)
    try {
      await signOutUser()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign-out failed.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div style={backdropStyle}>
      <div style={cardStyle}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
          <div>
            <div style={{ fontSize: '11px', fontWeight: 700, letterSpacing: '1.2px', color: '#00f5d4' }}>
              OPTIONAL PLAYER ACCOUNT
            </div>
            <h2 style={{ margin: '2px 0 0', fontSize: '20px' }}>
              {user ? 'Account Connected' : mode === 'login' ? 'Sign In' : 'Create Account'}
            </h2>
          </div>
          <button
            onClick={onClose}
            style={{
              background: 'rgba(255,255,255,0.08)',
              border: '1px solid rgba(255,255,255,0.18)',
              color: '#e2e8f0',
              borderRadius: '8px',
              padding: '6px 12px',
              cursor: 'pointer',
              fontSize: '12px',
            }}
          >
            Continue as Guest
          </button>
        </div>

        <p style={{ fontSize: '12px', color: '#94a3b8', marginBottom: '14px', lineHeight: 1.45 }}>
          Signing in is optional. Your local Seaview Town save progress is preserved on this device when you sign in.
        </p>

        {!configured && (
          <div style={{ background: 'rgba(255, 183, 3, 0.12)', border: '1px solid rgba(255, 183, 3, 0.4)', borderRadius: '8px', padding: '10px 12px', fontSize: '12px', color: '#fde68a', marginBottom: '12px' }}>
            Firebase credentials are not configured in <code>.env</code>. You can continue playing normally as Guest.
          </div>
        )}

        {error && (
          <div style={{ background: 'rgba(255, 89, 94, 0.14)', border: '1px solid rgba(255, 89, 94, 0.45)', borderRadius: '8px', padding: '9px 11px', fontSize: '12px', color: '#fca5a5', marginBottom: '12px' }}>
            {error}
          </div>
        )}

        {user ? (
          <div>
            <div style={{ background: 'rgba(255,255,255,0.05)', borderRadius: '8px', padding: '12px', marginBottom: '14px' }}>
              <div style={{ fontWeight: 700, fontSize: '15px' }}>{user.displayName || 'Player'}</div>
              {user.email && <div style={{ fontSize: '12px', color: '#94a3b8', marginTop: '2px' }}>{user.email}</div>}
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: '10px' }}>
              <button
                onClick={handleSignOut}
                disabled={busy}
                style={{
                  background: 'rgba(255, 89, 94, 0.18)',
                  border: '1px solid rgba(255, 89, 94, 0.45)',
                  color: '#fca5a5',
                  borderRadius: '8px',
                  padding: '9px 14px',
                  cursor: 'pointer',
                  fontWeight: 600,
                }}
              >
                Sign Out
              </button>
              <button
                onClick={onClose}
                style={{
                  background: 'linear-gradient(135deg, #00f5d4, #00bbf9)',
                  border: 'none',
                  color: '#07111e',
                  borderRadius: '8px',
                  padding: '9px 18px',
                  cursor: 'pointer',
                  fontWeight: 700,
                }}
              >
                Back to Game
              </button>
            </div>
          </div>
        ) : (
          <div>
            <button
              type="button"
              onClick={handleGoogle}
              disabled={busy || !configured}
              style={{
                width: '100%',
                padding: '10px 14px',
                borderRadius: '8px',
                border: '1px solid rgba(255,255,255,0.2)',
                background: 'rgba(255,255,255,0.1)',
                color: '#fff',
                fontWeight: 700,
                cursor: configured ? 'pointer' : 'not-allowed',
                opacity: configured ? 1 : 0.5,
                marginBottom: '12px',
              }}
            >
              Continue with Google
            </button>

            <div style={{ display: 'flex', gap: '8px', marginBottom: '12px' }}>
              {(['login', 'register'] as const).map(m => (
                <button
                  key={m}
                  type="button"
                  onClick={() => { setMode(m); setError(null) }}
                  style={{
                    flex: 1,
                    padding: '7px',
                    borderRadius: '7px',
                    border: '1px solid',
                    borderColor: mode === m ? '#00f5d4' : 'rgba(255,255,255,0.14)',
                    background: mode === m ? 'rgba(0, 245, 212, 0.15)' : 'rgba(255,255,255,0.04)',
                    color: '#e2e8f0',
                    fontWeight: 600,
                    fontSize: '12px',
                    cursor: 'pointer',
                  }}
                >
                  {m === 'login' ? 'Email Login' : 'Register'}
                </button>
              ))}
            </div>

            <form onSubmit={handleSubmit}>
              {mode === 'register' && (
                <input
                  type="text"
                  placeholder="Display Name (optional)"
                  value={displayName}
                  maxLength={80}
                  onChange={e => setDisplayName(e.target.value)}
                  style={inputStyle}
                />
              )}
              <input
                type="email"
                placeholder="Email address"
                value={email}
                required
                onChange={e => setEmail(e.target.value)}
                style={inputStyle}
              />
              <input
                type="password"
                placeholder="Password (min 6 characters)"
                value={password}
                required
                minLength={6}
                onChange={e => setPassword(e.target.value)}
                style={inputStyle}
              />
              <button
                type="submit"
                disabled={busy || !configured}
                style={{
                  width: '100%',
                  padding: '10px 14px',
                  borderRadius: '8px',
                  border: 'none',
                  background: 'linear-gradient(135deg, #ffb703, #fb8500)',
                  color: '#0b1320',
                  fontWeight: 700,
                  cursor: configured ? 'pointer' : 'not-allowed',
                  opacity: configured ? 1 : 0.5,
                }}
              >
                {busy ? 'Please wait...' : mode === 'login' ? 'Sign In with Email' : 'Create Account'}
              </button>
            </form>
          </div>
        )}
      </div>
    </div>
  )
}
