import * as THREE from 'three'
import { EventEmitter } from '../core/EventEmitter'
import type { DialogueMessage } from '../core/Types'
import type { InteractionManager } from '../interaction/InteractionManager'
import { INTERACTION_PRIORITIES } from '../interaction/InteractionTypes'
import type { CombatManager } from '../combat/CombatManager'
import type { PlayerController } from '../entities/PlayerController'
import type { VehicleManager } from '../vehicles/VehicleManager'
import type {
  ActiveObjectiveSnapshot,
  DynamicEventDefinition,
  MissionCategory,
  MissionChoiceOption,
  MissionDefinition,
  MissionObjectiveDef,
  MissionPhase,
  SaveDataV1,
  SideMissionDefinition,
} from './MissionTypes'
import { SaveManager } from './SaveManager'
import { MissionWorldMarkers } from './MissionWorldMarkers'
import { ACHIEVEMENTS } from './LoreAndAchievements'

export type MissionControllerEvents = {
  missionPhaseChanged: {
    phase: MissionPhase
    mission: MissionDefinition | SideMissionDefinition | DynamicEventDefinition | null
    failureReason?: string
    rewardGranted?: boolean
    isReplay?: boolean
  }
  objectiveSnapshot: ActiveObjectiveSnapshot | null
  saveDataChanged: Readonly<SaveDataV1>
  achievementUnlocked: { id: string; title: string; description: string }
  puzzleModalRequested: void
  dialogue: DialogueMessage
}

export class MissionController {
  public readonly events = new EventEmitter<MissionControllerEvents>()
  public readonly saveManager = new SaveManager()
  public readonly worldMarkers = new MissionWorldMarkers()

  private interactionManager: InteractionManager
  private combatManager: CombatManager
  private playerController: PlayerController
  private vehicleManager: VehicleManager

  private mainMissions: MissionDefinition[] = []
  private sideMissions: SideMissionDefinition[] = []
  private dynamicEvents: DynamicEventDefinition[] = []

  private phase: MissionPhase = 'idle'
  private activeEntry:
    | { kind: 'main'; def: MissionDefinition }
    | { kind: 'side'; def: SideMissionDefinition }
    | { kind: 'event'; def: DynamicEventDefinition }
    | null = null

  private objectiveIndex = 0
  private checkpointObjectiveIndex = 0
  private checkpointPlayerPos = new THREE.Vector3(0, 0.35, 8)
  private progressCurrent = 0
  private progressRequired = 1
  private collectedIds = new Set<string>()
  private timerRemaining: number | null = null
  private surviveElapsed = 0

  private registeredWorldTriggerIds: string[] = []
  private registeredObjectiveInteractionIds: string[] = []

  // Dynamic event cooldowns & UI snapshot throttling
  private eventCooldown = 18
  private activeEventTriggerId: string | null = null
  private lastEventIndex = -1
  private snapshotEmitTimer = 0
  private lastCamForward = new THREE.Vector3(0, 0, -1)

  constructor(
    interactionManager: InteractionManager,
    combatManager: CombatManager,
    playerController: PlayerController,
    vehicleManager: VehicleManager
  ) {
    this.interactionManager = interactionManager
    this.combatManager = combatManager
    this.playerController = playerController
    this.vehicleManager = vehicleManager

    this.applySavedPerks()
    this.bindCombatListeners()
  }

  private applySavedPerks(): void {
    const data = this.saveManager.getData()
    let bonusHp = 0
    let bonusDmg = 0
    if (data.unlockedAchievements.includes('ach_chapter_1')) bonusHp += 15
    if (data.unlockedAchievements.includes('ach_conquer_seaview')) bonusHp += 25
    if (data.unlockedAchievements.includes('ach_chapter_2')) bonusDmg += 5
    this.combatManager.setPerks(bonusHp, bonusDmg)
  }

  private bindCombatListeners(): void {
    this.combatManager.events.on('enemyDefeated', ({ totalDefeated }) => {
      if (totalDefeated >= 10) {
        this.unlockAchievement('ach_brawler')
      }
      if (this.phase === 'active' && this.activeEntry) {
        const obj = this.getCurrentObjectiveDef()
        if (obj && obj.type === 'defeat_enemies') {
          const total = obj.enemies?.length ?? 1
          const alive = this.combatManager.getAliveEnemies().length
          this.progressCurrent = total - alive
        }
      }
    })

    this.combatManager.events.on('allEnemiesDefeated', () => {
      if (this.phase !== 'active' || !this.activeEntry) return
      const obj = this.getCurrentObjectiveDef()
      if (obj && (obj.type === 'defeat_enemies' || obj.type === 'survive_encounter')) {
        this.completeCurrentObjective()
      }
    })

    this.combatManager.events.on('playerDefeated', () => {
      if (this.phase === 'active') {
        this.failMission('You were knocked out in combat.')
      } else {
        // Free roam KO: restore at Town Centre
        this.combatManager.resetPlayerHealth()
        this.playerController.teleport(0, 0.35, 8)
        this.emitDialogue('Seaview Clinic', 'MEDICAL RECOVERY', 'You were patched up at Town Centre.')
      }
    })

    this.combatManager.events.on('allyDefeated', ({ name }) => {
      if (this.phase === 'active') {
        this.failMission(`${name} was defeated!`)
      }
    })
  }

  public registerContent(
    mainMissions: MissionDefinition[],
    sideMissions: SideMissionDefinition[],
    dynamicEvents: DynamicEventDefinition[]
  ): void {
    this.mainMissions = [...mainMissions].sort((a, b) => a.number - b.number)
    this.sideMissions = sideMissions
    this.dynamicEvents = dynamicEvents
    this.refreshWorldStartTriggers()
  }

  public getMainMissions(): readonly MissionDefinition[] {
    return this.mainMissions
  }

  public getSideMissions(): readonly SideMissionDefinition[] {
    return this.sideMissions
  }

  public getPhase(): MissionPhase {
    return this.phase
  }

  public isMainMissionUnlocked(mission: MissionDefinition): boolean {
    if (!mission.unlockAfterMissionId) return true
    return this.saveManager.isMainMissionCompleted(mission.unlockAfterMissionId)
  }

  public getNextAvailableMainMission(): MissionDefinition | null {
    return (
      this.mainMissions.find(
        m => !this.saveManager.isMainMissionCompleted(m.id) && this.isMainMissionUnlocked(m)
      ) || null
    )
  }

  public refreshWorldStartTriggers(): void {
    for (const id of this.registeredWorldTriggerIds) {
      this.interactionManager.unregister(id)
    }
    this.registeredWorldTriggerIds = []
    this.worldMarkers.clearPrefix('start_')

    if (this.phase !== 'idle') return

    // Register next available main mission start
    const nextMain = this.getNextAvailableMainMission()
    if (nextMain) {
      const trigId = `mission_start_${nextMain.id}`
      this.interactionManager.register({
        id: trigId,
        type: 'npc_talk',
        category: 'npc',
        priority: 85,
        position: new THREE.Vector3(nextMain.startPosition.x, nextMain.startPosition.y, nextMain.startPosition.z),
        interactionRadius: 3.0,
        actionName: 'Start Mission',
        targetName: `M${nextMain.number}: ${nextMain.title}`,
        promptText: `Talk to ${nextMain.giverName} — Mission ${nextMain.number}: ${nextMain.title}`,
        promptKey: 'F',
        onInteract: () => this.openMissionBriefing('main', nextMain.id),
      })
      this.registeredWorldTriggerIds.push(trigId)
      this.worldMarkers.setMarker(`start_${nextMain.id}`, 'main_start', nextMain.startPosition)
    }

    // Register all side missions across the 6 districts
    for (const side of this.sideMissions) {
      const trigId = `side_start_${side.id}`
      const done = this.saveManager.getData().completedSideMissions.includes(side.id)
      this.interactionManager.register({
        id: trigId,
        type: 'npc_talk',
        category: 'npc',
        priority: INTERACTION_PRIORITIES.NPC + 8,
        position: new THREE.Vector3(side.startPosition.x, side.startPosition.y, side.startPosition.z),
        interactionRadius: 2.8,
        actionName: done ? 'Replay Side Job' : 'Side Mission',
        targetName: side.title,
        promptText: `${side.giverName} — ${side.title}${done ? ' (Replay)' : ''}`,
        promptKey: 'F',
        onInteract: () => this.openMissionBriefing('side', side.id),
      })
      this.registeredWorldTriggerIds.push(trigId)
      this.worldMarkers.setMarker(`start_side_${side.id}`, 'side_start', side.startPosition)
    }
  }

  public openMissionBriefing(kind: 'main' | 'side', id: string): void {
    if (this.phase !== 'idle') return
    if (kind === 'main') {
      const def = this.mainMissions.find(m => m.id === id)
      if (!def) return
      if (!this.isMainMissionUnlocked(def)) {
        this.emitDialogue(def.giverName, 'LOCKED', 'Complete the previous mission first.')
        return
      }
      this.activeEntry = { kind: 'main', def }
      this.phase = 'briefing'
      this.events.emit('missionPhaseChanged', { phase: 'briefing', mission: def })
    } else {
      const def = this.sideMissions.find(s => s.id === id)
      if (!def) return
      this.activeEntry = { kind: 'side', def }
      this.phase = 'briefing'
      this.events.emit('missionPhaseChanged', { phase: 'briefing', mission: def })
    }
  }

  public cancelBriefing(): void {
    if (this.phase !== 'briefing') return
    this.phase = 'idle'
    this.activeEntry = null
    this.events.emit('missionPhaseChanged', { phase: 'idle', mission: null })
  }

  public acceptBriefingAndStart(): void {
    if (this.phase !== 'briefing' || !this.activeEntry) return
    this.beginMissionRun(0)
  }

  public replayMainMission(missionId: string): boolean {
    const def = this.mainMissions.find(m => m.id === missionId)
    if (!def || !this.isMainMissionUnlocked(def)) return false
    this.cleanupActiveEntities()
    this.activeEntry = { kind: 'main', def }
    this.phase = 'briefing'
    this.events.emit('missionPhaseChanged', { phase: 'briefing', mission: def })
    return true
  }

  private beginMissionRun(startObjectiveIndex: number): void {
    if (!this.activeEntry) return
    this.phase = 'active'
    this.objectiveIndex = startObjectiveIndex
    this.checkpointObjectiveIndex = startObjectiveIndex
    this.checkpointPlayerPos.copy(this.playerController.position)
    this.combatManager.resetPlayerHealth()
    this.clearDynamicEventTrigger()
    this.refreshWorldStartTriggers()

    this.events.emit('missionPhaseChanged', {
      phase: 'active',
      mission: this.activeEntry.def,
    })

    this.setupCurrentObjective()
  }

  public retryFromCheckpoint(): void {
    if (!this.activeEntry || this.phase !== 'failed') return
    this.cleanupActiveEntities()
    this.playerController.teleport(
      this.checkpointPlayerPos.x,
      this.checkpointPlayerPos.y,
      this.checkpointPlayerPos.z
    )
    this.beginMissionRun(this.checkpointObjectiveIndex)
  }

  public abandonMission(): void {
    this.cleanupActiveEntities()
    this.phase = 'idle'
    this.activeEntry = null
    if (this.combatManager.getHp() <= 0) {
      this.combatManager.resetPlayerHealth()
    }
    this.events.emit('objectiveSnapshot', null)
    this.events.emit('missionPhaseChanged', { phase: 'idle', mission: null })
    this.refreshWorldStartTriggers()
  }

  private getCurrentObjectiveDef(): MissionObjectiveDef | null {
    if (!this.activeEntry) return null
    return this.activeEntry.def.objectives[this.objectiveIndex] || null
  }

  private setupCurrentObjective(): void {
    this.clearObjectiveEntitiesAndMarkers()
    const obj = this.getCurrentObjectiveDef()
    if (!obj || !this.activeEntry) return

    if (obj.isCheckpoint) {
      this.checkpointObjectiveIndex = this.objectiveIndex
      this.checkpointPlayerPos.copy(this.playerController.position)
    }

    this.collectedIds.clear()
    this.progressCurrent = 0
    this.surviveElapsed = 0
    this.timerRemaining = obj.timeLimitSeconds ?? obj.durationSeconds ?? null

    if (obj.startDialogue) {
      this.emitDialogue(obj.startDialogue.speaker, obj.startDialogue.title, obj.startDialogue.text)
    }

    // Spawn enemies if defined
    if (obj.enemies && obj.enemies.length > 0) {
      this.combatManager.spawnEnemies(obj.enemies)
    }

    // Spawn ally NPC if defined
    if (obj.npc) {
      this.combatManager.spawnAlly(obj.npc)
    }

    // Configure objective-specific interactions & markers
    if (obj.type === 'reach_location' || obj.type === 'escape_pursuit' || obj.type === 'timed_challenge') {
      this.progressRequired = 1
      if (obj.targetPosition) {
        this.worldMarkers.setMarker(`obj_${obj.id}`, 'objective', obj.targetPosition)
      }
    } else if (obj.type === 'collect_item' && obj.items) {
      this.progressRequired = obj.items.length
      for (const item of obj.items) {
        this.worldMarkers.setMarker(`obj_item_${item.id}`, 'collectible', item.position)
        const trigId = `obj_pickup_${item.id}`
        this.interactionManager.register({
          id: trigId,
          type: 'pickup',
          category: 'object',
          priority: 88,
          position: new THREE.Vector3(item.position.x, item.position.y, item.position.z),
          interactionRadius: item.radius ?? 2.4,
          actionName: 'Collect',
          targetName: item.label,
          promptText: `Collect ${item.label}`,
          promptKey: 'F',
          isOneTime: true,
          onInteract: () => {
            if (this.collectedIds.has(item.id)) return
            this.collectedIds.add(item.id)
            this.progressCurrent = this.collectedIds.size
            this.worldMarkers.removeMarker(`obj_item_${item.id}`)
            this.interactionManager.unregister(trigId)
            this.emitDialogue('Field Log', 'CLUE RECOVERED', `Collected: ${item.label} (${this.progressCurrent}/${this.progressRequired})`)
            if (this.progressCurrent >= this.progressRequired) {
              this.completeCurrentObjective()
            }
          },
        })
        this.registeredObjectiveInteractionIds.push(trigId)
      }
    } else if (obj.type === 'interact_object' && obj.targetPosition) {
      this.progressRequired = 1
      this.worldMarkers.setMarker(`obj_${obj.id}`, 'interact', obj.targetPosition)
      const trigId = `obj_interact_${obj.id}`
      this.interactionManager.register({
        id: trigId,
        type: 'activate',
        category: 'object',
        priority: INTERACTION_PRIORITIES.OBJECT + 25,
        position: new THREE.Vector3(obj.targetPosition.x, obj.targetPosition.y, obj.targetPosition.z),
        interactionRadius: obj.radius ?? 2.8,
        actionName: 'Interact',
        targetName: obj.title,
        promptText: obj.title,
        promptKey: 'F',
        isOneTime: true,
        onInteract: () => {
          this.progressCurrent = 1
          this.completeCurrentObjective()
        },
      })
      this.registeredObjectiveInteractionIds.push(trigId)
    } else if (obj.type === 'defeat_enemies') {
      this.progressRequired = obj.enemies?.length ?? 1
    } else if (obj.type === 'survive_encounter') {
      this.progressRequired = Math.round(obj.durationSeconds ?? 20)
    } else if (obj.type === 'protect_npc' || obj.type === 'follow_target') {
      this.progressRequired = 1
      const dest = obj.npc?.destination || obj.targetPosition
      if (dest) {
        this.worldMarkers.setMarker(`obj_${obj.id}`, 'objective', dest)
      }
    } else if (obj.type === 'solve_puzzle' && obj.targetPosition) {
      this.progressRequired = 1
      this.worldMarkers.setMarker(`obj_${obj.id}`, 'interact', obj.targetPosition)
      const trigId = `obj_puzzle_${obj.id}`
      this.interactionManager.register({
        id: trigId,
        type: 'activate',
        category: 'object',
        priority: INTERACTION_PRIORITIES.OBJECT + 25,
        position: new THREE.Vector3(obj.targetPosition.x, obj.targetPosition.y, obj.targetPosition.z),
        interactionRadius: obj.radius ?? 2.8,
        actionName: 'Solve',
        targetName: obj.title,
        promptText: obj.puzzle?.prompt || obj.title,
        promptKey: 'F',
        onInteract: () => {
          this.events.emit('puzzleModalRequested', undefined)
          this.events.emit('objectiveSnapshot', this.buildSnapshot(this.playerController.position))
        },
      })
      this.registeredObjectiveInteractionIds.push(trigId)
    }

    this.events.emit('objectiveSnapshot', this.buildSnapshot(this.playerController.position))
  }

  public submitPuzzleAnswer(correct: boolean): void {
    const obj = this.getCurrentObjectiveDef()
    if (this.phase !== 'active' || !obj || obj.type !== 'solve_puzzle') return
    if (correct) {
      this.progressCurrent = 1
      this.completeCurrentObjective()
    } else {
      this.combatManager.damagePlayer(10)
      this.emitDialogue('Security Lock', 'INCORRECT CODE', 'Shock trap triggered! Check the clues and try again.')
    }
  }

  private completeCurrentObjective(): void {
    if (!this.activeEntry || this.phase !== 'active') return
    this.clearObjectiveEntitiesAndMarkers()

    this.objectiveIndex += 1
    if (this.objectiveIndex >= this.activeEntry.def.objectives.length) {
      this.finishMission()
    } else {
      this.setupCurrentObjective()
    }
  }

  private finishMission(): void {
    if (!this.activeEntry) return
    this.cleanupActiveEntities()

    const { kind, def } = this.activeEntry
    if (kind === 'main' && def.finalChoice && !this.saveManager.getData().decisions[def.id]) {
      this.phase = 'choice'
      this.events.emit('objectiveSnapshot', null)
      this.events.emit('missionPhaseChanged', { phase: 'choice', mission: def })
      return
    }

    this.finalizeMissionCompletion()
  }

  public submitFinalChoice(option: MissionChoiceOption): void {
    if (!this.activeEntry || this.activeEntry.kind !== 'main' || this.phase !== 'choice') return
    this.saveManager.setDecision(
      this.activeEntry.def.id,
      option.id,
      option.reputationDelta,
      option.moneyBonus ?? 0
    )
    this.emitDialogue('Story Decision', option.label, option.loreSummary)
    this.finalizeMissionCompletion()
  }

  private finalizeMissionCompletion(): void {
    if (!this.activeEntry) return
    const { kind, def } = this.activeEntry
    let rewardGranted = false
    let isReplay = false

    if (kind === 'main') {
      isReplay = this.saveManager.isMainMissionCompleted(def.id)
      rewardGranted = this.saveManager.markMainMissionCompleted(def.id, def.rewards)
      this.checkMainAchievements(def.id)
    } else if (kind === 'side') {
      isReplay = this.saveManager.getData().completedSideMissions.includes(def.id)
      rewardGranted = this.saveManager.markSideMissionCompleted(def.id, def.rewards)
      if (this.saveManager.getData().completedSideMissions.length >= 3) {
        this.unlockAchievement('ach_side_helper')
      }
    } else {
      rewardGranted = this.saveManager.grantDynamicEventReward(def.id, def.rewards)
      isReplay = !rewardGranted
      if (this.saveManager.getData().completedEventsCount >= 2) {
        this.unlockAchievement('ach_event_responder')
      }
    }

    this.phase = 'completed'
    this.events.emit('objectiveSnapshot', null)
    this.events.emit('saveDataChanged', this.saveManager.getData())
    this.events.emit('missionPhaseChanged', {
      phase: 'completed',
      mission: def,
      rewardGranted,
      isReplay,
    })
  }

  public acknowledgeCompletionOrFailure(): void {
    this.cleanupActiveEntities()
    this.phase = 'idle'
    this.activeEntry = null
    this.events.emit('objectiveSnapshot', null)
    this.events.emit('missionPhaseChanged', { phase: 'idle', mission: null })
    this.refreshWorldStartTriggers()
  }

  private failMission(reason: string): void {
    if (this.phase !== 'active' || !this.activeEntry) return
    this.cleanupActiveEntities()
    this.phase = 'failed'
    this.events.emit('objectiveSnapshot', null)
    this.events.emit('missionPhaseChanged', {
      phase: 'failed',
      mission: this.activeEntry.def,
      failureReason: reason,
    })
  }

  private checkMainAchievements(missionId: string): void {
    if (missionId === 'm01_missing_cargo') this.unlockAchievement('ach_first_clue')
    if (missionId === 'm03_harbour_escape') this.unlockAchievement('ach_chapter_1')
    if (missionId === 'm06_the_convoy') this.unlockAchievement('ach_chapter_2')
    if (missionId === 'm09_the_lighthouse') this.unlockAchievement('ach_chapter_3')
    if (missionId === 'm12_last_shipment') this.unlockAchievement('ach_conquer_seaview')
  }

  private unlockAchievement(id: string): void {
    if (this.saveManager.unlockAchievement(id)) {
      this.applySavedPerks()
      const def = ACHIEVEMENTS.find(a => a.id === id)
      if (def) {
        this.events.emit('achievementUnlocked', {
          id: def.id,
          title: def.title,
          description: def.description,
        })
      }
    }
  }

  private clearObjectiveEntitiesAndMarkers(): void {
    this.combatManager.clearEnemies()
    this.combatManager.clearAlly()
    this.worldMarkers.clearPrefix('obj_')
    for (const id of this.registeredObjectiveInteractionIds) {
      this.interactionManager.unregister(id)
    }
    this.registeredObjectiveInteractionIds = []
  }

  private cleanupActiveEntities(): void {
    this.clearObjectiveEntitiesAndMarkers()
  }

  private clearDynamicEventTrigger(): void {
    if (this.activeEventTriggerId) {
      this.interactionManager.unregister(this.activeEventTriggerId)
      this.worldMarkers.removeMarker('event_active')
      this.activeEventTriggerId = null
    }
  }

  public update(dt: number, playerPos: THREE.Vector3, cameraForward?: THREE.Vector3): void {
    if (cameraForward) {
      this.lastCamForward.copy(cameraForward)
    }
    this.worldMarkers.update(dt)

    if (this.phase === 'idle') {
      this.updateDynamicEventSpawner(dt, playerPos)
      return
    }

    if (this.phase !== 'active' || !this.activeEntry) return

    const obj = this.getCurrentObjectiveDef()
    if (!obj) return

    // Timed countdown
    if (this.timerRemaining !== null) {
      this.timerRemaining = Math.max(0, this.timerRemaining - dt)
      if (obj.type === 'survive_encounter') {
        this.surviveElapsed += dt
        this.progressCurrent = Math.min(this.progressRequired, Math.floor(this.surviveElapsed))
        if (this.timerRemaining <= 0) {
          this.completeCurrentObjective()
          return
        }
      } else if (this.timerRemaining <= 0) {
        this.failMission('Time expired before completing the objective.')
        return
      }
    }

    // Location & Escort checks
    if (obj.type === 'reach_location' || obj.type === 'escape_pursuit' || obj.type === 'timed_challenge') {
      if (obj.targetPosition) {
        const dist = Math.hypot(playerPos.x - obj.targetPosition.x, playerPos.z - obj.targetPosition.z)
        const radius = obj.radius ?? 4.5
        if (dist <= radius) {
          if (!obj.requireVehicle || this.vehicleManager.isDriving()) {
            this.progressCurrent = 1
            this.completeCurrentObjective()
            return
          }
        }
      }
    } else if (obj.type === 'protect_npc' || obj.type === 'follow_target') {
      const ally = this.combatManager.getAlly()
      const dest = obj.npc?.destination || obj.targetPosition
      if (ally && ally.isAlive && dest) {
        const distPlayer = Math.hypot(playerPos.x - dest.x, playerPos.z - dest.z)
        const distAlly = Math.hypot(ally.position.x - dest.x, ally.position.z - dest.z)
        const rad = obj.npc?.destinationRadius ?? obj.radius ?? 5.0
        if (distPlayer <= rad && distAlly <= rad + 3.0) {
          this.progressCurrent = 1
          this.completeCurrentObjective()
          return
        }
      }
    }

    this.snapshotEmitTimer += dt
    if (this.snapshotEmitTimer >= 0.1) {
      this.snapshotEmitTimer = 0
      this.events.emit('objectiveSnapshot', this.buildSnapshot(playerPos))
    }
  }

  private updateDynamicEventSpawner(dt: number, playerPos: THREE.Vector3): void {
    if (this.dynamicEvents.length === 0 || this.activeEventTriggerId) return
    this.eventCooldown -= dt
    if (this.eventCooldown > 0) return

    // Pick a dynamic event within 95m of the player
    let chosenIdx = -1
    for (let i = 0; i < this.dynamicEvents.length; i++) {
      const idx = (this.lastEventIndex + 1 + i) % this.dynamicEvents.length
      const ev = this.dynamicEvents[idx]
      const dist = Math.hypot(playerPos.x - ev.triggerPosition.x, playerPos.z - ev.triggerPosition.z)
      if (dist <= 95 && dist >= 12) {
        chosenIdx = idx
        break
      }
    }

    if (chosenIdx < 0) {
      this.eventCooldown = 10
      return
    }

    this.lastEventIndex = chosenIdx
    const ev = this.dynamicEvents[chosenIdx]
    const trigId = `dyn_event_${ev.id}`
    this.activeEventTriggerId = trigId
    this.worldMarkers.setMarker('event_active', 'event_start', ev.triggerPosition)

    this.interactionManager.register({
      id: trigId,
      type: 'npc_talk',
      category: 'world',
      priority: INTERACTION_PRIORITIES.NPC + 10,
      position: new THREE.Vector3(ev.triggerPosition.x, ev.triggerPosition.y, ev.triggerPosition.z),
      interactionRadius: 3.2,
      actionName: 'Respond',
      targetName: ev.title,
      promptText: `[World Event] ${ev.title}`,
      promptKey: 'F',
      onInteract: () => {
        if (this.phase !== 'idle') return
        this.activeEntry = { kind: 'event', def: ev }
        this.eventCooldown = 45
        this.beginMissionRun(0)
      },
    })

    this.emitDialogue('Seaview Dispatch', 'NEARBY EVENT', `${ev.title} — Check the red beacon!`)
  }

  private buildSnapshot(playerPos: THREE.Vector3): ActiveObjectiveSnapshot | null {
    if (!this.activeEntry) return null
    const obj = this.getCurrentObjectiveDef()
    if (!obj) return null

    const aliveEnemies = this.combatManager.getAliveEnemies()
    const nearestEnemyPos = aliveEnemies.length > 0
      ? { x: aliveEnemies[0].position.x, y: aliveEnemies[0].position.y, z: aliveEnemies[0].position.z }
      : null

    const targetPos =
      obj.targetPosition ||
      obj.npc?.destination ||
      obj.items?.find(i => !this.collectedIds.has(i.id))?.position ||
      nearestEnemyPos ||
      null
    const dist = targetPos
      ? Math.round(Math.hypot(playerPos.x - targetPos.x, playerPos.z - targetPos.z))
      : null

    let compassAngleDeg: number | null = null
    if (targetPos) {
      const dx = targetPos.x - playerPos.x
      const dz = targetPos.z - playerPos.z
      if (dx * dx + dz * dz > 0.25) {
        const targetAngle = Math.atan2(dx, dz)
        const camAngle = Math.atan2(this.lastCamForward.x, this.lastCamForward.z)
        let diff = ((targetAngle - camAngle) * 180) / Math.PI
        while (diff > 180) diff -= 360
        while (diff < -180) diff += 360
        compassAngleDeg = Math.round(-diff)
      }
    }

    const nextObj = this.activeEntry.def.objectives[this.objectiveIndex + 1] || null

    const ally = this.combatManager.getAlly()
    const boss = this.combatManager.getActiveBoss()

    const category: MissionCategory = this.activeEntry.kind
    const chapterTitle =
      this.activeEntry.kind === 'main'
        ? this.activeEntry.def.chapterTitle
        : this.activeEntry.kind === 'side'
          ? 'Side Activity'
          : 'Dynamic Event'

    return {
      missionId: this.activeEntry.def.id,
      missionTitle: this.activeEntry.def.title,
      chapterTitle,
      category,
      objectiveIndex: this.objectiveIndex,
      totalObjectives: this.activeEntry.def.objectives.length,
      objective: obj,
      progressCurrent: this.progressCurrent,
      progressRequired: this.progressRequired,
      timeRemaining: this.timerRemaining !== null ? Math.ceil(this.timerRemaining) : null,
      distanceToTarget: dist,
      compassAngleDeg,
      targetPosition: targetPos,
      nextObjectiveTitle: nextObj ? nextObj.title : null,
      isDriving: this.vehicleManager.isDriving(),
      allyHp: ally ? Math.round(ally.hp) : null,
      allyMaxHp: ally ? ally.maxHp : null,
      bossName: boss ? boss.name : null,
      bossHp: boss ? Math.round(boss.hp) : null,
      bossMaxHp: boss ? boss.maxHp : null,
      bossPhase: boss ? boss.bossPhase : null,
    }
  }

  private emitDialogue(speaker: string, title: string | undefined, text: string): void {
    this.events.emit('dialogue', {
      speaker,
      title,
      text,
      duration: 4.5,
    })
  }

  public dispose(): void {
    this.cleanupActiveEntities()
    this.clearDynamicEventTrigger()
    for (const id of this.registeredWorldTriggerIds) {
      this.interactionManager.unregister(id)
    }
    this.worldMarkers.dispose()
    this.events.removeAllListeners()
  }
}
