import * as THREE from 'three'
import type { Vec3Tuple } from './MissionTypes'

export type MarkerKind =
  | 'main_start'
  | 'side_start'
  | 'event_start'
  | 'objective'
  | 'interact'
  | 'collectible'
  | 'enemy_target'

interface PooledMarker {
  id: string
  kind: MarkerKind
  mesh: THREE.Group
  baseY: number
  phase: number
}

/**
 * Lightweight pooled 3D world markers (unlit emissive rings/crates/pillars).
 * Uses zero shadow-casting lights to protect Intel UHD frame times.
 */
export class MissionWorldMarkers {
  public readonly group = new THREE.Group()

  private markers = new Map<string, PooledMarker>()
  private elapsed = 0

  private readonly ringGeo = new THREE.RingGeometry(0.65, 0.95, 24)
  private readonly beamGeo = new THREE.CylinderGeometry(0.18, 0.42, 7.0, 12, 1, true)
  private readonly boxGeo = new THREE.BoxGeometry(0.45, 0.45, 0.45)
  private readonly diamondGeo = new THREE.OctahedronGeometry(0.36, 0)

  private readonly materials: Record<MarkerKind, THREE.MeshBasicMaterial> = {
    main_start: new THREE.MeshBasicMaterial({
      color: 0xffb703,
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
    side_start: new THREE.MeshBasicMaterial({
      color: 0x00bbf9,
      transparent: true,
      opacity: 0.65,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
    event_start: new THREE.MeshBasicMaterial({
      color: 0xff595e,
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
    objective: new THREE.MeshBasicMaterial({
      color: 0x00f5d4,
      transparent: true,
      opacity: 0.75,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
    interact: new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.8,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
    collectible: new THREE.MeshBasicMaterial({
      color: 0xffd166,
      transparent: false,
    }),
    enemy_target: new THREE.MeshBasicMaterial({
      color: 0xff595e,
      transparent: true,
      opacity: 0.8,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  }

  constructor() {
    this.group.name = 'MissionWorldMarkers'
    this.ringGeo.rotateX(-Math.PI / 2)
  }

  public setMarker(id: string, kind: MarkerKind, pos: Vec3Tuple): void {
    this.removeMarker(id)

    const root = new THREE.Group()
    root.name = `Marker_${id}`
    root.position.set(pos.x, pos.y, pos.z)

    const mat = this.materials[kind]

    if (kind === 'collectible') {
      const crate = new THREE.Mesh(this.boxGeo, mat)
      crate.position.y = 0.55
      crate.castShadow = false
      crate.receiveShadow = false
      root.add(crate)

      const ring = new THREE.Mesh(this.ringGeo, this.materials.objective)
      ring.position.y = 0.08
      ring.scale.setScalar(0.85)
      root.add(ring)
    } else if (kind === 'interact') {
      const diamond = new THREE.Mesh(this.diamondGeo, mat)
      diamond.position.y = 1.65
      root.add(diamond)

      const ring = new THREE.Mesh(this.ringGeo, mat)
      ring.position.y = 0.08
      root.add(ring)

      const beam = new THREE.Mesh(this.beamGeo, mat)
      beam.position.y = 3.55
      root.add(beam)
    } else if (kind === 'enemy_target') {
      const ring = new THREE.Mesh(this.ringGeo, mat)
      ring.position.y = 0.08
      ring.scale.setScalar(0.85)
      root.add(ring)
    } else {
      const ring = new THREE.Mesh(this.ringGeo, mat)
      ring.position.y = 0.08
      root.add(ring)

      const beam = new THREE.Mesh(this.beamGeo, mat)
      beam.position.y = 3.55
      root.add(beam)
    }

    this.group.add(root)
    this.markers.set(id, {
      id,
      kind,
      mesh: root,
      baseY: pos.y,
      phase: Math.random() * Math.PI * 2,
    })
  }

  public removeMarker(id: string): void {
    const existing = this.markers.get(id)
    if (existing) {
      this.group.remove(existing.mesh)
      this.markers.delete(id)
    }
  }

  public clearPrefix(prefix: string): void {
    for (const id of Array.from(this.markers.keys())) {
      if (id.startsWith(prefix)) {
        this.removeMarker(id)
      }
    }
  }

  public update(dt: number): void {
    this.elapsed += dt
    for (const m of this.markers.values()) {
      const pulse = 1 + Math.sin(this.elapsed * 3.0 + m.phase) * 0.1
      if (m.kind === 'collectible' || m.kind === 'interact') {
        const item = m.mesh.children[0]
        if (item) {
          item.rotation.y += dt * 1.6
          const baseH = m.kind === 'collectible' ? 0.55 : 1.65
          item.position.y = baseH + Math.sin(this.elapsed * 2.5 + m.phase) * 0.12
        }
      } else {
        const ring = m.mesh.children[0]
        if (ring) {
          ring.scale.setScalar(pulse)
        }
      }
    }
  }

  public dispose(): void {
    this.ringGeo.dispose()
    this.beamGeo.dispose()
    this.boxGeo.dispose()
    this.diamondGeo.dispose()
    for (const mat of Object.values(this.materials)) {
      mat.dispose()
    }
    this.markers.clear()
  }
}
