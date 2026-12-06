import fs from 'fs'
import path from 'path'
import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import {
  CharacterCatalog,
  SKIN_TONE_PALETTE,
  HAIR_COLOR_PALETTE,
  TOP_COLOR_PALETTE,
} from '../src/game/entities/CharacterCatalog'

let failed = 0
function assert(cond: boolean, msg: string) {
  if (!cond) {
    failed++
    console.error(`❌ FAIL: ${msg}`)
  } else {
    console.log(`✔ PASS: ${msg}`)
  }
}

console.log('=== TEST PHASE 1: CHARACTER CATALOG, MATERIAL POOLING & ANTI-REPETITION ===\n')

const catalog = CharacterCatalog.getInstance()

// 1. Built-in archetypes preserved
const aarav = catalog.getArchetype('aarav')
const ananya = catalog.getArchetype('ananya')
assert(aarav !== undefined && aarav.modelUrl === '/models/aarav_character.glb', 'Aarav archetype preserved')
assert(ananya !== undefined && ananya.modelUrl === '/models/ananya_character.glb', 'Ananya archetype preserved')

// 2. Extensible registration
catalog.registerArchetype({
  id: 'test_npc_custom',
  label: 'Test Custom NPC',
  modelUrl: '/models/npcs/test_custom.glb',
  genderPresentation: 'neutral',
})
assert(catalog.getArchetype('test_npc_custom')?.label === 'Test Custom NPC', 'Extensible archetype registration works')

// 3. Material pooling
const baseMat = new THREE.MeshStandardMaterial({ name: 'MAT_Aarav_Overshirt', color: 0xffffff })
const pooledA = catalog.getPooledTintedMaterial(baseMat, 0xe67e22)
const pooledB = catalog.getPooledTintedMaterial(baseMat, 0xe67e22)
const pooledC = catalog.getPooledTintedMaterial(baseMat, 0x1abc9c)
assert(pooledA === pooledB, 'Material pool reuses identical Material instance for same swatch')
assert(pooledA !== pooledC, 'Material pool creates distinct Material for different swatch')
assert((pooledA as THREE.MeshStandardMaterial).color.getHex() === 0xe67e22, 'Pooled material has expected hex color')

// 4. Appearance profile application + bone-attached accessory + template immutability
const templateScene = new THREE.Group()
const headBone = new THREE.Bone()
headBone.name = 'Head'
const spineBone = new THREE.Bone()
spineBone.name = 'Spine_02'
templateScene.add(headBone, spineBone)

const skinMesh = new THREE.Mesh(
  new THREE.BoxGeometry(1, 1, 1),
  new THREE.MeshStandardMaterial({ name: 'MAT_Aarav_Skin', color: 0xffffff })
)
const hairMesh = new THREE.Mesh(
  new THREE.BoxGeometry(1, 1, 1),
  new THREE.MeshStandardMaterial({ name: 'MAT_Aarav_Hair', color: 0xffffff })
)
const shirtMesh = new THREE.Mesh(
  new THREE.BoxGeometry(1, 1, 1),
  new THREE.MeshStandardMaterial({ name: 'MAT_Aarav_TShirt', color: 0xffffff })
)
const jeansMesh = new THREE.Mesh(
  new THREE.BoxGeometry(1, 1, 1),
  new THREE.MeshStandardMaterial({ name: 'MAT_Aarav_Jeans', color: 0xffffff })
)
const bootsMesh = new THREE.Mesh(
  new THREE.BoxGeometry(1, 1, 1),
  new THREE.MeshStandardMaterial({ name: 'MAT_Aarav_Boots', color: 0xffffff })
)
templateScene.add(skinMesh, hairMesh, shirtMesh, jeansMesh, bootsMesh)

catalog.applyAppearance(templateScene, {
  skinToneHex: SKIN_TONE_PALETTE[2],
  hairColorHex: HAIR_COLOR_PALETTE[3],
  topColorHex: TOP_COLOR_PALETTE[1],
  bottomColorHex: 0x334155,
  footwearColorHex: 0x4a3525,
  accessory: 'sunhat',
  heightScale: 1.03,
  buildScale: 0.98,
})

assert((skinMesh.material as THREE.MeshStandardMaterial).color.getHex() === SKIN_TONE_PALETTE[2], 'Skin tone applied')
assert((hairMesh.material as THREE.MeshStandardMaterial).color.getHex() === HAIR_COLOR_PALETTE[3], 'Hair tone applied')
assert((shirtMesh.material as THREE.MeshStandardMaterial).color.getHex() === TOP_COLOR_PALETTE[1], 'Top color applied')
assert((jeansMesh.material as THREE.MeshStandardMaterial).color.getHex() === 0x334155, 'Bottom color applied')
assert((bootsMesh.material as THREE.MeshStandardMaterial).color.getHex() === 0x4a3525, 'Footwear color applied')
assert(Math.abs(templateScene.scale.y - 1.03) < 0.001, 'Height scale applied')
assert(headBone.children.some(c => c.name === 'NPC_Accessory_Sunhat' && c.userData.isAccessory === true), 'Sunhat accessory attached to Head bone')

// 5. Anti-repetition check
assert(
  CharacterCatalog.areAppearancesTooSimilar(
    { archetype: 'aarav', topColorHex: 0xe67e22, skinToneHex: 0xe0a96d, accessory: 'none' },
    { archetype: 'aarav', topColorHex: 0xe67e22, skinToneHex: 0xc68652, accessory: 'cap' }
  ) === true,
  'Anti-repetition flags same archetype + same top color'
)
assert(
  CharacterCatalog.areAppearancesTooSimilar(
    { archetype: 'aarav', topColorHex: 0xe67e22, skinToneHex: 0xe0a96d, accessory: 'cap' },
    { archetype: 'ananya', topColorHex: 0x1abc9c, skinToneHex: 0xc68652, accessory: 'sunhat' }
  ) === false,
  'Anti-repetition allows distinct appearances'
)

// 6. Verify npc_dock_worker registration, GLB loading, 43-joint skeleton, and animations
const dockWorkerDef = catalog.getArchetype('npc_dock_worker')
assert(dockWorkerDef !== undefined && dockWorkerDef.modelUrl === '/models/npcs/npc_dock_worker.glb', 'npc_dock_worker registered in CharacterCatalog')

// 7. Verify npc_fisherwoman registration, GLB loading, 43-joint skeleton, animations & fishing_basket
const fisherwomanDef = catalog.getArchetype('npc_fisherwoman')
assert(
  fisherwomanDef !== undefined && fisherwomanDef.modelUrl === '/models/npcs/npc_fisherwoman.glb',
  'npc_fisherwoman registered in CharacterCatalog'
)

// 8. Verify npc_shopkeeper registration, GLB loading, 43-joint skeleton, animations & shoulder_towel
const shopkeeperDef = catalog.getArchetype('npc_shopkeeper')
assert(
  shopkeeperDef !== undefined && shopkeeperDef.modelUrl === '/models/npcs/npc_shopkeeper.glb',
  'npc_shopkeeper registered in CharacterCatalog'
)

// 9. Verify npc_tourist registration, GLB loading, 43-joint skeleton, animations & backpack
const touristDef = catalog.getArchetype('npc_tourist')
assert(
  touristDef !== undefined && touristDef.modelUrl === '/models/npcs/npc_tourist.glb',
  'npc_tourist registered in CharacterCatalog'
)

async function verifyNpcGlb(
  label: string,
  glbRelPath: string,
  accessory: 'cap' | 'fishing_basket' | 'shoulder_towel' | 'backpack',
  expectedAccName: string
) {
  const glbPath = path.resolve(glbRelPath)
  assert(fs.existsSync(glbPath), `${label} GLB file exists on disk`)
  const buffer = fs.readFileSync(glbPath)
  const arrayBuffer = buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.byteLength)

  if (typeof (globalThis as any).window === 'undefined') {
    ;(globalThis as any).window = globalThis
    ;(globalThis as any).self = globalThis
  }

  const loader = new GLTFLoader()
  await new Promise<void>((resolve, reject) => {
    loader.parse(
      arrayBuffer,
      '',
      gltf => {
        try {
          const cloned = catalog.cloneScene(gltf)
          let skinnedCount = 0
          let boneCount = 0
          cloned.traverse(obj => {
            if ((obj as THREE.SkinnedMesh).isSkinnedMesh) skinnedCount++
            if ((obj as THREE.Bone).isBone) boneCount++
          })
          assert(skinnedCount > 0, `${label} has skinned meshes (${skinnedCount})`)
          assert(boneCount === 43, `${label} has 43-joint skeleton (got ${boneCount})`)
          assert(cloned.getObjectByName('Head') !== undefined, `${label} has Head bone`)
          assert(cloned.getObjectByName('Spine_02') !== undefined, `${label} has Spine_02 bone`)

          catalog.applyAppearance(cloned, {
            skinToneHex: SKIN_TONE_PALETTE[3],
            hairColorHex: HAIR_COLOR_PALETTE[0],
            topColorHex: TOP_COLOR_PALETTE[8],
            bottomColorHex: 0x334155,
            footwearColorHex: 0x1c1c1e,
            accessory,
          })
          assert(cloned.getObjectByName(expectedAccName) !== undefined, `${accessory} accessory attached on ${label}`)

          const mixer = new THREE.AnimationMixer(cloned)
          const clipNames = gltf.animations.map(c => c.name.toLowerCase())
          for (const req of ['idle', 'walk', 'run', 'sprint', 'jump', 'landing', 'turn', 'interaction']) {
            const found = gltf.animations.find(c => c.name.toLowerCase().includes(req))
            assert(found !== undefined, `${label} has required animation clip: ${req}`)
            if (found) {
              const action = mixer.clipAction(found)
              action.play()
              mixer.update(0.1)
              action.stop()
            }
          }
          assert(clipNames.length >= 8, `${label} has ${clipNames.length} animation clips`)
          resolve()
        } catch (err) {
          reject(err)
        }
      },
      err => reject(err)
    )
  })
}

Promise.all([
  verifyNpcGlb('Dock worker', 'public/models/npcs/npc_dock_worker.glb', 'cap', 'NPC_Accessory_Cap'),
  verifyNpcGlb('Fisherwoman', 'public/models/npcs/npc_fisherwoman.glb', 'fishing_basket', 'NPC_Accessory_FishingBasket'),
  verifyNpcGlb('Shopkeeper', 'public/models/npcs/npc_shopkeeper.glb', 'shoulder_towel', 'NPC_Accessory_ShoulderTowel'),
  verifyNpcGlb('Tourist', 'public/models/npcs/npc_tourist.glb', 'backpack', 'NPC_Accessory_Backpack'),
])
  .then(() => {
    console.log(`\n=== RESULT: ${failed === 0 ? 'ALL PHASE 1 & NPC MODEL TESTS PASSED!' : `${failed} TESTS FAILED`} ===`)
    if (failed > 0) process.exit(1)
  })
  .catch(err => {
    console.error('❌ NPC GLB verification error:', err)
    process.exit(1)
  })
