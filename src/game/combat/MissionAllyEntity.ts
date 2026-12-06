import * as THREE from 'three'
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js'
import type { CollisionSystem } from '../physics/CollisionSystem'
import { CharacterCatalog } from '../entities/CharacterCatalog'
import type { MissionNPCConfig } from '../missions/MissionTypes'

/**
 * MissionAllyEntity — Escort/protect/rescue NPC for missions (e.g. Witness Meera, Vikram).
 * Reuses existing CharacterCatalog GLBs & animations with whole-character frustum culling.
 */
export class MissionAllyEntity {
  public readonly id: string
  public readonly name: string
  public readonly role: string
  public readonly group = new THREE.Group()
  public readonly position = new THREE.Vector3()
  public readonly destination: THREE.Vector3 | null = null
  public readonly destinationRadius: number

  public hp: number
  public readonly maxHp: number
  public readonly followPlayer: boolean
  public isAlive = true

  private collisionSystem: CollisionSystem
  private modelGroup: THREE.Group | null = null
  private fallbackMesh: THREE.Mesh
  private ringMesh: THREE.Mesh
  private mixer: THREE.AnimationMixer | null = null
  private actions = new Map<string, THREE.AnimationAction>()
  private currentAction: THREE.AnimationAction | null = null
  private currentActionName = ''

  private static readonly fallbackGeo = new THREE.CapsuleGeometry(0.26, 0.95, 4, 8)
  private static readonly ringGeo = new THREE.RingGeometry(0.5, 0.72, 20)

  constructor(config: MissionNPCConfig, collisionSystem: CollisionSystem, templates: Map<string, GLTF>) {
    this.id = config.id
    this.name = config.name
    this.role = config.role
    this.maxHp = config.maxHp
    this.hp = config.maxHp
    this.followPlayer = config.followPlayer ?? true
    this.destinationRadius = config.destinationRadius ?? 4.0
    this.collisionSystem = collisionSystem

    if (config.destination) {
      this.destination = new THREE.Vector3(config.destination.x, config.destination.y, config.destination.z)
    }

    this.position.set(config.position.x, config.position.y, config.position.z)
    this.group.position.copy(this.position)
    this.group.name = `MissionAlly_${config.id}`

    const mat = new THREE.MeshStandardMaterial({ color: 0x00bbf9, roughness: 0.6 })
    this.fallbackMesh = new THREE.Mesh(MissionAllyEntity.fallbackGeo, mat)
    this.fallbackMesh.position.y = 0.85
    this.group.add(this.fallbackMesh)

    const rGeo = MissionAllyEntity.ringGeo.clone()
    rGeo.rotateX(-Math.PI / 2)
    const rMat = new THREE.MeshBasicMaterial({
      color: 0x00f5d4,
      transparent: true,
      opacity: 0.7,
      side: THREE.DoubleSide,
    })
    this.ringMesh = new THREE.Mesh(rGeo, rMat)
    this.ringMesh.position.y = 0.08
    this.group.add(this.ringMesh)

    const template = templates.get(config.archetypeId)
    if (template) {
      this.attachTemplate(template)
    }
  }

  private attachTemplate(gltf: GLTF): void {
    const clone = CharacterCatalog.getInstance().cloneScene(gltf)
    clone.traverse(child => {
      if (child instanceof THREE.Mesh) {
        child.frustumCulled = false
        child.castShadow = false
        child.receiveShadow = true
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
        else if (lower.includes('walk')) this.actions.set('walk', action)
        else if (lower.includes('run')) this.actions.set('run', action)
      }
      this.switchAction('idle')
    }
  }

  private switchAction(name: string): void {
    if (this.currentActionName === name) return
    const next = this.actions.get(name) || this.actions.get('idle')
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
    if (this.hp <= 0) {
      this.isAlive = false
      return true
    }
    return false
  }

  public update(dt: number, playerPos: THREE.Vector3): void {
    if (!this.isAlive) return

    let moving = false
    if (this.followPlayer) {
      const dx = playerPos.x - this.position.x
      const dz = playerPos.z - this.position.z
      const dist = Math.hypot(dx, dz)

      if (dist > 2.6 && dist < 45) {
        const speed = dist > 7 ? 4.8 : 3.4
        const step = speed * dt
        const dirX = dx / dist
        const dirZ = dz / dist
        const nx = this.position.x + dirX * step
        const nz = this.position.z + dirZ * step

        if (!this.collisionSystem.isPositionBlocked(nx, this.position.y, nz, 0.32, 1.7)) {
          this.position.x = nx
          this.position.z = nz
        } else {
          // Gentle fallback slide
          if (!this.collisionSystem.isPositionBlocked(nx, this.position.y, this.position.z, 0.32, 1.7)) {
            this.position.x = nx
          } else if (!this.collisionSystem.isPositionBlocked(this.position.x, this.position.y, nz, 0.32, 1.7)) {
            this.position.z = nz
          }
        }
        this.group.position.copy(this.position)
        const angle = Math.atan2(dx, dz)
        if (this.modelGroup) this.modelGroup.rotation.y = angle
        this.fallbackMesh.rotation.y = angle
        moving = true
      }
    }

    this.switchAction(moving ? 'walk' : 'idle')
    this.mixer?.update(dt)
  }

  public dispose(): void {
    this.mixer?.stopAllAction();
    (this.fallbackMesh.material as THREE.Material).dispose()
    this.ringMesh.geometry.dispose()
    ;(this.ringMesh.material as THREE.Material).dispose()
  }
}
