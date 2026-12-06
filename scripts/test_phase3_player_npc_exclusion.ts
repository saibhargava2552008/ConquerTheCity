import * as THREE from 'three'
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { CityNPCManager } from '../src/game/ai/CityNPCManager'
import { CollisionSystem } from '../src/game/physics/CollisionSystem'
import { InteractionManager } from '../src/game/interaction/InteractionManager'
import type { CharacterArchetypeId } from '../src/game/entities/CharacterCatalog'

let failed = 0
function assert(cond: boolean, msg: string) {
  if (!cond) {
    failed++
    console.error(`❌ FAIL: ${msg}`)
  } else {
    console.log(`✔ PASS: ${msg}`)
  }
}

function makeMockGLTF(label: string): GLTF {
  const scene = new THREE.Group()
  scene.name = `Mock_${label}`
  const head = new THREE.Bone()
  head.name = 'Head'
  const spine = new THREE.Bone()
  spine.name = 'Spine_02'
  scene.add(head, spine)
  const mesh = new THREE.Mesh(
    new THREE.BoxGeometry(0.4, 1.7, 0.3),
    new THREE.MeshStandardMaterial({ name: `MAT_${label}_Shirt`, color: 0xffffff })
  )
  scene.add(mesh)
  return {
    scene,
    scenes: [scene],
    animations: [],
    cameras: [],
    asset: { version: '2.0' },
    parser: {} as any,
    userData: {},
  }
}

console.log('=== TEST PHASE 3: PLAYER CHARACTER / NPC DUPLICATE PREVENTION ===\n')

const collision = new CollisionSystem()
const interaction = new InteractionManager()

const allArchetypes: CharacterArchetypeId[] = [
  'aarav',
  'ananya',
  'npc_dock_worker',
  'npc_fisherwoman',
  'npc_shopkeeper',
  'npc_tourist',
]
const templates = new Map<CharacterArchetypeId, GLTF>()
for (const id of allArchetypes) {
  templates.set(id, makeMockGLTF(id))
}

// 1. Aarav selected -> 0 Aarav AND 0 Ananya NPCs
const mgr = new CityNPCManager(collision, interaction, 'aarav')
mgr.spawnWithTemplates(templates)
let npcs = mgr.getAllNPCs()
assert(npcs.length === 18, `Aarav selected: total NPC count is 18 (got ${npcs.length})`)
assert(npcs.every(n => n.archetype !== 'aarav'), 'Aarav selected: zero Aarav NPCs across all 6 districts')
assert(npcs.every(n => n.archetype !== 'ananya'), 'Aarav selected: zero Ananya NPCs across all 6 districts')
assert(npcs.some(n => n.archetype === 'npc_dock_worker'), 'Aarav selected: Dock Worker appears')
assert(npcs.some(n => n.archetype === 'npc_fisherwoman'), 'Aarav selected: Fisherwoman appears')
assert(npcs.some(n => n.archetype === 'npc_shopkeeper'), 'Aarav selected: Shopkeeper appears')
assert(npcs.some(n => n.archetype === 'npc_tourist'), 'Aarav selected: Tourist appears')

// 2. Switch Aarav -> Ananya dynamically -> still 0 Aarav AND 0 Ananya NPCs
mgr.setExcludedArchetype('ananya')
npcs = mgr.getAllNPCs()
assert(npcs.length === 18, `Ananya selected: total NPC count remains 18 (got ${npcs.length})`)
assert(npcs.every(n => n.archetype !== 'aarav'), 'Ananya selected: zero Aarav NPCs across all 6 districts')
assert(npcs.every(n => n.archetype !== 'ananya'), 'Ananya selected: zero Ananya NPCs across all 6 districts')
assert(npcs.some(n => n.archetype === 'npc_dock_worker'), 'Ananya selected: Dock Worker appears')
assert(npcs.some(n => n.archetype === 'npc_fisherwoman'), 'Ananya selected: Fisherwoman appears')
assert(npcs.some(n => n.archetype === 'npc_shopkeeper'), 'Ananya selected: Shopkeeper appears')
assert(npcs.some(n => n.archetype === 'npc_tourist'), 'Ananya selected: Tourist appears')

// 3. Switch Ananya -> Aarav dynamically
mgr.setExcludedArchetype('aarav')
npcs = mgr.getAllNPCs()
assert(npcs.length === 18, `Switched back to Aarav: total NPC count remains 18 (got ${npcs.length})`)
assert(npcs.every(n => n.archetype !== 'aarav' && n.archetype !== 'ananya'), 'Switched back to Aarav: zero main characters as NPCs')

// 4. Density changes & respawn do not reintroduce either main character
mgr.setDensity(0.5)
const visibleDistricts = new Set(mgr.getAllNPCs().filter(n => n.group.visible).map(n => n.district))
assert(visibleDistricts.size === 6, `District-balanced density 0.5 keeps all 6 districts populated (got ${visibleDistricts.size})`)
assert(mgr.getAllNPCs().every(n => n.archetype !== 'aarav' && n.archetype !== 'ananya'), 'Density 0.5: zero main characters')

mgr.setDensity(1.0)
mgr.respawn()
assert(mgr.getAllNPCs().length === 18, 'After respawn(): NPC count remains 18')
assert(mgr.getAllNPCs().every(n => n.archetype !== 'aarav' && n.archetype !== 'ananya'), 'After respawn(): zero main characters')

// 5. Edge case: only main-character templates exist -> 0 NPCs spawned, never spawns Aarav or Ananya
const onlyMainChars = new Map<CharacterArchetypeId, GLTF>([
  ['aarav', makeMockGLTF('aarav')],
  ['ananya', makeMockGLTF('ananya')],
])
mgr.spawnWithTemplates(onlyMainChars)
assert(mgr.getAllNPCs().length === 0, 'Safe fallback when only main-character templates exist (0 NPCs, never spawns Aarav/Ananya)')

mgr.dispose()

console.log(`\n=== RESULT: ${failed === 0 ? 'ALL PHASE 3 EXCLUSION TESTS PASSED!' : `${failed} TESTS FAILED`} ===`)
if (failed > 0) process.exit(1)
