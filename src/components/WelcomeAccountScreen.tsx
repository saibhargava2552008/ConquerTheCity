import React from 'react'
import type { AuthUserSummary } from '../services/authService'

interface WelcomeAccountScreenProps {
  authUser: AuthUserSummary | null
  onChooseSignIn: () => void
  onContinueAsGuest: () => void
}

export const WelcomeAccountScreen: React.FC<WelcomeAccountScreenProps> = ({
  authUser,
  onChooseSignIn,
  onContinueAsGuest,
}) => {
  return (
    <div className="pause-overlay" data-testid="welcome-account-screen">
      <div className="pause-modal" style={{ maxWidth: '680px' }} onClick={e => e.stopPropagation()}>
        <div className="game-badge">SEAVIEW TOWN • OPEN-WORLD ACTION ADVENTURE</div>
        <h1 className="game-title">CONQUER THE CITY</h1>
        <p className="game-subtitle" style={{ marginBottom: '18px' }}>
          Choose how you want to enter Seaview Town. Signing in is completely optional — your local save data and guest progress are always preserved.
        </p>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))',
            gap: '16px',
            marginBottom: '18px',
          }}
        >
          {/* Option 1: Sign In */}
          <div
            style={{
              background: 'linear-gradient(180deg, rgba(0, 245, 212, 0.12), rgba(13, 21, 34, 0.9))',
              border: '1px solid rgba(0, 245, 212, 0.45)',
              borderRadius: '14px',
              padding: '18px',
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'space-between',
              gap: '14px',
              textAlign: 'left',
            }}
          >
            <div>
              <div style={{ fontSize: '11px', fontWeight: 700, letterSpacing: '1px', color: '#00f5d4', marginBottom: '6px' }}>
                OPTIONAL ACCOUNT
              </div>
              <h2 style={{ margin: '0 0 8px', fontSize: '20px', color: '#f8fafc' }}>
                {authUser ? 'Signed In Account' : 'Sign In'}
              </h2>
              <p style={{ margin: 0, fontSize: '13px', lineHeight: 1.5, color: '#cbd5e1' }}>
                {authUser
                  ? `Signed in as ${authUser.displayName || authUser.email || 'Player'}. Continue with your account or manage it before character selection.`
                  : 'Sign in with Google or Email/Password. Your existing local Seaview Town save data stays intact.'}
              </p>
            </div>
            <button
              type="button"
              className="primary-btn"
              style={{ width: '100%', padding: '12px 16px' }}
              onClick={onChooseSignIn}
              data-testid="welcome-signin-btn"
            >
              {authUser ? 'Continue / Manage Account' : 'Sign In (Google / Email)'}
            </button>
          </div>

          {/* Option 2: Continue as Guest */}
          <div
            style={{
              background: 'linear-gradient(180deg, rgba(255, 183, 3, 0.12), rgba(13, 21, 34, 0.9))',
              border: '1px solid rgba(255, 183, 3, 0.45)',
              borderRadius: '14px',
              padding: '18px',
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'space-between',
              gap: '14px',
              textAlign: 'left',
            }}
          >
            <div>
              <div style={{ fontSize: '11px', fontWeight: 700, letterSpacing: '1px', color: '#ffd166', marginBottom: '6px' }}>
                NO ACCOUNT REQUIRED
              </div>
              <h2 style={{ margin: '0 0 8px', fontSize: '20px', color: '#f8fafc' }}>Continue as Guest</h2>
              <p style={{ margin: 0, fontSize: '13px', lineHeight: 1.5, color: '#cbd5e1' }}>
                Play immediately without signing in. All missions, XP, and city progress are saved locally on this device.
              </p>
            </div>
            <button
              type="button"
              className="primary-btn"
              style={{
                width: '100%',
                padding: '12px 16px',
                background: 'linear-gradient(135deg, #ffb703, #fb8500)',
                color: '#08101c',
              }}
              onClick={onContinueAsGuest}
              data-testid="welcome-guest-btn"
            >
              Continue as Guest
            </button>
          </div>
        </div>

        <div className="features-note" style={{ marginTop: 0 }}>
          <span>Signing in is optional</span> • <span>Guest progress preserved</span> • <span>Next: Character Selection</span>
        </div>

        <footer
          aria-label="Game Information"
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            justifyContent: 'center',
            gap: '14px',
            fontSize: '12px',
            marginTop: '2px',
          }}
        >
          <a href="/about.html" style={{ color: '#94a3b8', textDecoration: 'none' }}>About</a>
          <a href="/privacy.html" style={{ color: '#94a3b8', textDecoration: 'none' }}>Privacy</a>
          <a href="/terms.html" style={{ color: '#94a3b8', textDecoration: 'none' }}>Terms</a>
          <a href="/contact.html" style={{ color: '#94a3b8', textDecoration: 'none' }}>Contact</a>
        </footer>
      </div>
    </div>
  )
}
