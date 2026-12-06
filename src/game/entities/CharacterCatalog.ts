import * as THREE from 'three'
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js'
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js'

/**
 * Extensible archetype identifier.
 * Phase 1 preserves 'aarav' and 'ananya'; Phase 2+ will register additional archetypes.
 */
export type CharacterArchetypeId = 'aarav' | 'ananya' | 'npc_dock_worker' | 'npc_fisherwoman' | 'npc_shopkeeper' | 'npc_tourist' | (string & {})

export type AccessoryType = 'none' | 'cap' | 'sunhat' | 'glasses' | 'backpack' | 'fishing_basket' | 'shoulder_towel'

export interface CharacterArchetypeDef {
  id: CharacterArchetypeId
  label: string
  modelUrl: string
  genderPresentation: 'masculine' | 'feminine' | 'neutral'
  /** Default scale adjustment if a model's authored height differs from ~1.7m */
  baseScale?: number
}

export interface AppearanceProfile {
  skinToneHex?: number
  hairColorHex?: number
  topColorHex?: number
  bottomColorHex?: number
  footwearColorHex?: number
  accessory?: AccessoryType
  accessoryColorHex?: number
  heightScale?: number
  buildScale?: number
}

export interface AppearanceSignature {
  archetype: CharacterArchetypeId
  topColorHex: number
  skinToneHex: number
  accessory: AccessoryType
}

// Curated realistic palettes for coastal Indian town & visitors
export const SKIN_TONE_PALETTE: readonly number[] = [
  0xe0a96d, // Warm tan
  0xd49b6a, // Olive / medium tan
  0xc68652, // Golden brown
  0xae7248, // Rich bronze
  0x8d5836, // Deep brown
  0xf1c29b, // Light warm peach
]

export const HAIR_COLOR_PALETTE: readonly number[] = [
  0x18181c, // Jet black
  0x261c18, // Deep espresso
  0x3b2820, // Dark brown
  0x59575c, // Salt-and-pepper
  0x8c8d94, // Silver / elder grey
]

export const TOP_COLOR_PALETTE: readonly number[] = [
  0xe67e22, // Saffron
  0x1abc9c, // Turquoise
  0x34495e, // Navy
  0x27ae60, // Emerald
  0xc0392b, // Crimson
  0x8e44ad, // Violet
  0xd35400, // Rust
  0xf39c12, // Amber
  0x7f8c8d, // Slate / Khaki
  0x16a085, // Teal
  0x5d4037, // Earth brown
  0x2c3e50, // Charcoal
  0x9b59b6, // Plum
  0xf1c40f, // Marigold
  0xe91e63, // Magenta
  0xecf0f1, // Off-white
  0x2e7d32, // Forest green
  0xff6f00, // Deep orange
]

export const BOTTOM_COLOR_PALETTE: readonly number[] = [
  0x2b2d42, // Indigo denim
  0x3d405b, // Slate cargo
  0x4a4e54, // Charcoal trousers
  0x6b5b45, // Khaki chinos
  0x334155, // Dark navy
  0x5c4b3b, // Earth brown
]

export const FOOTWEAR_COLOR_PALETTE: readonly number[] = [
  0x1c1c1e, // Black leather
  0x4a3525, // Dark brown
  0x7c583a, // Tan boots
  0x3b3d42, // Dark grey
]

export const ACCESSORY_PALETTE: readonly number[] = [
  0x2c3e50, // Navy
  0x8d6e63, // Straw / khaki
  0x37474f, // Charcoal
  0xb71c1c, // Deep red
  0x1b5e20, // Olive green
]

/**
 * CharacterCatalog
 * Centralized, extensible registry & cache for character GLB assets,
 * pooled PBR materials, procedural bone-attached accessories, and anti-repetition helpers.
 */
export class CharacterCatalog {
  private static instance: CharacterCatalog | null = null

  private archetypes = new Map<CharacterArchetypeId, CharacterArchetypeDef>()
  private gltfCache = new Map<string, GLTF>()
  private loadingPromises = new Map<string, Promise<GLTF | null>>()
  private materialPool = new Map<string, THREE.Material>()
  private accessoryGeoCache = new Map<string, THREE.BufferGeometry>()
  private accessoryMatPool = new Map<string, THREE.MeshStandardMaterial>()
  private loader: GLTFLoader | null = null

  private constructor() {
    if (this.isBrowserEnvironment()) {
      this.loader = new GLTFLoader()
      this.loader.setMeshoptDecoder(MeshoptDecoder)
    }
    this.registerBuiltInArchetypes()
  }

  public static getInstance(): CharacterCatalog {
    if (!CharacterCatalog.instance) {
      CharacterCatalog.instance = new CharacterCatalog()
    }
    return CharacterCatalog.instance
  }

  private isBrowserEnvironment(): boolean {
    return (
      typeof window !== 'undefined' &&
      typeof window.location !== 'undefined' &&
      typeof window.location.origin === 'string' &&
      window.location.origin.startsWith('http')
    )
  }

  private registerBuiltInArchetypes(): void {
    this.registerArchetype({
      id: 'aarav',
      label: 'Aarav',
      modelUrl: '/models/aarav_character.glb',
      genderPresentation: 'masculine',
    })
    this.registerArchetype({
      id: 'ananya',
      label: 'Ananya',
      modelUrl: '/models/ananya_character.glb',
      genderPresentation: 'feminine',
    })
    this.registerArchetype({
      id: 'npc_dock_worker',
      label: 'Coastal Dock Worker',
      modelUrl: '/models/npcs/npc_dock_worker_realistic_opt_meshopt.glb',
      genderPresentation: 'masculine',
    })
    this.registerArchetype({
      id: 'npc_fisherwoman',
      label: 'Coastal Fisherwoman',
      modelUrl: '/models/npcs/npc_fisherwoman_realistic_opt_meshopt.glb',
      genderPresentation: 'feminine',
    })
    this.registerArchetype({
      id: 'npc_shopkeeper',
      label: 'Market Shopkeeper',
      modelUrl: '/models/npcs/npc_shopkeeper_realistic_opt_meshopt.glb',
      genderPresentation: 'masculine',
    })
    this.registerArchetype({
      id: 'npc_tourist',
      label: 'Coastal Tourist',
      modelUrl: '/models/npcs/npc_tourist_realistic_opt_meshopt.glb',
      genderPresentation: 'masculine',
    })
  }

  public registerArchetype(def: CharacterArchetypeDef): void {
    this.archetypes.set(def.id, def)
  }

  public getArchetype(id: CharacterArchetypeId): CharacterArchetypeDef | undefined {
    return this.archetypes.get(id)
  }

  public getAllArchetypes(): CharacterArchetypeDef[] {
    return Array.from(this.archetypes.values())
  }

  /**
   * Loads and caches a GLTF by registered archetype ID.
   */
  public loadArchetype(id: CharacterArchetypeId): Promise<GLTF | null> {
    const def = this.archetypes.get(id)
    if (!def) {
      console.warn(`[CharacterCatalog] Unknown archetype: ${id}`)
      return Promise.resolve(null)
    }
    return this.loadByUrl(def.modelUrl)
  }

  /**
   * Loads and caches a GLTF by URL with in-flight promise deduplication.
   * Shared by both Player and CityNPCManager to avoid duplicate HTTP fetches and GLB parsing.
   */
  public loadByUrl(url: string): Promise<GLTF | null> {
    if (this.gltfCache.has(url)) {
      return Promise.resolve(this.gltfCache.get(url)!)
    }

    if (this.loadingPromises.has(url)) {
      return this.loadingPromises.get(url)!
    }

    if (!this.loader) {
      return Promise.resolve(null)
    }

    const promise = new Promise<GLTF | null>(resolve => {
      this.loader!.load(
        url,
        (gltf: GLTF) => {
          this.gltfCache.set(url, gltf)
          this.loadingPromises.delete(url)
          resolve(gltf)
        },
        undefined,
        (err: unknown) => {
          console.warn(`[CharacterCatalog] Failed to load GLTF from ${url}:`, err)
          this.loadingPromises.delete(url)
          resolve(null)
        }
      )
    })

    this.loadingPromises.set(url, promise)
    return promise
  }

  /**
   * Preloads a list of archetypes concurrently.
   */
  public async preloadArchetypes(ids: CharacterArchetypeId[]): Promise<Map<CharacterArchetypeId, GLTF | null>> {
    const entries = await Promise.all(
      ids.map(async id => [id, await this.loadArchetype(id)] as const)
    )
    return new Map(entries)
  }

  /**
   * Creates an independent skinned clone of a cached GLTF scene.
   */
  public cloneScene(gltf: GLTF): THREE.Group {
    return SkeletonUtils.clone(gltf.scene) as THREE.Group
  }

  /**
   * Returns a pooled tinted clone of a base material so NPCs with the same swatch share materials.
   */
  public getPooledTintedMaterial(baseMaterial: THREE.Material, colorHex: number): THREE.Material {
    const key = `${baseMaterial.uuid}_${colorHex.toString(16)}`
    const cached = this.materialPool.get(key)
    if (cached) return cached

    const cloned = baseMaterial.clone()
    const matWithColor = cloned as THREE.MeshStandardMaterial
    if (matWithColor.color) {
      matWithColor.color.setHex(colorHex)
    }
    this.materialPool.set(key, cloned)
    return cloned
  }

  /**
   * Applies an AppearanceProfile (skin, hair, top, bottom, footwear, scale, accessory)
   * to a cloned character model scene without mutating the cached GLTF template.
   */
  public applyAppearance(
    modelScene: THREE.Group,
    profile: AppearanceProfile,
    archetype?: CharacterArchetypeId
  ): void {
    const heightScale = profile.heightScale ?? 1.0
    const buildScale = profile.buildScale ?? 1.0
    if (heightScale !== 1.0 || buildScale !== 1.0) {
      modelScene.scale.set(buildScale, heightScale, buildScale)
    }

    modelScene.traverse(child => {
      if (!(child instanceof THREE.Mesh)) return

      const applyToMat = (mat: THREE.Material): THREE.Material => {
        const name = (mat.name || '').toLowerCase()

        if (profile.skinToneHex !== undefined && name.includes('skin')) {
          return this.getPooledTintedMaterial(mat, profile.skinToneHex)
        }
        if (profile.hairColorHex !== undefined && (name.includes('hair') || name.includes('eyebrow'))) {
          return this.getPooledTintedMaterial(mat, profile.hairColorHex)
        }
        if (
          profile.topColorHex !== undefined &&
          (name.includes('shirt') ||
            name.includes('overshirt') ||
            name.includes('tshirt') ||
            name.includes('tank') ||
            name.includes('jacket') ||
            name.includes('cloth'))
        ) {
          return this.getPooledTintedMaterial(mat, profile.topColorHex)
        }
        if (
          profile.bottomColorHex !== undefined &&
          (name.includes('jeans') ||
            name.includes('cargo') ||
            name.includes('pants') ||
            name.includes('trouser'))
        ) {
          return this.getPooledTintedMaterial(mat, profile.bottomColorHex)
        }
        if (
          profile.footwearColorHex !== undefined &&
          (name.includes('boot') || name.includes('shoe') || name.includes('sandal') || name.includes('sneaker'))
        ) {
          return this.getPooledTintedMaterial(mat, profile.footwearColorHex)
        }

        return mat
      }

      if (Array.isArray(child.material)) {
        child.material = child.material.map(applyToMat)
      } else if (child.material) {
        child.material = applyToMat(child.material)
      }
    })

    if (profile.accessory && profile.accessory !== 'none') {
      this.attachAccessory(modelScene, profile.accessory, profile.accessoryColorHex ?? 0x2c3e50, archetype)
    }
  }

  private getOrCreateGeo(key: string, factory: () => THREE.BufferGeometry): THREE.BufferGeometry {
    let geo = this.accessoryGeoCache.get(key)
    if (!geo) {
      geo = factory()
      this.accessoryGeoCache.set(key, geo)
    }
    return geo
  }

  private getOrCreateAccessoryMat(colorHex: number, roughness = 0.7, metalness = 0.1): THREE.MeshStandardMaterial {
    const key = `${colorHex.toString(16)}_${roughness}_${metalness}`
    let mat = this.accessoryMatPool.get(key)
    if (!mat) {
      mat = new THREE.MeshStandardMaterial({ color: colorHex, roughness, metalness })
      this.accessoryMatPool.set(key, mat)
    }
    return mat
  }

  /**
   * Attaches lightweight shared-geometry accessories to Head or Spine_02 rig bones.
   */
  private attachAccessory(
    modelScene: THREE.Group,
    accessory: AccessoryType,
    colorHex: number,
    archetype?: CharacterArchetypeId
  ): void {
    const headBone = modelScene.getObjectByName('Head')
    const spineBone = modelScene.getObjectByName('Spine_02') || modelScene.getObjectByName('Spine_01')

    if (accessory === 'cap' && headBone) {
      const group = new THREE.Group()
      group.name = 'NPC_Accessory_Cap'
      group.userData.isAccessory = true

      const isFemaleBunRig =
        archetype === 'ananya' ||
        archetype === 'npc_fisherwoman' ||
        !!modelScene.getObjectByName('Ananya_Head_And_Neck_Mesh') ||
        !!modelScene.getObjectByName('Fisherwoman_Head_And_Neck')

      const capY = isFemaleBunRig ? 0.082 : 0.102
      const capZ = isFemaleBunRig ? 0.008 : -0.005
      const capTilt = isFemaleBunRig ? 0.08 : 0.02

      const mat = this.getOrCreateAccessoryMat(colorHex, 0.75, 0.05)
      const crown = new THREE.Mesh(
        this.getOrCreateGeo('cap_crown', () => new THREE.SphereGeometry(0.112, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.52)),
        mat
      )
      crown.position.set(0, capY, capZ)
      crown.rotation.x = capTilt

      const brim = new THREE.Mesh(
        this.getOrCreateGeo('cap_brim', () => new THREE.BoxGeometry(0.165, 0.014, 0.115)),
        mat
      )
      brim.position.set(0, capY - 0.002, capZ + 0.105)
      brim.rotation.x = capTilt + 0.10

      group.add(crown, brim)
      headBone.add(group)
    } else if (accessory === 'sunhat' && headBone) {
      const group = new THREE.Group()
      group.name = 'NPC_Accessory_Sunhat'
      group.userData.isAccessory = true

      const strawMat = this.getOrCreateAccessoryMat(0xd7ba89, 0.85, 0.0)
      const ribbonMat = this.getOrCreateAccessoryMat(colorHex, 0.65, 0.05)

      const brim = new THREE.Mesh(
        this.getOrCreateGeo('sunhat_brim', () => new THREE.CylinderGeometry(0.23, 0.24, 0.015, 16)),
        strawMat
      )
      brim.position.set(0, 0.115, 0)

      const crown = new THREE.Mesh(
        this.getOrCreateGeo('sunhat_crown', () => new THREE.CylinderGeometry(0.105, 0.115, 0.09, 14)),
        strawMat
      )
      crown.position.set(0, 0.16, 0)

      const band = new THREE.Mesh(
        this.getOrCreateGeo('sunhat_band', () => new THREE.CylinderGeometry(0.116, 0.117, 0.02, 14)),
        ribbonMat
      )
      band.position.set(0, 0.125, 0)

      group.add(brim, crown, band)
      headBone.add(group)
    } else if (accessory === 'glasses' && headBone) {
      const group = new THREE.Group()
      group.name = 'NPC_Accessory_Glasses'
      group.userData.isAccessory = true

      const frameMat = this.getOrCreateAccessoryMat(0x1e2024, 0.35, 0.5)
      const lensGeo = this.getOrCreateGeo('glasses_lens', () => new THREE.BoxGeometry(0.045, 0.026, 0.012))
      const bridgeGeo = this.getOrCreateGeo('glasses_bridge', () => new THREE.BoxGeometry(0.03, 0.008, 0.01))

      const leftLens = new THREE.Mesh(lensGeo, frameMat)
      leftLens.position.set(-0.036, 0.045, 0.105)
      const rightLens = new THREE.Mesh(lensGeo, frameMat)
      rightLens.position.set(0.036, 0.045, 0.105)
      const bridge = new THREE.Mesh(bridgeGeo, frameMat)
      bridge.position.set(0, 0.048, 0.106)

      group.add(leftLens, rightLens, bridge)
      headBone.add(group)
    } else if (accessory === 'backpack' && spineBone) {
      const group = new THREE.Group()
      group.name = 'NPC_Accessory_Backpack'
      group.userData.isAccessory = true

      const packMat = this.getOrCreateAccessoryMat(colorHex, 0.8, 0.05)
      const trimMat = this.getOrCreateAccessoryMat(0x26282c, 0.7, 0.1)

      const body = new THREE.Mesh(
        this.getOrCreateGeo('backpack_body', () => new THREE.BoxGeometry(0.24, 0.32, 0.12)),
        packMat
      )
      body.position.set(0, 0.04, -0.15)

      const pocket = new THREE.Mesh(
        this.getOrCreateGeo('backpack_pocket', () => new THREE.BoxGeometry(0.18, 0.14, 0.04)),
        trimMat
      )
      pocket.position.set(0, -0.02, -0.215)

      group.add(body, pocket)
      spineBone.add(group)
    } else if (accessory === 'fishing_basket' && spineBone) {
      const group = new THREE.Group()
      group.name = 'NPC_Accessory_FishingBasket'
      group.userData.isAccessory = true

      const caneMat = this.getOrCreateAccessoryMat(0xb68a52, 0.88, 0.0)
      const rimMat = this.getOrCreateAccessoryMat(colorHex, 0.78, 0.05)

      const basketBody = new THREE.Mesh(
        this.getOrCreateGeo('fish_basket_body', () => new THREE.CylinderGeometry(0.145, 0.105, 0.22, 12)),
        caneMat
      )
      basketBody.position.set(0, 0.05, -0.18)
      basketBody.rotation.x = 0.15

      const basketRim = new THREE.Mesh(
        this.getOrCreateGeo('fish_basket_rim', () => new THREE.TorusGeometry(0.145, 0.014, 6, 14)),
        rimMat
      )
      basketRim.position.set(0, 0.155, -0.163)
      basketRim.rotation.x = Math.PI / 2 + 0.15

      group.add(basketBody, basketRim)
      spineBone.add(group)
    } else if (accessory === 'shoulder_towel' && spineBone) {
      const group = new THREE.Group()
      group.name = 'NPC_Accessory_ShoulderTowel'
      group.userData.isAccessory = true

      const clothMat = this.getOrCreateAccessoryMat(0xf4efe6, 0.9, 0.0)
      const stripeMat = this.getOrCreateAccessoryMat(colorHex, 0.85, 0.0)

      const towelFront = new THREE.Mesh(
        this.getOrCreateGeo('towel_front', () => new THREE.BoxGeometry(0.085, 0.24, 0.025)),
        clothMat
      )
      towelFront.position.set(0.115, 0.12, 0.115)
      towelFront.rotation.x = -0.12

      const towelTop = new THREE.Mesh(
        this.getOrCreateGeo('towel_top', () => new THREE.BoxGeometry(0.088, 0.035, 0.24)),
        stripeMat
      )
      towelTop.position.set(0.115, 0.23, 0.0)

      const towelBack = new THREE.Mesh(
        this.getOrCreateGeo('towel_back', () => new THREE.BoxGeometry(0.085, 0.20, 0.025)),
        clothMat
      )
      towelBack.position.set(0.115, 0.13, -0.115)
      towelBack.rotation.x = 0.1

      group.add(towelFront, towelTop, towelBack)
      spineBone.add(group)
    }
  }

  /**
   * Anti-repetition helper: checks whether two appearance signatures are too visually similar.
   */
  public static areAppearancesTooSimilar(a: AppearanceSignature, b: AppearanceSignature): boolean {
    if (a.archetype === b.archetype && a.topColorHex === b.topColorHex) return true
    if (a.topColorHex === b.topColorHex && a.skinToneHex === b.skinToneHex && a.accessory === b.accessory) return true
    return false
  }

  public clearCaches(): void {
    this.gltfCache.clear()
    this.loadingPromises.clear()
    for (const mat of this.materialPool.values()) mat.dispose()
    this.materialPool.clear()
    for (const geo of this.accessoryGeoCache.values()) geo.dispose()
    this.accessoryGeoCache.clear()
    for (const mat of this.accessoryMatPool.values()) mat.dispose()
    this.accessoryMatPool.clear()
  }
}
