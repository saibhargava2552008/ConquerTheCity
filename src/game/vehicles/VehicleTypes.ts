import * as THREE from 'three'
import type { AssetId } from '../world/AssetLoader'

export type VehicleType = 'auto_rickshaw' | 'scooter' | 'delivery_bicycle'

export type Vec3Tuple = readonly [number, number, number]

/**
 * Riding pose authored in the vehicle BODY frame (forward = -Z, up = +Y, right = +X, so the rider's
 * LEFT side is -X and RIGHT side is +X; origin on the
 * ground under the vehicle centre). Measured from the GLB meshes (seat top, footboard, grips, pedals).
 */
export interface RiderPose {
  hips: Vec3Tuple // hip joint (pelvis) position
  footL: Vec3Tuple // ankle target, left foot
  footR: Vec3Tuple // ankle target, right foot
  handL: Vec3Tuple // wrist target, left hand
  handR: Vec3Tuple // wrist target, right hand
  torsoLean: number // forward pitch of the spine in radians
  kneeOut: number // sideways knee splay (0 = knees straight forward)
  /** Bicycle crank: pedals orbit this centre (Y/Z in body frame) with this radius. */
  pedal?: { centerY: number; centerZ: number; radius: number }
}

export interface VehicleHandlingConfig {
  type: VehicleType
  displayName: string
  assetId: AssetId
  maxForwardSpeed: number // m/s
  maxReverseSpeed: number // m/s
  acceleration: number // m/s²
  reverseAcceleration: number // m/s²
  brakingDecel: number // m/s²
  coastingDecel: number // m/s²
  handbrakeDecel: number // m/s²
  steerSpeed: number // rad/s
  maxSteerAngle: number // rad
  steerReturnSpeed: number // rad/s
  leanMultiplier: number // banking roll on turns
  wheelRadius: number // meters for wheel rotation
  halfWidth: number
  halfLength: number
  height: number
  seatOffset: THREE.Vector3
  /** GLB mount: yaw (radians) and offset so the model faces -Z and its wheels touch y=0. */
  modelYaw: number
  modelOffset: THREE.Vector3
  riderPose: RiderPose
  exitOffset: THREE.Vector3
  hasReverse: boolean
  cameraDistance: number
  cameraHeight: number
}

export const VEHICLE_CONFIGS: Record<VehicleType, VehicleHandlingConfig> = {
  auto_rickshaw: {
    type: 'auto_rickshaw',
    displayName: 'Auto-Rickshaw',
    assetId: 'prop_auto_rickshaw',
    maxForwardSpeed: 12.5, // ~45 km/h
    maxReverseSpeed: 3.5, // ~12 km/h
    acceleration: 6.8,
    reverseAcceleration: 3.2,
    brakingDecel: 15.0,
    coastingDecel: 3.5,
    handbrakeDecel: 24.0,
    steerSpeed: 3.2,
    maxSteerAngle: 0.62, // ~35 deg
    steerReturnSpeed: 4.8,
    leanMultiplier: 0.04, // subtle body roll
    wheelRadius: 0.28,
    halfWidth: 0.70,
    halfLength: 1.45,
    height: 1.70,
    seatOffset: new THREE.Vector3(0, 0.48, -0.15),
    // GLB faces +Z, is centred 0.98 m behind its origin and extends 0.89 m below it.
    modelYaw: Math.PI,
    modelOffset: new THREE.Vector3(0, 0.89, -0.98),
    riderPose: {
      // The GLB has no steering geometry: seat the driver on the front of the bench, directly behind
      // the windshield, with feet down against the dash and hands on an imaginary bar at chest height.
      hips: [0, 0.9, 0.2], // bench top 0.94 m, bench z -0.48..0.97
      footL: [-0.2, 0.64, -0.45],
      footR: [0.2, 0.64, -0.45],
      handL: [-0.22, 1.22, -0.3],
      handR: [0.22, 1.22, -0.3],
      torsoLean: 0.18,
      kneeOut: 0.25,
    },
    exitOffset: new THREE.Vector3(-1.35, 0, -0.15),
    hasReverse: true,
    cameraDistance: 6.2,
    cameraHeight: 2.2,
  },
  scooter: {
    type: 'scooter',
    displayName: 'Scooter',
    assetId: 'prop_indian_scooter_01',
    maxForwardSpeed: 15.0, // ~54 km/h
    maxReverseSpeed: 1.8, // ~6 km/h (gentle pushback)
    acceleration: 8.5,
    reverseAcceleration: 1.6,
    brakingDecel: 18.0,
    coastingDecel: 3.8,
    handbrakeDecel: 20.0,
    steerSpeed: 3.5,
    maxSteerAngle: 0.54, // ~31 deg
    steerReturnSpeed: 5.5,
    leanMultiplier: 0.22, // prominent 2-wheeler lean
    wheelRadius: 0.25,
    halfWidth: 0.40,
    halfLength: 0.90,
    height: 1.15,
    seatOffset: new THREE.Vector3(0, 0.55, -0.10),
    modelYaw: 0,
    modelOffset: new THREE.Vector3(0, 0, 0),
    riderPose: {
      hips: [0, 0.86, 0.12], // seat top 0.74 m, seat z -0.05..0.6
      footL: [-0.17, 0.31, -0.12], // footboard top ~0.22 m
      footR: [0.17, 0.31, -0.12],
      handL: [-0.27, 1.02, -0.42], // handlebar grips
      handR: [0.27, 1.02, -0.42],
      torsoLean: 0.36,
      kneeOut: 0.2,
    },
    exitOffset: new THREE.Vector3(-0.95, 0, -0.10),
    hasReverse: true,
    cameraDistance: 5.0,
    cameraHeight: 1.8,
  },
  delivery_bicycle: {
    type: 'delivery_bicycle',
    displayName: 'Delivery Bicycle',
    assetId: 'prop_delivery_bicycle_01',
    maxForwardSpeed: 6.5, // ~23 km/h
    maxReverseSpeed: 0.0, // no reverse on bicycle
    acceleration: 3.8, // pedal cadence
    reverseAcceleration: 0.0,
    brakingDecel: 12.0,
    coastingDecel: 2.2,
    handbrakeDecel: 14.0,
    steerSpeed: 3.8,
    maxSteerAngle: 0.58,
    steerReturnSpeed: 5.0,
    leanMultiplier: 0.16, // bicycle lean
    wheelRadius: 0.32,
    halfWidth: 0.35,
    halfLength: 0.90,
    height: 1.10,
    seatOffset: new THREE.Vector3(0, 0.65, -0.15),
    modelYaw: 0,
    modelOffset: new THREE.Vector3(0, 0, 0),
    riderPose: {
      hips: [0, 0.93, 0.14], // saddle top 0.83 m
      footL: [-0.1, 0.3, 0.12], // overwritten each frame by the pedal crank
      footR: [0.1, 0.3, 0.12],
      handL: [-0.24, 0.98, -0.45], // handlebar grips
      handR: [0.24, 0.98, -0.45],
      torsoLean: 0.62,
      kneeOut: 0.05,
      pedal: { centerY: 0.33, centerZ: 0.12, radius: 0.17 },
    },
    exitOffset: new THREE.Vector3(-0.85, 0, -0.15),
    hasReverse: false,
    cameraDistance: 4.6,
    cameraHeight: 1.7,
  },
}

export interface VehicleDrivingState {
  velocity: THREE.Vector3
  speed: number // m/s
  speedKmh: number
  steerAngle: number // rad
  leanAngle: number // rad
  inReverse: boolean
  isHandbraking: boolean
  isGrounded: boolean
}
