import React, { useEffect, useState } from 'react'
import type { Engine } from '../game/core/Engine'
import type { QualitySettings } from '../game/performance/QualityManager'
import type { AuthUserSummary } from '../services/authService'

interface SettingsModalProps {
  open: boolean
  engine: Engine | null
  authUser: AuthUserSummary | null
  onClose: () => void
  onOpenFeedback: () => void
  onOpenAuth: () => void
}

const backdropStyle: React.CSSProperties = {
  position: 'fixed',
  inset: 0,
  backgroundColor: 'rgba(6, 12, 22, 0.78)',
  backdropFilter: 'blur(6px)',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  zIndex: 78,
  pointerEvents: 'auto',
}

const cardStyle: React.CSSProperties = {
  width: 'min(460px, 92vw)',
  background: 'rgba(13, 21, 34, 0.96)',
  border: '1px solid rgba(255, 255, 255, 0.16)',
  borderRadius: '14px',
  padding: '22px 24px',
  color: '#f1f5f9',
  fontFamily: 'system-ui, -apple-system, sans-serif',
  boxShadow: '0 24px 60px rgba(0,0,0,0.65)',
}

const sectionStyle: React.CSSProperties = {
  background: 'rgba(255, 255, 255, 0.04)',
  border: '1px solid rgba(255, 255, 255, 0.1)',
  borderRadius: '10px',
  padding: '12px 14px',
  marginBottom: '12px',
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  open,
  engine,
  authUser,
  onClose,
  onOpenFeedback,
  onOpenAuth,
}) => {
  const [preset, setPreset] = useState<QualitySettings['preset']>('medium')

  useEffect(() => {
    if (!open || !engine) return
    setPreset(engine.qualityManager.getSettings().preset)
  }, [open, engine])

  if (!open) return null

  const handlePreset = (next: 'low' | 'medium' | 'high') => {
    if (!engine) return
    engine.qualityManager.setPreset(next)
    setPreset(engine.qualityManager.getSettings().preset)
  }

  return (
    <div style={backdropStyle} onClick={onClose} data-testid="settings-modal">
      <div style={cardStyle} onClick={e => e.stopPropagation()}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px' }}>
          <div>
            <div style={{ fontSize: '11px', letterSpacing: '1.2px', color: '#00f5d4', fontWeight: 700 }}>
              GAME SETTINGS
            </div>
            <h2 style={{ margin: '2px 0 0', fontSize: '20px' }}>Settings</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            style={{
              background: 'rgba(255,255,255,0.08)',
              border: '1px solid rgba(255,255,255,0.18)',
              color: '#cbd5e1',
              borderRadius: '8px',
              padding: '6px 10px',
              cursor: 'pointer',
              fontSize: '12px',
            }}
          >
            Close
          </button>
        </div>

        {/* Graphics Quality */}
        <div style={sectionStyle}>
          <div style={{ fontSize: '12px', fontWeight: 700, color: '#cbd5e1', marginBottom: '8px' }}>
            Graphics Quality Preset
          </div>
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            {(['low', 'medium', 'high'] as const).map(p => (
              <button
                key={p}
                type="button"
                onClick={() => handlePreset(p)}
                style={{
                  padding: '7px 14px',
                  borderRadius: '8px',
                  border: preset === p ? '1px solid #00f5d4' : '1px solid rgba(255,255,255,0.18)',
                  background: preset === p ? 'rgba(0, 245, 212, 0.18)' : 'rgba(255,255,255,0.06)',
                  color: preset === p ? '#00f5d4' : '#e2e8f0',
                  fontWeight: 700,
                  fontSize: '12px',
                  cursor: 'pointer',
                  textTransform: 'uppercase',
                }}
              >
                {p}
              </button>
            ))}
          </div>
        </div>

        {/* Account */}
        <div style={sectionStyle}>
          <div style={{ fontSize: '12px', fontWeight: 700, color: '#cbd5e1', marginBottom: '6px' }}>
            Player Account (Optional)
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px' }}>
            <span style={{ fontSize: '13px', color: '#94a3b8' }}>
              {authUser ? `Signed in: ${authUser.displayName || authUser.email || 'Player'}` : 'Playing as Guest (Local Save)'}
            </span>
            <button
              type="button"
              onClick={() => {
                onClose()
                onOpenAuth()
              }}
              style={{
                padding: '7px 12px',
                borderRadius: '8px',
                border: '1px solid rgba(255,255,255,0.2)',
                background: 'rgba(255,255,255,0.08)',
                color: '#e2e8f0',
                fontSize: '12px',
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              {authUser ? 'Account' : 'Sign In'}
            </button>
          </div>
        </div>

        {/* Feedback */}
        <div style={sectionStyle}>
          <div style={{ fontSize: '12px', fontWeight: 700, color: '#ffd166', marginBottom: '6px' }}>
            Player Feedback
          </div>
          <p style={{ margin: '0 0 10px', fontSize: '12px', color: '#94a3b8', lineHeight: 1.4 }}>
            Found a bug or have suggestions for Seaview Town? Feedback is open to both Guest and signed-in players.
          </p>
          <button
            type="button"
            onClick={() => {
              onClose()
              onOpenFeedback()
            }}
            data-testid="settings-send-feedback-btn"
            style={{
              width: '100%',
              padding: '10px 14px',
              borderRadius: '8px',
              border: '1px solid rgba(255, 183, 3, 0.45)',
              background: 'rgba(255, 183, 3, 0.16)',
              color: '#ffd166',
              fontSize: '13px',
              fontWeight: 700,
              cursor: 'pointer',
            }}
          >
            Send Feedback
          </button>
        </div>
      </div>
    </div>
  )
}
