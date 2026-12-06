import type { Engine } from '../core/Engine'

export interface BenchmarkLocationConfig {
  id: string
  name: string
  x: number
  y: number
  z: number
  yaw: number
}

export const BENCHMARK_LOCATIONS: BenchmarkLocationConfig[] = [
  { id: 'spawn', name: 'Town Centre Plaza (Spawn)', x: 0, y: 0.35, z: 8, yaw: Math.PI },
  { id: 'market', name: 'Market District (Bazaar)', x: 30, y: 0, z: 30, yaw: Math.PI * 0.5 },
  { id: 'beach', name: 'Beach District (Promenade)', x: -35, y: 0.25, z: -20, yaw: Math.PI * 1.5 },
  { id: 'harbour', name: 'Fishing Harbour (Wharf)', x: -28, y: 0.4, z: 75, yaw: 0 },
  { id: 'residential', name: 'Residential District (Avenue)', x: 25, y: 0.5, z: -20, yaw: Math.PI },
]

export interface LocationBenchmarkResult {
  id: string
  name: string
  coordinates: { x: number; y: number; z: number }
  sampleCount: number
  avgFrameMs: number
  low1PercentFrameMs: number
  avgFps: number
  low1PercentFps: number
  drawCalls: number
  triangles: number
  geometries: number
  textures: number
  shadowCastingLights: number
  jsHeapMB: number | null
}

export interface BenchmarkReport {
  benchmarkVersion: string
  timestamp: string
  system: {
    gpuRenderer: string
    gpuVendor: string
    userAgent: string
    devicePixelRatio: number
    viewport: { width: number; height: number }
    qualityPreset: string
    qualitySettings: any
  }
  metricDistinction: {
    frameTimeType: string
    gpuFrameTimeAvailable: boolean
    gpuFrameTimeNote: string
  }
  locations: LocationBenchmarkResult[]
  summary: {
    overallAvgFrameMs: number
    overallLow1PercentFrameMs: number
    overallAvgFps: number
    worstLocation: string
    highestDrawCalls: number
    highestTriangles: number
  }
}

export interface BenchmarkOptions {
  settleMs?: number // Warmup before sampling (default: 800ms)
  durationMs?: number // Measurement duration per location (default: 3000ms)
  locations?: string[] // Subset of location IDs (optional)
  onProgress?: (locationIndex: number, totalLocations: number, locationName: string) => void
}

export async function runBenchmark(engine: Engine, options: BenchmarkOptions = {}): Promise<BenchmarkReport> {
  const settleMs = options.settleMs ?? 800
  const durationMs = options.durationMs ?? 3000
  const selectedLocationIds = options.locations

  const targetLocations = selectedLocationIds
    ? BENCHMARK_LOCATIONS.filter(l => selectedLocationIds.includes(l.id))
    : BENCHMARK_LOCATIONS

  const locationResults: LocationBenchmarkResult[] = []

  for (let idx = 0; idx < targetLocations.length; idx++) {
    const loc = targetLocations[idx]
    options.onProgress?.(idx + 1, targetLocations.length, loc.name)

    // 1. Teleport player and orient camera
    engine.playerController.teleport(loc.x, loc.y, loc.z)
    engine.player.setPosition(loc.x, loc.y, loc.z)
    engine.thirdPersonCamera.snapBehindPlayer(engine.player.getPosition(), loc.yaw)

    // 2. Settle period (let engine ticks stabilize)
    await new Promise(r => setTimeout(r, settleMs))

    // 3. Collect frame timings for durationMs directly from engine frame ticks
    const frameSamples: number[] = []
    const unsub = engine.events.on('frame', (frameMs: number) => {
      if (frameMs > 0 && frameMs < 1000) {
        frameSamples.push(frameMs)
      }
    })

    await new Promise(r => setTimeout(r, durationMs))
    unsub()

    // Compute statistics
    const count = frameSamples.length
    const sum = frameSamples.reduce((acc, v) => acc + v, 0)
    const avgMs = count > 0 ? sum / count : 16.66

    const sorted = [...frameSamples].sort((a, b) => a - b)
    const p99Index = Math.min(count - 1, Math.floor(count * 0.99))
    const low1PercentMs = count > 0 ? sorted[p99Index] : avgMs

    const snap = engine.profiler.getSnapshot(engine.renderer, engine.scene)

    locationResults.push({
      id: loc.id,
      name: loc.name,
      coordinates: { x: loc.x, y: loc.y, z: loc.z },
      sampleCount: count,
      avgFrameMs: Number(avgMs.toFixed(2)),
      low1PercentFrameMs: Number(low1PercentMs.toFixed(2)),
      avgFps: Number((1000 / Math.max(0.001, avgMs)).toFixed(1)),
      low1PercentFps: Number((1000 / Math.max(0.001, low1PercentMs)).toFixed(1)),
      drawCalls: snap.drawCalls,
      triangles: snap.triangles,
      geometries: snap.geometries,
      textures: snap.textures,
      shadowCastingLights: snap.shadowCastingLights,
      jsHeapMB: snap.jsHeapUsedMB,
    })
  }

  // Summary computations
  const totalAvgMs = locationResults.reduce((acc, l) => acc + l.avgFrameMs, 0) / Math.max(1, locationResults.length)
  const worstLoc = [...locationResults].sort((a, b) => b.avgFrameMs - a.avgFrameMs)[0]
  const worstLow1Percent = [...locationResults].sort((a, b) => b.low1PercentFrameMs - a.low1PercentFrameMs)[0]
  const maxCalls = Math.max(...locationResults.map(l => l.drawCalls))
  const maxTris = Math.max(...locationResults.map(l => l.triangles))

  const finalSnapshot = engine.profiler.getSnapshot(engine.renderer, engine.scene)
  const quality = engine.qualityManager.getSettings()

  const report: BenchmarkReport = {
    benchmarkVersion: '1.0.0',
    timestamp: new Date().toISOString(),
    system: {
      gpuRenderer: finalSnapshot.gpuRenderer,
      gpuVendor: finalSnapshot.gpuVendor,
      userAgent: typeof navigator !== 'undefined' ? navigator.userAgent : 'Node.js',
      devicePixelRatio: typeof window !== 'undefined' ? window.devicePixelRatio : 1.0,
      viewport: {
        width: typeof window !== 'undefined' ? window.innerWidth : 1280,
        height: typeof window !== 'undefined' ? window.innerHeight : 720,
      },
      qualityPreset: quality.preset,
      qualitySettings: quality,
    },
    metricDistinction: {
      frameTimeType: 'Browser RAF Frame Duration (CPU + Event Loop + Render Dispatch)',
      gpuFrameTimeAvailable: false,
      gpuFrameTimeNote: 'Direct GPU execution time is unavailable in WebGL standard environments without EXT_disjoint_timer_query.',
    },
    locations: locationResults,
    summary: {
      overallAvgFrameMs: Number(totalAvgMs.toFixed(2)),
      overallLow1PercentFrameMs: Number(worstLow1Percent?.low1PercentFrameMs.toFixed(2) ?? totalAvgMs),
      overallAvgFps: Number((1000 / Math.max(0.001, totalAvgMs)).toFixed(1)),
      worstLocation: worstLoc ? `${worstLoc.name} (${worstLoc.avgFps} FPS, ${worstLoc.drawCalls} calls)` : 'N/A',
      highestDrawCalls: maxCalls,
      highestTriangles: maxTris,
    },
  }

  return report
}
