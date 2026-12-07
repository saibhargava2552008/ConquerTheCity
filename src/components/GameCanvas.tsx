import React, { useEffect, useRef, useState, useCallback } from 'react'
import { Engine } from '../game/core/Engine'
import type { CharacterId } from '../game/entities/Player'
import type { EngineStats, PlayerStats, MissionObjective, InteractionPrompt, DialogueMessage } from '../game/core/Types'
import type {
  ActiveObjectiveSnapshot,
  DynamicEventDefinition,
  MissionChoiceOption,
  MissionDefinition,
  MissionPhase,
  SaveDataV1,
  SideMissionDefinition,
} from '../game/missions/MissionTypes'
import type { PlayerCombatSnapshot } from '../game/combat/CombatTypes'
import { HUD } from './HUD'
import { ControlsOverlay } from './ControlsOverlay'
import { DeveloperOverlay } from './DeveloperOverlay'
import { MissionOverlay } from './MissionOverlay'
import { MissionGuideHUD } from './MissionGuideHUD'
import { AuthModal } from './AuthModal'
import { FeedbackModal } from './FeedbackModal'
import { WelcomeAccountScreen } from './WelcomeAccountScreen'
import { SettingsModal } from './SettingsModal'
import { TouchControls } from './TouchControls'
import { RotateDeviceOverlay } from './RotateDeviceOverlay'
import { TUTORIAL_HINTS, type TutorialHint } from '../game/missions/MissionGuidance'
import { subscribeToAuthState, type AuthUserSummary } from '../services/authService'
import { isTextEntryActive, isTouchPrimaryDevice } from '../game/input/InputManager'

const TUTORIAL_STORAGE_KEY = 'ctc_tutorial_seen_v1'
const FEEDBACK_PROMPTED_LEVELS_KEY = 'ctc_feedback_prompted_levels_v1'

export const GameCanvas: React.FC = () => {
  const mountRef = useRef<HTMLDivElement>(null)
  const engineRef = useRef<Engine | null>(null)

  const [selectedCharacter, setSelectedCharacter] = useState<CharacterId>(() => {
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem('ctc_selected_character')
      if (saved === 'aarav' || saved === 'ananya') {
        return saved
      }
    }
    return 'aarav'
  })

  const [isLocked, setIsLocked] = useState(false)
  const [stats, setStats] = useState<EngineStats | null>(null)
  const [playerStats, setPlayerStats] = useState<PlayerStats | null>(null)
  const [objectives, setObjectives] = useState<MissionObjective[]>([])
  const [interactionPrompt, setInteractionPrompt] = useState<InteractionPrompt | null>(null)
  const [dialogue, setDialogue] = useState<DialogueMessage | null>(null)
  const [showDevOverlay, setShowDevOverlay] = useState(false)
  const [missionPhase, setMissionPhase] = useState<MissionPhase>('idle')
  const [activeMission, setActiveMission] = useState<MissionDefinition | SideMissionDefinition | DynamicEventDefinition | null>(null)
  const [failureReason, setFailureReason] = useState<string | undefined>(undefined)
  const [rewardGranted, setRewardGranted] = useState<boolean | undefined>(undefined)
  const [isReplay, setIsReplay] = useState<boolean | undefined>(undefined)
  const [missionSnapshot, setMissionSnapshot] = useState<ActiveObjectiveSnapshot | null>(null)
  const [saveData, setSaveData] = useState<SaveDataV1 | null>(null)
  const [combatSnapshot, setCombatSnapshot] = useState<PlayerCombatSnapshot | null>(null)
  const [damageFlash, setDamageFlash] = useState(false)
  const [achievementToast, setAchievementToast] = useState<{ title: string; description: string } | null>(null)
  const [showJournal, setShowJournal] = useState(false)
  const [puzzleOpen, setPuzzleOpen] = useState(false)
  const [guideVisible, setGuideVisible] = useState(true)
  const userHidGuideRef = useRef(false)
  const [tutorialHint, setTutorialHint] = useState<TutorialHint | null>(null)
  const [authUser, setAuthUser] = useState<AuthUserSummary | null>(null)
  const [hasCompletedAccountGate, setHasCompletedAccountGate] = useState(false)
  const [showAuthModal, setShowAuthModal] = useState(false)
  const [showFeedbackModal, setShowFeedbackModal] = useState(false)
  const [showSettingsModal, setShowSettingsModal] = useState(false)
  const [isTouchDevice, setIsTouchDevice] = useState(() => isTouchPrimaryDevice())
  const [isMobilePortrait, setIsMobilePortrait] = useState(() => {
    if (typeof window === 'undefined') return false
    return isTouchPrimaryDevice() && window.innerHeight > window.innerWidth && Math.min(window.innerWidth, window.innerHeight) <= 600
  })
  const textModalOpenRef = useRef(false)
  const [completionFeedbackMissionId, setCompletionFeedbackMissionId] = useState<string | null>(null)
  const promptedFeedbackLevelsRef = useRef<Set<string>>(
    (() => {
      try {
        const raw = typeof window !== 'undefined' ? localStorage.getItem(FEEDBACK_PROMPTED_LEVELS_KEY) : null
        return new Set<string>(raw ? (JSON.parse(raw) as string[]) : [])
      } catch {
        return new Set<string>()
      }
    })()
  )
  const dialogueTimerRef = useRef<number | null>(null)
  const damageFlashTimerRef = useRef<number | null>(null)
  const achievementTimerRef = useRef<number | null>(null)

  useEffect(() => {
    const container = mountRef.current
    if (!container) return

    // Instantiate modular engine with ONLY the selected character (preventing loading both models)
    const engine = new Engine(container, selectedCharacter)
    engineRef.current = engine
      ; (window as unknown as { __CTC_ENGINE__: Engine | null }).__CTC_ENGINE__ = engine

    // Initialize objectives & mission state
    setObjectives([...engine.missionSystem.getObjectives()])
    setSaveData({ ...engine.missionController.saveManager.getData() })
    setCombatSnapshot(engine.combatManager.getSnapshot())

    const unsubMissionPhase = engine.missionController.events.on('missionPhaseChanged', ev => {
      setMissionPhase(ev.phase)
      setActiveMission(ev.mission)
      setFailureReason(ev.failureReason)
      setRewardGranted(ev.rewardGranted)
      setIsReplay(ev.isReplay)
      if (ev.phase === 'briefing' || ev.phase === 'choice' || ev.phase === 'completed' || ev.phase === 'failed') {
        engine.inputManager.exitPointerLock()
      }
      if (ev.phase === 'completed' && ev.mission?.id) {
        if (!promptedFeedbackLevelsRef.current.has(ev.mission.id)) {
          promptedFeedbackLevelsRef.current.add(ev.mission.id)
          try {
            localStorage.setItem(
              FEEDBACK_PROMPTED_LEVELS_KEY,
              JSON.stringify([...promptedFeedbackLevelsRef.current])
            )
          } catch {
            // ignore storage errors
          }
          setCompletionFeedbackMissionId(ev.mission.id)
        } else {
          setCompletionFeedbackMissionId(null)
        }
      } else {
        setCompletionFeedbackMissionId(null)
      }
      if (ev.phase === 'active' && !userHidGuideRef.current) {
        setGuideVisible(true)
      }
    })

    const unsubObjSnap = engine.missionController.events.on('objectiveSnapshot', snap => {
      setMissionSnapshot(snap)
    })

    const unsubSave = engine.missionController.events.on('saveDataChanged', data => {
      setSaveData({ ...data })
    })

    const unsubCombat = engine.combatManager.events.on('playerCombatChanged', snap => {
      setCombatSnapshot(snap)
    })

    const unsubDamage = engine.combatManager.events.on('damageFeedback', ev => {
      if (ev.target === 'player') {
        setDamageFlash(true)
        if (damageFlashTimerRef.current) clearTimeout(damageFlashTimerRef.current)
        damageFlashTimerRef.current = window.setTimeout(() => setDamageFlash(false), 260)
      }
    })

    const unsubAch = engine.missionController.events.on('achievementUnlocked', ach => {
      setAchievementToast({ title: ach.title, description: ach.description })
      if (achievementTimerRef.current) clearTimeout(achievementTimerRef.current)
      achievementTimerRef.current = window.setTimeout(() => setAchievementToast(null), 4000)
    })

    const unsubPuzzle = engine.missionController.events.on('puzzleModalRequested', () => {
      engine.inputManager.exitPointerLock()
      setPuzzleOpen(true)
    })

    // Subscribe to engine events
    const unsubStats = engine.events.on('stats', newStats => {
      setStats(newStats)
    })

    const unsubPlayer = engine.events.on('playerStats', newPlayerStats => {
      setPlayerStats(newPlayerStats)
    })

    const unsubLock = engine.events.on('pointerLockChange', locked => {
      setIsLocked(locked)
    })

    const unsubObjectives = engine.events.on('objectiveUpdated', objs => {
      setObjectives(objs)
    })

    const unsubPrompt = engine.events.on('interactionPrompt', p => {
      setInteractionPrompt(p.active ? p : null)
    })

    const unsubDialogue = engine.events.on('dialogue', msg => {
      if (dialogueTimerRef.current) clearTimeout(dialogueTimerRef.current)
      setDialogue(msg)
      if (msg) {
        dialogueTimerRef.current = window.setTimeout(() => {
          setDialogue(null)
        }, (msg.duration || 4.5) * 1000)
      }
    })

    // Listen for 'KeyF' to trigger character hand interaction gesture & 'F3' for dev overlay
    const handleKeyDown = (e: KeyboardEvent) => {
      if (textModalOpenRef.current || isTextEntryActive(e.target)) {
        return
      }
      if (e.code === 'KeyF' && !e.repeat) {
        engine.player.triggerHandInteraction()
      }
      if (e.code === 'F3' && !e.repeat) {
        e.preventDefault()
        setShowDevOverlay(prev => !prev)
      }
      if (e.code === 'KeyM' && !e.repeat) {
        e.preventDefault()
        setShowJournal(prev => {
          const next = !prev
          if (next) engine.inputManager.exitPointerLock()
          else engine.inputManager.requestPointerLock()
          return next
        })
      }
      if (e.code === 'KeyH' && !e.repeat) {
        e.preventDefault()
        setGuideVisible(prev => {
          const next = !prev
          userHidGuideRef.current = !next
          return next
        })
      }
      if (e.code === 'KeyX' && !e.repeat) {
        try {
          localStorage.setItem(TUTORIAL_STORAGE_KEY, 'skipped')
        } catch { /* ignore */ }
        setTutorialHint(null)
      }
    }
    window.addEventListener('keydown', handleKeyDown)

      // Expose dev overlay toggle for browser automation / testing
      ; (window as unknown as { __CTC_TOGGLE_PROFILER__: (show?: boolean) => void }).__CTC_TOGGLE_PROFILER__ = (
        show?: boolean
      ) => {
        setShowDevOverlay(prev => (typeof show === 'boolean' ? show : !prev))
      }

    return () => {
      window.removeEventListener('keydown', handleKeyDown)
      unsubStats()
      unsubPlayer()
      unsubLock()
      unsubObjectives()
      unsubPrompt()
      unsubDialogue()
      unsubMissionPhase()
      unsubObjSnap()
      unsubSave()
      unsubCombat()
      unsubDamage()
      unsubAch()
      unsubPuzzle()
      if (dialogueTimerRef.current) clearTimeout(dialogueTimerRef.current)
      if (damageFlashTimerRef.current) clearTimeout(damageFlashTimerRef.current)
      if (achievementTimerRef.current) clearTimeout(achievementTimerRef.current)
      engine.dispose()
      engineRef.current = null
        ; (window as unknown as { __CTC_ENGINE__: Engine | null }).__CTC_ENGINE__ = null
    }
  }, [selectedCharacter])

  const markTutorialSeen = useCallback((id: TutorialHint['id'] | 'ALL') => {
    if (typeof window === 'undefined') return
    try {
      if (id === 'ALL') {
        localStorage.setItem(TUTORIAL_STORAGE_KEY, 'skipped')
        setTutorialHint(null)
        return
      }
      const raw = localStorage.getItem(TUTORIAL_STORAGE_KEY)
      if (raw === 'skipped') return
      const arr: string[] = raw ? JSON.parse(raw) : []
      if (!arr.includes(id)) {
        arr.push(id)
        localStorage.setItem(TUTORIAL_STORAGE_KEY, JSON.stringify(arr))
      }
    } catch {
      // ignore
    }
    setTutorialHint(null)
  }, [])

  const tryShowTutorial = useCallback((id: TutorialHint['id']) => {
    if (typeof window === 'undefined') return
    try {
      const raw = localStorage.getItem(TUTORIAL_STORAGE_KEY)
      if (raw === 'skipped') return
      const arr: string[] = raw ? JSON.parse(raw) : []
      if (arr.includes(id)) return
      setTutorialHint(TUTORIAL_HINTS[id])
    } catch {
      // ignore
    }
  }, [])

  useEffect(() => {
    return subscribeToAuthState(user => {
      setAuthUser(user)
    })
  }, [])

  useEffect(() => {
    const computeOrientation = (touchActive: boolean) => {
      const portraitPhone =
        touchActive &&
        window.innerHeight > window.innerWidth &&
        Math.min(window.innerWidth, window.innerHeight) <= 600
      setIsMobilePortrait(portraitPhone)
    }

    computeOrientation(isTouchDevice)

    const updateTouchAndOrientation = () => {
      const touchNow = isTouchDevice || isTouchPrimaryDevice()
      if (isTouchPrimaryDevice()) {
        setIsTouchDevice(true)
        engineRef.current?.inputManager.setTouchInputMode(true)
      }
      computeOrientation(touchNow)
    }
    const handlePointerDown = (e: PointerEvent) => {
      if (e.pointerType === 'touch') {
        setIsTouchDevice(true)
        engineRef.current?.inputManager.setTouchInputMode(true)
        computeOrientation(true)
      }
    }
    const handleTouchStart = () => {
      setIsTouchDevice(true)
      engineRef.current?.inputManager.setTouchInputMode(true)
      computeOrientation(true)
    }
    window.addEventListener('resize', updateTouchAndOrientation)
    window.addEventListener('orientationchange', updateTouchAndOrientation)
    window.visualViewport?.addEventListener('resize', updateTouchAndOrientation)
    window.addEventListener('pointerdown', handlePointerDown, { passive: true })
    window.addEventListener('touchstart', handleTouchStart, { passive: true })
    return () => {
      window.removeEventListener('resize', updateTouchAndOrientation)
      window.removeEventListener('orientationchange', updateTouchAndOrientation)
      window.visualViewport?.removeEventListener('resize', updateTouchAndOrientation)
      window.removeEventListener('pointerdown', handlePointerDown)
      window.removeEventListener('touchstart', handleTouchStart)
    }
  }, [isTouchDevice])

  useEffect(() => {
    const textModalOpen = showAuthModal || showFeedbackModal
    textModalOpenRef.current = textModalOpen
    engineRef.current?.inputManager.setShortcutsBlocked(textModalOpen)
  }, [showAuthModal, showFeedbackModal])

  useEffect(() => {
    const shouldPause =
      isMobilePortrait ||
      !hasCompletedAccountGate ||
      !isLocked ||
      showJournal ||
      puzzleOpen ||
      showAuthModal ||
      showFeedbackModal ||
      showSettingsModal ||
      missionPhase === 'briefing' ||
      missionPhase === 'choice' ||
      missionPhase === 'completed' ||
      missionPhase === 'failed'
    engineRef.current?.setPaused(shouldPause)
  }, [isMobilePortrait, hasCompletedAccountGate, isLocked, showJournal, puzzleOpen, showAuthModal, showFeedbackModal, showSettingsModal, missionPhase])

  useEffect(() => {
    if (!isLocked && missionPhase === 'idle') return
    if (missionSnapshot?.objective.type === 'defeat_enemies' || missionSnapshot?.objective.type === 'survive_encounter') {
      tryShowTutorial('combat')
    } else if (missionSnapshot?.objective.requireVehicle || interactionPrompt?.interactionType === 'vehicle_enter') {
      tryShowTutorial('vehicle')
    } else if (interactionPrompt?.active) {
      tryShowTutorial('interact')
    } else if (isLocked && missionPhase === 'idle') {
      tryShowTutorial('movement')
    }
  }, [isLocked, missionPhase, missionSnapshot?.objective.id, interactionPrompt?.active, interactionPrompt?.interactionType, tryShowTutorial])

  const handleSelectCharacter = useCallback((id: CharacterId) => {
    setSelectedCharacter(id)
    if (typeof window !== 'undefined') {
      localStorage.setItem('ctc_selected_character', id)
    }
  }, [])

  const handleRequestLock = useCallback((forceTouchMode = false) => {
    if (forceTouchMode) {
      setIsTouchDevice(true)
    }
    if (engineRef.current) {
      engineRef.current.inputManager.requestPointerLock(forceTouchMode)
    }
  }, [])

  const handleResetPosition = useCallback(() => {
    if (engineRef.current) {
      engineRef.current.playerController.teleport(0, 0, 8)
      engineRef.current.thirdPersonCamera.snapBehindPlayer(
        engineRef.current.player.getPosition(),
        Math.PI
      )
    }
  }, [])

  return (
    <div className="game-wrapper">
      {/* 3D Rendering Canvas Container */}
      <div ref={mountRef} className="canvas-container" />

      {/* Heads-Up Display */}
      <HUD
        stats={stats}
        playerStats={playerStats}
        objectives={objectives}
        interactionPrompt={interactionPrompt}
        dialogue={dialogue}
        combatSnapshot={combatSnapshot}
        missionSnapshot={missionSnapshot}
        nextMainMission={engineRef.current?.missionController.getNextAvailableMainMission() ?? null}
        saveData={saveData}
        achievementToast={achievementToast}
        damageFlash={damageFlash}
        onOpenJournal={() => {
          engineRef.current?.inputManager.exitPointerLock()
          setShowJournal(true)
        }}
        onOpenFeedback={() => {
          engineRef.current?.inputManager.exitPointerLock()
          setShowFeedbackModal(true)
        }}
        onOpenSettings={() => {
          engineRef.current?.inputManager.exitPointerLock()
          setShowSettingsModal(true)
        }}
        isTouchDevice={isTouchDevice}
      />

      {/* Persistent Step-by-Step Mission Guide HUD & Contextual Tutorial */}
      <MissionGuideHUD
        snapshot={missionSnapshot}
        visible={guideVisible}
        hasActivePrompt={Boolean(interactionPrompt?.active)}
        onToggleVisible={() => {
          setGuideVisible(prev => {
            const next = !prev
            userHidGuideRef.current = !next
            return next
          })
        }}
        tutorialHint={tutorialHint}
        onDismissTutorial={() => tutorialHint && markTutorialSeen(tutorialHint.id)}
        onSkipAllTutorials={() => markTutorialSeen('ALL')}
        isTouchDevice={isTouchDevice}
      />

      {/* Mission Briefings, Puzzles, Story Choices, Results & Tactical Map */}
      {engineRef.current && saveData && (
        <MissionOverlay
          phase={missionPhase}
          activeMission={activeMission}
          failureReason={failureReason}
          rewardGranted={rewardGranted}
          isReplay={isReplay}
          snapshot={missionSnapshot}
          saveData={saveData}
          mainMissions={engineRef.current.missionController.getMainMissions()}
          sideMissions={engineRef.current.missionController.getSideMissions()}
          playerPosition={
            playerStats
              ? { x: playerStats.position.x, y: playerStats.position.y, z: playerStats.position.z }
              : null
          }
          showJournal={showJournal}
          puzzleOpen={puzzleOpen}
          onOpenPuzzle={() => {
            engineRef.current?.inputManager.exitPointerLock()
            setPuzzleOpen(true)
          }}
          onClosePuzzle={() => {
            setPuzzleOpen(false)
            engineRef.current?.inputManager.requestPointerLock()
          }}
          onCloseJournal={() => {
            setShowJournal(false)
            engineRef.current?.inputManager.requestPointerLock()
          }}
          onAcceptBriefing={() => {
            engineRef.current?.missionController.acceptBriefingAndStart()
            engineRef.current?.inputManager.requestPointerLock()
          }}
          onCancelBriefing={() => {
            engineRef.current?.missionController.cancelBriefing()
            engineRef.current?.inputManager.requestPointerLock()
          }}
          onRetryCheckpoint={() => {
            engineRef.current?.missionController.retryFromCheckpoint()
            engineRef.current?.inputManager.requestPointerLock()
          }}
          onAbandonMission={() => {
            engineRef.current?.missionController.abandonMission()
            engineRef.current?.inputManager.requestPointerLock()
          }}
          onAcknowledgeEnd={() => {
            engineRef.current?.missionController.acknowledgeCompletionOrFailure()
            engineRef.current?.inputManager.requestPointerLock()
          }}
          onSubmitPuzzle={(correct: boolean) => engineRef.current?.missionController.submitPuzzleAnswer(correct)}
          onSubmitChoice={(opt: MissionChoiceOption) => engineRef.current?.missionController.submitFinalChoice(opt)}
          onReplayMission={(id: string) => engineRef.current?.missionController.replayMainMission(id)}
          onResetSave={() => {
            if (engineRef.current) {
              const reset = engineRef.current.missionController.saveManager.reset()
              setSaveData({ ...reset })
              engineRef.current.missionController.refreshWorldStartTriggers()
            }
          }}
          showCompletionFeedbackPrompt={
            missionPhase === 'completed' &&
            Boolean(activeMission?.id) &&
            completionFeedbackMissionId === activeMission?.id
          }
          onGiveCompletionFeedback={() => {
            setCompletionFeedbackMissionId(null)
            setShowFeedbackModal(true)
          }}
          onDismissCompletionFeedback={() => {
            setCompletionFeedbackMissionId(null)
          }}
          isTouchDevice={isTouchDevice}
        />
      )}

      {/* Initial Welcome / Account Selection Screen */}
      {!hasCompletedAccountGate &&
        missionPhase === 'idle' &&
        !showJournal &&
        !showAuthModal &&
        !showFeedbackModal &&
        !showSettingsModal && (
          <WelcomeAccountScreen
            authUser={authUser}
            onChooseSignIn={() => {
              if (authUser) {
                setHasCompletedAccountGate(true)
              } else {
                setShowAuthModal(true)
              }
            }}
            onContinueAsGuest={() => setHasCompletedAccountGate(true)}
          />
        )}

      {/* Controls and Pause/Entry Overlay */}
      {hasCompletedAccountGate &&
        missionPhase === 'idle' &&
        !showJournal &&
        !showAuthModal &&
        !showFeedbackModal &&
        !showSettingsModal && (
          <ControlsOverlay
            isLocked={isLocked}
            selectedCharacter={selectedCharacter}
            onSelectCharacter={handleSelectCharacter}
            onRequestLock={handleRequestLock}
            onResetPosition={handleResetPosition}
            authUser={authUser}
            onOpenAuth={() => setShowAuthModal(true)}
            onOpenFeedback={() => setShowFeedbackModal(true)}
            onOpenSettings={() => setShowSettingsModal(true)}
            isTouchDevice={isTouchDevice}
          />
        )}

      {/* Mobile / Tablet Touch Controls */}
      <TouchControls
        visible={
          !isMobilePortrait &&
          isTouchDevice &&
          isLocked &&
          hasCompletedAccountGate &&
          !showJournal &&
          !puzzleOpen &&
          !showAuthModal &&
          !showFeedbackModal &&
          !showSettingsModal &&
          (missionPhase === 'idle' || missionPhase === 'active')
        }
        inputManager={engineRef.current?.inputManager ?? null}
        hasInteractPrompt={Boolean(interactionPrompt?.active)}
        onPause={() => engineRef.current?.inputManager.exitPointerLock()}
        onInteractGesture={() => engineRef.current?.player.triggerHandInteraction()}
      />

      {/* Mobile Portrait Rotate-Device Prompt */}
      {isMobilePortrait && <RotateDeviceOverlay />}

      {/* Settings & Optional Firebase Auth / Feedback Modals */}
      <SettingsModal
        open={showSettingsModal}
        engine={engineRef.current}
        authUser={authUser}
        onClose={() => setShowSettingsModal(false)}
        onOpenFeedback={() => setShowFeedbackModal(true)}
        onOpenAuth={() => setShowAuthModal(true)}
      />
      <AuthModal
        open={showAuthModal}
        user={authUser}
        onClose={() => setShowAuthModal(false)}
        onSuccess={() => setHasCompletedAccountGate(true)}
      />
      <FeedbackModal
        open={showFeedbackModal}
        user={authUser}
        onClose={() => setShowFeedbackModal(false)}
      />

      {/* Developer Performance Profiler Overlay (F3) */}
      {showDevOverlay && (
        <DeveloperOverlay
          engine={engineRef.current}
          onClose={() => setShowDevOverlay(false)}
        />
      )}
    </div>
  )
}
