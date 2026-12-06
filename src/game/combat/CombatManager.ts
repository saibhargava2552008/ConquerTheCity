import * as THREE from 'three'
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js'
import type { CollisionSystem } from '../physics/CollisionSystem'
import type { Player } from '../entities/Player'
import type { PlayerController } from '../entities/PlayerController'
import { CharacterCatalog, type CharacterArchetypeId } from '../entities/CharacterCatalog'
import { EventEmitter } from '../core/EventEmitter'
import type { EnemySpawnSpec, MissionNPCConfig } from '../missions/MissionTypes'
import type { DamageEvent, PlayerCombatSnapshot } from './CombatTypes'
import { EnemyEntity } from './EnemyEntity'
import { MissionAllyEntity } from './MissionAllyEntity'

export type CombatEvents = {
  playerCombatChanged: PlayerCombatSnapshot
  damageFeedback: DamageEvent
  enemyDefeated: { id: string; name: string; totalDefeated: number }
  allEnemiesDefeated: void
  playerDefeated: void
  allyDefeated: { id: string; name: string }
}

const MAX_ACTIVE_ENEMIES = 8

export class CombatManager {
  public readonly group = new THREE.Group()
  public readonly events = new EventEmitter<CombatEvents>()

  private collisionSystem: CollisionSystem
  private templates = new Map<string, GLTF>()
  private enemies: EnemyEntity[] = []
  private ally: MissionAllyEntity | null = null

  private baseMaxHp = 100
  private bonusMaxHp = 0
  private bonusMeleeDamage = 0
  private hp = 100
  private isBlocking = false
  private dodgeTimer = 0
  private dodgeCooldown = 0
  private attackCooldown = 0
  private comboStep = 0
  private comboResetTimer = 0
  private outOfCombatTimer = 0
  private lastHitTime = 0
  private lastDamagedTime = 0
  private totalEnemiesDefeated = 0

  private readonly frustum = new THREE.Frustum()
  private readonly projMatrix = new THREE.Matrix4()

  constructor(collisionSystem: CollisionSystem) {
    this.collisionSystem = collisionSystem
    this.group.name = 'CombatEntities'
    this.preloadEnemyTemplates()
  }

  private preloadEnemyTemplates(): void {
    if (typeof window === 'undefined' || !window.location?.origin?.startsWith('http')) return
    const archetypes: CharacterArchetypeId[] = [
      'npc_dock_worker',
      'npc_shopkeeper',
      'npc_tourist',
      'npc_fisherwoman',
    ]
    CharacterCatalog.getInstance()
      .preloadArchetypes(archetypes)
      .then(map => {
        for (const [id, gltf] of map.entries()) {
          if (gltf) this.templates.set(id, gltf)
        }
      })
  }

  public setPerks(bonusMaxHp: number, bonusMeleeDamage: number): void {
    this.bonusMaxHp = bonusMaxHp
    this.bonusMeleeDamage = bonusMeleeDamage
    this.hp = Math.min(this.hp, this.getMaxHp())
    this.emitCombatSnapshot()
  }

  public getMaxHp(): number {
    return this.baseMaxHp + this.bonusMaxHp
  }

  public getHp(): number {
    return this.hp
  }

  public resetPlayerHealth(): void {
    this.hp = this.getMaxHp()
    this.isBlocking = false
    this.dodgeTimer = 0
    this.attackCooldown = 0
    this.emitCombatSnapshot()
  }

  public spawnEnemies(specs: EnemySpawnSpec[]): void {
    this.clearEnemies()
    const capped = specs.slice(0, MAX_ACTIVE_ENEMIES)
    for (const spec of capped) {
      const enemy = new EnemyEntity(spec, this.collisionSystem, this.templates)
      this.enemies.push(enemy)
      this.group.add(enemy.group)
    }
  }

  public clearEnemies(): void {
    for (const e of this.enemies) {
      this.group.remove(e.group)
      e.dispose()
    }
    this.enemies = []
  }

  public spawnAlly(config: MissionNPCConfig): void {
    this.clearAlly()
    this.ally = new MissionAllyEntity(config, this.collisionSystem, this.templates)
    this.group.add(this.ally.group)
  }

  public clearAlly(): void {
    if (this.ally) {
      this.group.remove(this.ally.group)
      this.ally.dispose()
      this.ally = null
    }
  }

  public getAlly(): MissionAllyEntity | null {
    return this.ally
  }

  public getAliveEnemies(): EnemyEntity[] {
    return this.enemies.filter(e => e.isAlive)
  }

  public getActiveBoss(): EnemyEntity | null {
    return this.enemies.find(e => e.isAlive && e.archetype === 'boss') || null
  }

  public setBlocking(blocking: boolean): void {
    if (this.isBlocking !== blocking) {
      this.isBlocking = blocking
      this.emitCombatSnapshot()
    }
  }

  public triggerDodge(playerController: PlayerController, camera: THREE.Camera): boolean {
    if (this.dodgeCooldown > 0 || playerController.stamina < 18) return false
    playerController.stamina = Math.max(0, playerController.stamina - 18)
    this.dodgeTimer = 0.35
    this.dodgeCooldown = 0.85

    // Subtle forward/camera-facing evade burst
    const forward = new THREE.Vector3()
    camera.getWorldDirection(forward)
    forward.y = 0
    if (forward.lengthSq() > 0.001) forward.normalize()
    playerController.velocity.x += forward.x * 8.5
    playerController.velocity.z += forward.z * 8.5
    this.emitCombatSnapshot()
    return true
  }

  public performMeleeAttack(player: Player, playerController: PlayerController): boolean {
    if (this.attackCooldown > 0 || this.hp <= 0) return false

    this.attackCooldown = 0.34
    this.comboStep = (this.comboStep % 3) + 1
    this.comboResetTimer = 1.1
    player.triggerHandInteraction()

    const playerPos = player.getPosition()
    const facingAngle = playerController.getFacingAngle()
    const forwardX = Math.sin(facingAngle)
    const forwardZ = Math.cos(facingAngle)

    const baseDamage = this.comboStep === 3 ? 34 : this.comboStep === 2 ? 26 : 22
    const dmg = baseDamage + this.bonusMeleeDamage

    let hitAny = false
    for (const enemy of this.enemies) {
      if (!enemy.isAlive) continue
      const dx = enemy.position.x - playerPos.x
      const dz = enemy.position.z - playerPos.z
      const dist = Math.hypot(dx, dz)
      if (dist <= 2.65) {
        const dot = dist > 0.01 ? (dx / dist) * forwardX + (dz / dist) * forwardZ : 1
        if (dot >= -0.2 || dist <= 1.35) {
          hitAny = true
          const killed = enemy.takeDamage(dmg)
          this.lastHitTime = performance.now()
          this.events.emit('damageFeedback', {
            target: 'enemy',
            amount: dmg,
            isCritical: this.comboStep === 3,
            label: enemy.name,
          })
          if (killed) {
            this.totalEnemiesDefeated += 1
            this.events.emit('enemyDefeated', {
              id: enemy.id,
              name: enemy.name,
              totalDefeated: this.totalEnemiesDefeated,
            })
          }
        }
      }
    }

    if (hitAny && this.enemies.length > 0 && this.getAliveEnemies().length === 0) {
      this.events.emit('allEnemiesDefeated', undefined)
    }

    this.emitCombatSnapshot()
    return hitAny
  }

  public damagePlayer(rawAmount: number): void {
    if (this.hp <= 0 || this.dodgeTimer > 0) return

    const finalAmount = this.isBlocking ? Math.max(2, Math.round(rawAmount * 0.3)) : rawAmount
    this.hp = Math.max(0, this.hp - finalAmount)
    this.outOfCombatTimer = 0
    this.lastDamagedTime = performance.now()

    this.events.emit('damageFeedback', {
      target: 'player',
      amount: finalAmount,
    })
    this.emitCombatSnapshot()

    if (this.hp <= 0) {
      this.events.emit('playerDefeated', undefined)
    }
  }

  public update(dt: number, playerPos: THREE.Vector3, camera: THREE.Camera): void {
    if (this.attackCooldown > 0) this.attackCooldown -= dt
    if (this.dodgeTimer > 0) this.dodgeTimer -= dt
    if (this.dodgeCooldown > 0) this.dodgeCooldown -= dt
    if (this.comboResetTimer > 0) {
      this.comboResetTimer -= dt
      if (this.comboResetTimer <= 0) this.comboStep = 0
    }

    // Passive out-of-combat health regeneration
    if (this.enemies.length === 0 && this.hp > 0 && this.hp < this.getMaxHp()) {
      this.outOfCombatTimer += dt
      if (this.outOfCombatTimer >= 4.0) {
        this.hp = Math.min(this.getMaxHp(), this.hp + dt * 5.0)
      }
    }

    // Update frustum once for all combat entities
    camera.updateMatrixWorld()
    this.projMatrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
    this.frustum.setFromProjectionMatrix(this.projMatrix)

    for (const enemy of this.enemies) {
      if (!enemy.isAlive) continue
      enemy.update(dt, playerPos, camera, this.frustum, (dmg) => {
        // If ally is closer than player during protect_npc, occasionally pressure ally too
        if (this.ally && this.ally.isAlive && enemy.position.distanceTo(this.ally.position) < 2.2) {
          const allyDied = this.ally.takeDamage(Math.round(dmg * 0.6))
          this.events.emit('damageFeedback', { target: 'ally', amount: Math.round(dmg * 0.6), label: this.ally.name })
          if (allyDied) {
            this.events.emit('allyDefeated', { id: this.ally.id, name: this.ally.name })
          }
        } else {
          this.damagePlayer(dmg)
        }
      })
    }

    if (this.ally && this.ally.isAlive) {
      this.ally.update(dt, playerPos)
    }
  }

  public getSnapshot(): PlayerCombatSnapshot {
    return {
      hp: Math.round(this.hp),
      maxHp: this.getMaxHp(),
      isBlocking: this.isBlocking,
      isDodging: this.dodgeTimer > 0,
      comboStep: this.comboStep,
      lastHitTime: this.lastHitTime,
      lastDamagedTime: this.lastDamagedTime,
    }
  }

  private emitCombatSnapshot(): void {
    this.events.emit('playerCombatChanged', this.getSnapshot())
  }

  public dispose(): void {
    this.clearEnemies()
    this.clearAlly()
    this.events.removeAllListeners()
  }
}
