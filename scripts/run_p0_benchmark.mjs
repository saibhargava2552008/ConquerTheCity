import { chromium } from 'playwright'
import fs from 'node:fs'
import path from 'node:path'

const ARTIFACT_DIR = 'C:/Users/ssaib/.gemini/antigravity/brain/b9ea6186-3db1-4278-b58c-983263793b20'
const BENCHMARK_OUT = path.join(ARTIFACT_DIR, 'p0_benchmark_results.json')
const SCREENSHOT_PATH = path.join(ARTIFACT_DIR, 'p0_dev_overlay.png')

async function runP0Verification() {
  console.log('======================================================================')
  console.log('=== CONQUER THE CITY — PHASE P0: PROFILER & BENCHMARK VERIFICATION ===')
  console.log('======================================================================\n')

  const url = process.env.CTC_URL || 'http://127.0.0.1:5173/'
  console.log(`[1/5] Launching Chromium and connecting to ${url}...`)

  const browser = await chromium.launch({
    channel: 'chrome',
    headless: true,
    args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox'],
  })

  const context = await browser.newContext({
    viewport: { width: 1280, height: 720 },
  })
  const page = await context.newPage()

  page.on('console', msg => {
    if (msg.type() === 'error') {
      console.error(`[BROWSER ERROR] ${msg.text()}`)
    }
  })

  try {
    await page.goto(url, { waitUntil: 'networkidle', timeout: 20000 })
    await page.waitForFunction(() => !!window.__CTC_ENGINE__, null, { timeout: 30000 })
    console.log('✔ Game engine initialized!')

    // Wait 4s for initial GLB scene loading to settle
    await page.waitForTimeout(4000)

    // -------------------------------------------------------------------------
    // 2. Verify F3 Developer Overlay Toggle
    // -------------------------------------------------------------------------
    console.log('\n[2/5] Testing F3 Developer Overlay toggle...')
    // By default, overlay must not exist or be hidden
    let overlayCount = await page.locator('.dev-overlay-root').count()
    if (overlayCount !== 0) {
      throw new Error('Developer overlay must be disabled by default!')
    }
    console.log('✔ Developer overlay is disabled by default.')

    // Press F3 to open overlay
    await page.keyboard.press('F3')
    await page.waitForTimeout(500)

    overlayCount = await page.locator('.dev-overlay-root').count()
    if (overlayCount !== 1) {
      throw new Error('Pressing F3 failed to open developer overlay!')
    }
    console.log('✔ Pressing F3 opens developer overlay!')

    // Verify key metrics displayed
    const overlayText = await page.locator('.dev-overlay-root').innerText()
    const requiredLabels = [
      'FRAME TIMING',
      'CURRENT FPS',
      'AVERAGE FPS',
      '1% LOW FPS',
      'RENDERER WORKLOAD',
      'Draw Calls',
      'Triangles',
      'Geometries',
      'Textures',
      'Active Shadow Lights',
      'GRAPHICS QUALITY PRESETS',
      'LOW',
      'MEDIUM',
      'HIGH',
      'STANDARDIZED BENCHMARK',
    ]

    for (const label of requiredLabels) {
      if (!overlayText.includes(label)) {
        throw new Error(`Missing required metric or control in F3 overlay: "${label}"`)
      }
    }
    console.log('✔ All required profiler metrics and quality controls verified on F3 overlay!')

    // Capture screenshot of developer overlay
    try {
      await page.screenshot({ path: SCREENSHOT_PATH })
      console.log(`✔ Developer overlay screenshot saved to: ${SCREENSHOT_PATH}`)
    } catch (e) {
      console.warn('Screenshot capture skipped:', e.message)
    }

    // -------------------------------------------------------------------------
    // 3. Test Quality Presets Switching
    // -------------------------------------------------------------------------
    console.log('\n[3/5] Testing Quality Presets switching in live browser...')
    // Click Low preset
    await page.locator('.dev-btn:has-text("LOW")').click()
    await page.waitForTimeout(600)

    const lowPresetState = await page.evaluate(() => {
      const e = window.__CTC_ENGINE__
      return {
        preset: e.qualityManager.getSettings().preset,
        shadowsEnabled: e.renderer.shadowMap.enabled,
        scale: e.qualityManager.getSettings().resolutionScale,
        npcDensity: e.cityNPCManager.getDensity(),
      }
    })
    console.log('   Low preset state:', JSON.stringify(lowPresetState))
    if (lowPresetState.preset !== 'low' || lowPresetState.shadowsEnabled !== false || lowPresetState.npcDensity !== 0.5) {
      throw new Error(`Low preset failed to apply correctly: ${JSON.stringify(lowPresetState)}`)
    }
    console.log('✔ Low preset successfully disabled shadows and adjusted density!')

    // Click High preset
    await page.locator('.dev-btn:has-text("HIGH")').click()
    await page.waitForTimeout(600)
    const highPresetState = await page.evaluate(() => {
      const e = window.__CTC_ENGINE__
      return {
        preset: e.qualityManager.getSettings().preset,
        shadowsEnabled: e.renderer.shadowMap.enabled,
        shadowMapSize: e.skyAndLighting.dirLight.shadow.mapSize.width,
        npcDensity: e.cityNPCManager.getDensity(),
      }
    })
    console.log('   High preset state:', JSON.stringify(highPresetState))
    if (highPresetState.preset !== 'high' || highPresetState.shadowsEnabled !== true || highPresetState.shadowMapSize !== 2048) {
      throw new Error(`High preset failed to apply correctly: ${JSON.stringify(highPresetState)}`)
    }
    console.log('✔ High preset successfully enabled 2048 shadow map and full density!')

    // Reset back to Medium preset
    await page.locator('.dev-btn:has-text("MEDIUM")').click()
    await page.waitForTimeout(600)

    // Press F3 to close overlay
    await page.keyboard.press('F3')
    await page.waitForTimeout(300)
    overlayCount = await page.locator('.dev-overlay-root').count()
    if (overlayCount !== 0) {
      throw new Error('Pressing F3 failed to close developer overlay!')
    }
    console.log('✔ Pressing F3 closes developer overlay cleanly.')

    // -------------------------------------------------------------------------
    // 4. Run Scripted 5-Location Benchmark
    // -------------------------------------------------------------------------
    console.log('\n[4/5] Executing scripted 5-location benchmark (window.__CTC_BENCH__)...')
    const benchReport = await page.evaluate(async () => {
      return await window.__CTC_BENCH__({
        settleMs: 600,
        durationMs: 2000,
      })
    })

    console.log('\n--- BENCHMARK RESULTS SUMMARY ---')
    console.log(`Detected GPU:          ${benchReport.system.gpuRenderer}`)
    console.log(`Quality Preset:        ${benchReport.system.qualityPreset}`)
    console.log(`Overall Average FPS:   ${benchReport.summary.overallAvgFps}`)
    console.log(`Worst Location:        ${benchReport.summary.worstLocation}`)
    console.log(`Max Draw Calls:        ${benchReport.summary.highestDrawCalls}`)
    console.log(`Max Triangles:         ${(benchReport.summary.highestTriangles / 1000).toFixed(0)}k\n`)

    console.log('Location Breakdown:')
    for (const loc of benchReport.locations) {
      console.log(
        `  - ${loc.name.padEnd(32)}: ${String(loc.avgFps).padStart(5)} FPS | 1% Low: ${String(loc.low1PercentFps).padStart(5)} FPS | ${String(loc.drawCalls).padStart(5)} calls | ${(loc.triangles / 1000).toFixed(0)}k tris`
      )
    }

    if (!benchReport.locations || benchReport.locations.length !== 5) {
      throw new Error(`Expected 5 benchmark locations, received ${benchReport.locations?.length}`)
    }

    // Save JSON report to artifact directory
    fs.writeFileSync(BENCHMARK_OUT, JSON.stringify(benchReport, null, 2))
    console.log(`\n✔ Full benchmark JSON saved to: ${BENCHMARK_OUT}`)

    // -------------------------------------------------------------------------
    // 5. Verify Metric Distinctions
    // -------------------------------------------------------------------------
    console.log('\n[5/5] Verifying metric distinction integrity...')
    if (benchReport.metricDistinction.gpuFrameTimeAvailable !== false) {
      throw new Error('GPU frame time must NOT be claimed when unavailable!')
    }
    console.log(`✔ Frame Time Type: ${benchReport.metricDistinction.frameTimeType}`)
    console.log(`✔ GPU Frame Time: ${benchReport.metricDistinction.gpuFrameTimeNote}`)

    console.log('\n======================================================================')
    console.log('=== ✔ PHASE P0 PROFILER & BENCHMARK AUDIT COMPLETED SUCCESSFULLY! ===')
    console.log('======================================================================\n')
  } finally {
    await browser.close()
  }
}

runP0Verification().catch(err => {
  console.error('\n❌ QA FAILED:', err)
  process.exit(1)
})
