import type { SaveDataV1 } from './MissionTypes'

const SAVE_STORAGE_KEY = 'ctc_seaview_save_v1'

export function createDefaultSaveData(): SaveDataV1 {
  return {
    version: 1,
    updatedAt: Date.now(),
    completedMainMissions: [],
    claimedMainRewards: [],
    completedSideMissions: [],
    claimedSideRewards: [],
    completedEventsCount: 0,
    claimedEventRewards: [],
    xp: 0,
    money: 250,
    reputation: 0,
    level: 1,
    unlockedAchievements: [],
    unlockedLoreClues: [],
    unlockables: [],
    decisions: {},
  }
}

export function computeLevelFromXp(xp: number): number {
  return Math.max(1, Math.floor(xp / 250) + 1)
}

export class SaveManager {
  private data: SaveDataV1

  constructor() {
    this.data = this.load()
  }

  public load(): SaveDataV1 {
    if (typeof window === 'undefined' || !window.localStorage) {
      return createDefaultSaveData()
    }
    try {
      const raw = window.localStorage.getItem(SAVE_STORAGE_KEY)
      if (!raw) return createDefaultSaveData()
      const parsed = JSON.parse(raw) as Partial<SaveDataV1>
      if (!parsed || parsed.version !== 1) {
        return createDefaultSaveData()
      }
      const def = createDefaultSaveData()
      return {
        ...def,
        ...parsed,
        completedMainMissions: Array.isArray(parsed.completedMainMissions) ? parsed.completedMainMissions : [],
        claimedMainRewards: Array.isArray(parsed.claimedMainRewards) ? parsed.claimedMainRewards : [],
        completedSideMissions: Array.isArray(parsed.completedSideMissions) ? parsed.completedSideMissions : [],
        claimedSideRewards: Array.isArray(parsed.claimedSideRewards) ? parsed.claimedSideRewards : [],
        claimedEventRewards: Array.isArray(parsed.claimedEventRewards) ? parsed.claimedEventRewards : [],
        unlockedAchievements: Array.isArray(parsed.unlockedAchievements) ? parsed.unlockedAchievements : [],
        unlockedLoreClues: Array.isArray(parsed.unlockedLoreClues) ? parsed.unlockedLoreClues : [],
        unlockables: Array.isArray(parsed.unlockables) ? parsed.unlockables : [],
        decisions: parsed.decisions && typeof parsed.decisions === 'object' ? parsed.decisions : {},
        level: computeLevelFromXp(typeof parsed.xp === 'number' ? parsed.xp : 0),
      }
    } catch {
      return createDefaultSaveData()
    }
  }

  public save(): void {
    this.data.updatedAt = Date.now()
    this.data.level = computeLevelFromXp(this.data.xp)
    if (typeof window !== 'undefined' && window.localStorage) {
      try {
        window.localStorage.setItem(SAVE_STORAGE_KEY, JSON.stringify(this.data))
      } catch {
        // Ignore storage quota errors
      }
    }
  }

  public getData(): Readonly<SaveDataV1> {
    return this.data
  }

  public reset(): SaveDataV1 {
    this.data = createDefaultSaveData()
    this.save()
    return this.data
  }

  public isMainMissionCompleted(id: string): boolean {
    return this.data.completedMainMissions.includes(id)
  }

  public isMainRewardClaimed(id: string): boolean {
    return this.data.claimedMainRewards.includes(id)
  }

  public markMainMissionCompleted(
    id: string,
    reward: { xp: number; money: number; reputation: number; unlockableId?: string; loreClueId?: string }
  ): boolean {
    let rewardGranted = false
    if (!this.data.completedMainMissions.includes(id)) {
      this.data.completedMainMissions.push(id)
    }
    if (!this.data.claimedMainRewards.includes(id)) {
      this.data.claimedMainRewards.push(id)
      this.data.xp += reward.xp
      this.data.money += reward.money
      this.data.reputation += reward.reputation
      rewardGranted = true
    }
    if (reward.unlockableId && !this.data.unlockables.includes(reward.unlockableId)) {
      this.data.unlockables.push(reward.unlockableId)
    }
    if (reward.loreClueId && !this.data.unlockedLoreClues.includes(reward.loreClueId)) {
      this.data.unlockedLoreClues.push(reward.loreClueId)
    }
    this.save()
    return rewardGranted
  }

  public markSideMissionCompleted(
    id: string,
    reward: { xp: number; money: number; reputation: number; unlockableId?: string; loreClueId?: string }
  ): boolean {
    let rewardGranted = false
    if (!this.data.completedSideMissions.includes(id)) {
      this.data.completedSideMissions.push(id)
    }
    if (!this.data.claimedSideRewards.includes(id)) {
      this.data.claimedSideRewards.push(id)
      this.data.xp += reward.xp
      this.data.money += reward.money
      this.data.reputation += reward.reputation
      rewardGranted = true
    }
    if (reward.unlockableId && !this.data.unlockables.includes(reward.unlockableId)) {
      this.data.unlockables.push(reward.unlockableId)
    }
    if (reward.loreClueId && !this.data.unlockedLoreClues.includes(reward.loreClueId)) {
      this.data.unlockedLoreClues.push(reward.loreClueId)
    }
    this.save()
    return rewardGranted
  }

  public grantDynamicEventReward(
    eventId: string,
    reward: { xp: number; money: number; reputation: number }
  ): boolean {
    this.data.completedEventsCount += 1
    if (!this.data.claimedEventRewards) {
      this.data.claimedEventRewards = []
    }
    let rewardGranted = false
    if (!this.data.claimedEventRewards.includes(eventId)) {
      this.data.claimedEventRewards.push(eventId)
      this.data.xp += reward.xp
      this.data.money += reward.money
      this.data.reputation += reward.reputation
      rewardGranted = true
    }
    this.save()
    return rewardGranted
  }

  public unlockAchievement(achievementId: string): boolean {
    if (this.data.unlockedAchievements.includes(achievementId)) {
      return false
    }
    this.data.unlockedAchievements.push(achievementId)
    this.save()
    return true
  }

  public setDecision(key: string, choiceId: string, reputationDelta = 0, moneyBonus = 0): void {
    if (!this.data.decisions[key]) {
      this.data.reputation += reputationDelta
      this.data.money += moneyBonus
    }
    this.data.decisions[key] = choiceId
    this.save()
  }

  public unlockLoreClue(clueId: string): void {
    if (!this.data.unlockedLoreClues.includes(clueId)) {
      this.data.unlockedLoreClues.push(clueId)
      this.save()
    }
  }
}
