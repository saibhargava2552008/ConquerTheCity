import * as THREE from 'three'
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js'
import type { CollisionSystem } from '../physics/CollisionSystem'
import { CharacterCatalog } from '../entities/CharacterCatalog'
import type { EnemyArchetype, EnemySpawnSpec } from '../missions/MissionTypes'
import { ENEMY_ARCHETYPE_DEFAULTS } from './CombatTypes'

export type EnemyAIState = 'idle' | 'pursue' | 'attack' | 'recover' | 'defeated'

/**
 * EnemyEntity — Reuses existing CharacterCatalog GLBs & animations with whole-character
 * frustum culling and 15m shadow distance cap to preserve Intel UHD performance.
 */
export class EnemyEntity {
  public readonly id: string
  public readonly name: string
  public readonly archetype: EnemyArchetype
  public readonly group = new THREE.Group()
  public readonly position = new THREE.Vector3()

  public hp: number
  public readonly maxHp: number
  public readonly damage: number
  public readonly moveSpeed: number
  public readonly attackRange: number
  public readonly attackCooldown: number
  public readonly aggroRadius: number

  public state: EnemyAIState = 'idle'
  public bossPhase = 1
  public isAlive = true

  private facingAngle = 0
  private cooldownTimer = 0
  private hitFlashTimer = 0
  private telegraphTimer = 0
  private pendingBossSlam = false
  private collisionSystem: CollisionSystem

  // Visuals
  private modelGroup: THREE.Group | null = null
  private fallbackMesh: THREE.Mesh
  private hpBarBg: THREE.Mesh
  private hpBarFill: THREE.Mesh
  private bossRing: THREE.Mesh | null = null
  private mixer: THREE.AnimationMixer | null = null
  private actions = new Map<string, THREE.AnimationAction>()
  private currentAction: THREE.AnimationAction | null = null
  private currentActionName = ''
  private cachedBodyMeshes: THREE.Mesh[] = []
  private lastShadowCast = false

  // Shared lightweight geometries
  private static readonly fallbackGeo = new THREE.CapsuleGeometry(0.28, 1.0, 4, 8)
  private static readonly barBgGeo = new THREE.PlaneGeometry(0.9, 0.1)
  private static readonly barFillGeo = new THREE.PlaneGeometry(0.86, 0.065)
  private static readonly bossRingGeo = new THREE.RingGeometry(1.1, 1.35, 24)
  private static readonly cullingSphere = new THREE.Sphere()

  constructor(spec: EnemySpawnSpec, collisionSystem: CollisionSystem, templates: Map<string, GLTF>) {
    this.id = spec.id
    this.name = spec.name
    this.archetype = spec.archetype
    this.collisionSystem = collisionSystem

    const defaults = ENEMY_ARCHETYPE_DEFAULTS[spec.archetype]
    this.maxHp = spec.maxHp ?? defaults.maxHp
    this.hp = this.maxHp
    this.damage = spec.damage ?? defaults.damage
    this.moveSpeed = spec.speed ?? defaults.moveSpeed
    this.attackRange = defaults.attackRange
    this.attackCooldown = defaults.attackCooldown
    this.aggroRadius = spec.aggroRadius ?? defaults.aggroRadius

    this.position.set(spec.position.x, spec.position.y, spec.position.z)
    this.group.position.copy(this.position)
    this.group.name = `Enemy_${spec.id}`

    // Fallback capsule (hidden once GLB template attaches)
    const fallbackMat = new THREE.MeshStandardMaterial({ color: defaults.tintHex, roughness: 0.7 })
    this.fallbackMesh = new THREE.Mesh(EnemyEntity.fallbackGeo, fallbackMat)
    this.fallbackMesh.position.y = 0.85
    this.group.add(this.fallbackMesh)

    // Floating HP Bar
    const bgMat = new THREE.MeshBasicMaterial({ color: 0x111111, side: THREE.DoubleSide })
    this.hpBarBg = new THREE.Mesh(EnemyEntity.barBgGeo, bgMat)
    this.hpBarBg.position.y = 2.15 * defaults.scale
    this.group.add(this.hpBarBg)

    const fillMat = new THREE.MeshBasicMaterial({
      color: spec.archetype === 'boss' ? 0xff0054 : 0xff595e,
      side: THREE.DoubleSide,
    })
    this.hpBarFill = new THREE.Mesh(EnemyEntity.barFillGeo, fillMat)
    this.hpBarFill.position.set(0, 2.15 * defaults.scale, 0.01)
    this.group.add(this.hpBarFill)

    if (spec.archetype === 'boss') {
      const ringGeo = EnemyEntity.bossRingGeo.clone()
      ringGeo.rotateX(-Math.PI / 2)
      const ringMat = new THREE.MeshBasicMaterial({
        color: 0xff0054,
        transparent: true,
        opacity: 0.65,
        side: THREE.DoubleSide,
      })
      this.bossRing = new THREE.Mesh(ringGeo, ringMat)
      this.bossRing.position.y = 0.08
      this.group.add(this.bossRing)
    }

    const template = templates.get(defaults.characterId)
    if (template) {
      this.attachCharacterTemplate(template, defaults.scale, defaults.tintHex)
    }
  }

  private attachCharacterTemplate(gltf: GLTF, scale: number, tintHex: number): void {
    const clone = CharacterCatalog.getInstance().cloneScene(gltf)
    clone.scale.setScalar(scale)

    const tintColor = new THREE.Color(tintHex)
    clone.traverse(child => {
      if (child instanceof THREE.Mesh) {
        child.frustumCulled = false
        child.castShadow = false
        child.receiveShadow = true
        if (child.material && !Array.isArray(child.material)) {
          const mat = (child.material as THREE.MeshStandardMaterial).clone()
          if (mat.color) {
            mat.color.lerp(tintColor, 0.35)
          }
          child.material = mat
        }
        this.cachedBodyMeshes.push(child)
      }
    })

    this.modelGroup = clone
    this.group.add(clone)
    this.fallbackMesh.visible = false

    if (gltf.animations.length > 0) {
      this.mixer = new THREE.AnimationMixer(clone)
      for (const clip of gltf.animations) {
        const lower = clip.name.toLowerCase()
        const action = this.mixer.clipAction(clip)
        if (lower.includes('idle')) this.actions.set('idle', action)
        else if (lower.includes('sprint')) this.actions.set('sprint', action)
        else if (lower.includes('run')) this.actions.set('run', action)
        else if (lower.includes('walk')) this.actions.set('walk', action)
        else if (lower.includes('interaction')) {
          action.setLoop(THREE.LoopOnce, 1)
          this.actions.set('attack', action)
        }
      }
      this.switchAction('idle')
    }
  }

  private switchAction(name: string): void {
    if (this.currentActionName === name) return
    const next = this.actions.get(name) || this.actions.get('walk') || this.actions.get('idle')
    if (!next) return
    if (this.currentAction && this.currentAction !== next) {
      this.currentAction.fadeOut(0.15)
    }
    next.reset().setEffectiveWeight(1).fadeIn(0.15).play()
    this.currentAction = next
    this.currentActionName = name
  }

  public takeDamage(amount: number): boolean {
    if (!this.isAlive) return false
    this.hp = Math.max(0, this.hp - amount)
    this.hitFlashTimer = 0.14

    const ratio = this.maxHp > 0 ? this.hp / this.maxHp : 0
    this.hpBarFill.scale.x = Math.max(0.001, ratio)
    this.hpBarFill.position.x = -(1 - ratio) * 0.43

    // Boss phase transitions (100% -> 66% -> 33%)
    if (this.archetype === 'boss') {
      if (ratio <= 0.33) this.bossPhase = 3
      else if (ratio <= 0.66) this.bossPhase = 2
    }

    if (this.hp <= 0) {
      this.isAlive = false
      this.state = 'defeated'
      this.group.visible = false
      return true
    }
    return false
  }

  public update(
    dt: number,
    playerPos: THREE.Vector3,
    camera: THREE.Camera,
    frustum: THREE.Frustum,
    onAttackHit: (damage: number, isBossSlam: boolean) => void
  ): void {
    if (!this.isAlive) return

    const dx = playerPos.x - this.position.x
    const dz = playerPos.z - this.position.z
    const distSq = dx * dx + dz * dz
    const dist = Math.sqrt(distSq)

    // Distance-based AI throttling beyond 50m
    if (dist > 50) {
      this.group.visible = false
      return
    }

    // Whole-character frustum culling + 15m shadow culling
    EnemyEntity.cullingSphere.center.set(this.position.x, this.position.y + 0.9, this.position.z)
    EnemyEntity.cullingSphere.radius = 1.45
    const inFrustum = frustum.intersectsSphere(EnemyEntity.cullingSphere)
    this.group.visible = inFrustum

    const wantShadow = inFrustum && dist <= 15
    if (wantShadow !== this.lastShadowCast) {
      this.lastShadowCast = wantShadow
      for (const m of this.cachedBodyMeshes) {
        m.castShadow = wantShadow
      }
    }

    // Billboard HP bar toward camera
    if (inFrustum) {
      this.hpBarBg.quaternion.copy(camera.quaternion)
      this.hpBarFill.quaternion.copy(camera.quaternion)
    }

    if (this.cooldownTimer > 0) this.cooldownTimer -= dt
    if (this.hitFlashTimer > 0) {
      this.hitFlashTimer -= dt
      this.fallbackMesh.scale.setScalar(this.hitFlashTimer > 0 ? 1.12 : 1.0)
    }

    // Boss slam telegraph in Phase 2/3
    if (this.pendingBossSlam) {
      this.telegraphTimer -= dt
      if (this.bossRing) {
        this.bossRing.scale.setScalar(1.0 + (0.7 - Math.max(0, this.telegraphTimer)) * 1.8)
      }
      if (this.telegraphTimer <= 0) {
        this.pendingBossSlam = false
        if (this.bossRing) this.bossRing.scale.setScalar(1.0)
        if (dist <= 4.0) {
          onAttackHit(Math.round(this.damage * 1.45), true)
        }
        this.cooldownTimer = this.attackCooldown
      }
      if (this.mixer && inFrustum) this.mixer.update(dt)
      return
    }

    // AI State Machine
    if (dist <= this.aggroRadius) {
      this.facingAngle = Math.atan2(dx, dz)
      if (this.modelGroup) this.modelGroup.rotation.y = this.facingAngle
      this.fallbackMesh.rotation.y = this.facingAngle

      if (dist <= this.attackRange) {
        this.state = 'attack'
        if (this.cooldownTimer <= 0) {
          this.switchAction('attack')
          if (this.archetype === 'boss' && this.bossPhase >= 2 && Math.random() < 0.4) {
            this.pendingBossSlam = true
            this.telegraphTimer = 0.7
          } else {
            onAttackHit(this.damage, false)
            this.cooldownTimer = this.attackCooldown * (this.bossPhase === 3 ? 0.75 : 1.0)
          }
        } else {
          this.switchAction('idle')
        }
      } else {
        this.state = 'pursue'
        const speedMult = this.archetype === 'boss' && this.bossPhase >= 2 ? 1.25 : 1.0
        const step = this.moveSpeed * speedMult * dt
        const dirX = dx / Math.max(0.001, dist)
        const dirZ = dz / Math.max(0.001, dist)
        const nextX = this.position.x + dirX * step
        const nextZ = this.position.z + dirZ * step

        if (!this.collisionSystem.isPositionBlocked(nextX, this.position.y, nextZ, 0.35, 1.7)) {
          this.position.x = nextX
          this.position.z = nextZ
        } else if (!this.collisionSystem.isPositionBlocked(nextX, this.position.y, this.position.z, 0.35, 1.7)) {
          this.position.x = nextX
        } else if (!this.collisionSystem.isPositionBlocked(this.position.x, this.position.y, nextZ, 0.35, 1.7)) {
          this.position.z = nextZ
        }

        this.group.position.copy(this.position)
        this.switchAction(this.archetype === 'fast' || this.bossPhase >= 2 ? 'run' : 'walk')
      }
    } else {
      this.state = 'idle'
      this.switchAction('idle')
    }

    if (this.mixer && inFrustum) {
      this.mixer.update(dt)
    }
  }

  public dispose(): void {
    this.mixer?.stopAllAction();
    (this.fallbackMesh.material as THREE.Material).dispose()
    ;(this.hpBarBg.material as THREE.Material).dispose()
    ;(this.hpBarFill.material as THREE.Material).dispose()
    if (this.bossRing) {
      this.bossRing.geometry.dispose()
      ;(this.bossRing.material as THREE.Material).dispose()
    }
  }
}
