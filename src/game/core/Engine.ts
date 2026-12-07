import { clampDelta } from './FrameTime'
import { QualityManager, type QualitySettings } from '../performance/QualityManager'
import { Profiler, type ProfilerSnapshot } from '../performance/Profiler'
import { runBenchmark } from '../performance/Benchmark'

/** Minimum distance (m) between any parked vehicle and an interior entrance. */
export const DOOR_EXCLUSION_RADIUS = 5.0
import * as THREE from 'three'
import { CollisionSystem } from '../physics/CollisionSystem'
import { MaterialFactory } from '../world/MaterialFactory'
import { SeaviewTown } from '../world/SeaviewTown'
import { SkyAndLighting } from '../world/SkyAndLighting'
import { Player, type CharacterId } from '../entities/Player'
import { PlayerController } from '../entities/PlayerController'
import { ThirdPersonCamera } from '../camera/ThirdPersonCamera'
import { InputManager } from '../input/InputManager'
import { InteractionManager } from '../interaction/InteractionManager'
import { VehicleManager } from '../vehicles/VehicleManager'
import { CityNPCManager } from '../ai/CityNPCManager'
import { InteriorManager } from '../interiors/InteriorManager'
import { WorldInteractions } from '../interaction/WorldInteractions'
import { MissionSystem } from '../systems/MissionSystem'
import type { MissionEvents } from '../systems/MissionSystem'
import { CombatManager } from '../combat/CombatManager'
import { MissionController } from '../missions/MissionController'
import { CHAPTER_1_MISSIONS } from '../missions/campaigns/Chapter1Missions'
import { CHAPTER_2_MISSIONS } from '../missions/campaigns/Chapter2Missions'
import { CHAPTER_3_MISSIONS } from '../missions/campaigns/Chapter3Missions'
import { CHAPTER_4_MISSIONS } from '../missions/campaigns/Chapter4Missions'
import { SIDE_MISSIONS, DYNAMIC_EVENTS } from '../missions/campaigns/SideMissionsAndEvents'
import { EventEmitter } from './EventEmitter'
import type { EngineStats, PlayerStats, InteractionPrompt, DialogueMessage } from './Types'

export type EngineEvents = MissionEvents & {
  stats: EngineStats
  playerStats: PlayerStats
  pointerLockChange: boolean
  interactionPrompt: InteractionPrompt
  dialogue: DialogueMessage | null
  profiler: ProfilerSnapshot
  frame: number
}

export class Engine {
  public readonly container: HTMLElement
  public readonly scene: THREE.Scene
  public readonly camera: THREE.PerspectiveCamera
  public readonly renderer: THREE.WebGLRenderer
  public readonly qualityManager: QualityManager
  public readonly profiler: Profiler

  public readonly events = new EventEmitter<EngineEvents>()
  public readonly characterId: CharacterId
  public readonly collisionSystem: CollisionSystem
  public readonly materials: MaterialFactory
  public readonly seaviewTown: SeaviewTown
  public readonly skyAndLighting: SkyAndLighting
  public readonly player: Player
  public readonly playerController: PlayerController
  public readonly thirdPersonCamera: ThirdPersonCamera
  public readonly inputManager: InputManager
  public readonly interactionManager: InteractionManager
  public readonly vehicleManager: VehicleManager
  public readonly cityNPCManager: CityNPCManager
  public readonly interiorManager: InteriorManager
  public readonly worldInteractions: WorldInteractions
  public readonly missionSystem: MissionSystem
  public readonly combatManager: CombatManager
  public readonly missionController: MissionController

  private animationId = 0
  private isRunning = false
  private isPaused = false
  private lastTime = 0

  // Performance / FPS tracking
  private frameCount = 0
  private lastFpsTime = 0
  private currentFps = 60
  private currentFrameTime = 16.6
  private uiEmissionTimer = 0

  // Resize handler
  private resizeObserver: ResizeObserver | null = null
  private boundOnResize: (() => void) | null = null

  constructor(container: HTMLElement, characterId: CharacterId = 'aarav') {
    this.container = container
    this.characterId = characterId

    // 1. Scene
    this.scene = new THREE.Scene()

    // 2. Camera
    const width = Math.max(container.clientWidth, 1)
    const height = Math.max(container.clientHeight, 1)
    this.camera = new THREE.PerspectiveCamera(65, width / height, 0.1, 400)

    // Quality & Profiler Initialization
    this.qualityManager = QualityManager.getInstance()
    this.profiler = Profiler.getInstance()
    const quality = this.qualityManager.getSettings()

    // 3. Renderer with Intel integrated graphics optimizations & high-quality PBR settings
    this.renderer = new THREE.WebGLRenderer({
      antialias: quality.msaaEnabled,
      powerPreference: 'high-performance',
      precision: 'mediump',
    })
    this.renderer.setSize(width, height)
    // Resolution scale applied to base devicePixelRatio (capped lower on mobile to protect performance)
    const isMobileLike =
      typeof window !== 'undefined' &&
      (window.innerWidth <= 768 || Boolean(window.matchMedia?.('(pointer: coarse)').matches))
    const basePixelRatio = Math.min(typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1, isMobileLike ? 1.0 : 1.5)
    this.renderer.setPixelRatio(Math.max(0.5, Math.min(basePixelRatio * quality.resolutionScale, 2.0)))
    this.renderer.outputColorSpace = THREE.SRGBColorSpace
    this.renderer.shadowMap.enabled = quality.shadowsEnabled
    this.renderer.shadowMap.type = THREE.PCFShadowMap
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping
    this.renderer.toneMappingExposure = 1.04

    container.appendChild(this.renderer.domElement)

    // 4. Core Systems & Seaview Town World Generation
    this.collisionSystem = new CollisionSystem()
    this.materials = new MaterialFactory()
    this.skyAndLighting = new SkyAndLighting(this.scene, this.renderer)
    this.skyAndLighting.dirLight.castShadow = quality.shadowsEnabled
    this.skyAndLighting.dirLight.shadow.mapSize.set(quality.shadowMapSize, quality.shadowMapSize)
    this.seaviewTown = new SeaviewTown(this.scene, this.materials, this.collisionSystem)

    // 5. Player Entity & Controller
    this.player = new Player(this.characterId)
    // Spawn player in Seaview Town Centre Plaza facing North toward the Lighthouse
    this.player.setPosition(0, 0.35, 8)
    this.scene.add(this.player.mesh)

    this.playerController = new PlayerController(this.player, this.collisionSystem)

    // 6. Camera Controller
    this.thirdPersonCamera = new ThirdPersonCamera(this.camera, this.collisionSystem)
    this.thirdPersonCamera.snapBehindPlayer(this.player.getPosition(), Math.PI)

    // 7. Input System
    this.inputManager = new InputManager(this.renderer.domElement, locked => {
      this.events.emit('pointerLockChange', locked)
    })

    // 8. Interaction System
    this.interactionManager = new InteractionManager()
    this.interactionManager.events.on('promptChanged', prompt => {
      this.events.emit('interactionPrompt', prompt)
    })

    // 9. Drivable Vehicle System
    this.vehicleManager = new VehicleManager(this.collisionSystem, this.interactionManager)
    this.scene.add(this.vehicleManager.group)

    this.vehicleManager.events.on('vehicleEntered', ({ vehicle }) => {
      this.thirdPersonCamera.setDrivingMode(true, vehicle.config.cameraDistance, vehicle.config.cameraHeight)
    })

    this.vehicleManager.events.on('vehicleExited', () => {
      this.thirdPersonCamera.setDrivingMode(false)
    })

    this.spawnVehicles()

    // 10. City-Wide Intelligent Pedestrian System
    this.cityNPCManager = new CityNPCManager(this.collisionSystem, this.interactionManager, this.characterId)
    this.cityNPCManager.setDensity(quality.npcDensity)
    this.scene.add(this.cityNPCManager.group)

    this.cityNPCManager.events.on('dialogue', msg => {
      this.events.emit('dialogue', msg)
    })

    // 11. Building Entrance & Interior System
    this.interiorManager = new InteriorManager(
      this.collisionSystem,
      this.interactionManager,
      this.materials
    )
    this.scene.add(this.interiorManager.group)
    this.validateVehicleParking()

    this.interiorManager.events.on('dialogue', msg => {
      this.events.emit('dialogue', msg)
    })

    this.interiorManager.events.on('buildingEntered', ({ spawnPos }) => {
      this.playerController.teleport(spawnPos.x, spawnPos.y, spawnPos.z)
      this.player.setPosition(spawnPos.x, spawnPos.y, spawnPos.z)
      this.thirdPersonCamera.distance = 2.6
      this.thirdPersonCamera.snapBehindPlayer(spawnPos, 0)
    })

    this.interiorManager.events.on('buildingExited', ({ exitPos }) => {
      this.playerController.teleport(exitPos.x, exitPos.y, exitPos.z)
      this.player.setPosition(exitPos.x, exitPos.y, exitPos.z)
      this.thirdPersonCamera.distance = 4.8
      this.thirdPersonCamera.snapBehindPlayer(exitPos, Math.PI)
    })

    // 12. World Environmental & Commercial Interactions
    this.worldInteractions = new WorldInteractions(this.interactionManager)
    this.worldInteractions.events.on('dialogue', msg => {
      this.events.emit('dialogue', msg)
    })

    // 13. Mission & Combat Systems
    this.missionSystem = new MissionSystem(this.events as unknown as EventEmitter<MissionEvents>)
    this.combatManager = new CombatManager(this.collisionSystem)
    this.scene.add(this.combatManager.group)

    this.missionController = new MissionController(
      this.interactionManager,
      this.combatManager,
      this.playerController,
      this.vehicleManager
    )
    this.scene.add(this.missionController.worldMarkers.group)
    this.missionController.registerContent(
      [...CHAPTER_1_MISSIONS, ...CHAPTER_2_MISSIONS, ...CHAPTER_3_MISSIONS, ...CHAPTER_4_MISSIONS],
      SIDE_MISSIONS,
      DYNAMIC_EVENTS
    )
    this.missionController.events.on('dialogue', msg => {
      this.events.emit('dialogue', msg)
    })

    // 14. Quality & Benchmark Setup
    this.qualityManager.events.on('qualityChanged', (settings: QualitySettings) => {
      this.applyQualitySettings(settings)
    })

    if (typeof window !== 'undefined') {
      ; (window as unknown as { __CTC_BENCH__: typeof runBenchmark }).__CTC_BENCH__ = (opts?: any) => runBenchmark(this, opts)
    }

    // 15. Resize Handling
    this.setupResize()

    // 16. Start Loop
    this.start()
  }

  /**
   * No-parking rule: a drivable vehicle must never be parked within DOOR_EXCLUSION_RADIUS of an
   * interior entrance (door prompt radius 2.2 + vehicle prompt radius 2.8), otherwise the vehicle
   * prompt overlaps / steals the door prompt and its collider can block the doorway.
   */
  private validateVehicleParking(): void {
    for (const cfg of this.interiorManager.getAllConfigs()) {
      for (const v of this.vehicleManager.getAllVehicles()) {
        const d = Math.hypot(v.position.x - cfg.exteriorDoorPos.x, v.position.z - cfg.exteriorDoorPos.z)
        if (d < DOOR_EXCLUSION_RADIUS) {
          console.error(`[parking] ${v.id} is ${d.toFixed(1)}m from the entrance of ${cfg.id} (min ${DOOR_EXCLUSION_RADIUS}m)`)
        }
      }
    }
  }

  private spawnVehicles(): void {
    // 1. Auto-Rickshaws
    this.vehicleManager.spawnVehicle(
      'rickshaw_plaza_west',
      'auto_rickshaw',
      new THREE.Vector3(-3.8, 0.35, 12),
      -Math.PI / 4
    )
    this.vehicleManager.spawnVehicle(
      'rickshaw_plaza_east',
      'auto_rickshaw',
      new THREE.Vector3(12, 0.35, 12),
      Math.PI / 4
    )
    this.vehicleManager.spawnVehicle(
      'rickshaw_coastal_south',
      'auto_rickshaw',
      new THREE.Vector3(-3.8, 0, -32),
      0
    )
    this.vehicleManager.spawnVehicle(
      'rickshaw_coastal_north',
      'auto_rickshaw',
      new THREE.Vector3(-3.8, 0, 36),
      0
    )
    this.vehicleManager.spawnVehicle(
      'rickshaw_market_entrance',
      'auto_rickshaw',
      new THREE.Vector3(46.8, 0, 23.0),
      -Math.PI * 0.25
    )

    // 2. Scooters
    this.vehicleManager.spawnVehicle(
      'scooter_plaza_south',
      'scooter',
      new THREE.Vector3(2.0, 0.35, 12.0),
      0
    )
    this.vehicleManager.spawnVehicle(
      'scooter_market_chai',
      'scooter',
      new THREE.Vector3(27.5, 0, 25.2),
      Math.PI * 0.75
    )
    this.vehicleManager.spawnVehicle(
      'scooter_market_pharmacy',
      'scooter',
      new THREE.Vector3(27.5, 0, 42.5),
      Math.PI * 0.25
    )

    // 3. Delivery Bicycles
    this.vehicleManager.spawnVehicle(
      'bicycle_promenade_plaza',
      'delivery_bicycle',
      new THREE.Vector3(-14.5, 0.35, 10.0),
      0
    )
    this.vehicleManager.spawnVehicle(
      'bicycle_market_kirana',
      'delivery_bicycle',
      new THREE.Vector3(33.2, 0, 35.0),
      Math.PI * 0.15
    )
    this.vehicleManager.spawnVehicle(
      'bicycle_plaza_north',
      'delivery_bicycle',
      new THREE.Vector3(6.0, 0.35, -10.0),
      Math.PI
    )
  }

  private setupResize(): void {
    const handleResize = () => {
      if (!this.container) return
      this.updateResolution()
    }

    this.boundOnResize = handleResize

    if (typeof window !== 'undefined') {
      if (window.ResizeObserver) {
        this.resizeObserver = new ResizeObserver(() => handleResize())
        this.resizeObserver.observe(this.container)
      }
      window.addEventListener('resize', this.boundOnResize)
      window.addEventListener('orientationchange', this.boundOnResize)
      window.visualViewport?.addEventListener('resize', this.boundOnResize)
    }
  }

  public applyQualitySettings(settings: QualitySettings): void {
    if (!this.renderer) return

    // 1. Resolution Scale
    this.updateResolution(settings.resolutionScale)

    // 2. Shadows Enabled
    this.renderer.shadowMap.enabled = settings.shadowsEnabled
    if (this.skyAndLighting?.dirLight) {
      this.skyAndLighting.dirLight.castShadow = settings.shadowsEnabled
      // 3. Shadow Map Resolution
      this.skyAndLighting.dirLight.shadow.mapSize.set(settings.shadowMapSize, settings.shadowMapSize)
      if (this.skyAndLighting.dirLight.shadow.map) {
        this.skyAndLighting.dirLight.shadow.map.dispose()
        this.skyAndLighting.dirLight.shadow.map = null as any
        this.skyAndLighting.dirLight.shadow.needsUpdate = true
      }
    }

    // 4. NPC Density
    this.cityNPCManager.setDensity(settings.npcDensity)
  }

  public updateResolution(scale = this.qualityManager.getSettings().resolutionScale): void {
    if (!this.container || !this.renderer) return
    const w = Math.max(this.container.clientWidth, 1)
    const h = Math.max(this.container.clientHeight, 1)
    this.camera.aspect = w / h
    this.camera.updateProjectionMatrix()
    const isMobileLike =
      typeof window !== 'undefined' &&
      (window.innerWidth <= 768 || Boolean(window.matchMedia?.('(pointer: coarse)').matches))
    const baseRatio = Math.min(typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1, isMobileLike ? 1.0 : 1.5)
    this.renderer.setPixelRatio(Math.max(0.5, Math.min(baseRatio * scale, 2.0)))
    this.renderer.setSize(w, h)
  }

  public start(): void {
    if (this.isRunning) return
    this.isRunning = true
    // lastTime is seeded from the first RAF callback timestamp (same clock as `now`),
    // never from performance.now(), which can be later than the first RAF timestamp.
    this.lastTime = -1
    this.lastFpsTime = performance.now()

    const tick = (now: number) => {
      if (!this.isRunning) return
      this.animationId = requestAnimationFrame(tick)

      if (this.lastTime < 0) { this.lastTime = now; this.lastFpsTime = now }
      const rawFrameMs = now - this.lastTime
      const rawDt = rawFrameMs / 1000
      this.lastTime = now
      this.profiler.recordFrame(rawFrameMs)
      this.events.emit('frame', rawFrameMs)
      // Clamp to [0, 0.05]s: no negative steps, no physics explosions
      const dt = clampDelta(rawDt)

      // Calculate FPS and frame time
      this.frameCount++
      if (now - this.lastFpsTime >= 500) {
        this.currentFps = Math.round((this.frameCount * 1000) / (now - this.lastFpsTime))
        this.currentFrameTime = +(rawDt * 1000).toFixed(1)
        this.frameCount = 0
        this.lastFpsTime = now
      }

      // Read Input
      const input = this.inputManager.consumeInput()

      if (this.isPaused) {
        // Render frozen world behind pause/journal/briefing overlays without advancing gameplay, AI, or timers
        this.renderer.render(this.scene, this.camera)
        this.uiEmissionTimer += dt
        if (this.uiEmissionTimer >= 0.1) {
          this.uiEmissionTimer = 0
          const snap = this.profiler.getSnapshot(this.renderer, this.scene)
          this.events.emit('stats', {
            fps: this.currentFps,
            frameTime: this.currentFrameTime,
            drawCalls: this.renderer.info.render.calls,
            triangles: this.renderer.info.render.triangles,
            entitiesCount: 1,
          })
          this.events.emit('profiler', snap)
        }
        return
      }

      // Mouse camera rotation
      this.thirdPersonCamera.handleInput(input.movementX, input.movementY, input.scrollDelta)

      // Update camera orientation with latest mouse input
      const currentPos = this.player.mesh.position
      this.thirdPersonCamera.update(currentPos, dt)

      let playerStats: PlayerStats
      if (this.vehicleManager.isDriving()) {
        const vState = this.vehicleManager.update(dt, input, this.player, this.thirdPersonCamera)
        this.playerController.position.copy(this.player.mesh.position)
        this.playerController.velocity.set(0, 0, 0)

        playerStats = {
          position: this.player.mesh.position,
          velocity: vState ? vState.velocity : new THREE.Vector3(),
          speed: vState ? Math.abs(vState.speed) : 0,
          state: 'driving',
          isGrounded: true,
          isSprinting: false,
          stamina: this.playerController.stamina,
        }

        this.player.updateAnimation(dt, playerStats.speed, true, this.player.modelRoot.rotation.y, 0, 'driving')
      } else {
        // Player kinematics & simulation using camera's horizontal forward & right vectors
        playerStats = this.playerController.update(input, this.camera, dt)
        this.vehicleManager.update(dt, input, this.player, this.thirdPersonCamera)

        // Combat inputs (on foot only)
        this.combatManager.setBlocking(Boolean(input.block))
        if (input.dodge) {
          this.combatManager.triggerDodge(this.playerController, this.camera)
        }
        if (input.attack) {
          this.combatManager.performMeleeAttack(this.player, this.playerController)
        }
      }

      // Update camera follow to track player's new position
      this.thirdPersonCamera.update(playerStats.position, dt)

      // Update environmental world animations (ocean waves, lighthouse beacon, living market)
      this.seaviewTown.update(dt, playerStats.position)

      // Update City-Wide NPC population and intelligent navigation
      this.cityNPCManager.update(dt, playerStats.position, this.camera)

      // Update Building Entrance & Interior System
      this.interiorManager.update(dt, playerStats.position, this.player, this.thirdPersonCamera)

      // Update directional light & shadow coverage
      this.skyAndLighting.update(playerStats.position)

      // Update interaction system & mission controller with camera forward
      const camForward = new THREE.Vector3()
      this.thirdPersonCamera.getHorizontalForward(camForward)

      // Update missions / objectives & combat
      this.missionSystem.update(playerStats.position)
      this.combatManager.update(dt, playerStats.position, this.camera)
      this.missionController.update(dt, playerStats.position, camForward)

      this.interactionManager.update(playerStats.position, input.interact, this.player, {
        dt,
        playerFacing: this.playerController.getFacingAngle(),
        cameraForward: camForward,
        isGrounded: playerStats.isGrounded,
        isDriving: this.vehicleManager.isDriving(),
        isIndoor: this.interiorManager.isIndoor(),
        activeBuildingId: this.interiorManager.getCurrentBuilding()?.id,
      })

      // Render 3D scene
      this.renderer.render(this.scene, this.camera)

      // Emit throttled stats to React UI (10 Hz)
      this.uiEmissionTimer += dt
      if (this.uiEmissionTimer >= 0.1) {
        this.uiEmissionTimer = 0
        const snap = this.profiler.getSnapshot(this.renderer, this.scene)
        this.events.emit('stats', {
          fps: this.currentFps,
          frameTime: this.currentFrameTime,
          drawCalls: this.renderer.info.render.calls,
          triangles: this.renderer.info.render.triangles,
          entitiesCount: 1,
        })
        this.events.emit('playerStats', playerStats)
        this.events.emit('profiler', snap)
      }
    }

    this.animationId = requestAnimationFrame(tick)
  }

  public setPaused(paused: boolean): void {
    if (this.isPaused === paused) return
    this.isPaused = paused
    if (paused) {
      this.inputManager.resetHeldKeys()
      this.combatManager.setBlocking(false)
    }
  }

  public getIsPaused(): boolean {
    return this.isPaused
  }

  public stop(): void {
    this.isRunning = false
    if (this.animationId) {
      cancelAnimationFrame(this.animationId)
      this.animationId = 0
    }
  }

  public dispose(): void {
    this.stop()

    if (this.resizeObserver) {
      this.resizeObserver.disconnect()
      this.resizeObserver = null
    }

    if (this.boundOnResize && typeof window !== 'undefined') {
      window.removeEventListener('resize', this.boundOnResize)
      window.removeEventListener('orientationchange', this.boundOnResize)
      window.visualViewport?.removeEventListener('resize', this.boundOnResize)
      this.boundOnResize = null
    }

    this.inputManager.dispose()
    this.missionController.dispose()
    this.combatManager.dispose()
    this.worldInteractions.dispose()
    this.interactionManager.dispose()
    this.vehicleManager.dispose()
    this.cityNPCManager.dispose()
    this.interiorManager.dispose()
    this.seaviewTown.dispose()
    this.skyAndLighting.dispose()
    this.player.dispose()
    this.materials.dispose()
    this.collisionSystem.clear()
    this.events.removeAllListeners()

    this.renderer.dispose()
    if (this.container.contains(this.renderer.domElement)) {
      this.container.removeChild(this.renderer.domElement)
    }
  }
}
