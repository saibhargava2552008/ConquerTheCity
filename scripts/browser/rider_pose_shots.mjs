// Renders side / front-3/4 / top views of the rider on each vehicle type (screenshots for visual review).
// Usage: node scripts/browser/rider_pose_shots.mjs [outDir] [aarav|ananya]
import { bootSim } from './sim.mjs'
import fs from 'node:fs'
const out = process.argv[2] || '/tmp'
const { browser, page } = await bootSim({ width: 800, height: 520, character: process.argv[3] || 'aarav' })
const targets = { scooter: 'scooter_market_pharmacy', bike: 'bicycle_promenade_plaza', rickshaw: 'rickshaw_plaza_east' }
for (const [k, id] of Object.entries(targets)) {
  const ok = await page.evaluate(id => { const H = window.__H, e = H.e, v = e.vehicleManager.vehicles.get(id)
    H.release(); H.tp(v.position.x + 1.2, v.position.y, v.position.z + 0.2, 0); H.step(30); H.tap('KeyF', 2); H.step(40); return H.snap().driving }, id)
  console.log(k, 'entered', ok)
  const views = { side: [2.6, 1.0, 0], front: [-1.8, 1.3, -2.4], top: [0.01, 5, 0.01] }
  for (const [vn, c] of Object.entries(views)) {
    const url = await page.evaluate(([id, c, vn]) => { const H = window.__H, e = H.e, v = e.vehicleManager.vehicles.get(id); const P = v.group.position.constructor
      H.step(1); if (e.cityNPCManager.group) e.cityNPCManager.group.visible = false; const f = v.bodyGroup; f.updateWorldMatrix(true, false)
      e.camera.position.copy(f.localToWorld(new P(...c))); e.camera.up.set(0, 1, 0)
      if (vn === 'top') e.camera.up.set(0, 0, -1).applyQuaternion(f.getWorldQuaternion(new e.camera.quaternion.constructor()))
      e.camera.lookAt(f.localToWorld(new P(0, 0.9, 0))); e.camera.updateMatrixWorld(true); H.render()
      const d = e.renderer.domElement.toDataURL('image/png'); e.camera.up.set(0, 1, 0); return d }, [id, c, vn])
    fs.writeFileSync(`${out}/rider_${k}_${vn}.png`, Buffer.from(url.split(',')[1], 'base64'))
  }
  await page.evaluate(() => { const H = window.__H; H.step(40); H.tap('KeyF', 2); H.step(40) })
}
await browser.close()
