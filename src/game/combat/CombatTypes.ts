import type { EnemyArchetype } from '../missions/MissionTypes'

export interface EnemyArchetypeStats {
  archetype: EnemyArchetype
  maxHp: number
  damage: number
  moveSpeed: number
  attackRange: number
  attackCooldown: number
  aggroRadius: number
  scale: number
  tintHex: number
  characterId: 'npc_dock_worker' | 'npc_shopkeeper' | 'npc_tourist' | 'npc_fisherwoman'
}

export const ENEMY_ARCHETYPE_DEFAULTS: Record<EnemyArchetype, EnemyArchetypeStats> = {
  basic: {
    archetype: 'basic',
    maxHp: 60,
    damage: 10,
    moveSpeed: 3.6,
    attackRange: 1.85,
    attackCooldown: 1.35,
    aggroRadius: 20,
    scale: 1.0,
    tintHex: 0x3b2f2f,
    characterId: 'npc_dock_worker',
  },
  fast: {
    archetype: 'fast',
    maxHp: 45,
    damage: 8,
    moveSpeed: 5.2,
    attackRange: 1.75,
    attackCooldown: 0.95,
    aggroRadius: 24,
    scale: 0.96,
    tintHex: 0x9b2226,
    characterId: 'npc_tourist',
  },
  heavy: {
    archetype: 'heavy',
    maxHp: 120,
    damage: 18,
    moveSpeed: 2.7,
    attackRange: 2.1,
    attackCooldown: 1.8,
    aggroRadius: 18,
    scale: 1.18,
    tintHex: 0x1d3557,
    characterId: 'npc_shopkeeper',
  },
  boss: {
    archetype: 'boss',
    maxHp: 320,
    damage: 22,
    moveSpeed: 3.9,
    attackRange: 2.4,
    attackCooldown: 1.25,
    aggroRadius: 35,
    scale: 1.28,
    tintHex: 0x6a040f,
    characterId: 'npc_dock_worker',
  },
}

export interface PlayerCombatSnapshot {
  hp: number
  maxHp: number
  isBlocking: boolean
  isDodging: boolean
  comboStep: number
  lastHitTime: number
  lastDamagedTime: number
}

export interface DamageEvent {
  target: 'player' | 'enemy' | 'ally'
  amount: number
  isCritical?: boolean
  label?: string
}
