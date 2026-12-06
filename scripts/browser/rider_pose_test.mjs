// Quantitative rider-pose regression test over ALL drivable vehicles (needs `npm run dev`; CTC_URL env optional).
// While riding it checks, every 6 frames across idle / accelerate / steer / brake:
//   hips, ankles and wrists are within tolerance of the authored seat / footrest / grip targets (vehicle body frame),
//   rider faces the vehicle's travel direction, and the head stays under the rickshaw roof.
// After exit it checks the walking animation and standing pose are restored.
import { bootSim } from './sim.mjs'
const character = process.argv[2] || 'aarav'
const { browser, page } = await bootSim({ width: 640, height: 360, character })
const res = await page.evaluate(() => {
  const H = window.__H, e = H.e, p = e.player, out = []
  const bone = n => { let b; p.modelRoot.traverse(o => { if (o.name === n) b = o }); return b }
  const V = e.player.mesh.position.constructor
  for (const v of e.vehicleManager.getAllVehicles()) {
    const R = { id: v.id, type: v.type, worst: { hips: 0, foot: 0, hand: 0, facingDot: 1, headTop: 0 }, fails: [] }
    H.release(); H.tp(v.position.x + 1.3, v.position.y, v.position.z + 0.3, 0); H.step(30); H.tap('KeyF', 2); H.step(30)
    if (!H.snap().driving) { R.fails.push('could not enter'); out.push(R); continue }
    const pose = v.config.riderPose
    const sample = phase => {
      const f = v.bodyGroup; f.updateWorldMatrix(true, false)
      const w = a => f.localToWorld(new V(...a))
      const hips = bone('Hips').getWorldPosition(new V()), eH = hips.distanceTo(w(pose.hips))
      const fl = bone('Foot_L').getWorldPosition(new V()), fr = bone('Foot_R').getWorldPosition(new V())
      const hl = bone('Hand_L').getWorldPosition(new V()), hr = bone('Hand_R').getWorldPosition(new V())
      let eF = 0
      if (!pose.pedal) eF = Math.max(fl.distanceTo(w(pose.footL)), fr.distanceTo(w(pose.footR)))
      else { // pedals: ankles must stay within the crank circle (+tolerance) around the pedal centre
        const c = w([0, pose.pedal.centerY, pose.pedal.centerZ]); for (const q of [fl, fr]) { const d = Math.hypot(q.y - c.y, Math.hypot(q.x - c.x, q.z - c.z)) ; eF = Math.max(eF, Math.abs(d - pose.pedal.radius) > 0.25 ? d : 0) } }
      const eHand = Math.max(hl.distanceTo(w(pose.handL)), hr.distanceTo(w(pose.handR)))
      const fwdV = new V(0, 0, -1).transformDirection(f.matrixWorld)
      const fwdR = new V(0, 0, 1).transformDirection(p.modelRoot.matrixWorld)
      const dot = fwdV.dot(fwdR)
      const head = bone('Head').getWorldPosition(new V()); const headTop = head.y + 0.17 - v.position.y
      R.worst.hips = Math.max(R.worst.hips, eH); R.worst.foot = Math.max(R.worst.foot, eF); R.worst.hand = Math.max(R.worst.hand, eHand)
      R.worst.facingDot = Math.min(R.worst.facingDot, dot); R.worst.headTop = Math.max(R.worst.headTop, headTop)
    }
    const run = (label, keys, frames) => { for (const k of keys) H.down(k); for (let i = 0; i < frames; i += 6) { H.step(6); sample(label) } for (const k of keys) H.up(k) }
    run('idle', [], 30); run('accel', ['KeyW'], 120); run('steer', ['KeyW', 'KeyA'], 90); run('steerR', ['KeyW', 'KeyD'], 90)
    run('brake', ['KeyS'], 60); H.release(); H.step(30); sample('stopped')
    R.speed = +(v.currentSpeed).toFixed(2)
    const tolH = 0.03, tolF = 0.12, tolHand = 0.14
    if (R.worst.hips > tolH) R.fails.push(`hips off seat by ${R.worst.hips.toFixed(3)}m`)
    if (R.worst.foot > tolF) R.fails.push(`feet off footrest/pedal by ${R.worst.foot.toFixed(3)}m`)
    if (R.worst.hand > tolHand) R.fails.push(`hands off grips by ${R.worst.hand.toFixed(3)}m`)
    if (R.worst.facingDot < 0.98) R.fails.push(`rider not facing travel direction (dot ${R.worst.facingDot.toFixed(2)})`)
    if (v.type === 'auto_rickshaw' && R.worst.headTop > 1.76) R.fails.push(`head ${R.worst.headTop.toFixed(2)}m pokes through roof`)
    // exit + walking restored
    H.tap('KeyF', 2); H.step(30)
    R.exited = !H.snap().driving
    H.down('KeyW'); H.step(40)
    R.afterExit = { action: p.currentActionName, state: e.playerController.state, modelOffset: p.characterModel.position.length() }
    const hipsY = bone('Hips').getWorldPosition(new V()).y - p.mesh.position.y
    R.afterExit.hipsAboveFeet = +hipsY.toFixed(2); H.release(); H.step(20)
    if (!R.exited) R.fails.push('did not exit')
    if (!/walk|run|sprint/.test(R.afterExit.action)) R.fails.push(`walk animation not restored (${R.afterExit.action})`)
    if (R.afterExit.modelOffset > 0.001) R.fails.push('character model offset not cleared')
    if (Math.abs(hipsY - 0.92) > 0.12) R.fails.push(`standing pose not restored (hips ${hipsY.toFixed(2)})`)
    out.push(R)
  }
  return out
})
let bad = 0
for (const r of res) { const w = r.worst; console.log(`${r.fails.length ? 'FAIL' : 'ok  '} ${r.id.padEnd(26)} hips ${w.hips.toFixed(3)} foot ${w.foot.toFixed(3)} hand ${w.hand.toFixed(3)} facing ${w.facingDot.toFixed(3)} headTop ${w.headTop.toFixed(2)} after-exit ${r.afterExit?.action} ${r.fails.join('; ')}`); bad += r.fails.length }
await browser.close(); process.exit(bad ? 1 : 0)
