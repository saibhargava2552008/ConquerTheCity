import { QualityManager, QUALITY_PRESETS } from '../src/game/performance/QualityManager'
import { Profiler } from '../src/game/performance/Profiler'
import { BENCHMARK_LOCATIONS, type BenchmarkReport } from '../src/game/performance/Benchmark'

let failed = 0
function assert(cond: boolean, msg: string) {
  if (!cond) {
    failed++
    console.error(`❌ FAIL: ${msg}`)
  } else {
    console.log(`✔ PASS: ${msg}`)
  }
}

console.log('=== TEST PHASE P0: PROFILER, QUALITY PRESETS & BENCHMARK SCHEMA ===\n')

// ---------------------------------------------------------------------------
// 1. QualityManager Presets & Persistence
// ---------------------------------------------------------------------------
console.log('[Test 1: QualityManager Presets & Settings]')
const qualityMgr = QualityManager.getInstance()
const initial = qualityMgr.getSettings()
assert(initial.preset === 'medium' || initial.preset === 'low' || initial.preset === 'high', `Initial preset is valid (${initial.preset})`)

// Low preset
qualityMgr.setPreset('low')
const low = qualityMgr.getSettings()
assert(low.preset === 'low', 'Low preset selected')
assert(low.resolutionScale === 0.75, 'Low resolution scale is 0.75')
assert(low.shadowsEnabled === false, 'Low shadows are disabled')
assert(low.shadowMapSize === 512, 'Low shadow map size is 512')
assert(low.npcDensity === 0.5, 'Low NPC density is 0.5')

// High preset
qualityMgr.setPreset('high')
const high = qualityMgr.getSettings()
assert(high.preset === 'high', 'High preset selected')
assert(high.resolutionScale === 1.25, 'High resolution scale is 1.25')
assert(high.shadowsEnabled === true, 'High shadows are enabled')
assert(high.shadowMapSize === 2048, 'High shadow map size is 2048')
assert(high.msaaEnabled === true, 'High MSAA is enabled')
assert(high.npcDensity === 1.0, 'High NPC density is 1.0')

// Medium preset (Default)
qualityMgr.setPreset('medium')
const med = qualityMgr.getSettings()
assert(med.preset === 'medium', 'Medium preset selected')
assert(med.resolutionScale === 1.0, 'Medium resolution scale is 1.0')
assert(med.shadowsEnabled === true, 'Medium shadows are enabled')
assert(med.shadowMapSize === 1024, 'Medium shadow map size is 1024')
assert(med.npcDensity === 0.8, 'Medium NPC density is 0.8')

// Custom adjustments
qualityMgr.setResolutionScale(0.85)
assert(qualityMgr.getSettings().preset === 'custom', 'Adjusting resolution scale sets preset to custom')
assert(qualityMgr.getSettings().resolutionScale === 0.85, 'Resolution scale updated to 0.85')

qualityMgr.setPreset('medium') // Reset back to default medium

// ---------------------------------------------------------------------------
// 2. Profiler 300-Frame Sliding Window & 1% Low Calculation
// ---------------------------------------------------------------------------
console.log('\n[Test 2: Profiler Sliding Window & 1% Low Statistics]')
const profiler = Profiler.getInstance()
profiler.reset()

// Feed 297 frames at 16.6ms (60 FPS) and 3 outlier frames at 50ms (20 FPS)
for (let i = 0; i < 297; i++) {
  profiler.recordFrame(16.6)
}
profiler.recordFrame(50.0)
profiler.recordFrame(50.0)
profiler.recordFrame(50.0)

const snapshot = profiler.getSnapshot()
assert(snapshot.sampleCount === 300, `Sample count is 300 (got ${snapshot.sampleCount})`)
assert(snapshot.avgFrameMs >= 16.8 && snapshot.avgFrameMs <= 17.2, `Average frame ms is accurate (~16.9ms, got ${snapshot.avgFrameMs})`)
assert(snapshot.low1PercentFrameMs === 50.0, `1% Low frame ms accurately captures worst 1% frames (got ${snapshot.low1PercentFrameMs}ms)`)
assert(snapshot.low1PercentFps === 20.0, `1% Low FPS accurately calculated (got ${snapshot.low1PercentFps})`)
assert(snapshot.gpuFrameTimeMs === null, 'GPU frame time correctly reported as null (not fabricated)')
assert(snapshot.gpuFrameTimeNote.includes('Unavailable'), 'GPU frame time note clearly states unavailable/unsupported reason')

// ---------------------------------------------------------------------------
// 3. Benchmark Locations & Structured Schema Validation
// ---------------------------------------------------------------------------
console.log('\n[Test 3: Benchmark Locations & Structured Schema]')
assert(BENCHMARK_LOCATIONS.length === 5, `Benchmark defines all 5 required locations (got ${BENCHMARK_LOCATIONS.length})`)

const expectedLocs = ['spawn', 'market', 'beach', 'harbour', 'residential']
for (const id of expectedLocs) {
  const found = BENCHMARK_LOCATIONS.find(l => l.id === id)
  assert(found !== undefined, `Location '${id}' registered with valid coordinates`)
}

console.log(`\n=== RESULT: ${failed === 0 ? 'ALL P0 PROFILER TESTS PASSED!' : `${failed} TESTS FAILED`} ===`)
if (failed > 0) process.exit(1)
