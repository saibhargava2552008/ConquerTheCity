export type CityId = 'seaview_town' | 'vardhan_city' | 'ironvale_city' | 'bhargava_city'

export type DistrictId =
  | 'town_centre'
  | 'beach_promenade'
  | 'fishing_harbour'
  | 'market_district'
  | 'residential_district'
  | 'countryside_edge'

export type MissionChapterId = 'chapter_1' | 'chapter_2' | 'chapter_3' | 'chapter_4'

export type MissionCategory = 'main' | 'side' | 'event'

export type ObjectiveType =
  | 'reach_location'
  | 'collect_item'
  | 'interact_object'
  | 'defeat_enemies'
  | 'protect_npc'
  | 'follow_target'
  | 'survive_encounter'
  | 'escape_pursuit'
  | 'timed_challenge'
  | 'solve_puzzle'

export type EnemyArchetype = 'basic' | 'fast' | 'heavy' | 'boss'

export interface Vec3Tuple {
  x: number
  y: number
  z: number
}

export interface EnemySpawnSpec {
  id: string
  archetype: EnemyArchetype
  name: string
  position: Vec3Tuple
  maxHp?: number
  damage?: number
  speed?: number
  aggroRadius?: number
}

export interface MissionNPCConfig {
  id: string
  name: string
  role: string
  archetypeId: 'npc_dock_worker' | 'npc_fisherwoman' | 'npc_shopkeeper' | 'npc_tourist'
  position: Vec3Tuple
  maxHp: number
  followPlayer?: boolean
  destination?: Vec3Tuple
  destinationRadius?: number
}

export interface CollectibleSpec {
  id: string
  label: string
  position: Vec3Tuple
  radius?: number
}

export interface PuzzleStepSpec {
  id: string
  prompt: string
  question: string
  options: { label: string; correct: boolean; hint?: string }[]
}

export interface MissionObjectiveDef {
  id: string
  type: ObjectiveType
  title: string
  description: string
  targetPosition?: Vec3Tuple
  radius?: number
  /** For collect_item / interact_object */
  items?: CollectibleSpec[]
  requiredCount?: number
  /** For defeat_enemies / survive_encounter */
  enemies?: EnemySpawnSpec[]
  /** For survive_encounter / timed_challenge / escape_pursuit */
  durationSeconds?: number
  timeLimitSeconds?: number
  /** Require player to be inside a vehicle (e.g. escape_pursuit or timed race) */
  requireVehicle?: boolean
  /** For protect_npc / follow_target */
  npc?: MissionNPCConfig
  /** For solve_puzzle */
  puzzle?: PuzzleStepSpec
  /** Optional bonus objective hint */
  optionalHint?: string
  /** Dialogue emitted when objective begins */
  startDialogue?: { speaker: string; title?: string; text: string }
  /** Checkpoint saved when this objective starts */
  isCheckpoint?: boolean
}

export interface MissionReward {
  xp: number
  money: number
  reputation: number
  unlockableId?: string
  loreClueId?: string
}

export interface MissionChoiceOption {
  id: string
  label: string
  description: string
  reputationDelta: number
  moneyBonus?: number
  loreSummary: string
}

export interface MissionDefinition {
  id: string
  number: number
  chapter: MissionChapterId
  chapterTitle: string
  category: MissionCategory
  district: DistrictId
  title: string
  subtitle: string
  briefing: string
  giverName: string
  giverRole: string
  startPosition: Vec3Tuple
  unlockAfterMissionId?: string
  objectives: MissionObjectiveDef[]
  rewards: MissionReward
  /** Optional story choice upon mission completion (e.g. Mission 12) */
  finalChoice?: {
    prompt: string
    options: MissionChoiceOption[]
  }
}

export interface SideMissionDefinition {
  id: string
  district: DistrictId
  title: string
  activityType: string
  briefing: string
  giverName: string
  startPosition: Vec3Tuple
  objectives: MissionObjectiveDef[]
  rewards: MissionReward
}

export interface DynamicEventDefinition {
  id: string
  district: DistrictId
  title: string
  description: string
  triggerPosition: Vec3Tuple
  objectives: MissionObjectiveDef[]
  rewards: MissionReward
}

export interface LoreClue {
  id: string
  title: string
  cityRef: CityId
  summary: string
}

export interface AchievementDef {
  id: string
  title: string
  description: string
  perkDescription?: string
}

export type MissionPhase = 'idle' | 'briefing' | 'active' | 'choice' | 'completed' | 'failed'

export interface ActiveObjectiveSnapshot {
  missionId: string
  missionTitle: string
  chapterTitle: string
  category: MissionCategory
  objectiveIndex: number
  totalObjectives: number
  objective: MissionObjectiveDef
  progressCurrent: number
  progressRequired: number
  timeRemaining: number | null
  distanceToTarget: number | null
  compassAngleDeg: number | null
  targetPosition: Vec3Tuple | null
  nextObjectiveTitle: string | null
  isDriving: boolean
  allyHp: number | null
  allyMaxHp: number | null
  bossName: string | null
  bossHp: number | null
  bossMaxHp: number | null
  bossPhase: number | null
}

export interface SaveDataV1 {
  version: 1
  updatedAt: number
  completedMainMissions: string[]
  claimedMainRewards: string[]
  completedSideMissions: string[]
  claimedSideRewards: string[]
  completedEventsCount: number
  claimedEventRewards?: string[]
  xp: number
  money: number
  reputation: number
  level: number
  unlockedAchievements: string[]
  unlockedLoreClues: string[]
  unlockables: string[]
  decisions: Record<string, string>
}
