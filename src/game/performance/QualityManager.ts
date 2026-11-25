import { EventEmitter } from '../core/EventEmitter'

export type QualityPresetName = 'low' | 'medium' | 'high' | 'custom'

export interface QualitySettings {
  preset: QualityPresetName
  resolutionScale: number // 0.75 (low), 1.0 (medium), 1.25 (high)
  shadowsEnabled: boolean // false (low), true (medium, high)
  shadowMapSize: 512 | 1024 | 2048 // 512 (low), 1024 (medium), 2048 (high)
  msaaEnabled: boolean // false (low), false (medium), true (high)
  npcDensity: number // 0.5 (low), 0.8 (medium), 1.0 (high)
}

export type QualityEvents = {
  qualityChanged: QualitySettings
}

export const QUALITY_PRESETS: Record<'low' | 'medium' | 'high', Omit<QualitySettings, 'preset'>> = {
  low: {
    resolutionScale: 0.75,
    shadowsEnabled: false,
    shadowMapSize: 512,
    msaaEnabled: false,
    npcDensity: 0.5,
  },
  medium: {
    resolutionScale: 1.0,
    shadowsEnabled: true,
    shadowMapSize: 1024,
    msaaEnabled: false,
    npcDensity: 0.8,
  },
  high: {
    resolutionScale: 1.25,
    shadowsEnabled: true,
    shadowMapSize: 2048,
    msaaEnabled: true,
    npcDensity: 1.0,
  },
}

const STORAGE_KEY_PRESET = 'ctc_quality_preset'
const STORAGE_KEY_SETTINGS = 'ctc_quality_settings'

/**
 * QualityManager — Central coordinator for graphics quality tiers,
 * rendering resolution, shadows, and asset density controls.
 */
export class QualityManager {
  private static instance: QualityManager | null = null
  public readonly events = new EventEmitter<QualityEvents>()
  private settings: QualitySettings
  private msaaRequiresReload = false

  public static getInstance(): QualityManager {
    if (!QualityManager.instance) {
      QualityManager.instance = new QualityManager()
    }
    return QualityManager.instance
  }

  constructor() {
    this.settings = this.loadInitialSettings()
  }

  private loadInitialSettings(): QualitySettings {
    let savedPreset: QualityPresetName = 'medium'
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        const stored = window.localStorage.getItem(STORAGE_KEY_PRESET) as QualityPresetName | null
        if (stored && (stored === 'low' || stored === 'medium' || stored === 'high' || stored === 'custom')) {
          savedPreset = stored
        }
      }
    } catch {
      // LocalStorage blocked or unavailable (e.g. private browsing)
    }

    if (savedPreset === 'custom') {
      try {
        if (typeof window !== 'undefined' && window.localStorage) {
          const raw = window.localStorage.getItem(STORAGE_KEY_SETTINGS)
          if (raw) {
            const parsed = JSON.parse(raw)
            return {
              preset: 'custom',
              resolutionScale: Number(parsed.resolutionScale) || 1.0,
              shadowsEnabled: Boolean(parsed.shadowsEnabled),
              shadowMapSize: [512, 1024, 2048].includes(Number(parsed.shadowMapSize))
                ? (Number(parsed.shadowMapSize) as 512 | 1024 | 2048)
                : 1024,
              msaaEnabled: Boolean(parsed.msaaEnabled),
              npcDensity: Math.min(1.0, Math.max(0.2, Number(parsed.npcDensity) || 0.8)),
            }
          }
        }
      } catch {
        // Fall back to medium
      }
    }

    const presetValues = QUALITY_PRESETS[savedPreset === 'custom' ? 'medium' : savedPreset]
    return {
      preset: savedPreset === 'custom' ? 'medium' : savedPreset,
      ...presetValues,
    }
  }

  private persistSettings(): void {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.setItem(STORAGE_KEY_PRESET, this.settings.preset)
        window.localStorage.setItem(STORAGE_KEY_SETTINGS, JSON.stringify(this.settings))
      }
    } catch {
      // Ignore storage errors in restricted contexts
    }
  }

  public getSettings(): Readonly<QualitySettings> {
    return this.settings
  }

  public getMsaaRequiresReload(): boolean {
    return this.msaaRequiresReload
  }

  public setPreset(preset: 'low' | 'medium' | 'high'): void {
    const base = QUALITY_PRESETS[preset]
    const oldMsaa = this.settings.msaaEnabled

    this.settings = {
      preset,
      ...base,
    }

    if (oldMsaa !== this.settings.msaaEnabled) {
      this.msaaRequiresReload = true
    }

    this.persistSettings()
    this.events.emit('qualityChanged', { ...this.settings })
  }

  public setResolutionScale(scale: number): void {
    const clamped = Math.min(1.5, Math.max(0.5, Number(scale.toFixed(2))))
    if (this.settings.resolutionScale === clamped) return

    this.settings.resolutionScale = clamped
    this.settings.preset = 'custom'
    this.persistSettings()
    this.events.emit('qualityChanged', { ...this.settings })
  }

  public setShadowsEnabled(enabled: boolean): void {
    if (this.settings.shadowsEnabled === enabled) return

    this.settings.shadowsEnabled = enabled
    this.settings.preset = 'custom'
    this.persistSettings()
    this.events.emit('qualityChanged', { ...this.settings })
  }

  public setShadowMapSize(size: 512 | 1024 | 2048): void {
    if (this.settings.shadowMapSize === size) return

    this.settings.shadowMapSize = size
    this.settings.preset = 'custom'
    this.persistSettings()
    this.events.emit('qualityChanged', { ...this.settings })
  }

  public setMsaaEnabled(enabled: boolean): void {
    if (this.settings.msaaEnabled === enabled) return

    this.settings.msaaEnabled = enabled
    this.settings.preset = 'custom'
    this.msaaRequiresReload = true
    this.persistSettings()
    this.events.emit('qualityChanged', { ...this.settings })
  }

  public setNpcDensity(density: number): void {
    const clamped = Math.min(1.0, Math.max(0.2, Number(density.toFixed(2))))
    if (this.settings.npcDensity === clamped) return

    this.settings.npcDensity = clamped
    this.settings.preset = 'custom'
    this.persistSettings()
    this.events.emit('qualityChanged', { ...this.settings })
  }
}
