import React, { useState } from 'react'
import type {
  ActiveObjectiveSnapshot,
  DynamicEventDefinition,
  MissionChoiceOption,
  MissionDefinition,
  MissionPhase,
  SaveDataV1,
  SideMissionDefinition,
  Vec3Tuple,
} from '../game/missions/MissionTypes'
import { ACHIEVEMENTS, LORE_CLUES } from '../game/missions/LoreAndAchievements'
import { formatInstructionForDevice, getControlLabels } from '../game/input/ControlInstructions'

interface MissionOverlayProps {
  phase: MissionPhase
  activeMission: MissionDefinition | SideMissionDefinition | DynamicEventDefinition | null
  failureReason?: string
  rewardGranted?: boolean
  isReplay?: boolean
  snapshot: ActiveObjectiveSnapshot | null
  saveData: SaveDataV1
  mainMissions: readonly MissionDefinition[]
  sideMissions: readonly SideMissionDefinition[]
  playerPosition: Vec3Tuple | null
  showJournal: boolean
  puzzleOpen: boolean
  onOpenPuzzle: () => void
  onClosePuzzle: () => void
  onCloseJournal: () => void
  onAcceptBriefing: () => void
  onCancelBriefing: () => void
  onRetryCheckpoint: () => void
  onAbandonMission: () => void
  onAcknowledgeEnd: () => void
  onSubmitPuzzle: (correct: boolean) => void
  onSubmitChoice: (opt: MissionChoiceOption) => void
  onReplayMission: (missionId: string) => void
  onResetSave: () => void
  showCompletionFeedbackPrompt?: boolean
  onGiveCompletionFeedback?: () => void
  onDismissCompletionFeedback?: () => void
  isTouchDevice?: boolean
}

const modalBackdropStyle: React.CSSProperties = {
  position: 'fixed',
  inset: 0,
  backgroundColor: 'rgba(6, 12, 22, 0.72)',
  backdropFilter: 'blur(6px)',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  zIndex: 60,
  pointerEvents: 'auto',
}

const cardStyle: React.CSSProperties = {
  width: 'min(640px, 92vw)',
  maxHeight: '86vh',
  overflowY: 'auto',
  background: 'rgba(13, 21, 34, 0.95)',
  border: '1px solid rgba(255, 255, 255, 0.14)',
  borderRadius: '14px',
  padding: '22px 24px',
  color: '#f1f5f9',
  boxShadow: '0 24px 60px rgba(0,0,0,0.6)',
  fontFamily: 'system-ui, -apple-system, sans-serif',
}

const btnPrimary: React.CSSProperties = {
  background: 'linear-gradient(135deg, #ffb703, #fb8500)',
  color: '#0b1320',
  border: 'none',
  borderRadius: '8px',
  padding: '10px 18px',
  fontWeight: 700,
  cursor: 'pointer',
  fontSize: '14px',
}

const btnSecondary: React.CSSProperties = {
  background: 'rgba(255,255,255,0.08)',
  color: '#e2e8f0',
  border: '1px solid rgba(255,255,255,0.18)',
  borderRadius: '8px',
  padding: '10px 16px',
  fontWeight: 600,
  cursor: 'pointer',
  fontSize: '14px',
}

function worldToMap(x: number, z: number): { mx: number; my: number } {
  // Seaview Town spans roughly X: [-60, 110], Z: [-80, 110]
  const mx = ((x + 60) / 170) * 340
  const my = ((z + 80) / 190) * 260
  return { mx: Math.max(8, Math.min(332, mx)), my: Math.max(8, Math.min(252, my)) }
}

export const MissionOverlay: React.FC<MissionOverlayProps> = ({
  phase,
  activeMission,
  failureReason,
  rewardGranted,
  isReplay,
  snapshot,
  saveData,
  mainMissions,
  sideMissions,
  playerPosition,
  showJournal,
  puzzleOpen,
  onOpenPuzzle,
  onClosePuzzle,
  onCloseJournal,
  onAcceptBriefing,
  onCancelBriefing,
  onRetryCheckpoint,
  onAbandonMission,
  onAcknowledgeEnd,
  onSubmitPuzzle,
  onSubmitChoice,
  onReplayMission,
  onResetSave,
  showCompletionFeedbackPrompt,
  onGiveCompletionFeedback,
  onDismissCompletionFeedback,
  isTouchDevice,
}) => {
  const [tab, setTab] = useState<'map' | 'campaign' | 'side' | 'intel'>('map')
  const labels = getControlLabels(Boolean(isTouchDevice))

  // 1. Briefing Modal
  if (phase === 'briefing' && activeMission) {
    const isMain = 'chapterTitle' in activeMission
    return (
      <div style={modalBackdropStyle}>
        <div style={cardStyle}>
          <div style={{ fontSize: '11px', letterSpacing: '1.5px', color: '#ffb703', fontWeight: 700 }}>
            {isMain ? activeMission.chapterTitle.toUpperCase() : 'SIDE ACTIVITY'}
          </div>
          <h2 style={{ margin: '6px 0 4px', fontSize: '24px' }}>{activeMission.title}</h2>
          {'giverName' in activeMission && (
            <div style={{ fontSize: '13px', color: '#94a3b8', marginBottom: '14px' }}>
              Contact: <strong style={{ color: '#e2e8f0' }}>{activeMission.giverName}</strong>
            </div>
          )}
          <p style={{ lineHeight: 1.55, color: '#cbd5e1', fontSize: '14px', marginBottom: '16px' }}>
            {formatInstructionForDevice('briefing' in activeMission ? activeMission.briefing : activeMission.description, Boolean(isTouchDevice))}
          </p>
          <div style={{ background: 'rgba(255,255,255,0.04)', borderRadius: '8px', padding: '12px', marginBottom: '16px' }}>
            <div style={{ fontSize: '12px', fontWeight: 700, color: '#38bdf8', marginBottom: '6px' }}>
              OBJECTIVES
            </div>
            <ul style={{ margin: 0, paddingLeft: '18px', fontSize: '13px', color: '#e2e8f0' }}>
              {activeMission.objectives.map(o => (
                <li key={o.id} style={{ marginBottom: '4px' }}>{formatInstructionForDevice(o.title, Boolean(isTouchDevice))}</li>
              ))}
            </ul>
          </div>
          <div style={{ display: 'flex', gap: '16px', fontSize: '13px', color: '#ffd166', marginBottom: '18px' }}>
            <span>+{activeMission.rewards.xp} XP</span>
            <span>+₹{activeMission.rewards.money}</span>
            <span>+{activeMission.rewards.reputation} Rep</span>
          </div>
          <div style={{ display: 'flex', gap: '10px', justifyContent: 'flex-end' }}>
            <button style={btnSecondary} onClick={onCancelBriefing}>Decline</button>
            <button style={btnPrimary} onClick={onAcceptBriefing}>Start Mission</button>
          </div>
        </div>
      </div>
    )
  }

  // 2. Story Choice Modal (Mission 12)
  if (phase === 'choice' && activeMission && 'finalChoice' in activeMission && activeMission.finalChoice) {
    return (
      <div style={modalBackdropStyle}>
        <div style={cardStyle}>
          <div style={{ fontSize: '11px', letterSpacing: '1.5px', color: '#00f5d4', fontWeight: 700 }}>
            CRITICAL STORY DECISION
          </div>
          <h2 style={{ margin: '6px 0 12px', fontSize: '22px' }}>{activeMission.title}</h2>
          <p style={{ color: '#cbd5e1', fontSize: '14px', marginBottom: '16px' }}>
            {activeMission.finalChoice.prompt}
          </p>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            {activeMission.finalChoice.options.map(opt => (
              <button
                key={opt.id}
                onClick={() => onSubmitChoice(opt)}
                style={{
                  ...btnSecondary,
                  textAlign: 'left',
                  padding: '14px',
                  borderColor: 'rgba(0, 245, 212, 0.35)',
                }}
              >
                <div style={{ fontWeight: 700, color: '#00f5d4', marginBottom: '4px' }}>{opt.label}</div>
                <div style={{ fontSize: '12px', color: '#94a3b8' }}>{opt.description}</div>
              </button>
            ))}
          </div>
        </div>
      </div>
    )
  }

  // 3. Mission Completed Modal
  if (phase === 'completed' && activeMission) {
    const loreId = activeMission.rewards.loreClueId
    const lore = loreId ? LORE_CLUES[loreId] : null
    return (
      <div style={modalBackdropStyle}>
        <div style={cardStyle}>
          <div style={{ fontSize: '12px', letterSpacing: '1.5px', color: '#00f5d4', fontWeight: 700 }}>
            MISSION ACCOMPLISHED
          </div>
          <h2 style={{ margin: '6px 0 10px', fontSize: '24px' }}>{activeMission.title}</h2>
          {rewardGranted ? (
            <div style={{ display: 'flex', gap: '18px', fontSize: '15px', fontWeight: 700, color: '#ffd166', marginBottom: '14px' }}>
              <span>+{activeMission.rewards.xp} XP</span>
              <span>+₹{activeMission.rewards.money}</span>
              <span>+{activeMission.rewards.reputation} Rep</span>
            </div>
          ) : (
            <div style={{ fontSize: '13px', color: '#94a3b8', marginBottom: '14px' }}>
              {isReplay ? 'Replay completed — rewards already claimed.' : 'Completed.'}
            </div>
          )}
          {lore && (
            <div style={{ background: 'rgba(56, 189, 248, 0.1)', border: '1px solid rgba(56, 189, 248, 0.3)', borderRadius: '8px', padding: '12px', marginBottom: '16px' }}>
              <div style={{ fontSize: '11px', color: '#38bdf8', fontWeight: 700 }}>INTEL UNLOCKED: {lore.title}</div>
              <div style={{ fontSize: '13px', color: '#e2e8f0', marginTop: '4px' }}>{lore.summary}</div>
            </div>
          )}
          {showCompletionFeedbackPrompt && (
            <div
              data-testid="completion-feedback-prompt"
              style={{
                background: 'rgba(255, 183, 3, 0.1)',
                border: '1px solid rgba(255, 183, 3, 0.35)',
                borderRadius: '10px',
                padding: '12px 14px',
                marginBottom: '16px',
              }}
            >
              <div style={{ fontSize: '13px', fontWeight: 700, color: '#ffd166', marginBottom: '6px' }}>
                Enjoyed this level? Share your feedback and help us improve!
              </div>
              <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                <button
                  type="button"
                  data-testid="completion-give-feedback-btn"
                  onClick={onGiveCompletionFeedback}
                  style={{
                    padding: '7px 12px',
                    borderRadius: '7px',
                    border: 'none',
                    background: 'linear-gradient(135deg, #ffb703, #fb8500)',
                    color: '#08101c',
                    fontWeight: 700,
                    fontSize: '12px',
                    cursor: 'pointer',
                  }}
                >
                  Give Feedback
                </button>
                <button
                  type="button"
                  data-testid="completion-maybe-later-btn"
                  onClick={onDismissCompletionFeedback}
                  style={{
                    padding: '7px 12px',
                    borderRadius: '7px',
                    border: '1px solid rgba(255,255,255,0.2)',
                    background: 'rgba(255,255,255,0.06)',
                    color: '#cbd5e1',
                    fontWeight: 600,
                    fontSize: '12px',
                    cursor: 'pointer',
                  }}
                >
                  Maybe Later
                </button>
              </div>
            </div>
          )}
          <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
            <button style={btnPrimary} onClick={onAcknowledgeEnd}>Continue</button>
          </div>
        </div>
      </div>
    )
  }

  // 4. Mission Failed Modal
  if (phase === 'failed' && activeMission) {
    return (
      <div style={modalBackdropStyle}>
        <div style={cardStyle}>
          <div style={{ fontSize: '12px', letterSpacing: '1.5px', color: '#ff595e', fontWeight: 700 }}>
            MISSION FAILED
          </div>
          <h2 style={{ margin: '6px 0 8px', fontSize: '24px' }}>{activeMission.title}</h2>
          <p style={{ color: '#fca5a5', fontSize: '14px', marginBottom: '18px' }}>
            {failureReason || 'Objective failed.'}
          </p>
          <div style={{ display: 'flex', gap: '10px', justifyContent: 'flex-end' }}>
            <button style={btnSecondary} onClick={onAbandonMission}>Abandon</button>
            <button style={btnPrimary} onClick={onRetryCheckpoint}>Retry Checkpoint</button>
          </div>
        </div>
      </div>
    )
  }

  // 5. Active Puzzle Banner / Modal
  if (phase === 'active' && snapshot?.objective.type === 'solve_puzzle' && snapshot.objective.puzzle) {
    const puzzle = snapshot.objective.puzzle
    if (!puzzleOpen) {
      return (
        <div style={{ position: 'fixed', bottom: '115px', left: '50%', transform: 'translateX(-50%)', zIndex: 55, pointerEvents: 'auto' }}>
          <button style={btnPrimary} onClick={onOpenPuzzle}>
            Open Puzzle Terminal ({puzzle.prompt})
          </button>
        </div>
      )
    }
    return (
      <div style={modalBackdropStyle}>
        <div style={cardStyle}>
          <div style={{ fontSize: '11px', letterSpacing: '1.5px', color: '#38bdf8', fontWeight: 700 }}>SECURITY PUZZLE</div>
          <h3 style={{ margin: '6px 0 10px' }}>{snapshot.objective.title}</h3>
          <p style={{ fontSize: '14px', color: '#cbd5e1', marginBottom: '14px' }}>{puzzle.question}</p>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginBottom: '14px' }}>
            {puzzle.options.map(opt => (
              <button
                key={opt.label}
                style={{ ...btnSecondary, textAlign: 'left' }}
                onClick={() => {
                  onClosePuzzle()
                  onSubmitPuzzle(opt.correct)
                }}
              >
                {opt.label}
              </button>
            ))}
          </div>
          <button style={btnSecondary} onClick={onClosePuzzle}>Close</button>
        </div>
      </div>
    )
  }

  // 6. Mission Journal & Seaview Town Tactical Map (KeyM)
  if (!showJournal) return null

  const nextMain = mainMissions.find(m => !saveData.completedMainMissions.includes(m.id)) || null
  const pDot = playerPosition ? worldToMap(playerPosition.x, playerPosition.z) : null
  const objDot = snapshot?.targetPosition ? worldToMap(snapshot.targetPosition.x, snapshot.targetPosition.z) : null
  const mainDot = nextMain ? worldToMap(nextMain.startPosition.x, nextMain.startPosition.z) : null

  return (
    <div style={modalBackdropStyle}>
      <div style={{ ...cardStyle, width: 'min(760px, 95vw)' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px' }}>
          <div>
            <div style={{ fontSize: '11px', letterSpacing: '1.4px', color: '#00f5d4', fontWeight: 700 }}>
              CONQUER THE CITY — SEAVIEW TOWN
            </div>
            <h2 style={{ margin: '2px 0 0', fontSize: '20px' }}>Mission Journal & Tactical Map</h2>
          </div>
          <button style={btnSecondary} onClick={onCloseJournal}>{labels.journalCloseBtn}</button>
        </div>

        <div style={{ display: 'flex', gap: '8px', marginBottom: '14px', flexWrap: 'wrap' }}>
          {(['map', 'campaign', 'side', 'intel'] as const).map(t => (
            <button
              key={t}
              onClick={() => setTab(t)}
              style={{
                ...btnSecondary,
                background: tab === t ? 'rgba(0, 245, 212, 0.2)' : 'rgba(255,255,255,0.06)',
                borderColor: tab === t ? '#00f5d4' : 'rgba(255,255,255,0.14)',
              }}
            >
              {t === 'map' ? 'Tactical Map' : t === 'campaign' ? `Campaign (${saveData.completedMainMissions.length}/12)` : t === 'side' ? `Side Jobs (${saveData.completedSideMissions.length}/${sideMissions.length})` : '4-City Intel & Achievements'}
            </button>
          ))}
        </div>

        {tab === 'map' && (
          <div>
            <svg width="100%" viewBox="0 0 340 260" style={{ background: '#0b1726', borderRadius: '10px', border: '1px solid rgba(255,255,255,0.12)' }}>
              {/* Ocean */}
              <rect x="0" y="0" width="46" height="260" fill="#0d3b66" opacity="0.7" />
              <text x="12" y="130" fill="#7dd3fc" fontSize="8" transform="rotate(-90 12,130)">ARABIAN SEA</text>
              {/* Districts */}
              <rect x="46" y="75" width="75" height="90" fill="#1e293b" opacity="0.7" rx="4" />
              <text x="54" y="90" fill="#94a3b8" fontSize="8">Beach Promenade</text>
              <rect x="46" y="170" width="85" height="80" fill="#172554" opacity="0.75" rx="4" />
              <text x="52" y="186" fill="#93c5fd" fontSize="8">Fishing Harbour</text>
              <rect x="124" y="85" width="70" height="70" fill="#334155" opacity="0.75" rx="4" />
              <text x="132" y="100" fill="#e2e8f0" fontSize="8">Town Centre</text>
              <rect x="198" y="125" width="75" height="85" fill="#422006" opacity="0.55" rx="4" />
              <text x="205" y="140" fill="#fcd34d" fontSize="8">Market District</text>
              <rect x="198" y="15" width="75" height="85" fill="#14532d" opacity="0.55" rx="4" />
              <text x="204" y="30" fill="#86efac" fontSize="8">Residential</text>
              <rect x="278" y="70" width="55" height="100" fill="#3f3f46" opacity="0.55" rx="4" />
              <text x="282" y="85" fill="#d4d4d8" fontSize="8">Countryside</text>

              {/* Side mission markers */}
              {sideMissions.map(s => {
                const pt = worldToMap(s.startPosition.x, s.startPosition.z)
                return <circle key={s.id} cx={pt.mx} cy={pt.my} r="3.5" fill="#38bdf8" />
              })}
              {/* Next Main Mission */}
              {mainDot && <circle cx={mainDot.mx} cy={mainDot.my} r="5" fill="#ffb703" stroke="#fff" strokeWidth="1" />}
              {/* Active Objective */}
              {objDot && <circle cx={objDot.mx} cy={objDot.my} r="5.5" fill="#00f5d4" stroke="#fff" strokeWidth="1.2" />}
              {/* Player */}
              {pDot && <circle cx={pDot.mx} cy={pDot.my} r="4.5" fill="#ff595e" stroke="#fff" strokeWidth="1.5" />}
            </svg>
            <div style={{ display: 'flex', gap: '16px', fontSize: '12px', color: '#94a3b8', marginTop: '8px' }}>
              <span><strong style={{ color: '#ff595e' }}>●</strong> You</span>
              <span><strong style={{ color: '#ffb703' }}>●</strong> Main Mission</span>
              <span><strong style={{ color: '#38bdf8' }}>●</strong> Side Activity</span>
              <span><strong style={{ color: '#00f5d4' }}>●</strong> Active Objective</span>
            </div>
          </div>
        )}

        {tab === 'campaign' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            {mainMissions.map(m => {
              const done = saveData.completedMainMissions.includes(m.id)
              const unlocked = !m.unlockAfterMissionId || saveData.completedMainMissions.includes(m.unlockAfterMissionId)
              return (
                <div key={m.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '10px 12px', borderRadius: '8px', background: 'rgba(255,255,255,0.04)', opacity: unlocked ? 1 : 0.5 }}>
                  <div>
                    <div style={{ fontSize: '11px', color: '#94a3b8' }}>{m.chapterTitle} • {m.district.replace('_', ' ')}</div>
                    <div style={{ fontWeight: 700, fontSize: '14px' }}>
                      {done ? '✓ ' : ''}{m.number}. {m.title}
                    </div>
                  </div>
                  {done && phase === 'idle' && (
                    <button style={btnSecondary} onClick={() => { onCloseJournal(); onReplayMission(m.id) }}>
                      Replay
                    </button>
                  )}
                  {!done && unlocked && <span style={{ fontSize: '12px', color: '#ffb703', fontWeight: 700 }}>Available</span>}
                  {!unlocked && <span style={{ fontSize: '12px', color: '#64748b' }}>Locked</span>}
                </div>
              )
            })}
          </div>
        )}

        {tab === 'side' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            {sideMissions.map(s => {
              const done = saveData.completedSideMissions.includes(s.id)
              return (
                <div key={s.id} style={{ padding: '10px 12px', borderRadius: '8px', background: 'rgba(255,255,255,0.04)' }}>
                  <div style={{ fontSize: '11px', color: '#38bdf8' }}>{s.district.replace('_', ' ').toUpperCase()} • {s.activityType}</div>
                  <div style={{ fontWeight: 700, fontSize: '14px' }}>{done ? '✓ ' : ''}{s.title}</div>
                  <div style={{ fontSize: '12px', color: '#cbd5e1', marginTop: '2px' }}>{s.briefing}</div>
                </div>
              )
            })}
          </div>
        )}

        {tab === 'intel' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
            <div style={{ padding: '12px', borderRadius: '8px', background: 'rgba(255,183,3,0.08)', border: '1px solid rgba(255,183,3,0.25)' }}>
              <div style={{ fontSize: '12px', fontWeight: 700, color: '#ffb703', marginBottom: '6px' }}>FOUR-CITY CONQUEST ROADMAP</div>
              <div style={{ fontSize: '13px', color: '#e2e8f0' }}>
                1. <strong>Seaview Town</strong> (Active Chapter) → 2. <strong>Vardhan City</strong> ({saveData.unlockables.includes('vardhan_city_pass') ? 'Route Unlocked' : 'Future Map'}) → 3. <strong>Ironvale City</strong> (Future Map) → 4. <strong>Bhargava City</strong> (Endgame Mega City)
              </div>
            </div>
            <div>
              <div style={{ fontSize: '12px', fontWeight: 700, color: '#38bdf8', marginBottom: '6px' }}>DISCOVERED CLUES ({saveData.unlockedLoreClues.length}/4)</div>
              {Object.values(LORE_CLUES).map(c => {
                const found = saveData.unlockedLoreClues.includes(c.id)
                return (
                  <div key={c.id} style={{ padding: '8px 10px', marginBottom: '6px', borderRadius: '6px', background: 'rgba(255,255,255,0.04)', opacity: found ? 1 : 0.45 }}>
                    <div style={{ fontWeight: 700, fontSize: '13px' }}>{found ? c.title : '??? (Undiscovered Clue)'}</div>
                    {found && <div style={{ fontSize: '12px', color: '#cbd5e1', marginTop: '2px' }}>{c.summary}</div>}
                  </div>
                )
              })}
            </div>
            <div>
              <div style={{ fontSize: '12px', fontWeight: 700, color: '#00f5d4', marginBottom: '6px' }}>ACHIEVEMENTS ({saveData.unlockedAchievements.length}/{ACHIEVEMENTS.length})</div>
              {ACHIEVEMENTS.map(a => {
                const unlocked = saveData.unlockedAchievements.includes(a.id)
                return (
                  <div key={a.id} style={{ padding: '6px 10px', marginBottom: '4px', borderRadius: '6px', background: 'rgba(255,255,255,0.03)', opacity: unlocked ? 1 : 0.5 }}>
                    <span style={{ fontWeight: 700, fontSize: '13px' }}>{unlocked ? '🏆 ' : '🔒 '}{a.title}</span>
                    <span style={{ fontSize: '12px', color: '#94a3b8', marginLeft: '8px' }}>{a.description}</span>
                  </div>
                )
              })}
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
              <button style={{ ...btnSecondary, borderColor: '#ff595e', color: '#fca5a5' }} onClick={onResetSave}>
                Reset Campaign Save
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
