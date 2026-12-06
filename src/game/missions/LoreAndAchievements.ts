import type { AchievementDef, LoreClue } from './MissionTypes'

export const LORE_CLUES: Record<string, LoreClue> = {
  clue_black_tide: {
    id: 'clue_black_tide',
    title: 'Black Tide Logistics Manifest',
    cityRef: 'vardhan_city',
    summary:
      'Waterproof crate tags stamped "BLACK TIDE LOGISTICS — VARDHAN CITY PORT TRUST, PIER 9". Seaview Harbour is being used as an unmonitored coastal drop.',
  },
  clue_ironvale_seals: {
    id: 'clue_ironvale_seals',
    title: 'Forged Ironvale Customs Seals',
    cityRef: 'ironvale_city',
    summary:
      'Witness Meera photographed heavy industrial alloy containers bearing Ironvale City Foundry serials rerouted through Seaview Town.',
  },
  clue_syndicate_ledger: {
    id: 'clue_syndicate_ledger',
    title: 'Encrypted Syndicate Ledger',
    cityRef: 'vardhan_city',
    summary:
      'Payment routes tie Seaview bribes directly to a central syndicate hub in Vardhan City, with steel shipments sourced from Ironvale City.',
  },
  clue_bhargava_directive: {
    id: 'clue_bhargava_directive',
    title: 'The Bhargava Directive',
    cityRef: 'bhargava_city',
    summary:
      'High-level orders signed in Bhargava City outline a four-city coastal-to-metro supply corridor: Seaview → Vardhan → Ironvale → Bhargava.',
  },
}

export const ACHIEVEMENTS: AchievementDef[] = [
  {
    id: 'ach_first_clue',
    title: 'Harbour Detective',
    description: 'Complete Mission 1: Missing Cargo in Seaview Harbour.',
  },
  {
    id: 'ach_chapter_1',
    title: 'Lost Coast Survivor',
    description: 'Complete Chapter 1 (Missions 1–3) and escape the harbour ambush.',
    perkDescription: '+15 Max Health',
  },
  {
    id: 'ach_chapter_2',
    title: 'Network Breaker',
    description: 'Complete Chapter 2 (Missions 4–6) and intercept the syndicate convoy.',
    perkDescription: '+5 Melee Damage',
  },
  {
    id: 'ach_chapter_3',
    title: 'Beacon of Truth',
    description: 'Complete Chapter 3 (Missions 7–9) and uncover the lighthouse betrayal.',
  },
  {
    id: 'ach_conquer_seaview',
    title: 'Protector of Seaview',
    description: 'Complete all 12 main missions of The Lost Coast.',
    perkDescription: '+25 Max Health & Vardhan City Route Unlocked',
  },
  {
    id: 'ach_brawler',
    title: 'Street Brawler',
    description: 'Defeat 10 syndicate enemies in combat.',
  },
  {
    id: 'ach_side_helper',
    title: 'Town Hero',
    description: 'Complete 3 optional side missions across Seaview Town.',
  },
  {
    id: 'ach_event_responder',
    title: 'First Responder',
    description: 'Resolve 2 dynamic world events.',
  },
]
