import React, { useRef } from 'react'
import type { CharacterId } from '../game/entities/Player'
import type { AuthUserSummary } from '../services/authService'

interface ControlsOverlayProps {
  isLocked: boolean
  selectedCharacter: CharacterId
  onSelectCharacter: (id: CharacterId) => void
  onRequestLock: (forceTouchMode?: boolean) => void
  onResetPosition?: () => void
  authUser?: AuthUserSummary | null
  onOpenAuth?: () => void
  onOpenFeedback?: () => void
  onOpenSettings?: () => void
  isTouchDevice?: boolean
}

export const ControlsOverlay: React.FC<ControlsOverlayProps> = ({
  isLocked,
  selectedCharacter,
  onSelectCharacter,
  onRequestLock,
  onResetPosition,
  authUser,
  onOpenAuth,
  onOpenFeedback,
  onOpenSettings,
  isTouchDevice,
}) => {
  const lastTouchRef = useRef(false)
  if (isLocked) {
    return (
      <>
        {/* Subtle center reticle */}
        <div className="reticle">
          <div className="reticle-dot" />
        </div>

        {/* Minimalist in-game controls reminder */}
        <div className="controls-hint-bar">
          <span className="character-active-tag">
            Playing as: <strong>{selectedCharacter === 'aarav' ? 'Aarav' : 'Ananya'}</strong>
          </span>
          <span><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> Move</span>
          <span><kbd>Mouse</kbd> Look</span>
          <span><kbd>Shift</kbd> Sprint</span>
          <span><kbd>Space</kbd> Jump</span>
          <span><kbd>F</kbd> Interact</span>
          <span><kbd>Esc</kbd> Pause</span>
        </div>
      </>
    )
  }

  return (
    <div
      className="pause-overlay"
      onPointerDown={e => {
        lastTouchRef.current = e.pointerType === 'touch'
      }}
      onTouchStart={() => {
        lastTouchRef.current = true
      }}
      onClick={() => onRequestLock(lastTouchRef.current || Boolean(isTouchDevice))}
    >
      <div className="pause-modal" onClick={e => e.stopPropagation()}>
        <div className="game-badge">M0 PLAYABLE PROTOTYPE</div>
        <h1 className="game-title">CONQUER THE CITY</h1>
        <p className="game-subtitle">Third-Person Open-World Action Adventure • Indian-Inspired Metropolis</p>

        {/* CHARACTER SELECTION SECTION */}
        <div className="character-selection-section">
          <div className="selection-header">
            <span className="selection-title">CHOOSE YOUR PROTAGONIST</span>
            <span className="selection-subtext">Both characters share full progression, movement mechanics, and physics parity</span>
          </div>

          <div className="character-cards-grid">
            {/* AARAV CARD */}
            <div
              className={`character-card ${selectedCharacter === 'aarav' ? 'selected aarav-active' : ''}`}
              onClick={() => onSelectCharacter('aarav')}
              role="button"
              tabIndex={0}
              onKeyDown={e => {
                if (e.key === 'Enter' || e.key === ' ') onSelectCharacter('aarav')
              }}
            >
              <div className="char-badge-row">
                <span className="char-gender-badge male">MALE LEAD</span>
                {selectedCharacter === 'aarav' && <span className="char-active-indicator">SELECTED</span>}
              </div>

              <div className="char-portrait-container">
                <img
                  src="/images/characters/aarav-selection.png"
                  alt="Aarav - Tactical Enforcer"
                  className="char-portrait-img"
                  loading="eager"
                  onError={e => {
                    // Fallback to previous render if needed
                    e.currentTarget.src = '/models/aarav_idle_front.png'
                  }}
                />
              </div>

              <div className="char-info">
                <h3 className="char-name">Aarav</h3>
                <span className="char-role">Tactical Enforcer & Driver</span>
                <p className="char-bio">
                  Calculated, steadfast operator with deep ties to the underground automotive network and waterfront district.
                </p>
                <div className="char-stats-mini">
                  <span className="mini-stat">Linen Shirt & Denim</span>
                  <span className="mini-stat">Balanced Stature (1.82m)</span>
                </div>
              </div>
            </div>

            {/* ANANYA CARD */}
            <div
              className={`character-card ${selectedCharacter === 'ananya' ? 'selected ananya-active' : ''}`}
              onClick={() => onSelectCharacter('ananya')}
              role="button"
              tabIndex={0}
              onKeyDown={e => {
                if (e.key === 'Enter' || e.key === ' ') onSelectCharacter('ananya')
              }}
            >
              <div className="char-badge-row">
                <span className="char-gender-badge female">FEMALE LEAD</span>
                {selectedCharacter === 'ananya' && <span className="char-active-indicator">SELECTED</span>}
              </div>

              <div className="char-portrait-container">
                <img
                  src="/images/characters/ananya-selection.png"
                  alt="Ananya - Operations Architect"
                  className="char-portrait-img"
                  loading="eager"
                  onError={e => {
                    // Fallback to previous render if needed
                    e.currentTarget.src = '/models/ananya_idle_front.png'
                  }}
                />
              </div>

              <div className="char-info">
                <h3 className="char-name">Ananya</h3>
                <span className="char-role">Street-Smart Operations Architect</span>
                <p className="char-bio">
                  Sharp tactical strategist and logistics mastermind with unmatched street agility and district connections.
                </p>
                <div className="char-stats-mini">
                  <span className="mini-stat">Tactical Olive & Cargo</span>
                  <span className="mini-stat">Agile Stature (1.72m)</span>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* CONTROLS GUIDE GRID */}
        <div className="controls-grid" data-testid="controls-grid">
          {isTouchDevice ? (
            <>
              <div className="control-card">
                <span className="control-key">Left Joystick</span>
                <span className="control-desc">Move &amp; Sprint</span>
              </div>
              <div className="control-card">
                <span className="control-key">Right Drag</span>
                <span className="control-desc">Drag Camera Area</span>
              </div>
              <div className="control-card">
                <span className="control-key">Use</span>
                <span className="control-desc">Interact &amp; Vehicles</span>
              </div>
              <div className="control-card">
                <span className="control-key">Jump</span>
                <span className="control-desc">Tap Jump &amp; Brake</span>
              </div>
              <div className="control-card">
                <span className="control-key">Hit • Dodge</span>
                <span className="control-desc">Combat &amp; Block</span>
              </div>
              <div className="control-card">
                <span className="control-key">Pause</span>
                <span className="control-desc">Tap Pause</span>
              </div>
            </>
          ) : (
            <>
              <div className="control-card">
                <span className="control-key">W A S D</span>
                <span className="control-desc">Walk &amp; Strafe</span>
              </div>
              <div className="control-card">
                <span className="control-key">Mouse Move</span>
                <span className="control-desc">Orbit Camera</span>
              </div>
              <div className="control-card">
                <span className="control-key">Shift</span>
                <span className="control-desc">Hold to Sprint</span>
              </div>
              <div className="control-card">
                <span className="control-key">Space</span>
                <span className="control-desc">Jump &amp; Ledge Climb</span>
              </div>
              <div className="control-card">
                <span className="control-key">F</span>
                <span className="control-desc">Hand Gesture</span>
              </div>
              <div className="control-card">
                <span className="control-key">Esc</span>
                <span className="control-desc">Release Mouse</span>
              </div>
            </>
          )}
        </div>

        <div className="features-note">
          <span>Shared Locomotion & Physics Parity</span> •
          <span>Intel iGPU Optimized</span> •
          <span>Single-Model Memory Conservation</span>
        </div>

        <div className="action-buttons">
          <button
            className="primary-btn pulse-glow"
            onPointerDown={e => {
              lastTouchRef.current = e.pointerType === 'touch'
            }}
            onTouchStart={() => {
              lastTouchRef.current = true
            }}
            onClick={() => onRequestLock(lastTouchRef.current || Boolean(isTouchDevice))}
          >
            {isTouchDevice ? `PLAY AS ${selectedCharacter.toUpperCase()}` : `PLAY AS ${selectedCharacter.toUpperCase()} & LOCK MOUSE`}
          </button>
          {onResetPosition && (
            <button className="secondary-btn" onClick={onResetPosition}>
              Reset to Spawn
            </button>
          )}
          {onOpenAuth && (
            <button className="secondary-btn" onClick={onOpenAuth}>
              {authUser ? `Account: ${authUser.displayName || authUser.email || 'Signed In'}` : 'Sign In (Optional)'}
            </button>
          )}
          {onOpenSettings && (
            <button className="secondary-btn" onClick={onOpenSettings} data-testid="controls-settings-btn">
              Settings
            </button>
          )}
          {onOpenFeedback && (
            <button className="secondary-btn" onClick={onOpenFeedback}>
              Send Feedback
            </button>
          )}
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
