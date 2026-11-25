import type * as THREE from 'three'

export interface ProfilerSnapshot {
  timestamp: number
  // Frame timing (Browser / CPU RAF)
  instantFrameMs: number
  avgFrameMs: number
  low1PercentFrameMs: number
  instantFps: number
  avgFps: number
  low1PercentFps: number
  sampleCount: number

  // Render & scene metrics
  drawCalls: number
  triangles: number
  geometries: number
  textures: number
  shadowCastingLights: number

  // Memory
  jsHeapUsedMB: number | null
  jsHeapLimitMB: number | null

  // Hardware detection
  gpuRenderer: string
  gpuVendor: string

  // GPU frame timing distinction
  gpuFrameTimeMs: number | null
  gpuFrameTimeNote: string
}

const WINDOW_SIZE = 300

export class Profiler {
  private static instance: Profiler | null = null

  // Ring buffer for sliding window of frame durations (ms)
  private readonly buffer = new Float64Array(WINDOW_SIZE)
  private readonly sortBuffer = new Float64Array(WINDOW_SIZE)
  private head = 0
  private count = 0
  private sum = 0

  private lastFrameMs = 16.6
  private lastAvgMs = 16.6
  private lastLow1PercentMs = 16.6

  // Hardware identification cached on first inspection
  private gpuRenderer = 'Detecting...'
  private gpuVendor = 'Detecting...'
  private gpuChecked = false

  public static getInstance(): Profiler {
    if (!Profiler.instance) {
      Profiler.instance = new Profiler()
    }
    return Profiler.instance
  }

  constructor() {
    this.buffer.fill(0)
  }

  /**
   * Records a frame duration in milliseconds into the 300-frame sliding window.
   */
  public recordFrame(frameDurationMs: number): void {
    const validMs = Number.isFinite(frameDurationMs) && frameDurationMs > 0 ? frameDurationMs : 16.66
    this.lastFrameMs = validMs

    if (this.count < WINDOW_SIZE) {
      this.sum += validMs
      this.buffer[this.head] = validMs
      this.head = (this.head + 1) % WINDOW_SIZE
      this.count++
    } else {
      this.sum += validMs - this.buffer[this.head]
      this.buffer[this.head] = validMs
      this.head = (this.head + 1) % WINDOW_SIZE
    }

    this.lastAvgMs = this.sum / this.count
  }

  /**
   * Computes the 1% low frame time (99th percentile slowest frame) over the active window.
   */
  public get1PercentLowMs(): number {
    if (this.count < 10) return this.lastFrameMs

    // Copy active items to sort buffer
    for (let i = 0; i < this.count; i++) {
      this.sortBuffer[i] = this.buffer[i]
    }

    // Sort ascending
    const activeSlice = this.sortBuffer.subarray(0, this.count)
    activeSlice.sort()

    // 99th percentile index represents the 1% slowest frames in duration
    const index99th = Math.min(this.count - 1, Math.floor(this.count * 0.99))
    this.lastLow1PercentMs = activeSlice[index99th]
    return this.lastLow1PercentMs
  }

  /**
   * Inspects WebGL context for unmasked hardware renderer strings.
   */
  private checkGpuInfo(renderer: THREE.WebGLRenderer): void {
    if (this.gpuChecked) return
    this.gpuChecked = true

    try {
      const gl = renderer.getContext()
      if (gl) {
        const ext = gl.getExtension('WEBGL_debug_renderer_info')
        if (ext) {
          this.gpuRenderer = gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) || 'Unknown WebGL Device'
          this.gpuVendor = gl.getParameter(ext.UNMASKED_VENDOR_WEBGL) || 'Unknown Vendor'
        } else {
          this.gpuRenderer = gl.getParameter(gl.RENDERER) || 'Generic WebGL Device'
          this.gpuVendor = gl.getParameter(gl.VENDOR) || 'Generic Vendor'
        }
      }
    } catch {
      this.gpuRenderer = 'WebGL Query Blocked'
      this.gpuVendor = 'Unknown'
    }
  }

  /**
   * Counts active shadow-casting lights currently in the scene hierarchy.
   */
  public countActiveShadowLights(scene: THREE.Scene): number {
    let count = 0
    scene.traverse(obj => {
      const maybeLight = obj as any
      if (maybeLight.isLight && maybeLight.visible && maybeLight.castShadow === true) {
        // Verify parent chain visibility
        let visible = true
        let parent = obj.parent
        while (parent) {
          if (!parent.visible) {
            visible = false
            break
          }
          parent = parent.parent
        }
        if (visible) {
          count++
        }
      }
    })
    return count
  }

  /**
   * Generates a complete snapshot of all profiler metrics.
   */
  public getSnapshot(renderer?: THREE.WebGLRenderer, scene?: THREE.Scene): ProfilerSnapshot {
    if (renderer) {
      this.checkGpuInfo(renderer)
    }

    const low1PercentMs = this.get1PercentLowMs()
    const avgMs = this.lastAvgMs
    const instantMs = this.lastFrameMs

    let jsHeapUsedMB: number | null = null
    let jsHeapLimitMB: number | null = null
    if (typeof performance !== 'undefined' && (performance as any).memory) {
      const mem = (performance as any).memory
      jsHeapUsedMB = Number((mem.usedJSHeapSize / (1024 * 1024)).toFixed(1))
      jsHeapLimitMB = Number((mem.jsHeapSizeLimit / (1024 * 1024)).toFixed(1))
    }

    const shadowLights = scene ? this.countActiveShadowLights(scene) : 0

    return {
      timestamp: Date.now(),
      instantFrameMs: Number(instantMs.toFixed(2)),
      avgFrameMs: Number(avgMs.toFixed(2)),
      low1PercentFrameMs: Number(low1PercentMs.toFixed(2)),
      instantFps: Number((1000 / Math.max(0.001, instantMs)).toFixed(1)),
      avgFps: Number((1000 / Math.max(0.001, avgMs)).toFixed(1)),
      low1PercentFps: Number((1000 / Math.max(0.001, low1PercentMs)).toFixed(1)),
      sampleCount: this.count,

      drawCalls: renderer?.info?.render?.calls ?? 0,
      triangles: renderer?.info?.render?.triangles ?? 0,
      geometries: renderer?.info?.memory?.geometries ?? 0,
      textures: renderer?.info?.memory?.textures ?? 0,
      shadowCastingLights: shadowLights,

      jsHeapUsedMB,
      jsHeapLimitMB,

      gpuRenderer: this.gpuRenderer,
      gpuVendor: this.gpuVendor,

      gpuFrameTimeMs: null,
      gpuFrameTimeNote: 'Unavailable: EXT_disjoint_timer_query is unsupported or disabled by browser sandbox.',
    }
  }

  public reset(): void {
    this.buffer.fill(0)
    this.head = 0
    this.count = 0
    this.sum = 0
    this.lastFrameMs = 16.6
    this.lastAvgMs = 16.6
    this.lastLow1PercentMs = 16.6
  }
}
