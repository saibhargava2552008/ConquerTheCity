import React from 'react'
import type { EngineStats, PlayerStats, MissionObjective, InteractionPrompt, DialogueMessage } from '../game/core/Types'
import type { ActiveObjectiveSnapshot, MissionDefinition, SaveDataV1 } from '../game/missions/MissionTypes'
import type { PlayerCombatSnapshot } from '../game/combat/CombatTypes'
import { formatInstructionForDevice, formatPromptKey, getControlLabels } from '../game/input/ControlInstructions'

interface HUDProps {
  stats: EngineStats | null
  playerStats: PlayerStats | null
  objectives: MissionObjective[]
  interactionPrompt?: InteractionPrompt | null
  dialogue?: DialogueMessage | null
  combatSnapshot?: PlayerCombatSnapshot | null
  missionSnapshot?: ActiveObjectiveSnapshot | null
  nextMainMission?: MissionDefinition | null
  saveData?: SaveDataV1 | null
  achievementToast?: { title: string; description: string } | null
  damageFlash?: boolean
  onOpenJournal?: () => void
  onOpenFeedback?: () => void
  onOpenSettings?: () => void
  isTouchDevice?: boolean
}

export const HUD: React.FC<HUDProps> = ({
  stats,
  playerStats,
  objectives,
  interactionPrompt,
  dialogue,
  combatSnapshot,
  missionSnapshot,
  nextMainMission,
  saveData,
  achievementToast,
  damageFlash,
  onOpenJournal,
  onOpenFeedback,
  onOpenSettings,
  isTouchDevice,
}) => {
  const labels = getControlLabels(Boolean(isTouchDevice))
  const fps = stats ? stats.fps : 60
  const frameTime = stats ? stats.frameTime : 16.6
  const fpsColor = fps >= 50 ? '#00f5d4' : fps >= 30 ? '#ffd166' : '#ff595e'

  const speedKmh = playerStats ? (playerStats.speed * 3.6).toFixed(1) : '0.0'
  const stateLabel = playerStats ? playerStats.state.toUpperCase() : 'IDLE'
  const staminaPercent = playerStats ? Math.round(playerStats.stamina) : 100

  const posX = playerStats ? playerStats.position.x.toFixed(1) : '0.0'
  const posY = playerStats ? playerStats.position.y.toFixed(1) : '0.0'
  const posZ = playerStats ? playerStats.position.z.toFixed(1) : '0.0'

  const hp = combatSnapshot ? combatSnapshot.hp : 100
  const maxHp = combatSnapshot ? combatSnapshot.maxHp : 100
  const hpPercent = Math.max(0, Math.min(100, Math.round((hp / Math.max(1, maxHp)) * 100)))

  return (
    <div className="hud-root">
      {damageFlash && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            pointerEvents: 'none',
            boxShadow: 'inset 0 0 90px rgba(255, 40, 60, 0.55)',
            zIndex: 45,
          }}
        />
      )}

      {/* Boss Health Bar */}
      {missionSnapshot?.bossName && missionSnapshot.bossHp !== null && missionSnapshot.bossMaxHp !== null && (
        <div
          style={{
            position: 'fixed',
            top: 'min(218px, 30vh)',
            left: '50%',
            transform: 'translateX(-50%)',
            width: 'min(420px, calc(100vw - 24px))',
            background: 'rgba(15, 18, 28, 0.88)',
            border: '1px solid rgba(255, 0, 84, 0.5)',
            borderRadius: '10px',
            padding: '8px 14px',
            zIndex: 35,
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12px', fontWeight: 700, color: '#ffccd5', marginBottom: '5px' }}>
            <span>{missionSnapshot.bossName.toUpperCase()}</span>
            <span>PHASE {missionSnapshot.bossPhase ?? 1} • {missionSnapshot.bossHp}/{missionSnapshot.bossMaxHp}</span>
          </div>
          <div style={{ height: '8px', background: 'rgba(255,255,255,0.12)', borderRadius: '4px', overflow: 'hidden' }}>
            <div
              style={{
                width: `${Math.max(0, Math.min(100, (missionSnapshot.bossHp / missionSnapshot.bossMaxHp) * 100))}%`,
                height: '100%',
                background: 'linear-gradient(90deg, #ff0054, #ff595e)',
              }}
            />
          </div>
        </div>
      )}

      {/* Achievement Toast */}
      {achievementToast && (
        <div
          style={{
            position: 'fixed',
            top: 'min(272px, 38vh)',
            left: '50%',
            transform: 'translateX(-50%)',
            width: 'min(360px, calc(100vw - 24px))',
            background: 'rgba(13, 25, 38, 0.94)',
            border: '1px solid #ffd166',
            borderRadius: '10px',
            padding: '10px 18px',
            color: '#ffd166',
            zIndex: 50,
            textAlign: 'center',
          }}
        >
          <div style={{ fontSize: '11px', fontWeight: 700, letterSpacing: '1px' }}>ACHIEVEMENT UNLOCKED</div>
          <div style={{ fontSize: '14px', fontWeight: 700, color: '#fff' }}>{achievementToast.title}</div>
          <div style={{ fontSize: '12px', color: '#cbd5e1' }}>{achievementToast.description}</div>
        </div>
      )}
      {/* Top Left: FPS and Hardware Metrics */}
      <div className="hud-panel hud-perf">
        <div className="fps-row">
          <span className="fps-value" style={{ color: fpsColor }}>
            {fps}
          </span>
          <span className="fps-label">FPS</span>
          <span className="frametime-badge">{frameTime} ms</span>
        </div>
        <div className="perf-subtext">
          <span>Draw Calls: {stats?.drawCalls ?? 0}</span>
          <span>Poly: {((stats?.triangles ?? 0) / 1000).toFixed(1)}k</span>
        </div>
      </div>

      {/* Top Center: Speed and Movement State */}
      <div className="hud-panel hud-status">
        <div className="status-badge" data-state={playerStats?.state ?? 'idle'}>
          {stateLabel}
        </div>
        <div className="speed-display">
          <span className="speed-val">{speedKmh}</span>
          <span className="speed-unit">km/h</span>
        </div>
        <div className="stamina-track">
          <div
            className="stamina-fill"
            style={{
              width: `${staminaPercent}%`,
              backgroundColor: staminaPercent < 25 ? '#ff595e' : '#3a86ff',
            }}
          />
        </div>
        {/* Player Health Bar */}
        <div style={{ marginTop: '6px', width: '100%' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', gap: '10px', fontSize: '10px', color: '#e2e8f0', marginBottom: '2px' }}>
            <span>HP {hp}/{maxHp}</span>
            <span className="hp-controls-hint">{combatSnapshot?.isBlocking ? 'BLOCKING' : combatSnapshot?.isDodging ? 'DODGE' : labels.hpControlsHint}</span>
          </div>
          <div className="stamina-track" style={{ height: '6px' }}>
            <div
              className="stamina-fill"
              style={{
                width: `${hpPercent}%`,
                backgroundColor: hpPercent > 40 ? '#06d6a0' : '#ff595e',
              }}
            />
          </div>
        </div>
      </div>

      {/* Top Right: Active Mission / Progression / City Recon */}
      <div className="hud-panel hud-mission" style={{ maxWidth: '300px' }}>
        {saveData && (
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '11px', color: '#ffd166', marginBottom: '6px', borderBottom: '1px solid rgba(255,255,255,0.1)', paddingBottom: '4px' }}>
            <span>LVL {saveData.level} • {saveData.xp} XP</span>
            <span>₹{saveData.money} • REP {saveData.reputation}</span>
          </div>
        )}

        {missionSnapshot ? (
          <div>
            <div className="mission-title" style={{ color: '#00f5d4' }}>{missionSnapshot.missionTitle.toUpperCase()}</div>
            <div style={{ fontSize: '11px', color: '#94a3b8', marginBottom: '4px' }}>
              {missionSnapshot.chapterTitle} ({missionSnapshot.objectiveIndex + 1}/{missionSnapshot.totalObjectives})
            </div>
            <div style={{ fontSize: '13px', fontWeight: 700, color: '#f8fafc', marginBottom: '4px' }}>
              {missionSnapshot.objective.title}
            </div>
            <div style={{ fontSize: '11px', color: '#cbd5e1', marginBottom: '6px' }}>
              {formatInstructionForDevice(missionSnapshot.objective.description, Boolean(isTouchDevice))}
            </div>
            <div style={{ display: 'flex', gap: '10px', fontSize: '11px', color: '#ffd166' }}>
              <span>Progress: {missionSnapshot.progressCurrent}/{missionSnapshot.progressRequired}</span>
              {missionSnapshot.distanceToTarget !== null && <span>{missionSnapshot.distanceToTarget}m away</span>}
              {missionSnapshot.timeRemaining !== null && <span style={{ color: '#ff595e', fontWeight: 700 }}>{missionSnapshot.timeRemaining}s</span>}
            </div>
            {missionSnapshot.allyHp !== null && missionSnapshot.allyMaxHp !== null && (
              <div style={{ fontSize: '11px', color: '#38bdf8', marginTop: '4px' }}>
                Ally HP: {missionSnapshot.allyHp}/{missionSnapshot.allyMaxHp}
              </div>
            )}
          </div>
        ) : (
          <div>
            <div className="mission-title">
              {nextMainMission ? `NEXT: M${nextMainMission.number} ${nextMainMission.title}` : 'SEAVIEW TOWN CONQUERED'}
            </div>
            {nextMainMission && (
              <div style={{ fontSize: '11px', color: '#ffb703', marginBottom: '6px' }}>
                Meet {nextMainMission.giverName} ({nextMainMission.district.replace('_', ' ')})
              </div>
            )}
            <ul className="mission-list">
              {objectives.map(obj => (
                <li key={obj.id} className={obj.completed ? 'obj-done' : 'obj-pending'}>
                  <span className="obj-checkbox">{obj.completed ? '✓' : '○'}</span>
                  <span className="obj-text">{obj.title}</span>
                </li>
              ))}
            </ul>
          </div>
        )}

        <div style={{ marginTop: '8px', pointerEvents: 'auto', display: 'flex', gap: '6px' }}>
          <button
            onClick={onOpenJournal}
            style={{
              flex: 1,
              background: 'rgba(255,255,255,0.08)',
              border: '1px solid rgba(255,255,255,0.16)',
              borderRadius: '6px',
              color: '#e2e8f0',
              fontSize: '11px',
              padding: '4px 8px',
              cursor: 'pointer',
            }}
          >
            {labels.journalBtn}
          </button>
          {onOpenSettings && (
            <button
              type="button"
              onClick={onOpenSettings}
              data-testid="hud-settings-btn"
              style={{
                background: 'rgba(255, 255, 255, 0.08)',
                border: '1px solid rgba(255, 255, 255, 0.2)',
                borderRadius: '6px',
                color: '#e2e8f0',
                fontSize: '11px',
                padding: '4px 8px',
                cursor: 'pointer',
              }}
            >
              Settings
            </button>
          )}
          {onOpenFeedback && (
            <button
              onClick={onOpenFeedback}
              style={{
                background: 'rgba(255, 183, 3, 0.14)',
                border: '1px solid rgba(255, 183, 3, 0.35)',
                borderRadius: '6px',
                color: '#ffd166',
                fontSize: '11px',
                padding: '4px 8px',
                cursor: 'pointer',
              }}
            >
              Feedback
            </button>
          )}
        </div>
      </div>

      {/* Compact Mobile Quick Actions (Map / Settings / Feedback) */}
      <div className="hud-mobile-quick-bar">
        {onOpenJournal && (
          <button type="button" className="hud-mobile-quick-btn" onClick={onOpenJournal}>
            Map
          </button>
        )}
        {onOpenSettings && (
          <button type="button" className="hud-mobile-quick-btn" onClick={onOpenSettings}>
            Settings
          </button>
        )}
        {onOpenFeedback && (
          <button type="button" className="hud-mobile-quick-btn" onClick={onOpenFeedback}>
            Feedback
          </button>
        )}
      </div>

      {/* Bottom Left: Coordinates and Heading */}
      <div className="hud-panel hud-coords">
        <span>X: {posX}</span>
        <span>Y: {posY}</span>
        <span>Z: {posZ}</span>
        <span className="ground-tag">{playerStats?.isGrounded ? 'GROUNDED' : 'AIR'}</span>
      </div>

      {/* Floating Center Interaction Prompt */}
      {interactionPrompt?.active && (
        <div className={`interaction-prompt-banner ${interactionPrompt.isBlocked ? 'prompt-blocked' : ''}`} data-testid="interaction-prompt-banner">
          <kbd className="prompt-kbd">{formatPromptKey(interactionPrompt.key, Boolean(isTouchDevice))}</kbd>
          <span className="prompt-label">{formatInstructionForDevice(interactionPrompt.prompt, Boolean(isTouchDevice))}</span>
          {interactionPrompt.secondaryAction && (
            <span className="prompt-secondary">
              [{formatPromptKey(interactionPrompt.secondaryKey || 'E', Boolean(isTouchDevice))}] {interactionPrompt.secondaryAction}
            </span>
          )}
        </div>
      )}

      {/* Floating Dialogue Subtitle Banner */}
      {dialogue && (
        <div className="hud-dialogue-banner">
          <div className="dialogue-header">
            <span className="dialogue-speaker">{dialogue.speaker}</span>
            {dialogue.title && <span className="dialogue-title">{dialogue.title}</span>}
            {dialogue.district && <span className="dialogue-district">{dialogue.district.replace('_', ' ').toUpperCase()}</span>}
          </div>
          <div className="dialogue-body">"{dialogue.text}"</div>
        </div>
      )}
    </div>
  )
}
