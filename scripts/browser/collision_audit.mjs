// Browser collision audit (needs `npm run dev` on CTC_URL, default http://127.0.0.1:5199/).
//  A) WALL COVERAGE: rays from outside onto each visible building wall mesh; a player standing 5 cm inside
//     the visible wall must be blocked (the player must not walk through visible solid walls).
//  B) FALSE BLOCKING: every blocked walkable grid point must have visible geometry nearby (side rays at 3 heights
//     with double-sided materials, plus an overhead ray) unless its collider is on collision_allowlist.json.
import { bootSim } from './sim.mjs'
import fs from 'node:fs'
const allow = JSON.parse(fs.readFileSync(new URL('./collision_allowlist.json', import.meta.url))).allow.map(a => ({ re: new RegExp(a.pattern), reason: a.reason }))
const { browser, page } = await bootSim()
const res = await page.evaluate(async () => {
  const H = window.__H, e = H.e, cs = e.collisionSystem
  const url = performance.getEntriesByType('resource').map(r => r.name).find(n => /deps\/three\.js/.test(n)); const T = await import(url)
  const dyn = new Set([e.player.mesh]); const npc = e.cityNPCManager.group; if (npc) dyn.add(npc)
  const isDyn = o => { for (let p = o; p; p = p.parent) if (dyn.has(p)) return true; return false }
  const targets = []; e.scene.traverse(o => { if (o.isMesh && o.visible && !o.isSkinnedMesh && !isDyn(o) && !/(^|_)(sky|skydome|water|ocean|sea)(_|$)/i.test(o.name)) targets.push(o) })
  const dbl = []; for (const o of targets) for (const m of [].concat(o.material)) if (m && m.side !== T.DoubleSide) { dbl.push([m, m.side]); m.side = T.DoubleSide }
  e.scene.updateMatrixWorld(true)
  const rc = new T.Raycaster()
  // ---------- A) wall coverage ----------
  const walls = targets.filter(o => /^building_(heritage_villa|coastal_arcade)/.test(o.name))
  const cover = { meshes: walls.length, rays: 0, hits: 0, fails: [] }
  for (const w of walls) {
    const b = new T.Box3().setFromObject(w), c = b.getCenter(new T.Vector3())
    const sides = [[1,0],[-1,0],[0,1],[0,-1]]
    for (const [sx, sz] of sides) {
      const len = sx ? b.max.z - b.min.z : b.max.x - b.min.x
      for (let t = 0.5; t < len - 0.4; t += 0.75) {
        const ox = sx ? c.x + sx * ((b.max.x - b.min.x) / 2 + 4) : b.min.x + t, oz = sx ? b.min.z + t : c.z + sz * ((b.max.z - b.min.z) / 2 + 4)
        const gy = cs.getGroundHeight(ox, 0.5, oz, 0.4)
        for (const h of [1.2, 1.7]) {
          cover.rays++
          rc.far = 10; rc.set(new T.Vector3(ox, gy + h, oz), new T.Vector3(-sx, 0, -sz))
          const hit = rc.intersectObjects(walls, false)[0]; if (!hit) continue
          cover.hits++
          const px = hit.point.x - sx * 0.05, pz = hit.point.z - sz * 0.05
          if (!cs.isPositionBlocked(px, gy, pz, 0.4, 1.8)) cover.fails.push({ mesh: w.name, at: [+px.toFixed(2), +gy.toFixed(2), +pz.toFixed(2)], h })
        }
      }
    }
  }
  // ---------- B) false blocking ----------
  const dirs = []; for (let a = 0; a < 48; a++) dirs.push(new T.Vector3(Math.cos(a * Math.PI / 24), 0, Math.sin(a * Math.PI / 24)))
  const perCol = {}, bad = []; let blocked = 0
  for (let x = -44; x <= 99; x += 1) for (let z = -124; z <= 124; z += 1) {
    const gy = cs.getGroundHeight(x, 0.5, z, 0.4)
    if (!cs.isPositionBlocked(x, gy, z, 0.4, 1.8)) continue
    blocked++
    let seen = false
    for (const h of [0.3, 0.9, 1.5]) { for (const d of dirs) { rc.far = 1.0; rc.set(new T.Vector3(x, gy + h, z), d); if (rc.intersectObjects(targets, false).length) { seen = true; break } } if (seen) break }
    if (!seen) { rc.far = 40; rc.set(new T.Vector3(x, gy + 0.9, z), new T.Vector3(0, 1, 0)); seen = rc.intersectObjects(targets, false).length > 0 }
    if (seen) continue
    const ids = cs.getColliders().filter(c => x + .4 > c.box.min.x && x - .4 < c.box.max.x && z + .4 > c.box.min.z && z - .4 < c.box.max.z && c.box.max.y > gy + 0.45 && c.box.min.y < gy + 1.8).map(c => c.id)
    bad.push({ x, z, ids }); for (const id of ids) perCol[id] = (perCol[id] || 0) + 1
  }
  for (const [m, s] of dbl) m.side = s
  return { cover, blocked, bad, perCol }
})
const isAllowed = id => allow.find(a => a.re.test(id))
const offenders = {}
let allowedPts = 0, failPts = 0
for (const p of res.bad) { const ids = p.ids.filter(i => !isAllowed(i)); if (p.ids.length && !ids.length) { allowedPts++; continue } failPts++; for (const i of (ids.length ? ids : ['<unknown>'])) offenders[i] = (offenders[i] || 0) + 1 }
console.log(`A) wall coverage: ${res.cover.meshes} wall meshes, ${res.cover.hits}/${res.cover.rays} rays hit, ${res.cover.fails.length} walkable-through points`)
res.cover.fails.slice(0, 10).forEach(f => console.log('   FAIL', JSON.stringify(f)))
console.log(`B) false blocking: ${res.blocked} blocked grid pts, ${allowedPts} allow-listed, ${failPts} with no visible geometry`)
Object.entries(offenders).sort((a, b) => b[1] - a[1]).slice(0, 25).forEach(([id, n]) => console.log(`   ${String(n).padStart(4)} ${id}`))
await browser.close()
process.exit(res.cover.fails.length || failPts ? 1 : 0)
