import * as THREE from 'three'
import type { RiderPose } from '../vehicles/VehicleTypes'

/**
 * RiderPoseSolver — procedural seated/riding pose for the skinned character.
 *
 * Runs AFTER the animation mixer each frame while the player is driving. All targets (hips, feet,
 * hands) are authored in the vehicle's body frame (forward = -Z, up = +Y, right = +X) and converted
 * to world space every frame, so the rider follows heading, lean/roll and terrain with the vehicle.
 *
 *  1. Hips are pinned to the seat by translating the character model (the hip joint, not the feet).
 *  2. Spine is pitched forward by `torsoLean` about the vehicle's right axis.
 *  3. Legs and arms use analytic two-bone IK to the footrest / pedal and handlebar-grip targets.
 *  4. Feet are levelled to the vehicle so soles sit flat on the footboard / pedals.
 *
 * Bone naming follows the project's character rigs (Hips, Spine_01, Thigh_L, Calf_L, Foot_L, ...).
 */

const _a = new THREE.Vector3()
const _b = new THREE.Vector3()
const _c = new THREE.Vector3()
const _from = new THREE.Vector3()
const _to = new THREE.Vector3()
const _q1 = new THREE.Quaternion()
const _q2 = new THREE.Quaternion()
const _q3 = new THREE.Quaternion()

interface Limb {
  root: THREE.Bone
  mid: THREE.Bone
  end: THREE.Bone
}

export class RiderPoseSolver {
  private readonly bones = new Map<string, THREE.Bone>()
  public readonly valid: boolean
  private readonly legL: Limb | null
  private readonly legR: Limb | null
  private readonly armL: Limb | null
  private readonly armR: Limb | null

  private readonly characterModel: THREE.Object3D
  /** Local rotations captured before any solve; restored every frame so rotations never accumulate. */
  private readonly baseline = new Map<THREE.Bone, THREE.Quaternion>()

  constructor(characterModel: THREE.Object3D) {
    this.characterModel = characterModel
    characterModel.traverse(o => {
      if ((o as THREE.Bone).isBone) this.bones.set(o.name, o as THREE.Bone)
    })
    const mk = (r: string, m: string, e: string): Limb | null => {
      const root = this.bones.get(r), mid = this.bones.get(m), end = this.bones.get(e)
      return root && mid && end ? { root, mid, end } : null
    }
    this.legL = mk('Thigh_L', 'Calf_L', 'Foot_L')
    this.legR = mk('Thigh_R', 'Calf_R', 'Foot_R')
    this.armL = mk('UpperArm_L', 'ForeArm_L', 'Hand_L')
    this.armR = mk('UpperArm_R', 'ForeArm_R', 'Hand_R')
    for (const b of this.bones.values()) this.baseline.set(b, b.quaternion.clone())
    this.valid = !!(this.bones.get('Hips') && this.legL && this.legR && this.armL && this.armR)
  }

  /** Remove any pose offset applied by solve() (the mixer restores the bone rotations itself). */
  public reset(): void {
    this.characterModel.position.set(0, 0, 0)
    this.restoreBaseline()
  }

  /**
   * @param frame     vehicle body frame (heading yaw + roll applied)
   * @param pedalPhase pedal crank angle (radians); only used when pose.pedal is set
   */
  public solve(frame: THREE.Object3D, pose: RiderPose, pedalPhase: number, modelRoot: THREE.Object3D): void {
    if (!this.valid) return
    const hips = this.bones.get('Hips')!

    this.restoreBaseline()

    // ---- 1. pin the hip joint to the seat --------------------------------------------------
    this.characterModel.position.set(0, 0, 0)
    modelRoot.updateMatrixWorld(true)
    frame.updateWorldMatrix(true, false)
    hips.getWorldPosition(_a)
    const wantHips = frame.localToWorld(_b.set(pose.hips[0], pose.hips[1], pose.hips[2]))
    _c.copy(wantHips).sub(_a)
    modelRoot.getWorldQuaternion(_q1).invert()
    _c.applyQuaternion(_q1)
    this.characterModel.position.copy(_c)
    modelRoot.updateMatrixWorld(true)

    // ---- 2. torso pitch about the vehicle's right axis (forward lean = top moves toward -Z) ---
    const frameQ = frame.getWorldQuaternion(new THREE.Quaternion())
    const right = new THREE.Vector3(1, 0, 0).applyQuaternion(frameQ)
    const spine = ['Spine_01', 'Spine_02', 'Chest']
      .map(n => this.bones.get(n)).filter((b): b is THREE.Bone => !!b)
    const per = -pose.torsoLean / Math.max(1, spine.length)
    for (const bone of spine) this.rotateWorld(bone, _q3.setFromAxisAngle(right, per))

    // ---- 3. legs ----------------------------------------------------------------------------
    const forward = new THREE.Vector3(0, 0, -1).applyQuaternion(frameQ)
    const outward = (side: 1 | -1) => new THREE.Vector3(side, 0, 0).applyQuaternion(frameQ)
    const legTarget = (side: 'L' | 'R') => {
      const t = side === 'L' ? pose.footL : pose.footR
      const out = new THREE.Vector3(t[0], t[1], t[2])
      if (pose.pedal) {
        // crank rotates in the Y-Z plane; the two pedals are 180 degrees apart
        const ph = pedalPhase + (side === 'L' ? 0 : Math.PI)
        out.y = pose.pedal.centerY + Math.cos(ph) * pose.pedal.radius
        out.z = pose.pedal.centerZ - Math.sin(ph) * pose.pedal.radius
      }
      return frame.localToWorld(out)
    }
    if (this.legL) this.solveTwoBone(this.legL, legTarget('L'), forward.clone().addScaledVector(outward(-1), pose.kneeOut))
    if (this.legR) this.solveTwoBone(this.legR, legTarget('R'), forward.clone().addScaledVector(outward(1), pose.kneeOut))

    // ---- 4. arms ----------------------------------------------------------------------------
    const handL = frame.localToWorld(new THREE.Vector3(...pose.handL))
    const handR = frame.localToWorld(new THREE.Vector3(...pose.handR))
    const down = new THREE.Vector3(0, -1, 0)
    if (this.armL) this.solveTwoBone(this.armL, handL, outward(-1).addScaledVector(down, 0.6).addScaledVector(forward, -0.3))
    if (this.armR) this.solveTwoBone(this.armR, handR, outward(1).addScaledVector(down, 0.6).addScaledVector(forward, -0.3))

    // ---- 5. level the feet: toes point along the vehicle's forward axis, slightly down -------
    for (const [foot, toe] of [['Foot_L', 'Toe_L'], ['Foot_R', 'Toe_R']] as const) {
      const f = this.bones.get(foot), t = this.bones.get(toe)
      if (!f || !t) continue
      f.getWorldPosition(_a); t.getWorldPosition(_b)
      _from.copy(_b).sub(_a).normalize()
      _to.copy(forward).addScaledVector(down, 0.15).normalize()
      this.rotateWorld(f, _q3.setFromUnitVectors(_from, _to))
    }
  }

  private restoreBaseline(): void {
    for (const [bone, q] of this.baseline) bone.quaternion.copy(q)
    this.characterModel.updateMatrixWorld(true)
  }

  /** Apply a world-space rotation `q` to `bone` (swing about the bone's own world position). */
  private rotateWorld(bone: THREE.Bone, q: THREE.Quaternion): void {
    bone.updateWorldMatrix(true, false)
    bone.getWorldQuaternion(_q1)
    _q1.premultiply(q)
    if (bone.parent) {
      bone.parent.getWorldQuaternion(_q2).invert()
      _q1.premultiply(_q2)
    }
    bone.quaternion.copy(_q1)
    bone.updateMatrixWorld(true)
  }

  /** Analytic two-bone IK: move limb.end to `target`; the middle joint bends toward `pole`. */
  private solveTwoBone(limb: Limb, target: THREE.Vector3, poleDir: THREE.Vector3): void {
    limb.root.updateWorldMatrix(true, true)
    const A = limb.root.getWorldPosition(new THREE.Vector3())
    const B = limb.mid.getWorldPosition(new THREE.Vector3())
    const C = limb.end.getWorldPosition(new THREE.Vector3())
    const l1 = A.distanceTo(B), l2 = B.distanceTo(C)
    const toT = target.clone().sub(A)
    let d = toT.length()
    if (d < 1e-4) return
    const u = toT.clone().divideScalar(d)
    d = Math.min(Math.max(d, Math.abs(l1 - l2) + 1e-3), l1 + l2 - 1e-3)
    const along = (l1 * l1 - l2 * l2 + d * d) / (2 * d)
    const h = Math.sqrt(Math.max(l1 * l1 - along * along, 0))
    const pole = poleDir.clone().addScaledVector(u, -poleDir.dot(u))
    if (pole.lengthSq() < 1e-6) pole.set(0, 0, -1).addScaledVector(u, u.z)
    pole.normalize()
    const K = A.clone().addScaledVector(u, along).addScaledVector(pole, h)

    // root: swing (A->B) onto (A->K)
    this.rotateWorld(limb.root, _q3.setFromUnitVectors(B.clone().sub(A).normalize(), K.clone().sub(A).normalize()))
    // mid: swing (B'->C') onto (B'->target)
    const B2 = limb.mid.getWorldPosition(new THREE.Vector3())
    const C2 = limb.end.getWorldPosition(new THREE.Vector3())
    this.rotateWorld(limb.mid, _q3.setFromUnitVectors(C2.sub(B2).normalize(), target.clone().sub(B2).normalize()))
  }
}
