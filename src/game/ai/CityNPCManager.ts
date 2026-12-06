import * as THREE from 'three'
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { CityNPC, type CityNPCConfig } from './CityNPC'
import { CityNavigationGraph } from './CityNavigationGraph'
import type { CollisionSystem } from '../physics/CollisionSystem'
import type { InteractionManager } from '../interaction/InteractionManager'
import type { DialogueMessage } from '../core/Types'
import { EventEmitter } from '../core/EventEmitter'
import {
  CharacterCatalog,
  type CharacterArchetypeId,
  type AppearanceProfile,
  type AppearanceSignature,
  type AccessoryType,
  SKIN_TONE_PALETTE,
  HAIR_COLOR_PALETTE,
  TOP_COLOR_PALETTE,
  BOTTOM_COLOR_PALETTE,
  FOOTWEAR_COLOR_PALETTE,
  ACCESSORY_PALETTE,
} from '../entities/CharacterCatalog'

export type CityNPCEvents = {
  dialogue: DialogueMessage
}

const MAIN_CHARACTER_ARCHETYPES: ReadonlySet<CharacterArchetypeId> = new Set(['aarav', 'ananya'])
const ALLOWED_NPC_ARCHETYPES: readonly CharacterArchetypeId[] = [
  'npc_dock_worker',
  'npc_fisherwoman',
  'npc_shopkeeper',
  'npc_tourist',
]

/**
 * CityNPCManager
 * Milestone 3: Coordinates living, intelligent pedestrian population across all 6 city districts.
 * Main playable characters ('aarav' and 'ananya') are strictly excluded from all city NPCs.
 */
export class CityNPCManager {
  public readonly group = new THREE.Group()
  public readonly navGraph = new CityNavigationGraph()
  public readonly events = new EventEmitter<CityNPCEvents>()

  private npcs: CityNPC[] = []
  private activeNPCIds = new Set<string>()
  private collisionSystem: CollisionSystem
  private interactionManager: InteractionManager
  private excludedArchetype: CharacterArchetypeId | null

  private loadedTemplates = new Map<CharacterArchetypeId, GLTF>()
  private isLoaded = false
  private isDisposed = false
  private density = 1.0
  private readonly frustum = new THREE.Frustum()
  private readonly projScreenMatrix = new THREE.Matrix4()

  constructor(
    collisionSystem: CollisionSystem,
    interactionManager: InteractionManager,
    excludedArchetype: CharacterArchetypeId | null = null
  ) {
    this.collisionSystem = collisionSystem
    this.interactionManager = interactionManager
    this.excludedArchetype = excludedArchetype
    this.group.name = 'CityNPCs'

    this.preloadCharacters()
  }

  private isBrowserEnvironment(): boolean {
    return (
      typeof window !== 'undefined' &&
      typeof window.location !== 'undefined' &&
      typeof window.location.origin === 'string' &&
      window.location.origin.startsWith('http')
    )
  }

  private preloadCharacters(): void {
    if (!this.isBrowserEnvironment()) return

    const catalog = CharacterCatalog.getInstance()
    const archetypeIds = catalog
      .getAllArchetypes()
      .map(a => a.id)
      .filter(id => !MAIN_CHARACTER_ARCHETYPES.has(id))

    catalog.preloadArchetypes(archetypeIds).then(results => {
      if (this.isDisposed) return
      for (const [id, gltf] of results.entries()) {
        if (gltf && !MAIN_CHARACTER_ARCHETYPES.has(id)) {
          this.loadedTemplates.set(id, gltf)
        }
      }
      this.isLoaded = true
      this.spawnCityPopulation()
    })
  }

  private spawnCityPopulation(): void {
    if (this.loadedTemplates.size === 0) return

    const configs = this.buildNPCConfigs()

    // Exclude player-selected archetype and replace with eligible district-appropriate archetypes
    const eligibleConfigs = this.resolveExcludedArchetype(configs)

    // Assign curated appearance profiles & enforce anti-repetition across nearby NPCs and pairs
    this.assignAppearanceProfiles(eligibleConfigs)

    // Create and index NPCs (strictly excluding main playable characters)
    const npcMap = new Map<string, CityNPC>()
    for (const cfg of eligibleConfigs) {
      if (MAIN_CHARACTER_ARCHETYPES.has(cfg.archetype)) continue
      if (this.excludedArchetype && cfg.archetype === this.excludedArchetype) continue

      const template = this.loadedTemplates.get(cfg.archetype)
      if (!template) continue

      const npc = new CityNPC(
        cfg,
        template,
        this.collisionSystem,
        this.interactionManager,
        this.navGraph
      )

      npc.events.on('dialogue', msg => {
        this.events.emit('dialogue', msg)
      })

      this.npcs.push(npc)
      this.group.add(npc.group)
      npcMap.set(cfg.id, npc)
    }

    // Link conversational partners
    for (const cfg of eligibleConfigs) {
      if (cfg.partnerId && npcMap.has(cfg.partnerId)) {
        const npc = npcMap.get(cfg.id)
        const partner = npcMap.get(cfg.partnerId)
        if (npc && partner) {
          npc.setPartner(partner)
        }
      }
    }
    this.setDensity(this.density)
  }

  private buildNPCConfigs(): CityNPCConfig[] {
    return [
      // -----------------------------------------------------------------------
      // 1. TOWN CENTRE DISTRICT (4 NPCs)
      // -----------------------------------------------------------------------
      {
        id: 'tc_flaneur',
        name: 'Karan',
        title: 'Town Plaza Stroller',
        district: 'town_centre',
        role: 'stroller',
        archetype: 'npc_shopkeeper',
        spawnPosition: new THREE.Vector3(2.0, 0.35, 8.0),
        startNodeId: 'tc_plaza_center',
        clothingColor: 0xe67e22, // Saffron
        appearance: { accessory: 'shoulder_towel', hairColorHex: HAIR_COLOR_PALETTE[3] },
        dialogueLine: 'The Town Plaza is beautiful today. Watch out for the auto-rickshaws making U-turns!',
      },
      {
        id: 'tc_tourist_pair_1',
        name: 'Priya',
        title: 'Coastal Tourist',
        district: 'town_centre',
        role: 'conversing',
        archetype: 'npc_fisherwoman',
        spawnPosition: new THREE.Vector3(5.0, 0.35, 12.0),
        facingAngle: Math.PI * 0.75,
        clothingColor: 0x1abc9c, // Turquoise
        appearance: { accessory: 'backpack' },
        dialogueLine: 'The view of the lighthouse from here is stunning, especially in the evening light.',
        partnerId: 'tc_tourist_pair_2',
      },
      {
        id: 'tc_tourist_pair_2',
        name: 'Rohan',
        title: 'Local Guide',
        district: 'town_centre',
        role: 'conversing',
        archetype: 'npc_tourist',
        spawnPosition: new THREE.Vector3(5.8, 0.35, 12.8),
        facingAngle: -Math.PI * 0.25,
        clothingColor: 0x34495e, // Navy
        appearance: { accessory: 'none' },
        dialogueLine: 'Seaview Town was built around this lighthouse tower in 1892. It is the heart of the city.',
        partnerId: 'tc_tourist_pair_1',
      },
      {
        id: 'tc_lighthouse_watcher',
        name: 'Meera',
        title: 'Heritage Officer',
        district: 'town_centre',
        role: 'stroller',
        archetype: 'npc_fisherwoman',
        spawnPosition: new THREE.Vector3(0.0, 0.35, -1.8),
        startNodeId: 'tc_lighthouse_approach',
        clothingColor: 0x27ae60, // Emerald
        appearance: { accessory: 'glasses' },
        dialogueLine: 'The stone spiral stairs inside the lighthouse lead up to the revolving beacon room.',
      },

      // -----------------------------------------------------------------------
      // 2. BEACH DISTRICT & PROMENADE (4 NPCs)
      // -----------------------------------------------------------------------
      {
        id: 'bp_belvedere_sitter',
        name: 'Suresh',
        title: 'Ocean Watcher',
        district: 'beach_promenade',
        role: 'bench_sitter',
        archetype: 'npc_shopkeeper',
        spawnPosition: new THREE.Vector3(-20.0, 0.48, -120.0),
        benchSeatPosition: new THREE.Vector3(-20.0, 0.48, -120.0),
        facingAngle: Math.PI / 2, // Facing west toward sea
        clothingColor: 0xc0392b, // Crimson
        dialogueLine: 'I come south to this belvedere every afternoon. Nothing beats the Arabian Sea breeze.',
      },
      {
        id: 'bp_promenade_jogger',
        name: 'Tara',
        title: 'Promenade Runner',
        district: 'beach_promenade',
        role: 'stroller',
        archetype: 'npc_fisherwoman',
        spawnPosition: new THREE.Vector3(-20.0, 0.25, -20.0),
        startNodeId: 'bp_crosswalk_mid',
        clothingColor: 0x8e44ad, // Violet
        dialogueLine: 'The new stone balustrades along the promenade make the sea walkway so much safer.',
      },
      {
        id: 'bp_shack_cafe_visitor',
        name: 'Arjun',
        title: 'Cafe Visitor',
        district: 'beach_promenade',
        role: 'bench_sitter',
        archetype: 'npc_tourist',
        spawnPosition: new THREE.Vector3(-34.0, 0.50, -42.0),
        benchSeatPosition: new THREE.Vector3(-34.0, 0.50, -42.0),
        facingAngle: 0,
        clothingColor: 0xd35400, // Rust
        appearance: { accessory: 'backpack' },
        dialogueLine: 'The Shack Seaside Cafe serves fresh coconut water and fried fish right off the deck.',
      },
      {
        id: 'bp_beach_walker',
        name: 'Divya',
        title: 'Beachcomber',
        district: 'beach_promenade',
        role: 'stroller',
        archetype: 'npc_fisherwoman',
        spawnPosition: new THREE.Vector3(-32.0, 0.05, 0.0),
        startNodeId: 'bp_grand_stairs',
        clothingColor: 0xf39c12, // Amber
        appearance: { accessory: 'sunhat' },
        dialogueLine: 'Walking down the Grand Stairs directly onto the sandy waterline is the best part of town.',
      },

      // -----------------------------------------------------------------------
      // 3. FISHING HARBOUR DISTRICT (4 NPCs)
      // -----------------------------------------------------------------------
      {
        id: 'fh_wharf_docker',
        name: 'Vikram',
        title: 'Wharf Docker',
        district: 'fishing_harbour',
        role: 'stroller',
        archetype: 'npc_dock_worker',
        spawnPosition: new THREE.Vector3(-30.0, 0.35, 58.0),
        startNodeId: 'fh_wharf_entry',
        clothingColor: 0x7f8c8d, // Khaki
        dialogueLine: 'Watch your step near the mooring ropes! The timber wharf deck can get slippery with spray.',
      },
      {
        id: 'fh_coop_manager',
        name: 'Sunita',
        title: 'Co-op Officer',
        district: 'fishing_harbour',
        role: 'conversing',
        archetype: 'npc_fisherwoman',
        spawnPosition: new THREE.Vector3(-30.0, 0.40, 70.0),
        facingAngle: Math.PI * 0.5,
        clothingColor: 0x16a085, // Teal
        appearance: { accessory: 'fishing_basket' },
        dialogueLine: 'All local fishing dhonis register their morning catches right here at the Cooperative office.',
      },
      {
        id: 'fh_auctioneer',
        name: 'Mohan',
        title: 'Fish Auctioneer',
        district: 'fishing_harbour',
        role: 'stroller',
        archetype: 'npc_shopkeeper',
        spawnPosition: new THREE.Vector3(-38.0, 0.40, 75.0),
        startNodeId: 'fh_auction_apron',
        clothingColor: 0x5d4037, // Brown
        dialogueLine: 'Mackerel, kingfish, and tiger prawns — the morning auction starts promptly at 7 AM.',
      },
      {
        id: 'fh_pier_fisherman',
        name: 'Govind',
        title: 'Veteran Fisherman',
        district: 'fishing_harbour',
        role: 'bench_sitter',
        archetype: 'npc_dock_worker',
        spawnPosition: new THREE.Vector3(-45.0, 0.48, 85.0),
        benchSeatPosition: new THREE.Vector3(-45.0, 0.48, 85.0),
        facingAngle: -Math.PI / 2, // Facing sea
        clothingColor: 0x2c3e50, // Dark slate
        dialogueLine: 'The "Sea Queen" brought in a record haul today. The sea is calm beyond the breakwater groyne.',
      },

      // -----------------------------------------------------------------------
      // 4. MARKET DISTRICT (2 Shoppers linking with existing Market living world)
      // -----------------------------------------------------------------------
      {
        id: 'mk_bazaar_shopper',
        name: 'Anjali',
        title: 'Bazaar Shopper',
        district: 'market_district',
        role: 'stroller',
        archetype: 'npc_fisherwoman',
        spawnPosition: new THREE.Vector3(27.8, 0.05, 26.0),
        startNodeId: 'mk_west_curb',
        clothingColor: 0x9b59b6, // Purple
        appearance: { accessory: 'fishing_basket' },
        dialogueLine: 'The spice aroma from the kirana store and the fresh tea from the chai stall make this street special.',
      },
      {
        id: 'mk_arcade_browser',
        name: 'Sameer',
        title: 'Arcade Shopper',
        district: 'market_district',
        role: 'stroller',
        archetype: 'npc_shopkeeper',
        spawnPosition: new THREE.Vector3(47.0, 0.35, 55.0),
        startNodeId: 'mk_arcade_colonnade',
        clothingColor: 0xf1c40f, // Gold
        appearance: { accessory: 'shoulder_towel', hairColorHex: HAIR_COLOR_PALETTE[3] },
        dialogueLine: 'The covered colonnade of the Commercial Arcade keeps you shaded from the hot coastal sun.',
      },

      // -----------------------------------------------------------------------
      // 5. RESIDENTIAL DISTRICT (2 NPCs)
      // -----------------------------------------------------------------------
      {
        id: 'res_avenue_resident',
        name: 'Kavita',
        title: 'Avenue Resident',
        district: 'residential_district',
        role: 'stroller',
        archetype: 'npc_fisherwoman',
        spawnPosition: new THREE.Vector3(28.0, 0.05, -35.0),
        startNodeId: 'res_mid_walkway',
        clothingColor: 0xe91e63, // Magenta
        appearance: { accessory: 'glasses', hairColorHex: HAIR_COLOR_PALETTE[4] },
        dialogueLine: 'It is so peaceful living along Residential Avenue under the blooming gulmohar trees.',
      },
      {
        id: 'res_villa_owner',
        name: 'Deepak',
        title: 'Villa Owner',
        district: 'residential_district',
        role: 'conversing',
        archetype: 'npc_shopkeeper',
        spawnPosition: new THREE.Vector3(38.0, 0.05, -35.0),
        facingAngle: Math.PI,
        clothingColor: 0xecf0f1, // White
        dialogueLine: 'Heritage Villa Gulmohar was constructed over eighty years ago. Notice the authentic veranda woodwork.',
      },

      // -----------------------------------------------------------------------
      // 6. COUNTRYSIDE EDGE DISTRICT (2 NPCs)
      // -----------------------------------------------------------------------
      {
        id: 'cs_highway_guard',
        name: 'Rajesh',
        title: 'Checkpoint Guard',
        district: 'countryside_edge',
        role: 'conversing',
        archetype: 'npc_dock_worker',
        spawnPosition: new THREE.Vector3(85.0, 0.15, -70.0),
        facingAngle: -Math.PI / 2,
        clothingColor: 0x2e7d32, // Forest green
        dialogueLine: 'Halt! Welcome to the Seaview Town boundary checkpoint. Drive carefully along the coastal highway.',
      },
      {
        id: 'cs_overlook_traveler',
        name: 'Pooja',
        title: 'Highway Traveler',
        district: 'countryside_edge',
        role: 'bench_sitter',
        archetype: 'npc_tourist',
        spawnPosition: new THREE.Vector3(95.0, 0.18, -60.0),
        benchSeatPosition: new THREE.Vector3(95.0, 0.18, -60.0),
        facingAngle: -Math.PI * 0.75,
        clothingColor: 0xff6f00, // Deep orange
        appearance: { accessory: 'backpack' },
        dialogueLine: 'From this highway bluff, you can see the entire arc of Seaview Town and the distant ocean horizon.',
      },
    ]
  }

  /**
   * Ensures both main playable characters ('aarav' and 'ananya') and any active excludedArchetype
   * never appear in any NPC assignment, using only the 4 dedicated NPC archetypes as replacements.
   */
  private resolveExcludedArchetype(configs: CityNPCConfig[]): CityNPCConfig[] {
    const isForbidden = (id: CharacterArchetypeId): boolean =>
      MAIN_CHARACTER_ARCHETYPES.has(id) || (this.excludedArchetype !== null && id === this.excludedArchetype)

    const districtFallback: Record<CityNPCConfig['district'], CharacterArchetypeId[]> = {
      town_centre: ['npc_shopkeeper', 'npc_fisherwoman', 'npc_tourist', 'npc_dock_worker'],
      beach_promenade: ['npc_tourist', 'npc_fisherwoman', 'npc_shopkeeper', 'npc_dock_worker'],
      fishing_harbour: ['npc_dock_worker', 'npc_fisherwoman', 'npc_shopkeeper', 'npc_tourist'],
      market_district: ['npc_shopkeeper', 'npc_fisherwoman', 'npc_dock_worker', 'npc_tourist'],
      residential_district: ['npc_fisherwoman', 'npc_shopkeeper', 'npc_tourist', 'npc_dock_worker'],
      countryside_edge: ['npc_dock_worker', 'npc_tourist', 'npc_shopkeeper', 'npc_fisherwoman'],
    }

    const allLoadedEligible = ALLOWED_NPC_ARCHETYPES.filter(
      id => !isForbidden(id) && this.loadedTemplates.has(id)
    )

    if (allLoadedEligible.length === 0) {
      return []
    }

    const result: CityNPCConfig[] = []
    for (let i = 0; i < configs.length; i++) {
      const cfg = configs[i]
      if (!isForbidden(cfg.archetype) && this.loadedTemplates.has(cfg.archetype)) {
        result.push(cfg)
        continue
      }

      const candidates = [
        ...districtFallback[cfg.district].filter(id => !isForbidden(id) && this.loadedTemplates.has(id)),
        ...allLoadedEligible,
      ]

      let chosen: CharacterArchetypeId | null = null
      for (const cand of candidates) {
        const partner = cfg.partnerId ? result.find(r => r.id === cfg.partnerId) : undefined
        if (partner && partner.archetype === cand) continue

        const nearbySame = result.some(
          r => r.archetype === cand && r.spawnPosition.distanceTo(cfg.spawnPosition) < 20
        )
        if (!nearbySame) {
          chosen = cand
          break
        }
      }

      if (!chosen && candidates.length > 0) {
        chosen = candidates[0]
      }

      if (chosen && !isForbidden(chosen)) {
        result.push({ ...cfg, archetype: chosen })
      }
    }

    return result
  }

  /**
   * Assigns deterministic, district-appropriate AppearanceProfiles to all 18 NPCs,
   * then validates and resolves nearby (< 20m) or partnered NPCs to prevent visual repetition.
   */
  private assignAppearanceProfiles(configs: CityNPCConfig[]): void {
    const roleAccessories: Record<string, AccessoryType[]> = {
      stroller: ['none', 'glasses', 'backpack', 'cap'],
      bench_sitter: ['none', 'sunhat', 'glasses'],
      conversing: ['none', 'glasses', 'backpack'],
      shopkeeper: ['none', 'glasses'],
      harbour_worker: ['cap', 'none'],
      checkpoint_guard: ['cap', 'glasses'],
    }

    const signatures = new Map<string, AppearanceSignature>()

    for (let i = 0; i < configs.length; i++) {
      const cfg = configs[i]
      const skinIdx = i % SKIN_TONE_PALETTE.length
      const hairIdx = (i + (cfg.role === 'bench_sitter' ? 3 : 0)) % HAIR_COLOR_PALETTE.length
      const topHex = cfg.clothingColor ?? TOP_COLOR_PALETTE[i % TOP_COLOR_PALETTE.length]
      const bottomHex = BOTTOM_COLOR_PALETTE[(i * 3) % BOTTOM_COLOR_PALETTE.length]
      const footwearHex = FOOTWEAR_COLOR_PALETTE[(i * 2) % FOOTWEAR_COLOR_PALETTE.length]

      const accPool =
        cfg.archetype === 'npc_fisherwoman'
          ? (['none', 'sunhat', 'glasses', 'backpack'] as AccessoryType[])
          : (roleAccessories[cfg.role] ?? ['none'])
      let accessory: AccessoryType = accPool[i % accPool.length]
      if (cfg.district === 'beach_promenade' && (cfg.role === 'bench_sitter' || cfg.archetype === 'npc_fisherwoman')) {
        accessory = 'sunhat'
      } else if (cfg.id === 'fh_wharf_docker' || cfg.id === 'cs_highway_guard') {
        accessory = 'cap'
      } else if (cfg.id === 'tc_tourist_pair_1') {
        accessory = 'backpack'
      } else if (cfg.id === 'res_villa_owner' || cfg.id === 'tc_lighthouse_watcher') {
        accessory = 'glasses'
      } else if (cfg.archetype === 'ananya' && accessory === 'cap') {
        accessory = 'sunhat'
      }

      const heightScale = 0.96 + ((i * 7) % 9) * 0.01 // 0.96 .. 1.04
      const buildScale = 0.96 + ((i * 5) % 9) * 0.01  // 0.96 .. 1.04

      const profile: AppearanceProfile = {
        skinToneHex: SKIN_TONE_PALETTE[skinIdx],
        hairColorHex: HAIR_COLOR_PALETTE[hairIdx],
        topColorHex: topHex,
        bottomColorHex: bottomHex,
        footwearColorHex: footwearHex,
        accessory,
        accessoryColorHex: ACCESSORY_PALETTE[i % ACCESSORY_PALETTE.length],
        heightScale,
        buildScale,
        ...cfg.appearance,
      }

      // Anti-repetition check against conversational partner and nearby (< 20m) already-assigned NPCs
      let sig: AppearanceSignature = {
        archetype: cfg.archetype,
        topColorHex: profile.topColorHex!,
        skinToneHex: profile.skinToneHex!,
        accessory: profile.accessory ?? 'none',
      }

      const conflictsWithExisting = (candidate: AppearanceSignature): boolean => {
        if (cfg.partnerId && signatures.has(cfg.partnerId)) {
          if (CharacterCatalog.areAppearancesTooSimilar(candidate, signatures.get(cfg.partnerId)!)) {
            return true
          }
        }
        for (let j = 0; j < i; j++) {
          const other = configs[j]
          if (other.spawnPosition.distanceTo(cfg.spawnPosition) < 20) {
            const otherSig = signatures.get(other.id)
            if (otherSig && CharacterCatalog.areAppearancesTooSimilar(candidate, otherSig)) {
              return true
            }
          }
        }
        return false
      }

      if (conflictsWithExisting(sig)) {
        for (let alt = 0; alt < TOP_COLOR_PALETTE.length; alt++) {
          const altTop = TOP_COLOR_PALETTE[(i + alt + 1) % TOP_COLOR_PALETTE.length]
          const altSkin = SKIN_TONE_PALETTE[(skinIdx + alt) % SKIN_TONE_PALETTE.length]
          const candidate: AppearanceSignature = {
            archetype: cfg.archetype,
            topColorHex: altTop,
            skinToneHex: altSkin,
            accessory: sig.accessory,
          }
          if (!conflictsWithExisting(candidate)) {
            profile.topColorHex = altTop
            profile.skinToneHex = altSkin
            sig = candidate
            break
          }
        }
      }

      cfg.appearance = profile
      signatures.set(cfg.id, sig)
    }
  }

  public getAllNPCs(): CityNPC[] {
    return this.npcs
  }

  public getNPC(id: string): CityNPC | undefined {
    return this.npcs.find(n => n.id === id)
  }

  public getExcludedArchetype(): CharacterArchetypeId | null {
    return this.excludedArchetype
  }

  /**
   * Dynamically updates the excluded player archetype and respawns NPCs so the
   * selected player character never appears anywhere in the city.
   */
  public setExcludedArchetype(archetype: CharacterArchetypeId | null): void {
    if (this.excludedArchetype === archetype) return
    this.excludedArchetype = archetype
    if (this.isLoaded && !this.isDisposed) {
      this.respawn()
    }
  }

  /**
   * Cleanly tears down and respawns all NPCs while preserving excludedArchetype and density.
   */
  public respawn(): void {
    if (!this.isLoaded || this.isDisposed) return
    for (const npc of this.npcs) {
      npc.dispose(this.interactionManager)
    }
    this.npcs = []
    this.activeNPCIds.clear()
    this.group.clear()
    this.spawnCityPopulation()
  }

  /**
   * Seeds preloaded templates (useful for deterministic headless testing).
   * Main character archetypes ('aarav', 'ananya') are stripped so they can never spawn as NPCs.
   */
  public spawnWithTemplates(templates: Map<CharacterArchetypeId, GLTF>): void {
    this.loadedTemplates = new Map()
    for (const [id, gltf] of templates.entries()) {
      if (!MAIN_CHARACTER_ARCHETYPES.has(id)) {
        this.loadedTemplates.set(id, gltf)
      }
    }
    this.isLoaded = true
    this.respawn()
  }

  /**
   * District-balanced NPC density: scales NPCs proportionally within each of the 6 districts
   * instead of truncating the tail of the global NPC array.
   */
  public setDensity(density: number): void {
    this.density = Math.min(1.0, Math.max(0.2, density))
    this.activeNPCIds.clear()

    const byDistrict = new Map<string, CityNPC[]>()
    for (const npc of this.npcs) {
      const list = byDistrict.get(npc.district) ?? []
      list.push(npc)
      byDistrict.set(npc.district, list)
    }

    for (const [, districtNpcs] of byDistrict.entries()) {
      const targetCount = Math.max(1, Math.round(districtNpcs.length * this.density))
      for (let i = 0; i < districtNpcs.length; i++) {
        const npc = districtNpcs[i]
        const isCritical = npc.id.startsWith('tc_tourist_pair')
        const active = i < targetCount || isCritical
        if (active) {
          this.activeNPCIds.add(npc.id)
        }
        npc.group.visible = active
      }
    }
  }

  public getDensity(): number {
    return this.density
  }

  public update(dt: number, playerPos: THREE.Vector3, camera?: THREE.Camera): void {
    if (!this.isLoaded) return

    let activeFrustum: THREE.Frustum | undefined
    if (camera) {
      camera.updateMatrixWorld()
      this.projScreenMatrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
      this.frustum.setFromProjectionMatrix(this.projScreenMatrix)
      activeFrustum = this.frustum
    }

    for (const npc of this.npcs) {
      if (this.activeNPCIds.has(npc.id)) {
        npc.update(dt, playerPos, this.npcs, activeFrustum)
      }
    }
  }

  public dispose(): void {
    this.isDisposed = true
    for (const npc of this.npcs) {
      npc.dispose(this.interactionManager)
    }
    this.npcs = []
    this.group.clear()
    this.events.removeAllListeners()
  }
}
