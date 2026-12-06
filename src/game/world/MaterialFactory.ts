import * as THREE from 'three'

/**
 * Procedural material and texture factory for Conquer The City (Seaview Town).
 * Generates optimized, shared textures and materials so zero external assets are required,
 * maintaining high performance (60+ FPS) on Intel integrated graphics and mobile.
 */
export class MaterialFactory {
  private textures: THREE.Texture[] = []
  private materials: Map<string, THREE.Material> = new Map()

  // Shared geometries for performance & draw-call optimization
  public readonly boxGeometry = new THREE.BoxGeometry(1, 1, 1)
  public readonly planeGeometry = new THREE.PlaneGeometry(1, 1)
  public readonly cylinderGeometry = new THREE.CylinderGeometry(1, 1, 1, 12)
  public readonly coneGeometry = new THREE.ConeGeometry(1, 1, 8)
  public readonly sphereGeometry = new THREE.SphereGeometry(1, 10, 8)

  private pseudoNoise(x: number, y: number, seed = 13): number {
    const n = Math.sin(x * 12.9898 + y * 78.233 + seed * 37.719) * 43758.5453
    return n - Math.floor(n)
  }

  private createNormalAndRoughnessMaps(
    size: number,
    heightFn: (u: number, v: number, ix: number, iy: number) => number,
    normalStrength: number,
    roughMin: number,
    roughMax: number,
    repeatX = 1,
    repeatY = 1
  ): { normalMap: THREE.DataTexture; roughnessMap: THREE.DataTexture } {
    const heights = new Float32Array(size * size)
    for (let y = 0; y < size; y++) {
      const v = y / size
      for (let x = 0; x < size; x++) {
        heights[y * size + x] = heightFn(x / size, v, x, y)
      }
    }

    const normalData = new Uint8Array(size * size * 4)
    const roughData = new Uint8Array(size * size * 4)

    for (let y = 0; y < size; y++) {
      const ym = (y - 1 + size) % size
      const yp = (y + 1) % size
      for (let x = 0; x < size; x++) {
        const xm = (x - 1 + size) % size
        const xp = (x + 1) % size
        const hL = heights[y * size + xm]
        const hR = heights[y * size + xp]
        const hD = heights[ym * size + x]
        const hU = heights[yp * size + x]

        const dx = (hL - hR) * normalStrength
        const dy = (hD - hU) * normalStrength
        const invLen = 1 / Math.hypot(dx, dy, 1)

        const idx = (y * size + x) * 4
        normalData[idx] = Math.round((dx * invLen * 0.5 + 0.5) * 255)
        normalData[idx + 1] = Math.round((dy * invLen * 0.5 + 0.5) * 255)
        normalData[idx + 2] = Math.round((invLen * 0.5 + 0.5) * 255)
        normalData[idx + 3] = 255

        const r = Math.max(0, Math.min(1, roughMin + (1 - heights[y * size + x]) * (roughMax - roughMin)))
        const rv = Math.round(r * 255)
        roughData[idx] = rv
        roughData[idx + 1] = rv
        roughData[idx + 2] = rv
        roughData[idx + 3] = 255
      }
    }

    const normalMap = new THREE.DataTexture(normalData, size, size, THREE.RGBAFormat)
    normalMap.wrapS = THREE.RepeatWrapping
    normalMap.wrapT = THREE.RepeatWrapping
    normalMap.repeat.set(repeatX, repeatY)
    normalMap.needsUpdate = true

    const roughnessMap = new THREE.DataTexture(roughData, size, size, THREE.RGBAFormat)
    roughnessMap.wrapS = THREE.RepeatWrapping
    roughnessMap.wrapT = THREE.RepeatWrapping
    roughnessMap.repeat.set(repeatX, repeatY)
    roughnessMap.needsUpdate = true

    this.textures.push(normalMap, roughnessMap)
    return { normalMap, roughnessMap }
  }

  /**
   * Generates an asphalt road texture with yellow center lines and white road markings
   */
  public getRoadMaterial(): THREE.MeshStandardMaterial {
    const key = 'road'
    if (this.materials.has(key)) return this.materials.get(key) as THREE.MeshStandardMaterial

    const canvas = document.createElement('canvas')
    canvas.width = 512
    canvas.height = 512
    const ctx = canvas.getContext('2d')!

    // Dark coastal asphalt base
    ctx.fillStyle = '#22262c'
    ctx.fillRect(0, 0, 512, 512)

    // Subtle aggregate grain & weathered tire-track variation
    for (let i = 0; i < 4500; i++) {
      const rx = this.pseudoNoise(i, 1, 11) * 512
      const ry = this.pseudoNoise(i, 2, 17) * 512
      ctx.fillStyle = i % 3 === 0 ? 'rgba(0, 0, 0, 0.12)' : 'rgba(255, 255, 255, 0.045)'
      ctx.fillRect(rx, ry, 2, 2)
    }
    ctx.fillStyle = 'rgba(10, 12, 16, 0.18)'
    ctx.fillRect(130, 0, 52, 512)
    ctx.fillRect(330, 0, 52, 512)

    // Yellow double center line
    ctx.fillStyle = '#e6b81e'
    ctx.fillRect(250, 0, 4, 512)
    ctx.fillRect(258, 0, 4, 512)

    // White dashed outer lane markers
    ctx.fillStyle = '#e4e7eb'
    for (let y = 0; y < 512; y += 64) {
      ctx.fillRect(100, y + 10, 8, 36)
      ctx.fillRect(404, y + 10, 8, 36)
    }

    const texture = new THREE.CanvasTexture(canvas)
    texture.wrapS = THREE.RepeatWrapping
    texture.wrapT = THREE.RepeatWrapping
    texture.repeat.set(1, 4)
    texture.colorSpace = THREE.SRGBColorSpace
    this.textures.push(texture)

    const { normalMap, roughnessMap } = this.createNormalAndRoughnessMaps(
      256,
      (u, _v, ix, iy) => {
        const pebble = this.pseudoNoise(ix, iy, 23) * 0.7 + this.pseudoNoise(ix >> 1, iy >> 1, 31) * 0.3
        const trackWear = (u > 0.25 && u < 0.36) || (u > 0.64 && u < 0.75) ? -0.15 : 0
        return Math.max(0, Math.min(1, pebble + trackWear))
      },
      1.6,
      0.72,
      0.94,
      1,
      4
    )

    const mat = new THREE.MeshStandardMaterial({
      map: texture,
      normalMap,
      normalScale: new THREE.Vector2(0.45, 0.45),
      roughnessMap,
      roughness: 0.92,
      metalness: 0.05,
    })
    this.materials.set(key, mat)
    return mat
  }

  /**
   * Sidewalk concrete paving with subtle weathering and slab joints
   */
  public getSidewalkMaterial(): THREE.MeshStandardMaterial {
    const key = 'sidewalk'
    if (this.materials.has(key)) return this.materials.get(key) as THREE.MeshStandardMaterial

    const canvas = document.createElement('canvas')
    canvas.width = 256
    canvas.height = 256
    const ctx = canvas.getContext('2d')!

    ctx.fillStyle = '#bcc2c7'
    ctx.fillRect(0, 0, 256, 256)

    for (let i = 0; i < 2200; i++) {
      const rx = this.pseudoNoise(i, 3, 41) * 256
      const ry = this.pseudoNoise(i, 4, 43) * 256
      ctx.fillStyle = i % 2 === 0 ? 'rgba(90, 96, 104, 0.08)' : 'rgba(255, 255, 255, 0.07)'
      ctx.fillRect(rx, ry, 3, 3)
    }

    // Grid lines for concrete paving slabs
    ctx.strokeStyle = '#8b949e'
    ctx.lineWidth = 4
    ctx.strokeRect(2, 2, 252, 252)
    ctx.beginPath()
    ctx.moveTo(128, 0)
    ctx.lineTo(128, 256)
    ctx.moveTo(0, 128)
    ctx.lineTo(256, 128)
    ctx.stroke()

    const texture = new THREE.CanvasTexture(canvas)
    texture.wrapS = THREE.RepeatWrapping
    texture.wrapT = THREE.RepeatWrapping
    texture.colorSpace = THREE.SRGBColorSpace
    this.textures.push(texture)

    const { normalMap, roughnessMap } = this.createNormalAndRoughnessMaps(
      256,
      (_u, _v, ix, iy) => {
        const edge = ix < 4 || ix > 251 || iy < 4 || iy > 251 || Math.abs(ix - 128) < 3 || Math.abs(iy - 128) < 3
        const grain = this.pseudoNoise(ix, iy, 53) * 0.4 + this.pseudoNoise(ix >> 2, iy >> 2, 59) * 0.6
        return edge ? 0.15 : 0.45 + grain * 0.45
      },
      1.8,
      0.78,
      0.95
    )

    const mat = new THREE.MeshStandardMaterial({
      map: texture,
      normalMap,
      normalScale: new THREE.Vector2(0.4, 0.4),
      roughnessMap,
      roughness: 0.92,
      metalness: 0.03,
    })
    this.materials.set(key, mat)
    return mat
  }

  /**
   * Seamless Animated Coastal Ocean Material (world-space dual scrolling wave normals,
   * coastal turquoise-to-deep-azure gradient, Schlick Fresnel sky reflection, and shoreline surf)
   */
  public getOceanMaterial(): THREE.MeshStandardMaterial {
    const key = 'ocean_water'
    if (this.materials.has(key)) return this.materials.get(key) as THREE.MeshStandardMaterial

    const { normalMap, roughnessMap } = this.createNormalAndRoughnessMaps(
      256,
      (u, v) => {
        const w1 = Math.sin((u * 3.0 + v * 2.0) * Math.PI * 2.0) * 0.35
        const w2 = Math.cos((u * 5.0 - v * 4.0) * Math.PI * 2.0) * 0.25
        const w3 = Math.sin((u * 9.0 + v * 7.0) * Math.PI * 2.0) * 0.15
        return 0.5 + (w1 + w2 + w3) * 0.55
      },
      2.2,
      0.08,
      0.22
    )

    const mat = new THREE.MeshStandardMaterial({
      color: 0x168aad,
      normalMap,
      normalScale: new THREE.Vector2(0.55, 0.55),
      roughnessMap,
      roughness: 0.14,
      metalness: 0.15,
      envMapIntensity: 1.15,
      transparent: true,
      opacity: 0.94,
    })

    const uniforms = { uOceanTime: { value: 0 } }
    mat.userData.oceanUniforms = uniforms
    mat.onBeforeCompile = shader => {
      shader.uniforms.uOceanTime = uniforms.uOceanTime
      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          `#include <common>
           varying vec3 vOceanWorldPos;`
        )
        .replace(
          '#include <worldpos_vertex>',
          `#include <worldpos_vertex>
           vOceanWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;`
        )
      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
           uniform float uOceanTime;
           varying vec3 vOceanWorldPos;`
        )
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
           float shoreDist = clamp((-55.0 - vOceanWorldPos.x) / 65.0, 0.0, 1.0);
           vec3 shallowCol = vec3(0.16, 0.68, 0.66);
           vec3 midCol = vec3(0.05, 0.45, 0.60);
           vec3 deepCol = vec3(0.02, 0.24, 0.42);
           vec3 waterCol = mix(shallowCol, midCol, smoothstep(0.0, 0.35, shoreDist));
           waterCol = mix(waterCol, deepCol, smoothstep(0.35, 1.0, shoreDist));
           float swell = sin(vOceanWorldPos.x * 0.22 + vOceanWorldPos.z * 0.08 + uOceanTime * 1.15) * 0.5 + 0.5;
           float foamBand = smoothstep(0.12, 0.0, shoreDist) * (0.45 + 0.55 * sin(vOceanWorldPos.x * 0.9 + uOceanTime * 2.1 + sin(vOceanWorldPos.z * 0.25)));
           waterCol = mix(waterCol, vec3(0.88, 0.96, 0.98), clamp(foamBand * 0.55, 0.0, 0.75));
           waterCol += vec3(0.02, 0.04, 0.05) * swell;
           diffuseColor.rgb = waterCol;`
        )
        .replace(
          '#include <normal_fragment_maps>',
          `vec2 wuv1 = vOceanWorldPos.xz * 0.065 + vec2(uOceanTime * 0.028, uOceanTime * 0.016);
           vec2 wuv2 = vOceanWorldPos.xz * 0.135 + vec2(-uOceanTime * 0.019, uOceanTime * 0.031);
           vec3 mapN1 = texture2D(normalMap, wuv1).xyz * 2.0 - 1.0;
           vec3 mapN2 = texture2D(normalMap, wuv2).xyz * 2.0 - 1.0;
           vec3 mapN = normalize(vec3((mapN1.xy + mapN2.xy) * normalScale, 1.0));
           normal = normalize(normal + vec3(mapN.x, 0.0, mapN.y) * 0.45);`
        )
        .replace(
          '#include <dithering_fragment>',
          `vec3 viewDirW = normalize(cameraPosition - vOceanWorldPos);
           float fresnel = pow(1.0 - max(dot(normalize(vNormal), viewDirW), 0.0), 4.0);
           gl_FragColor.rgb = mix(gl_FragColor.rgb, vec3(0.72, 0.86, 0.93), clamp(fresnel * 0.55, 0.0, 0.55));
           #include <dithering_fragment>`
        )
    }

    const startMs = performance.now()
    const origBeforeRender = mat.onBeforeRender
    mat.onBeforeRender = function (renderer, scene, camera, geometry, object, group) {
      uniforms.uOceanTime.value = (performance.now() - startMs) * 0.001
      if (origBeforeRender) origBeforeRender.call(this, renderer, scene, camera, geometry, object, group)
    }

    this.materials.set(key, mat)
    return mat
  }

  /**
   * Warm coastal sand beach material with gentle ripples
   */
  public getSandMaterial(): THREE.MeshStandardMaterial {
    const key = 'beach_sand'
    if (this.materials.has(key)) return this.materials.get(key) as THREE.MeshStandardMaterial

    const canvas = document.createElement('canvas')
    canvas.width = 256
    canvas.height = 256
    const ctx = canvas.getContext('2d')!

    // Warm golden sand
    ctx.fillStyle = '#e6c280'
    ctx.fillRect(0, 0, 256, 256)

    // Sand grain flecks
    ctx.fillStyle = 'rgba(212, 163, 89, 0.5)'
    for (let i = 0; i < 3000; i++) {
      ctx.fillRect(Math.random() * 256, Math.random() * 256, 2, 2)
    }
    ctx.fillStyle = 'rgba(255, 243, 204, 0.4)'
    for (let i = 0; i < 2000; i++) {
      ctx.fillRect(Math.random() * 256, Math.random() * 256, 1, 1)
    }

    // Gentle wave drift streaks
    ctx.strokeStyle = 'rgba(196, 146, 74, 0.25)'
    ctx.lineWidth = 2
    for (let y = 16; y < 256; y += 32) {
      ctx.beginPath()
      ctx.moveTo(0, y)
      ctx.lineTo(256, y + 6)
      ctx.stroke()
    }

    const texture = new THREE.CanvasTexture(canvas)
    texture.wrapS = THREE.RepeatWrapping
    texture.wrapT = THREE.RepeatWrapping
    texture.repeat.set(8, 8)
    texture.colorSpace = THREE.SRGBColorSpace
    this.textures.push(texture)

    const { normalMap, roughnessMap } = this.createNormalAndRoughnessMaps(
      256,
      (u, v, ix, iy) => {
        const ripple = Math.sin((u * 6.0 + v * 1.5) * Math.PI * 2.0) * 0.35 + 0.5
        const grain = this.pseudoNoise(ix, iy, 71) * 0.3
        return Math.max(0, Math.min(1, ripple * 0.7 + grain))
      },
      1.7,
      0.84,
      0.98,
      8,
      8
    )

    const mat = new THREE.MeshStandardMaterial({
      map: texture,
      normalMap,
      normalScale: new THREE.Vector2(0.45, 0.45),
      roughnessMap,
      roughness: 0.95,
      metalness: 0.0,
    })
    this.materials.set(key, mat)
    return mat
  }

  /**
   * Authentic Indian red clay Mangalore roof tiles
   */
  public getTerracottaRoofMaterial(): THREE.MeshStandardMaterial {
    const key = 'terracotta_roof'
    if (this.materials.has(key)) return this.materials.get(key) as THREE.MeshStandardMaterial

    const canvas = document.createElement('canvas')
    canvas.width = 256
    canvas.height = 256
    const ctx = canvas.getContext('2d')!

    // Warm terracotta base
    ctx.fillStyle = '#b7410e'
    ctx.fillRect(0, 0, 256, 256)

    // Curved clay tiles horizontal rows
    const tileH = 24
    const tileW = 32
    for (let y = 0; y < 256; y += tileH) {
      const shift = ((y / tileH) % 2 === 0) ? 0 : tileW / 2
      for (let x = -tileW; x < 256 + tileW; x += tileW) {
        // Tile body
        ctx.fillStyle = '#c84b16'
        ctx.fillRect(x + shift + 2, y + 2, tileW - 4, tileH - 4)

        // Shadow under lip
        ctx.fillStyle = '#802604'
        ctx.fillRect(x + shift + 2, y + tileH - 3, tileW - 4, 3)

        // Highlight ridge
        ctx.fillStyle = '#e06228'
        ctx.fillRect(x + shift + 4, y + 3, tileW - 8, 2)
      }
    }

    const texture = new THREE.CanvasTexture(canvas)
    texture.wrapS = THREE.RepeatWrapping
    texture.wrapT = THREE.RepeatWrapping
    texture.repeat.set(2, 2)
    this.textures.push(texture)

    const mat = new THREE.MeshStandardMaterial({
      map: texture,
      roughness: 0.85,
      metalness: 0.05,
    })
    this.materials.set(key, mat)
    return mat
  }

  /**
   * Whitewashed lime plaster and pastel coastal stucco (Goan / Konkan / Kerala aesthetic)
   */
  public getStuccoMaterial(baseColorHex = '#f7ede2', accentBorderHex?: string): THREE.MeshStandardMaterial {
    const key = `stucco_${baseColorHex}_${accentBorderHex || 'none'}`
    if (this.materials.has(key)) return this.materials.get(key) as THREE.MeshStandardMaterial

    const canvas = document.createElement('canvas')
    canvas.width = 256
    canvas.height = 256
    const ctx = canvas.getContext('2d')!

    ctx.fillStyle = baseColorHex
    ctx.fillRect(0, 0, 256, 256)

    // Stucco texture specks
    ctx.fillStyle = 'rgba(0, 0, 0, 0.04)'
    for (let i = 0; i < 2000; i++) {
      ctx.fillRect(Math.random() * 256, Math.random() * 256, 2, 2)
    }

    // Optional decorative coastal border molding
    if (accentBorderHex) {
      ctx.fillStyle = accentBorderHex
      ctx.fillRect(0, 0, 256, 12)
      ctx.fillRect(0, 244, 256, 12)
      ctx.fillRect(0, 0, 12, 256)
      ctx.fillRect(244, 0, 12, 256)
    }

    const texture = new THREE.CanvasTexture(canvas)
    texture.wrapS = THREE.RepeatWrapping
    texture.wrapT = THREE.RepeatWrapping
    this.textures.push(texture)

    const mat = new THREE.MeshStandardMaterial({
      map: texture,
      roughness: 0.9,
      metalness: 0.02,
    })
    this.materials.set(key, mat)
    return mat
  }

  /**
   * Weathered timber wood (for jetties, fishing piers, dock posts)
   */
  public getTimberWoodMaterial(): THREE.MeshStandardMaterial {
    const key = 'timber_wood'
    if (this.materials.has(key)) return this.materials.get(key) as THREE.MeshStandardMaterial

    const canvas = document.createElement('canvas')
    canvas.width = 256
    canvas.height = 256
    const ctx = canvas.getContext('2d')!

    ctx.fillStyle = '#6b533f'
    ctx.fillRect(0, 0, 256, 256)

    // Wood grain planks
    ctx.strokeStyle = '#4a3828'
    ctx.lineWidth = 3
    for (let x = 0; x < 256; x += 32) {
      ctx.strokeRect(x, 0, 32, 256)
      // Salt weathering lines
      ctx.fillStyle = 'rgba(255, 255, 255, 0.08)'
      ctx.fillRect(x + 4, 0, 6, 256)
    }

    const texture = new THREE.CanvasTexture(canvas)
    texture.wrapS = THREE.RepeatWrapping
    texture.wrapT = THREE.RepeatWrapping
    texture.repeat.set(1, 3)
    this.textures.push(texture)

    const mat = new THREE.MeshStandardMaterial({
      map: texture,
      roughness: 0.9,
      metalness: 0.05,
    })
    this.materials.set(key, mat)
    return mat
  }

  /**
   * Coconut Palm Tree Trunk Material
   */
  public getPalmTrunkMaterial(): THREE.MeshStandardMaterial {
    const key = 'palm_trunk'
    if (this.materials.has(key)) return this.materials.get(key) as THREE.MeshStandardMaterial

    const canvas = document.createElement('canvas')
    canvas.width = 128
    canvas.height = 256
    const ctx = canvas.getContext('2d')!

    ctx.fillStyle = '#7a5a40'
    ctx.fillRect(0, 0, 128, 256)

    // Ringed ridges characteristic of coconut palms
    ctx.fillStyle = '#523a27'
    for (let y = 0; y < 256; y += 18) {
      ctx.fillRect(0, y, 128, 5)
      ctx.fillStyle = '#9c7755'
      ctx.fillRect(0, y + 5, 128, 2)
      ctx.fillStyle = '#523a27'
    }

    const texture = new THREE.CanvasTexture(canvas)
    texture.wrapS = THREE.RepeatWrapping
    texture.wrapT = THREE.RepeatWrapping
    texture.repeat.set(1, 4)
    this.textures.push(texture)

    const mat = new THREE.MeshStandardMaterial({
      map: texture,
      roughness: 0.95,
      metalness: 0.0,
    })
    this.materials.set(key, mat)
    return mat
  }

  /**
   * Tropical Palm Fronds / Coconut Leaves
   */
  public getPalmLeafMaterial(): THREE.MeshStandardMaterial {
    const key = 'palm_frond'
    if (this.materials.has(key)) return this.materials.get(key) as THREE.MeshStandardMaterial

    const mat = new THREE.MeshStandardMaterial({
      color: 0x2d6a4f,
      roughness: 0.7,
      metalness: 0.1,
      side: THREE.DoubleSide,
    })
    this.materials.set(key, mat)
    return mat
  }

  /**
   * Painted Indian Fishing Boat Hull (vibrant hues with waterline stripe)
   */
  public getBoatHullMaterial(hullHex = '#e63946', stripeHex = '#f4a261'): THREE.MeshStandardMaterial {
    const key = `boat_hull_${hullHex}_${stripeHex}`
    if (this.materials.has(key)) return this.materials.get(key) as THREE.MeshStandardMaterial

    const canvas = document.createElement('canvas')
    canvas.width = 256
    canvas.height = 128
    const ctx = canvas.getContext('2d')!

    ctx.fillStyle = hullHex
    ctx.fillRect(0, 0, 256, 128)

    // Waterline accent stripes
    ctx.fillStyle = stripeHex
    ctx.fillRect(0, 80, 256, 18)
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(0, 74, 256, 6)

    // Weathering
    ctx.fillStyle = 'rgba(0, 0, 0, 0.15)'
    ctx.fillRect(0, 98, 256, 30)

    const texture = new THREE.CanvasTexture(canvas)
    this.textures.push(texture)

    const mat = new THREE.MeshStandardMaterial({
      map: texture,
      roughness: 0.6,
      metalness: 0.2,
    })
    this.materials.set(key, mat)
    return mat
  }

  /**
   * Bazaar Street Market Awnings (festive striped fabric)
   */
  public getBazaarAwningMaterial(color1 = '#e76f51', color2 = '#f4a261'): THREE.MeshStandardMaterial {
    const key = `awning_${color1}_${color2}`
    if (this.materials.has(key)) return this.materials.get(key) as THREE.MeshStandardMaterial

    const canvas = document.createElement('canvas')
    canvas.width = 128
    canvas.height = 128
    const ctx = canvas.getContext('2d')!

    const stripeW = 16
    for (let x = 0; x < 128; x += stripeW * 2) {
      ctx.fillStyle = color1
      ctx.fillRect(x, 0, stripeW, 128)
      ctx.fillStyle = color2
      ctx.fillRect(x + stripeW, 0, stripeW, 128)
    }

    const texture = new THREE.CanvasTexture(canvas)
    texture.wrapS = THREE.RepeatWrapping
    texture.wrapT = THREE.RepeatWrapping
    texture.repeat.set(2, 1)
    this.textures.push(texture)

    const mat = new THREE.MeshStandardMaterial({
      map: texture,
      roughness: 0.8,
      metalness: 0.05,
      side: THREE.DoubleSide,
    })
    this.materials.set(key, mat)
    return mat
  }

  /**
   * Cobblestone / Bazaar Alley Paving
   */
  public getCobblestoneMaterial(): THREE.MeshStandardMaterial {
    const key = 'cobblestone'
    if (this.materials.has(key)) return this.materials.get(key) as THREE.MeshStandardMaterial

    const canvas = document.createElement('canvas')
    canvas.width = 256
    canvas.height = 256
    const ctx = canvas.getContext('2d')!

    ctx.fillStyle = '#6c757d'
    ctx.fillRect(0, 0, 256, 256)

    // Random stone pattern
    ctx.strokeStyle = '#495057'
    ctx.lineWidth = 3
    const stones = [
      [30, 30, 45, 30],
      [85, 25, 60, 35],
      [155, 30, 50, 30],
      [215, 25, 35, 35],
      [20, 75, 55, 35],
      [85, 70, 45, 40],
      [140, 75, 65, 35],
      [215, 70, 35, 40],
      [35, 125, 45, 35],
      [90, 120, 55, 40],
      [155, 125, 50, 35],
      [215, 120, 35, 40],
      [25, 175, 60, 35],
      [95, 170, 50, 40],
      [155, 175, 55, 35],
      [220, 170, 30, 40],
      [30, 225, 50, 25],
      [90, 220, 55, 30],
      [155, 225, 50, 25],
      [215, 220, 35, 30],
    ]

    for (const [x, y, w, h] of stones) {
      ctx.fillStyle = '#7d8590'
      ctx.fillRect(x, y, w, h)
      ctx.strokeRect(x, y, w, h)
    }

    const texture = new THREE.CanvasTexture(canvas)
    texture.wrapS = THREE.RepeatWrapping
    texture.wrapT = THREE.RepeatWrapping
    texture.repeat.set(3, 3)
    this.textures.push(texture)

    const mat = new THREE.MeshStandardMaterial({
      map: texture,
      roughness: 0.95,
      metalness: 0.05,
    })
    this.materials.set(key, mat)
    return mat
  }

  /**
   * Promenade Ornamental Sandstone & Terracotta Paving
   */
  public getPromenadeTileMaterial(): THREE.MeshStandardMaterial {
    const key = 'promenade_tile'
    if (this.materials.has(key)) return this.materials.get(key) as THREE.MeshStandardMaterial

    const canvas = document.createElement('canvas')
    canvas.width = 256
    canvas.height = 256
    const ctx = canvas.getContext('2d')!

    ctx.fillStyle = '#ddd7ce'
    ctx.fillRect(0, 0, 256, 256)

    // Warm coastal sandstone / terracotta decorative pattern
    ctx.fillStyle = '#c87d60'
    ctx.fillRect(0, 0, 128, 128)
    ctx.fillRect(128, 128, 128, 128)

    for (let i = 0; i < 1800; i++) {
      const rx = this.pseudoNoise(i, 5, 83) * 256
      const ry = this.pseudoNoise(i, 6, 89) * 256
      ctx.fillStyle = i % 2 === 0 ? 'rgba(60, 45, 35, 0.06)' : 'rgba(255, 250, 240, 0.07)'
      ctx.fillRect(rx, ry, 3, 3)
    }

    ctx.strokeStyle = '#9aa0a6'
    ctx.lineWidth = 4
    ctx.strokeRect(2, 2, 252, 252)
    ctx.beginPath()
    ctx.moveTo(128, 0)
    ctx.lineTo(128, 256)
    ctx.moveTo(0, 128)
    ctx.lineTo(256, 128)
    ctx.stroke()

    const texture = new THREE.CanvasTexture(canvas)
    texture.wrapS = THREE.RepeatWrapping
    texture.wrapT = THREE.RepeatWrapping
    texture.repeat.set(4, 4)
    texture.colorSpace = THREE.SRGBColorSpace
    this.textures.push(texture)

    const { normalMap, roughnessMap } = this.createNormalAndRoughnessMaps(
      256,
      (_u, _v, ix, iy) => {
        const grout = ix < 4 || ix > 251 || iy < 4 || iy > 251 || Math.abs(ix - 128) < 3 || Math.abs(iy - 128) < 3
        const stone = this.pseudoNoise(ix >> 1, iy >> 1, 97) * 0.4 + this.pseudoNoise(ix, iy, 101) * 0.25
        return grout ? 0.15 : 0.5 + stone
      },
      1.6,
      0.62,
      0.88,
      4,
      4
    )

    const mat = new THREE.MeshStandardMaterial({
      map: texture,
      normalMap,
      normalScale: new THREE.Vector2(0.4, 0.4),
      roughnessMap,
      roughness: 0.82,
      metalness: 0.04,
    })
    this.materials.set(key, mat)
    return mat
  }

  /**
   * Lighthouse / Monument Material (red and white bands)
   */
  public getLighthouseMaterial(): THREE.MeshStandardMaterial {
    const key = 'lighthouse_stripe'
    if (this.materials.has(key)) return this.materials.get(key) as THREE.MeshStandardMaterial

    const canvas = document.createElement('canvas')
    canvas.width = 128
    canvas.height = 256
    const ctx = canvas.getContext('2d')!

    // Alternating red and white nautical warning stripes
    const bands = 6
    const bandH = 256 / bands
    for (let i = 0; i < bands; i++) {
      ctx.fillStyle = i % 2 === 0 ? '#d90429' : '#ffffff'
      ctx.fillRect(0, i * bandH, 128, bandH)
    }

    const texture = new THREE.CanvasTexture(canvas)
    texture.wrapS = THREE.RepeatWrapping
    texture.wrapT = THREE.ClampToEdgeWrapping
    this.textures.push(texture)

    const mat = new THREE.MeshStandardMaterial({
      map: texture,
      roughness: 0.5,
      metalness: 0.1,
    })
    this.materials.set(key, mat)
    return mat
  }

  /**
   * Skyscraper / Corporate building with glowing window grids (Legacy M0 support)
   */
  public getBuildingFacadeMaterial(accentColor = '#3a86ff'): THREE.MeshStandardMaterial {
    const key = `facade_${accentColor}`
    if (this.materials.has(key)) return this.materials.get(key) as THREE.MeshStandardMaterial

    const canvas = document.createElement('canvas')
    canvas.width = 256
    canvas.height = 512
    const ctx = canvas.getContext('2d')!

    ctx.fillStyle = '#1c222e'
    ctx.fillRect(0, 0, 256, 512)

    for (let x = 0; x < 256; x += 32) {
      ctx.fillStyle = '#131720'
      ctx.fillRect(x, 0, 4, 512)
    }

    const cols = 6
    const rows = 14
    const w = 26
    const h = 22

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const wx = 12 + c * 38
        const wy = 14 + r * 35
        const rand = (r * 7 + c * 13) % 10
        if (rand > 4) {
          ctx.fillStyle = rand > 7 ? '#ffd166' : accentColor
          ctx.fillRect(wx, wy, w, h)
        } else {
          ctx.fillStyle = '#0b0f15'
          ctx.fillRect(wx, wy, w, h)
        }
        ctx.strokeStyle = '#293241'
        ctx.lineWidth = 1
        ctx.strokeRect(wx, wy, w, h)
      }
    }

    const texture = new THREE.CanvasTexture(canvas)
    texture.wrapS = THREE.RepeatWrapping
    texture.wrapT = THREE.RepeatWrapping
    this.textures.push(texture)

    const mat = new THREE.MeshStandardMaterial({
      map: texture,
      roughness: 0.35,
      metalness: 0.4,
    })
    this.materials.set(key, mat)
    return mat
  }

  /**
   * Industrial brick material (Legacy M0 support)
   */
  public getBrickMaterial(): THREE.MeshStandardMaterial {
    const key = 'brick'
    if (this.materials.has(key)) return this.materials.get(key) as THREE.MeshStandardMaterial

    const canvas = document.createElement('canvas')
    canvas.width = 256
    canvas.height = 256
    const ctx = canvas.getContext('2d')!

    ctx.fillStyle = '#8f4f38'
    ctx.fillRect(0, 0, 256, 256)

    ctx.fillStyle = '#a85b42'
    for (let y = 0; y < 256; y += 16) {
      const offset = (y / 16) % 2 === 0 ? 0 : 16
      for (let x = -16; x < 256; x += 32) {
        ctx.fillRect(x + offset + 2, y + 2, 28, 12)
      }
    }

    const texture = new THREE.CanvasTexture(canvas)
    texture.wrapS = THREE.RepeatWrapping
    texture.wrapT = THREE.RepeatWrapping
    this.textures.push(texture)

    const mat = new THREE.MeshStandardMaterial({
      map: texture,
      roughness: 0.9,
      metalness: 0.05,
    })
    this.materials.set(key, mat)
    return mat
  }

  /**
   * Shipping container material (Legacy M0 support)
   */
  public getContainerMaterial(color: number, code: string): THREE.MeshStandardMaterial {
    const key = `container_${color}_${code}`
    if (this.materials.has(key)) return this.materials.get(key) as THREE.MeshStandardMaterial

    const canvas = document.createElement('canvas')
    canvas.width = 256
    canvas.height = 128
    const ctx = canvas.getContext('2d')!

    const hex = '#' + color.toString(16).padStart(6, '0')
    ctx.fillStyle = hex
    ctx.fillRect(0, 0, 256, 128)

    for (let x = 0; x < 256; x += 16) {
      ctx.fillStyle = 'rgba(0, 0, 0, 0.25)'
      ctx.fillRect(x, 0, 4, 128)
      ctx.fillStyle = 'rgba(255, 255, 255, 0.15)'
      ctx.fillRect(x + 4, 0, 4, 128)
    }

    ctx.fillStyle = '#ffffff'
    ctx.font = 'bold 24px monospace'
    ctx.fillText(code, 24, 72)

    const texture = new THREE.CanvasTexture(canvas)
    this.textures.push(texture)

    const mat = new THREE.MeshStandardMaterial({
      map: texture,
      roughness: 0.6,
      metalness: 0.3,
    })
    this.materials.set(key, mat)
    return mat
  }

  /**
   * Hazard stripes (Legacy M0 support)
   */
  public getHazardMaterial(): THREE.MeshStandardMaterial {
    const key = 'hazard'
    if (this.materials.has(key)) return this.materials.get(key) as THREE.MeshStandardMaterial

    const canvas = document.createElement('canvas')
    canvas.width = 128
    canvas.height = 128
    const ctx = canvas.getContext('2d')!

    ctx.fillStyle = '#ffcc00'
    ctx.fillRect(0, 0, 128, 128)

    ctx.fillStyle = '#111111'
    for (let i = -128; i < 256; i += 32) {
      ctx.beginPath()
      ctx.moveTo(i, 0)
      ctx.lineTo(i + 16, 0)
      ctx.lineTo(i + 16 + 128, 128)
      ctx.lineTo(i + 128, 128)
      ctx.closePath()
      ctx.fill()
    }

    const texture = new THREE.CanvasTexture(canvas)
    texture.wrapS = THREE.RepeatWrapping
    texture.wrapT = THREE.RepeatWrapping
    texture.repeat.set(1, 2)
    this.textures.push(texture)

    const mat = new THREE.MeshStandardMaterial({
      map: texture,
      roughness: 0.7,
      metalness: 0.2,
    })
    this.materials.set(key, mat)
    return mat
  }

  /**
   * Crate material
   */
  public getCrateMaterial(): THREE.MeshStandardMaterial {
    const key = 'crate'
    if (this.materials.has(key)) return this.materials.get(key) as THREE.MeshStandardMaterial

    const canvas = document.createElement('canvas')
    canvas.width = 128
    canvas.height = 128
    const ctx = canvas.getContext('2d')!

    ctx.fillStyle = '#b07e4d'
    ctx.fillRect(0, 0, 128, 128)

    ctx.strokeStyle = '#7c532e'
    ctx.lineWidth = 3
    ctx.strokeRect(4, 4, 120, 120)
    ctx.beginPath()
    ctx.moveTo(4, 4)
    ctx.lineTo(124, 124)
    ctx.moveTo(124, 4)
    ctx.lineTo(4, 124)
    ctx.stroke()

    const texture = new THREE.CanvasTexture(canvas)
    this.textures.push(texture)

    const mat = new THREE.MeshStandardMaterial({
      map: texture,
      roughness: 0.85,
      metalness: 0.05,
    })
    this.materials.set(key, mat)
    return mat
  }

  /**
   * Green coastal park / turf material with organic blade & soil variation
   */
  public getParkMaterial(): THREE.MeshStandardMaterial {
    const key = 'park'
    if (this.materials.has(key)) return this.materials.get(key) as THREE.MeshStandardMaterial

    const canvas = document.createElement('canvas')
    canvas.width = 256
    canvas.height = 256
    const ctx = canvas.getContext('2d')!

    ctx.fillStyle = '#3d6b38'
    ctx.fillRect(0, 0, 256, 256)

    for (let i = 0; i < 4000; i++) {
      const rx = this.pseudoNoise(i, 7, 107) * 256
      const ry = this.pseudoNoise(i, 8, 113) * 256
      const r = this.pseudoNoise(i, 9, 127)
      ctx.fillStyle = r < 0.35 ? 'rgba(42, 82, 38, 0.45)' : r < 0.75 ? 'rgba(78, 124, 62, 0.40)' : 'rgba(116, 102, 66, 0.25)'
      ctx.fillRect(rx, ry, 2, 4)
    }

    const texture = new THREE.CanvasTexture(canvas)
    texture.wrapS = THREE.RepeatWrapping
    texture.wrapT = THREE.RepeatWrapping
    texture.repeat.set(16, 16)
    texture.colorSpace = THREE.SRGBColorSpace
    this.textures.push(texture)

    const { normalMap, roughnessMap } = this.createNormalAndRoughnessMaps(
      256,
      (_u, _v, ix, iy) => this.pseudoNoise(ix, iy, 131) * 0.65 + this.pseudoNoise(ix >> 2, iy >> 2, 137) * 0.35,
      1.5,
      0.85,
      0.98,
      16,
      16
    )

    const mat = new THREE.MeshStandardMaterial({
      map: texture,
      normalMap,
      normalScale: new THREE.Vector2(0.35, 0.35),
      roughnessMap,
      roughness: 0.94,
      metalness: 0.0,
    })
    this.materials.set(key, mat)
    return mat
  }

  /**
   * Simple solid color material helper
   */
  public getColorMaterial(color: number, roughness = 0.5, metalness = 0.1): THREE.MeshStandardMaterial {
    const key = `color_${color}_${roughness}_${metalness}`
    if (this.materials.has(key)) return this.materials.get(key) as THREE.MeshStandardMaterial

    const mat = new THREE.MeshStandardMaterial({ color, roughness, metalness })
    this.materials.set(key, mat)
    return mat
  }

  public dispose(): void {
    for (const texture of this.textures) {
      texture.dispose()
    }
    this.textures = []

    for (const material of this.materials.values()) {
      material.dispose()
    }
    this.materials.clear()

    this.boxGeometry.dispose()
    this.planeGeometry.dispose()
    this.cylinderGeometry.dispose()
    this.coneGeometry.dispose()
    this.sphereGeometry.dispose()
  }
}
