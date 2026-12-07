import React from 'react'
import type { ActiveObjectiveSnapshot } from '../game/missions/MissionTypes'
import { resolveObjectiveGuidance, resolveTutorialHint, type TutorialHint } from '../game/missions/MissionGuidance'
import { getControlLabels } from '../game/input/ControlInstructions'

interface MissionGuideHUDProps {
  snapshot: ActiveObjectiveSnapshot | null
  visible: boolean
  hasActivePrompt: boolean
  onToggleVisible: () => void
  tutorialHint: TutorialHint | null
  onDismissTutorial: () => void
  onSkipAllTutorials: () => void
  isTouchDevice?: boolean
}

const keyBadgeStyle: React.CSSProperties = {
  display: 'inline-block',
  background: 'rgba(255, 183, 3, 0.18)',
  border: '1px solid rgba(255, 183, 3, 0.6)',
  color: '#ffd166',
  borderRadius: '4px',
  padding: '1px 6px',
  fontSize: '11px',
  fontWeight: 700,
  marginRight: '6px',
}

export const MissionGuideHUD: React.FC<MissionGuideHUDProps> = ({
  snapshot,
  visible,
  hasActivePrompt,
  onToggleVisible,
  tutorialHint,
  onDismissTutorial,
  onSkipAllTutorials,
  isTouchDevice,
}) => {
  const labels = getControlLabels(Boolean(isTouchDevice))
  const activeTutorialHint = tutorialHint ? resolveTutorialHint(tutorialHint, Boolean(isTouchDevice)) : null
  const guidance = snapshot
    ? resolveObjectiveGuidance(snapshot, snapshot.isDriving, hasActivePrompt, Boolean(isTouchDevice))
    : null

  const pct = snapshot
    ? Math.max(0, Math.min(100, Math.round((snapshot.progressCurrent / Math.max(1, snapshot.progressRequired)) * 100)))
    : 0

  return (
    <>
      {snapshot && guidance && !visible && (
        <div className="mission-guide-toggle">
          <button
            onClick={onToggleVisible}
            style={{
              background: 'rgba(11, 18, 30, 0.82)',
              border: '1px solid rgba(0, 245, 212, 0.35)',
              borderRadius: '8px',
              color: '#00f5d4',
              fontSize: '11px',
              fontWeight: 700,
              padding: '5px 10px',
              cursor: 'pointer',
            }}
          >
            {labels.guideShowBtn}
          </button>
        </div>
      )}

      {snapshot && guidance && visible && (
        <div className="mission-guide-panel" style={{ pointerEvents: isTouchDevice ? 'auto' : undefined }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px' }}>
            <span style={{ fontSize: '10px', fontWeight: 800, letterSpacing: '0.8px', color: '#00f5d4' }}>
              MISSION: {snapshot.missionTitle.toUpperCase()}
            </span>
            {isTouchDevice ? (
              <button
                type="button"
                onClick={onToggleVisible}
                style={{
                  background: 'rgba(255,255,255,0.08)',
                  border: '1px solid rgba(255,255,255,0.2)',
                  borderRadius: '5px',
                  color: '#cbd5e1',
                  fontSize: '10px',
                  padding: '2px 7px',
                  cursor: 'pointer',
                }}
              >
                {labels.guideHideBtn}
              </button>
            ) : (
              <span style={{ fontSize: '10px', color: '#94a3b8' }}>{labels.guideHideBtn}</span>
            )}
          </div>

          <div style={{ fontSize: '12px', fontWeight: 700, color: '#ffffff', marginBottom: '6px' }}>
            {guidance.taskTitle}
          </div>

          <div style={{ fontSize: '10px', fontWeight: 700, color: '#38bdf8', letterSpacing: '0.6px', marginBottom: '3px' }}>
            INSTRUCTIONS
          </div>
          <ol style={{ margin: '0 0 8px', paddingLeft: '16px', fontSize: '11px', lineHeight: 1.4, color: '#cbd5e1' }}>
            {guidance.steps.map((s, idx) => (
              <li key={idx} style={{ marginBottom: '2px' }}>{s}</li>
            ))}
          </ol>

          <div style={{ display: 'flex', alignItems: 'center', marginBottom: '7px', background: 'rgba(255,255,255,0.04)', padding: '5px 7px', borderRadius: '6px' }}>
            <span style={keyBadgeStyle}>{guidance.controlKey}</span>
            <span style={{ fontSize: '10px', fontWeight: 700, color: '#e2e8f0' }}>{guidance.controlAction}</span>
          </div>

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '11px', color: '#e2e8f0', marginBottom: '5px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              {snapshot.compassAngleDeg !== null && (
                <svg
                  width="16"
                  height="16"
                  viewBox="0 0 24 24"
                  style={{
                    transform: `rotate(${snapshot.compassAngleDeg}deg)`,
                    transition: 'transform 120ms linear',
                    flexShrink: 0,
                  }}
                >
                  <polygon points="12,2 19,20 12,16 5,20" fill="#00f5d4" />
                </svg>
              )}
              <span style={{ fontSize: '11px', color: '#94a3b8' }}>{guidance.destinationLabel}</span>
            </div>
            <span style={{ fontWeight: 700, color: '#ffd166' }}>
              {snapshot.progressCurrent}/{snapshot.progressRequired}
            </span>
          </div>

          <div style={{ height: '4px', background: 'rgba(255,255,255,0.12)', borderRadius: '3px', overflow: 'hidden', marginBottom: '5px' }}>
            <div style={{ width: `${pct}%`, height: '100%', background: 'linear-gradient(90deg, #00f5d4, #38bdf8)' }} />
          </div>

          <div style={{ fontSize: '10px', color: '#94a3b8', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
            {guidance.nextStepHint}
          </div>
        </div>
      )}

      {/* Contextual First-Time Tutorial Hint */}
      {activeTutorialHint && (
        <div
          className={`tutorial-hint-card ${isTouchDevice ? 'tutorial-hint-card--touch' : ''}`}
          data-testid="tutorial-hint-card"
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '6px', marginBottom: '4px' }}>
            <span style={{ fontSize: '10px', fontWeight: 800, color: '#ffb703', letterSpacing: '0.6px' }}>
              TIP: {activeTutorialHint.title.toUpperCase()}
            </span>
            <span style={{ ...keyBadgeStyle, marginRight: 0, flexShrink: 0 }}>{activeTutorialHint.keyHint}</span>
          </div>
          <div style={{ fontSize: '11px', lineHeight: 1.4, color: '#e2e8f0', marginBottom: '7px' }}>
            {activeTutorialHint.body}
          </div>
          <div style={{ display: 'flex', gap: '8px', justifyContent: 'flex-end' }}>
            <button
              type="button"
              data-testid="tutorial-skip-btn"
              onClick={onSkipAllTutorials}
              style={{
                background: 'rgba(255,255,255,0.06)',
                border: '1px solid rgba(255,255,255,0.2)',
                borderRadius: '6px',
                color: '#cbd5e1',
                fontSize: '10px',
                padding: isTouchDevice ? '5px 9px' : '3px 8px',
                cursor: 'pointer',
              }}
            >
              {labels.skipTutorialBtn}
            </button>
            <button
              type="button"
              data-testid="tutorial-dismiss-btn"
              onClick={onDismissTutorial}
              style={{
                background: '#ffb703',
                border: 'none',
                borderRadius: '6px',
                color: '#0b1320',
                fontSize: '10px',
                fontWeight: 700,
                padding: isTouchDevice ? '5px 12px' : '3px 10px',
                cursor: 'pointer',
              }}
            >
              Got it
            </button>
          </div>
        </div>
      )}
    </>
  )
}
