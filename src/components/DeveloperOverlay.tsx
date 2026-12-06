import React, { useState, useEffect, useCallback } from 'react'
import type { Engine } from '../game/core/Engine'
import type { ProfilerSnapshot } from '../game/performance/Profiler'
import type { QualitySettings } from '../game/performance/QualityManager'
import type { BenchmarkReport } from '../game/performance/Benchmark'

interface DeveloperOverlayProps {
  engine: Engine | null
  onClose: () => void
}

export const DeveloperOverlay: React.FC<DeveloperOverlayProps> = ({ engine, onClose }) => {
  const [snapshot, setSnapshot] = useState<ProfilerSnapshot | null>(null)
  const [quality, setQuality] = useState<QualitySettings | null>(() => engine?.qualityManager.getSettings() ?? null)
  const [benchmarkProgress, setBenchmarkProgress] = useState<string | null>(null)
  const [benchmarkReport, setBenchmarkReport] = useState<BenchmarkReport | null>(null)
  const [isCopied, setIsCopied] = useState(false)

  // 1. Throttled stats polling (5 Hz = 200ms) to ensure negligible overhead
  useEffect(() => {
    if (!engine) return

    setQuality(engine.qualityManager.getSettings())

    const unsubQuality = engine.qualityManager.events.on('qualityChanged', (newSettings: QualitySettings) => {
      setQuality({ ...newSettings })
    })

    const interval = window.setInterval(() => {
      const snap = engine.profiler.getSnapshot(engine.renderer, engine.scene)
      setSnapshot(snap)
    }, 200)

    return () => {
      window.clearInterval(interval)
      unsubQuality()
    }
  }, [engine])

  // Preset switch
  const handleSelectPreset = useCallback(
    (preset: 'low' | 'medium' | 'high') => {
      engine?.qualityManager.setPreset(preset)
    },
    [engine]
  )

  // Fine-grained controls
  const handleToggleShadows = useCallback(() => {
    if (!quality || !engine) return
    engine.qualityManager.setShadowsEnabled(!quality.shadowsEnabled)
  }, [quality, engine])

  const handleSelectShadowMap = useCallback(
    (size: 512 | 1024 | 2048) => {
      engine?.qualityManager.setShadowMapSize(size)
    },
    [engine]
  )

  const handleSelectResolutionScale = useCallback(
    (scale: number) => {
      engine?.qualityManager.setResolutionScale(scale)
    },
    [engine]
  )

  const handleSelectNpcDensity = useCallback(
    (density: number) => {
      engine?.qualityManager.setNpcDensity(density)
    },
    [engine]
  )

  const handleToggleMsaa = useCallback(() => {
    if (!quality || !engine) return
    engine.qualityManager.setMsaaEnabled(!quality.msaaEnabled)
  }, [quality, engine])

  // Run Benchmark
  const handleRunBenchmark = useCallback(async () => {
    if (!engine || benchmarkProgress) return
    setBenchmarkProgress('Starting benchmark...')
    setBenchmarkReport(null)

    try {
      const { runBenchmark } = await import('../game/performance/Benchmark')
      const report = await runBenchmark(engine, {
        settleMs: 600,
        durationMs: 2000,
        onProgress: (current, total, name) => {
          setBenchmarkProgress(`Evaluating ${current}/${total}: ${name}...`)
        },
      })
      setBenchmarkReport(report)
      setBenchmarkProgress(null)
    } catch (err) {
      console.error('[Benchmark Error]:', err)
      setBenchmarkProgress('Benchmark failed (check console)')
    }
  }, [engine, benchmarkProgress])

  const handleCopyJson = useCallback(() => {
    if (!benchmarkReport) return
    navigator.clipboard?.writeText(JSON.stringify(benchmarkReport, null, 2))
    setIsCopied(true)
    setTimeout(() => setIsCopied(false), 2000)
  }, [benchmarkReport])

  const msaaReload = engine?.qualityManager.getMsaaRequiresReload()

  return (
    <div className="dev-overlay-root">
      <div className="dev-overlay-panel">
        {/* Header */}
        <div className="dev-header">
          <div className="dev-title">
            <span className="dev-badge">DEV</span>
            <span>PERFORMANCE PROFILER & QUALITY (F3)</span>
          </div>
          <button className="dev-close-btn" onClick={onClose} title="Close overlay (F3)">
            ✕
          </button>
        </div>

        <div className="dev-body">
          {/* Section 1: Frame Timing & FPS (300-frame window) */}
          <div className="dev-section">
            <div className="dev-section-title">FRAME TIMING (300-FRAME MOVING WINDOW)</div>
            <div className="dev-grid">
              <div className="dev-card">
                <span className="dev-card-label">CURRENT FPS</span>
                <span
                  className="dev-card-value"
                  style={{
                    color: (snapshot?.instantFps ?? 60) >= 50 ? '#00f5d4' : (snapshot?.instantFps ?? 60) >= 30 ? '#ffd166' : '#ff595e',
                  }}
                >
                  {snapshot?.instantFps ?? '--'}
                </span>
                <span className="dev-card-sub">Instantaneous</span>
              </div>

              <div className="dev-card">
                <span className="dev-card-label">AVERAGE FPS</span>
                <span className="dev-card-value highlight-cyan">{snapshot?.avgFps ?? '--'}</span>
                <span className="dev-card-sub">Avg over {snapshot?.sampleCount ?? 0} frames</span>
              </div>

              <div className="dev-card">
                <span className="dev-card-label">1% LOW FPS</span>
                <span
                  className="dev-card-value"
                  style={{
                    color: (snapshot?.low1PercentFps ?? 30) >= 30 ? '#ffd166' : '#ff595e',
                  }}
                >
                  {snapshot?.low1PercentFps ?? '--'}
                </span>
                <span className="dev-card-sub">Worst 1% of frames</span>
              </div>

              <div className="dev-card">
                <span className="dev-card-label">BROWSER FRAME TIME</span>
                <span className="dev-card-value">{snapshot?.instantFrameMs ?? '--'} ms</span>
                <span className="dev-card-sub">
                  Avg: {snapshot?.avgFrameMs ?? '--'} ms | 1% Low: {snapshot?.low1PercentFrameMs ?? '--'} ms
                </span>
              </div>
            </div>

            {/* GPU vs CPU Timing Note */}
            <div className="dev-notice">
              <span className="dev-notice-tag">GPU METRIC DISTINCTION:</span>
              <span>
                {snapshot?.gpuFrameTimeNote ?? 'GPU render time unavailable: WebGL EXT_disjoint_timer_query unsupported.'}
              </span>
            </div>
          </div>

          {/* Section 2: Render & Scene Complexity */}
          <div className="dev-section">
            <div className="dev-section-title">RENDERER WORKLOAD & MEMORY (renderer.info)</div>
            <div className="dev-row-metrics">
              <div className="dev-metric-item">
                <span className="dim">Draw Calls:</span>
                <span className="bold">{snapshot?.drawCalls ?? 0}</span>
              </div>
              <div className="dev-metric-item">
                <span className="dim">Triangles:</span>
                <span className="bold">{(snapshot?.triangles ?? 0).toLocaleString()}</span>
              </div>
              <div className="dev-metric-item">
                <span className="dim">Geometries:</span>
                <span className="bold">{snapshot?.geometries ?? 0}</span>
              </div>
              <div className="dev-metric-item">
                <span className="dim">Textures:</span>
                <span className="bold">{snapshot?.textures ?? 0}</span>
              </div>
              <div className="dev-metric-item">
                <span className="dim">Active Shadow Lights:</span>
                <span className="bold highlight-amber">{snapshot?.shadowCastingLights ?? 0}</span>
              </div>
              <div className="dev-metric-item">
                <span className="dim">JS Heap:</span>
                <span className="bold">
                  {snapshot?.jsHeapUsedMB ? `${snapshot.jsHeapUsedMB} MB / ${snapshot.jsHeapLimitMB} MB` : 'N/A (Non-Chromium)'}
                </span>
              </div>
            </div>

            <div className="dev-hardware-line">
              <span className="dim">Detected GPU:</span>
              <span className="bold">{snapshot?.gpuRenderer ?? 'Querying...'}</span>
              <span className="dim">({snapshot?.gpuVendor})</span>
            </div>
          </div>

          {/* Section 3: Quality Presets & Controls */}
          <div className="dev-section">
            <div className="dev-section-title">GRAPHICS QUALITY PRESETS & SETTINGS</div>

            {/* Preset Buttons */}
            <div className="dev-control-group">
              <span className="dev-control-label">Preset Tier:</span>
              <div className="dev-btn-group">
                {(['low', 'medium', 'high'] as const).map(p => (
                  <button
                    key={p}
                    className={`dev-btn ${quality?.preset === p ? 'active' : ''}`}
                    onClick={() => handleSelectPreset(p)}
                  >
                    {p.toUpperCase()}
                  </button>
                ))}
                {quality?.preset === 'custom' && <span className="dev-custom-badge">CUSTOM</span>}
              </div>
            </div>

            {/* Fine-grained controls */}
            <div className="dev-controls-grid">
              {/* Resolution Scale */}
              <div className="dev-control-item">
                <span className="dim">Resolution Scale:</span>
                <div className="dev-btn-group-sm">
                  {[0.75, 1.0, 1.25].map(s => (
                    <button
                      key={s}
                      className={`dev-btn-sm ${quality?.resolutionScale === s ? 'active' : ''}`}
                      onClick={() => handleSelectResolutionScale(s)}
                    >
                      {s}x
                    </button>
                  ))}
                </div>
              </div>

              {/* Shadows */}
              <div className="dev-control-item">
                <span className="dim">Shadows:</span>
                <button
                  className={`dev-btn-sm ${quality?.shadowsEnabled ? 'active-green' : 'dim-btn'}`}
                  onClick={handleToggleShadows}
                >
                  {quality?.shadowsEnabled ? 'ENABLED' : 'DISABLED'}
                </button>
              </div>

              {/* Shadow Map Size */}
              <div className="dev-control-item">
                <span className="dim">Shadow Map Res:</span>
                <div className="dev-btn-group-sm">
                  {[512, 1024, 2048].map(sz => (
                    <button
                      key={sz}
                      disabled={!quality?.shadowsEnabled}
                      className={`dev-btn-sm ${quality?.shadowMapSize === sz ? 'active' : ''}`}
                      onClick={() => handleSelectShadowMap(sz as 512 | 1024 | 2048)}
                    >
                      {sz}
                    </button>
                  ))}
                </div>
              </div>

              {/* NPC Density */}
              <div className="dev-control-item">
                <span className="dim">NPC Density:</span>
                <div className="dev-btn-group-sm">
                  {[0.5, 0.8, 1.0].map(d => (
                    <button
                      key={d}
                      className={`dev-btn-sm ${quality?.npcDensity === d ? 'active' : ''}`}
                      onClick={() => handleSelectNpcDensity(d)}
                    >
                      {Math.round(d * 100)}%
                    </button>
                  ))}
                </div>
              </div>

              {/* MSAA */}
              <div className="dev-control-item">
                <span className="dim">MSAA (Antialias):</span>
                <button
                  className={`dev-btn-sm ${quality?.msaaEnabled ? 'active-green' : 'dim-btn'}`}
                  onClick={handleToggleMsaa}
                >
                  {quality?.msaaEnabled ? 'ON' : 'OFF'}
                </button>
                {msaaReload && <span className="dev-reload-tag">Reload Required</span>}
              </div>
            </div>
          </div>

          {/* Section 4: Automated Benchmark */}
          <div className="dev-section">
            <div className="dev-section-title">STANDARDIZED BENCHMARK (window.__CTC_BENCH__)</div>
            <div className="dev-bench-bar">
              <button
                className="dev-bench-btn"
                disabled={Boolean(benchmarkProgress)}
                onClick={handleRunBenchmark}
              >
                {benchmarkProgress ? benchmarkProgress : 'RUN 5-DISTRICT BENCHMARK'}
              </button>
              {benchmarkReport && (
                <button className="dev-copy-btn" onClick={handleCopyJson}>
                  {isCopied ? '✓ COPIED JSON' : 'COPY JSON REPORT'}
                </button>
              )}
            </div>

            {/* Benchmark Summary Table */}
            {benchmarkReport && (
              <div className="dev-bench-results">
                <div className="dev-bench-summary">
                  <span>Overall Avg FPS: <b>{benchmarkReport.summary.overallAvgFps}</b></span>
                  <span>1% Low: <b>{benchmarkReport.summary.overallLow1PercentFrameMs} ms</b></span>
                  <span>Worst Location: <b>{benchmarkReport.summary.worstLocation}</b></span>
                </div>

                <table className="dev-bench-table">
                  <thead>
                    <tr>
                      <th>District Location</th>
                      <th>Avg FPS</th>
                      <th>1% Low FPS</th>
                      <th>Avg Frame ms</th>
                      <th>Draw Calls</th>
                      <th>Triangles</th>
                      <th>Shadow Lights</th>
                    </tr>
                  </thead>
                  <tbody>
                    {benchmarkReport.locations.map(loc => (
                      <tr key={loc.id}>
                        <td>{loc.name}</td>
                        <td className="bold">{loc.avgFps}</td>
                        <td style={{ color: loc.low1PercentFps < 30 ? '#ff595e' : '#ffd166' }}>
                          {loc.low1PercentFps}
                        </td>
                        <td>{loc.avgFrameMs} ms</td>
                        <td>{loc.drawCalls}</td>
                        <td>{(loc.triangles / 1000).toFixed(0)}k</td>
                        <td>{loc.shadowCastingLights}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
