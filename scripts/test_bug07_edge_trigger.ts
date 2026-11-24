import { InteractionManager } from '../src/game/interaction/InteractionManager'
import { CollisionSystem } from '../src/game/physics/CollisionSystem'
import { VehicleManager } from '../src/game/vehicles/VehicleManager'
import { Player } from '../src/game/entities/Player'
import * as THREE from 'three'

let failed = 0
function assert(cond: boolean, msg: string) {
  if (!cond) {
    failed++
    console.error(`❌ FAIL: ${msg}`)
  } else {
    console.log(`✔ PASS: ${msg}`)
  }
}

console.log('=== TEST BUG-07: KEYDOWN EDGE DETECTION & HOLD-F ROBUSTNESS ===\n')

// ---------------------------------------------------------------------------
// 1. InteractionManager Leading-Edge Detection
// ---------------------------------------------------------------------------
console.log('[Test 1: InteractionManager Leading-Edge Detection]')
const interactionManager = new InteractionManager()
let triggerCount = 0

interactionManager.register({
  id: 'test_target',
  type: 'object',
  position: new THREE.Vector3(0, 0, 0),
  interactionRadius: 3.0,
  promptText: 'Test Action',
  promptKey: 'F',
  onInteract: () => {
    triggerCount++
  },
})

const playerPos = new THREE.Vector3(0, 0, 0)
const dummyPlayer = {} as any

// Frame 1: Initial press (true)
interactionManager.update(playerPos, true, dummyPlayer)
assert(triggerCount === 1, `Frame 1 press triggered interaction (count: ${triggerCount})`)

// Frames 2..180: Key held down for 3 seconds at 60 FPS (all true)
for (let f = 2; f <= 180; f++) {
  interactionManager.update(playerPos, true, dummyPlayer)
}
assert(triggerCount === 1, `Holding interact for 180 frames (3s) caused ZERO additional triggers (count: ${triggerCount})`)

// Frame 181: Key released (false)
interactionManager.update(playerPos, false, dummyPlayer)
assert(triggerCount === 1, `Key release causes zero triggers (count: ${triggerCount})`)

// Frame 182: Second distinct press (true)
interactionManager.update(playerPos, true, dummyPlayer)
assert(triggerCount === 2, `Second press after release successfully triggers second interaction (count: ${triggerCount})`)

// ---------------------------------------------------------------------------
// 2. Vehicle Enter & Exit with Held KeyF
// ---------------------------------------------------------------------------
console.log('\n[Test 2: Vehicle Enter & Exit with Held KeyF]')
const collisionSystem = new CollisionSystem()
const vehicleInteractions = new InteractionManager()
const vehicleManager = new VehicleManager(collisionSystem, vehicleInteractions)

const player = new Player(new THREE.Scene(), collisionSystem, 'aarav')
player.setPosition(0, 0, 0)

// Spawn a drivable auto rickshaw near the player
const rickshaw = vehicleManager.spawnVehicle('test_rickshaw', 'auto_rickshaw', new THREE.Vector3(1, 0, 0), 0)
assert(rickshaw !== null, 'Spawned test auto rickshaw')

if (rickshaw) {
  // Simulate approach and initial F press to enter
  vehicleInteractions.update(new THREE.Vector3(1, 0, 0), true, player, {
    isDriving: vehicleManager.isDriving(),
  })
  assert(vehicleManager.isDriving() === true, 'Player entered vehicle on initial F press')
  assert(vehicleManager.getActiveVehicle()?.id === rickshaw.id, 'Active vehicle is rickshaw')

  // Hold F down for 180 frames (3 seconds) while inside the vehicle
  for (let frame = 1; frame <= 180; frame++) {
    const dt = 1 / 60
    const mockCam = { distance: 0, setYaw: () => {} } as any
    vehicleManager.update(dt, {
      forward: false,
      backward: false,
      left: false,
      right: false,
      jump: false,
      sprint: false,
      interact: false,
      handbrake: false,
      movementX: 0,
      movementY: 0,
      scrollDelta: 0,
    }, player, mockCam)

    vehicleInteractions.update(rickshaw.position, true, player, {
      isDriving: vehicleManager.isDriving(),
    })
  }

  assert(vehicleManager.isDriving() === true, 'Holding F for 3s DID NOT prematurely exit the vehicle')

  // Release F for 10 frames
  for (let frame = 1; frame <= 10; frame++) {
    vehicleInteractions.update(rickshaw.position, false, player, {
      isDriving: vehicleManager.isDriving(),
    })
  }
  assert(vehicleManager.isDriving() === true, 'Releasing F keeps player driving')

  // Press F once more to exit
  vehicleInteractions.update(rickshaw.position, true, player, {
    isDriving: vehicleManager.isDriving(),
  })
  assert(vehicleManager.isDriving() === false, 'Subsequent F press exits the vehicle')

  // Hold F down for another 180 frames while outside the vehicle
  for (let frame = 1; frame <= 180; frame++) {
    vehicleInteractions.update(player.getPosition(), true, player, {
      isDriving: vehicleManager.isDriving(),
    })
  }
  assert(vehicleManager.isDriving() === false, 'Holding F after exit does NOT immediately re-enter the vehicle')
}

// ---------------------------------------------------------------------------
// 3. NPC & Object Interactions Continuity
// ---------------------------------------------------------------------------
console.log('\n[Test 3: Normal NPC and Object Interactions]')
let npcTalkCount = 0
vehicleInteractions.register({
  id: 'npc_test',
  type: 'npc',
  position: new THREE.Vector3(0, 0, 0),
  interactionRadius: 3.0,
  promptText: 'Talk',
  promptKey: 'F',
  onInteract: () => {
    npcTalkCount++
  },
})

// Press F to talk
vehicleInteractions.update(new THREE.Vector3(0, 0, 0), false, player)
vehicleInteractions.update(new THREE.Vector3(0, 0, 0), true, player)
assert(npcTalkCount === 1, 'NPC interaction successfully triggered on F press')

// Release and wait past default interaction cooldown (0.3s)
for (let f = 0; f < 25; f++) {
  vehicleInteractions.update(new THREE.Vector3(0, 0, 0), false, player)
}
vehicleInteractions.update(new THREE.Vector3(0, 0, 0), true, player)
assert(npcTalkCount === 2, 'NPC interaction triggers again on distinct second press after cooldown')

// ---------------------------------------------------------------------------
// 4. InputManager Keyboard Event Edge Detection & Repeat Filtering
// ---------------------------------------------------------------------------
console.log('\n[Test 4: InputManager Keydown Repeat Filtering]')
class MockEventTarget {
  private listeners: Record<string, ((e: any) => void)[]> = {}
  addEventListener(type: string, listener: (e: any) => void) {
    if (!this.listeners[type]) this.listeners[type] = []
    this.listeners[type].push(listener)
  }
  removeEventListener(type: string, listener: (e: any) => void) {
    if (this.listeners[type]) {
      this.listeners[type] = this.listeners[type].filter(l => l !== listener)
    }
  }
  dispatchEvent(e: any) {
    this.listeners[e.type]?.forEach(l => l(e))
  }
}

const mockWin = new MockEventTarget() as any
const mockDoc = new MockEventTarget() as any
mockDoc.pointerLockElement = null
mockDoc.hidden = false
;(globalThis as any).window = mockWin
;(globalThis as any).document = mockDoc

const { InputManager } = await import('../src/game/input/InputManager')
const inputMgr = new InputManager({} as any)

// Initial press of KeyF
mockWin.dispatchEvent({ type: 'keydown', code: 'KeyF', repeat: false })
const input1 = inputMgr.consumeInput()
assert(input1.interact === true, 'InputManager sets interact=true on initial KeyF keydown')

// While KeyF is held down, browser fires repeated keydown events with repeat=true
for (let r = 0; r < 10; r++) {
  mockWin.dispatchEvent({ type: 'keydown', code: 'KeyF', repeat: true })
  const repeatInput = inputMgr.consumeInput()
  assert(repeatInput.interact === false, `InputManager filters repeated keydown (repetition ${r + 1} interact=false)`)
}

// Even if synthetic repeat events without repeat flag arrive, isInteractKeyDown prevents re-triggering
mockWin.dispatchEvent({ type: 'keydown', code: 'KeyF', repeat: false })
const syntheticRepeat = inputMgr.consumeInput()
assert(syntheticRepeat.interact === false, 'InputManager isInteractKeyDown blocks re-trigger while held')

// Release KeyF
mockWin.dispatchEvent({ type: 'keyup', code: 'KeyF' })
const releaseInput = inputMgr.consumeInput()
assert(releaseInput.interact === false, 'Key release does not trigger interaction')

// Press KeyF again after release
mockWin.dispatchEvent({ type: 'keydown', code: 'KeyF', repeat: false })
const input2 = inputMgr.consumeInput()
assert(input2.interact === true, 'InputManager allows interact=true on new press after keyup')

inputMgr.dispose()

console.log(`\n=== RESULT: ${failed === 0 ? 'ALL BUG-07 TESTS PASSED!' : `${failed} TESTS FAILED`} ===`)
if (failed > 0) process.exit(1)
