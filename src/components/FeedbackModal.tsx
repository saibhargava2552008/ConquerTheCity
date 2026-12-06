import React, { useEffect, useRef, useState } from 'react'
import type { AuthUserSummary } from '../services/authService'
import {
  FEEDBACK_CATEGORIES,
  submitFeedback,
  validateFeedbackInput,
  type FeedbackCategory,
  type FeedbackDraft,
  type FeedbackSubmitResult,
} from '../services/feedbackService'

interface FeedbackModalProps {
  open: boolean
  user: AuthUserSummary | null
  onClose: () => void
  onSubmitFeedback?: (draft: FeedbackDraft) => Promise<FeedbackSubmitResult>
}

const backdropStyle: React.CSSProperties = {
  position: 'fixed',
  inset: 0,
  backgroundColor: 'rgba(6, 12, 22, 0.78)',
  backdropFilter: 'blur(6px)',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  zIndex: 82,
  pointerEvents: 'auto',
}

const cardStyle: React.CSSProperties = {
  width: 'min(520px, 94vw)',
  maxHeight: '88vh',
  overflowY: 'auto',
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
  fontFamily: 'inherit',
}

export const FeedbackModal: React.FC<FeedbackModalProps> = ({
  open,
  user,
  onClose,
  onSubmitFeedback = submitFeedback,
}) => {
  const [rating, setRating] = useState(5)
  const [category, setCategory] = useState<FeedbackCategory>('Overall Rating')
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [contactEmail, setContactEmail] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [successId, setSuccessId] = useState<string | null>(null)
  const autoCloseTimerRef = useRef<number | null>(null)
  const submittingRef = useRef(false)

  const clearAutoCloseTimer = () => {
    if (autoCloseTimerRef.current !== null) {
      clearTimeout(autoCloseTimerRef.current)
      autoCloseTimerRef.current = null
    }
  }

  useEffect(() => {
    if (!open) {
      clearAutoCloseTimer()
      submittingRef.current = false
      setBusy(false)
      setError(null)
      setSuccessId(null)
    }
  }, [open])

  useEffect(() => {
    return () => {
      clearAutoCloseTimer()
    }
  }, [])

  if (!open) return null

  const handleClose = () => {
    clearAutoCloseTimer()
    onClose()
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (submittingRef.current || busy || successId) return

    setError(null)
    setSuccessId(null)

    const draft = {
      rating,
      category,
      title,
      description,
      contactEmail: contactEmail || user?.email || '',
    }

    const validationError = validateFeedbackInput(draft)
    if (validationError) {
      setError(validationError)
      return
    }

    submittingRef.current = true
    setBusy(true)
    try {
      const res = await onSubmitFeedback(draft)
      if (res.ok) {
        setSuccessId(res.id || 'submitted')
        setTitle('')
        setDescription('')
        clearAutoCloseTimer()
        autoCloseTimerRef.current = window.setTimeout(() => {
          autoCloseTimerRef.current = null
          onClose()
        }, 3000)
      } else {
        setError(res.error || 'Could not submit feedback.')
      }
    } finally {
      submittingRef.current = false
      setBusy(false)
    }
  }

  return (
    <div style={backdropStyle}>
      <div style={cardStyle}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
          <div>
            <div style={{ fontSize: '11px', fontWeight: 700, letterSpacing: '1.2px', color: '#ffb703' }}>
              CONQUER THE CITY v1.0
            </div>
            <h2 style={{ margin: '2px 0 0', fontSize: '20px' }}>Send Player Feedback</h2>
          </div>
          <button
            onClick={handleClose}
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
            Close
          </button>
        </div>

        <div style={{ fontSize: '12px', color: '#94a3b8', marginBottom: '12px' }}>
          Submitting as:{' '}
          <strong style={{ color: '#00f5d4' }}>
            {user ? `${user.displayName || user.email || 'Authenticated Player'}` : 'Guest Player'}
          </strong>
        </div>

        {error && (
          <div style={{ background: 'rgba(255, 89, 94, 0.14)', border: '1px solid rgba(255, 89, 94, 0.45)', borderRadius: '8px', padding: '9px 11px', fontSize: '12px', color: '#fca5a5', marginBottom: '12px' }}>
            {error}
          </div>
        )}

        {successId && (
          <div style={{ background: 'rgba(6, 214, 160, 0.14)', border: '1px solid rgba(6, 214, 160, 0.45)', borderRadius: '8px', padding: '10px 12px', fontSize: '12px', color: '#6ee7b7', marginBottom: '12px' }}>
            Thank you! Your feedback has been submitted (Ref: <code>{successId}</code>).
          </div>
        )}

        <form onSubmit={handleSubmit}>
          <div style={{ marginBottom: '10px' }}>
            <div style={{ fontSize: '12px', color: '#cbd5e1', marginBottom: '4px' }}>Rating (1–5)</div>
            <div style={{ display: 'flex', gap: '6px' }}>
              {[1, 2, 3, 4, 5].map(star => (
                <button
                  key={star}
                  type="button"
                  onClick={() => setRating(star)}
                  style={{
                    padding: '6px 12px',
                    borderRadius: '6px',
                    border: '1px solid',
                    borderColor: star <= rating ? '#ffb703' : 'rgba(255,255,255,0.16)',
                    background: star <= rating ? 'rgba(255, 183, 3, 0.22)' : 'rgba(255,255,255,0.04)',
                    color: star <= rating ? '#ffd166' : '#94a3b8',
                    fontWeight: 700,
                    cursor: 'pointer',
                  }}
                >
                  ★ {star}
                </button>
              ))}
            </div>
          </div>

          <div style={{ marginBottom: '10px' }}>
            <div style={{ fontSize: '12px', color: '#cbd5e1', marginBottom: '4px' }}>Category</div>
            <select
              value={category}
              onChange={e => setCategory(e.target.value as FeedbackCategory)}
              style={{ ...inputStyle, background: '#131d2e', marginBottom: 0 }}
            >
              {FEEDBACK_CATEGORIES.map(cat => (
                <option key={cat} value={cat}>{cat}</option>
              ))}
            </select>
          </div>

          <input
            type="text"
            placeholder="Title (3–100 characters)"
            value={title}
            maxLength={100}
            onChange={e => setTitle(e.target.value)}
            style={inputStyle}
          />

          <textarea
            placeholder="Describe your experience, bug, or suggestion (10–1500 characters)..."
            value={description}
            maxLength={1500}
            rows={4}
            onChange={e => setDescription(e.target.value)}
            style={{ ...inputStyle, resize: 'vertical' }}
          />

          <input
            type="email"
            placeholder="Contact Email (optional)"
            value={contactEmail}
            maxLength={120}
            onChange={e => setContactEmail(e.target.value)}
            style={inputStyle}
          />

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
            <button
              type="button"
              onClick={handleClose}
              style={{
                background: 'rgba(255,255,255,0.08)',
                border: '1px solid rgba(255,255,255,0.18)',
                color: '#e2e8f0',
                borderRadius: '8px',
                padding: '9px 16px',
                cursor: 'pointer',
                fontWeight: 600,
              }}
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busy || Boolean(successId)}
              style={{
                background: 'linear-gradient(135deg, #ffb703, #fb8500)',
                border: 'none',
                color: '#0b1320',
                borderRadius: '8px',
                padding: '9px 18px',
                cursor: busy || successId ? 'not-allowed' : 'pointer',
                opacity: busy || successId ? 0.65 : 1,
                fontWeight: 700,
              }}
            >
              {busy ? 'Submitting...' : successId ? 'Submitted!' : 'Submit Feedback'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
