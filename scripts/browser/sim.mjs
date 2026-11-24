import { chromium } from 'playwright'
export const sleep = ms => new Promise(r => setTimeout(r, ms))

export async function bootSim({ width = 800, height = 450, settleMs = 14000, character = 'aarav' } = {}) {
  const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'] })
  const page = await (await browser.newContext({ viewport: { width, height } })).newPage()
  const logs = []
  page.on('console', m => { if (m.type() !== 'debug') logs.push(`[${m.type()}] ${m.text()}`) })
  page.on('pageerror', e => logs.push(`[PAGEERROR] ${e.message}`))
  await page.goto('' + (process.env.CTC_URL || 'http://127.0.0.1:5199/') + '', { waitUntil: 'networkidle' })
  if (character === 'ananya') { const c = page.locator('.character-card:has-text("Ananya")').first(); if (await c.count()) await c.click() }
  await page.waitForFunction(() => !!window.__CTC_ENGINE__, null, { timeout: 60000 })
  await sleep(settleMs) // let GLB assets (vehicles, NPCs, character) finish loading
  await page.evaluate(() => {
    const e = window.__CTC_ENGINE__
    e.stop() // stop real RAF loop; we re-run the identical tick body deterministically below
    const V3 = e.player.mesh.position.constructor
    const key = (type, code) => window.dispatchEvent(new KeyboardEvent(type, { code, bubbles: true }))
    const H = { e, V3, last: null }
    // ---- exact replica of Engine.start() tick body (minus render + fps/ui bookkeeping) ----
    H.tick = (dt) => {
      const input = e.inputManager.consumeInput()
      e.thirdPersonCamera.handleInput(input.movementX, input.movementY, input.scrollDelta)
      e.thirdPersonCamera.update(e.player.mesh.position, dt)
      let ps
      if (e.vehicleManager.isDriving()) {
        const vState = e.vehicleManager.update(dt, input, e.player, e.thirdPersonCamera)
        e.playerController.position.copy(e.player.mesh.position)
        e.playerController.velocity.set(0, 0, 0)
        ps = { position: e.player.mesh.position, speed: vState ? Math.abs(vState.speed) : 0, state: 'driving', isGrounded: true }
        e.player.updateAnimation(dt, ps.speed, true, e.player.modelRoot.rotation.y, 0, 'driving')
      } else {
        ps = e.playerController.update(input, e.camera, dt)
        e.vehicleManager.update(dt, input, e.player, e.thirdPersonCamera)
      }
      e.thirdPersonCamera.update(ps.position, dt)
      e.seaviewTown.update(dt, ps.position)
      e.cityNPCManager.update(dt, ps.position)
      e.interiorManager.update(dt, ps.position, e.player, e.thirdPersonCamera)
      e.skyAndLighting.update(ps.position)
      e.missionSystem.update(ps.position)
      const cf = new V3(); e.thirdPersonCamera.getHorizontalForward(cf)
      e.interactionManager.update(ps.position, input.interact, e.player, {
        dt, playerFacing: e.playerController.getFacingAngle(), cameraForward: cf, isGrounded: ps.isGrounded,
        isDriving: e.vehicleManager.isDriving(), isIndoor: e.interiorManager.isIndoor(), activeBuildingId: e.interiorManager.getCurrentBuilding()?.id })
      H.last = ps
    }
    H.step = (n = 1, dt = 1 / 60) => { for (let i = 0; i < n; i++) H.tick(dt) }
    H.down = c => key('keydown', c); H.up = c => key('keyup', c)
    H.tap = (c, frames = 1) => { key('keydown', c); H.step(frames); key('keyup', c) }
    H.release = () => ['KeyW','KeyA','KeyS','KeyD','Space','ShiftLeft','KeyF'].forEach(c => key('keyup', c))
    H.tp = (x, y, z, yaw = Math.PI) => { e.playerController.teleport(x, y, z); e.player.setPosition(x, y, z); e.thirdPersonCamera.snapBehindPlayer(e.player.getPosition(), yaw) }
    H.snap = () => {
      const p = e.player.mesh.position, av = e.vehicleManager.getActiveVehicle()
      return { pos: [p.x, p.y, p.z].map(v => +v.toFixed(3)), state: e.playerController.state, grounded: e.playerController.isGrounded,
        driving: e.vehicleManager.isDriving(), vehicle: av ? av.id : null, indoor: e.interiorManager.isIndoor(),
        prompt: e.interactionManager.currentPrompt?.active ? e.interactionManager.currentPrompt.prompt : null }
    }
    H.render = () => e.renderer.render(e.scene, e.camera)
    window.__H = H
  })
  return { browser, page, logs }
}
export const ev = (page, fn, arg) => page.evaluate(fn, arg)

import fs from 'node:fs'
// Render one frame from the current camera and save the WebGL canvas (avoids the HTML selection overlay).
export async function shot(page, file) {
  const url = await page.evaluate(() => { const H = window.__H; H.render(); return H.e.renderer.domElement.toDataURL('image/png') })
  fs.writeFileSync(file, Buffer.from(url.split(',')[1], 'base64'))
}
