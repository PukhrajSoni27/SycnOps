import React, { Component, useEffect, useMemo, useRef } from 'react'
import { Canvas, useFrame } from '@react-three/fiber'
import * as THREE from 'three'

interface SceneCanvasProps {
  scrollProgressRef: React.MutableRefObject<number>
  isCompact: boolean
  reducedMotion: boolean
}

class WebGLErrorBoundary extends Component<
  { children: React.ReactNode },
  { hasError: boolean }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props)
    this.state = { hasError: false }
  }

  static getDerivedStateFromError() {
    return { hasError: true }
  }

  render() {
    if (this.state.hasError) {
      return null
    }
    return this.props.children
  }
}

const seeded = (n: number) => {
  const x = Math.sin(n * 12.9898 + 78.233) * 43758.5453
  return x - Math.floor(x)
}

function HorizonLattice({
  scrollProgressRef,
  isCompact,
  reducedMotion,
}: SceneCanvasProps) {
  const meshRef = useRef<THREE.Mesh>(null)
  const segments = isCompact ? 18 : 34

  const { geometry, basePositions } = useMemo(() => {
    const geo = new THREE.PlaneGeometry(38, 30, segments, segments)
    const pos = geo.attributes.position.array as Float32Array
    const base = new Float32Array(pos.length)
    base.set(pos)
    return { geometry: geo, basePositions: base }
  }, [segments])

  useEffect(() => {
    return () => {
      geometry.dispose()
    }
  }, [geometry])

  useFrame((state) => {
    const mesh = meshRef.current
    if (!mesh) return
    const p = scrollProgressRef.current
    const t = reducedMotion ? 0 : state.clock.getElapsedTime()

    if (!reducedMotion) {
      const posAttr = geometry.attributes.position as THREE.BufferAttribute
      const arr = posAttr.array as Float32Array
      for (let i = 0; i < arr.length; i += 3) {
        const bx = basePositions[i]
        const by = basePositions[i + 1]
        arr[i + 2] =
          Math.sin(bx * 0.32 + t * 0.45) * 0.42 +
          Math.cos(by * 0.36 + t * 0.35 + p * 5.0) * 0.38
      }
      posAttr.needsUpdate = true
    }

    mesh.rotation.x = -Math.PI / 2.35 + p * 0.24
    mesh.rotation.z = p * 0.22
    mesh.position.y = -4.1 + Math.sin(p * Math.PI) * 0.45
  })

  return (
    <mesh ref={meshRef} geometry={geometry} position={[0, -4.1, -6]}>
      <meshBasicMaterial
        color="#059669"
        wireframe
        transparent
        opacity={0.085}
      />
    </mesh>
  )
}

function SyncOpsCore({
  scrollProgressRef,
  isCompact,
  reducedMotion,
}: SceneCanvasProps) {
  const groupRef = useRef<THREE.Group>(null)
  const coreMeshRef = useRef<THREE.Mesh>(null)
  const innerCoreRef = useRef<THREE.Mesh>(null)
  const wireMeshRef = useRef<THREE.Mesh>(null)
  const ring1Ref = useRef<THREE.Mesh>(null)
  const ring2Ref = useRef<THREE.Mesh>(null)
  const ring3Ref = useRef<THREE.Mesh>(null)

  useFrame((state, delta) => {
    const group = groupRef.current
    if (!group) return
    const p = scrollProgressRef.current
    const dt = Math.min(delta, 0.05)
    const t = state.clock.getElapsedTime()

    // Continuous spatial choreography across the 7 scenes:
    // 0.00-0.14 (Scene 1 Void): right-balanced heroic core
    // 0.14-0.28 (Scene 2 Problem): recedes deep left as chaotic shards take focus
    // 0.28-0.44 (Scene 3 Connect): locks dead-center & swells with energy
    // 0.44-0.58 (Scene 4 Engine): glides left to frame interactive 3D feature panels
    // 0.58-0.74 (Scene 5 Cockpit): subtle top-right backdrop behind 3D dashboard
    // 0.74-0.88 (Scene 6 AI): glides right as AI neural lattice activates
    // 0.88-1.00 (Scene 7 Control): serene centered equilibrium for brand reveal
    let targetX = 2.3
    let targetY = 0.15
    let targetZ = -1.1
    let targetScale = 1.0

    if (p < 0.14) {
      const k = p / 0.14
      targetX = THREE.MathUtils.lerp(2.3, 1.4, k)
      targetY = THREE.MathUtils.lerp(0.15, 0.25, k)
      targetZ = THREE.MathUtils.lerp(-1.1, -2.8, k)
      targetScale = THREE.MathUtils.lerp(1.05, 0.85, k)
    } else if (p < 0.28) {
      const k = (p - 0.14) / 0.14
      targetX = THREE.MathUtils.lerp(1.4, -2.2, k)
      targetY = THREE.MathUtils.lerp(0.25, 0.4, k)
      targetZ = THREE.MathUtils.lerp(-2.8, -5.2, k)
      targetScale = THREE.MathUtils.lerp(0.85, 0.72, k)
    } else if (p < 0.44) {
      const k = (p - 0.28) / 0.16
      targetX = THREE.MathUtils.lerp(-2.2, 0.0, k)
      targetY = THREE.MathUtils.lerp(0.4, 0.1, k)
      targetZ = THREE.MathUtils.lerp(-5.2, -1.7, k)
      targetScale = THREE.MathUtils.lerp(0.72, 1.18, k)
    } else if (p < 0.58) {
      const k = (p - 0.44) / 0.14
      targetX = THREE.MathUtils.lerp(0.0, -2.5, k)
      targetY = THREE.MathUtils.lerp(0.1, -0.1, k)
      targetZ = THREE.MathUtils.lerp(-1.7, -3.5, k)
      targetScale = THREE.MathUtils.lerp(1.18, 0.9, k)
    } else if (p < 0.74) {
      const k = (p - 0.58) / 0.16
      targetX = THREE.MathUtils.lerp(-2.5, 2.4, k)
      targetY = THREE.MathUtils.lerp(-0.1, 0.65, k)
      targetZ = THREE.MathUtils.lerp(-3.5, -5.0, k)
      targetScale = THREE.MathUtils.lerp(0.9, 0.78, k)
    } else if (p < 0.88) {
      const k = (p - 0.74) / 0.14
      targetX = THREE.MathUtils.lerp(2.4, -2.1, k)
      targetY = THREE.MathUtils.lerp(0.65, 0.2, k)
      targetZ = THREE.MathUtils.lerp(-5.0, -2.4, k)
      targetScale = THREE.MathUtils.lerp(0.78, 1.02, k)
    } else {
      const k = (p - 0.88) / 0.12
      targetX = THREE.MathUtils.lerp(-2.1, 0.0, k)
      targetY = THREE.MathUtils.lerp(0.2, 0.35, k)
      targetZ = THREE.MathUtils.lerp(-2.4, -1.6, k)
      targetScale = THREE.MathUtils.lerp(1.02, 1.1, k)
    }

    const px = reducedMotion ? 0 : state.pointer.x * 0.42
    const py = reducedMotion ? 0 : state.pointer.y * 0.28

    group.position.x = THREE.MathUtils.lerp(
      group.position.x,
      (isCompact ? targetX * 0.3 : targetX) + px,
      0.06
    )
    group.position.y = THREE.MathUtils.lerp(
      group.position.y,
      targetY + py,
      0.06
    )
    group.position.z = THREE.MathUtils.lerp(group.position.z, targetZ, 0.06)

    const s = THREE.MathUtils.lerp(group.scale.x, isCompact ? targetScale * 0.76 : targetScale, 0.06)
    group.scale.setScalar(s)

    if (!reducedMotion) {
      if (coreMeshRef.current) {
        coreMeshRef.current.rotation.y += dt * 0.22
        coreMeshRef.current.rotation.x += dt * 0.11
      }
      if (wireMeshRef.current) {
        wireMeshRef.current.rotation.y += dt * 0.22
        wireMeshRef.current.rotation.x += dt * 0.11
      }
      if (innerCoreRef.current) {
        innerCoreRef.current.rotation.y -= dt * 0.45
        const pulse = 1 + Math.sin(t * 2.2) * 0.06
        innerCoreRef.current.scale.setScalar(pulse)
      }
      if (ring1Ref.current) {
        ring1Ref.current.rotation.z += dt * 0.24
        ring1Ref.current.rotation.x = 1.05 + p * 1.4
      }
      if (ring2Ref.current) {
        ring2Ref.current.rotation.z -= dt * 0.18
        ring2Ref.current.rotation.y = -0.75 + p * 1.6
      }
      if (ring3Ref.current) {
        ring3Ref.current.rotation.x += dt * 0.12
        ring3Ref.current.rotation.y += dt * 0.19
      }
    }
  })

  return (
    <group ref={groupRef} position={[isCompact ? 0.4 : 2.3, 0.15, -1.1]}>
      {/* Inner luminous emerald nucleus */}
      <mesh ref={innerCoreRef}>
        <octahedronGeometry args={[0.52, 0]} />
        <meshStandardMaterial
          color="#00C997"
          emissive="#00C997"
          emissiveIntensity={1.25}
          metalness={0.35}
          roughness={0.15}
        />
      </mesh>

      {/* Outer obsidian faceted precision shell */}
      <mesh ref={coreMeshRef}>
        <icosahedronGeometry args={[1.06, 1]} />
        <meshStandardMaterial
          color="#060c09"
          metalness={0.9}
          roughness={0.2}
          emissive="#059669"
          emissiveIntensity={0.22}
          transparent
          opacity={0.86}
        />
      </mesh>

      {/* Precision emerald wireframe cage */}
      <mesh ref={wireMeshRef}>
        <icosahedronGeometry args={[1.1, 1]} />
        <meshBasicMaterial
          color="#00C997"
          wireframe
          transparent
          opacity={0.36}
        />
      </mesh>

      {/* Concentric gyroscopic orbital rings */}
      <mesh ref={ring1Ref} rotation={[1.05, 0.2, 0]}>
        <torusGeometry args={[1.78, 0.014, 12, 96]} />
        <meshBasicMaterial color="#00C997" transparent opacity={0.48} />
      </mesh>

      <mesh ref={ring2Ref} rotation={[0.4, -0.75, 0.5]}>
        <torusGeometry args={[2.28, 0.01, 12, 96]} />
        <meshBasicMaterial color="#34D399" transparent opacity={0.26} />
      </mesh>

      <mesh ref={ring3Ref} rotation={[-0.6, 0.4, 0.8]}>
        <torusGeometry args={[2.76, 0.008, 12, 96]} />
        <meshBasicMaterial color="#EBEBEB" transparent opacity={0.12} />
      </mesh>
    </group>
  )
}

interface ShardSpec {
  chaosPos: [number, number, number]
  chaosRot: [number, number, number]
  orbitRadius: number
  orbitAngle: number
  orbitY: number
  size: [number, number, number]
  phase: number
}

function FragmentedConvergenceField({
  scrollProgressRef,
  isCompact,
  reducedMotion,
}: SceneCanvasProps) {
  const count = isCompact ? 8 : 14
  const groupRefs = useRef<(THREE.Group | null)[]>([])
  const lineGeometriesRef = useRef<THREE.BufferGeometry[]>([])

  const shards = useMemo<ShardSpec[]>(() => {
    return Array.from({ length: count }, (_, i) => {
      const a = (i / count) * Math.PI * 2
      const spreadX = (seeded(i * 5 + 1) - 0.5) * 9.5
      const spreadY = (seeded(i * 5 + 2) - 0.5) * 5.2
      const spreadZ = -1.2 - seeded(i * 5 + 3) * 5.5
      return {
        chaosPos: [spreadX, spreadY, spreadZ],
        chaosRot: [
          seeded(i * 7 + 1) * 1.8,
          seeded(i * 7 + 2) * 1.8,
          seeded(i * 7 + 3) * 1.4,
        ],
        orbitRadius: 2.3 + (i % 3) * 0.45,
        orbitAngle: a,
        orbitY: Math.sin(a * 2) * 0.85,
        size: [
          0.32 + seeded(i * 3 + 1) * 0.24,
          0.22 + seeded(i * 3 + 2) * 0.16,
          0.035,
        ],
        phase: seeded(i * 11) * Math.PI * 2,
      }
    })
  }, [count])

  const lineObjects = useMemo(() => {
    const objs = shards.map(() => {
      const geo = new THREE.BufferGeometry()
      const positions = new Float32Array(6)
      geo.setAttribute('position', new THREE.BufferAttribute(positions, 3))
      const mat = new THREE.LineBasicMaterial({
        color: '#00C997',
        transparent: true,
        opacity: 0.0,
      })
      return { geo, mat, line: new THREE.Line(geo, mat) }
    })
    lineGeometriesRef.current = objs.map((o) => o.geo)
    return objs
  }, [shards])

  useEffect(() => {
    return () => {
      lineObjects.forEach((o) => {
        o.geo.dispose()
        o.mat.dispose()
      })
    }
  }, [lineObjects])

  useFrame((state) => {
    const p = scrollProgressRef.current
    const t = reducedMotion ? 0 : state.clock.getElapsedTime()

    // Visibility window: fades in around Scene 2 (p=0.10), peaks Scene 2-3, fades smoothly after Scene 4 (p=0.58)
    const fadeIn = THREE.MathUtils.smoothstep(p, 0.08, 0.18)
    const fadeOut = 1 - THREE.MathUtils.smoothstep(p, 0.48, 0.62)
    const visibility = fadeIn * fadeOut

    // Convergence factor: 0 = scattered chaos (Scene 2), 1 = organized orbital constellation (Scene 3+)
    const converge = THREE.MathUtils.smoothstep(p, 0.22, 0.39)

    for (let i = 0; i < shards.length; i++) {
      const g = groupRefs.current[i]
      const s = shards[i]
      const lo = lineObjects[i]
      if (!g) continue

      const driftX = reducedMotion ? 0 : Math.sin(t * 0.6 + s.phase) * 0.22 * (1 - converge * 0.7)
      const driftY = reducedMotion ? 0 : Math.cos(t * 0.5 + s.phase) * 0.18

      const orbitTheta = s.orbitAngle + (reducedMotion ? 0 : t * 0.18 * converge)
      const orgX = Math.cos(orbitTheta) * s.orbitRadius
      const orgY = s.orbitY + Math.sin(orbitTheta * 2) * 0.22
      const orgZ = Math.sin(orbitTheta) * s.orbitRadius - 1.7

      const x = THREE.MathUtils.lerp(s.chaosPos[0], orgX, converge) + driftX
      const y = THREE.MathUtils.lerp(s.chaosPos[1], orgY, converge) + driftY
      const z = THREE.MathUtils.lerp(s.chaosPos[2], orgZ, converge)

      g.position.set(x, y, z)
      g.rotation.set(
        THREE.MathUtils.lerp(s.chaosRot[0] + t * 0.12, 0, converge),
        THREE.MathUtils.lerp(s.chaosRot[1] + t * 0.16, -orbitTheta + Math.PI / 2, converge),
        THREE.MathUtils.lerp(s.chaosRot[2], 0, converge)
      )
      g.scale.setScalar(Math.max(0.001, visibility))

      // Update green convergence filament connecting shard -> central core
      const posAttr = lo.geo.attributes.position as THREE.BufferAttribute
      const arr = posAttr.array as Float32Array
      arr[0] = x
      arr[1] = y
      arr[2] = z
      arr[3] = 0
      arr[4] = 0.1
      arr[5] = -1.7
      posAttr.needsUpdate = true
      lo.mat.opacity = visibility * converge * 0.42
    }
  })

  return (
    <group>
      {shards.map((s, idx) => (
        <React.Fragment key={idx}>
          <group
            ref={(el) => {
              groupRefs.current[idx] = el
            }}
          >
            <mesh>
              <boxGeometry args={s.size} />
              <meshStandardMaterial
                color="#090d0b"
                metalness={0.7}
                roughness={0.3}
                emissive="#00C997"
                emissiveIntensity={0.18}
              />
            </mesh>
            <mesh>
              <boxGeometry args={[s.size[0] + 0.015, s.size[1] + 0.015, s.size[2] + 0.01]} />
              <meshBasicMaterial
                color="#00C997"
                wireframe
                transparent
                opacity={0.45}
              />
            </mesh>
          </group>
          <primitive object={lineObjects[idx].line} />
        </React.Fragment>
      ))}
    </group>
  )
}

function DataStreamArcs({
  scrollProgressRef,
  isCompact,
  reducedMotion,
}: SceneCanvasProps) {
  const streamCount = isCompact ? 4 : 8
  const groupRef = useRef<THREE.Group>(null)

  const arcs = useMemo(() => {
    return Array.from({ length: streamCount }, (_, i) => {
      const yOffset = (i - streamCount / 2) * 0.72
      const zOffset = -2.5 - (i % 3) * 1.4
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(-9, yOffset - 0.8, zOffset),
        new THREE.Vector3(-3, yOffset + Math.sin(i) * 1.1, zOffset + 0.8),
        new THREE.Vector3(3, yOffset - Math.cos(i) * 0.9, zOffset - 0.4),
        new THREE.Vector3(9, yOffset + 0.6, zOffset),
      ])
      const points = curve.getPoints(48)
      const geo = new THREE.BufferGeometry().setFromPoints(points)
      const mat = new THREE.LineBasicMaterial({
        color: i % 2 === 0 ? '#00C997' : '#10B981',
        transparent: true,
        opacity: 0.18,
      })
      return { geo, mat, line: new THREE.Line(geo, mat) }
    })
  }, [streamCount])

  useEffect(() => {
    return () => {
      arcs.forEach((a) => {
        a.geo.dispose()
        a.mat.dispose()
      })
    }
  }, [arcs])

  useFrame((state) => {
    const group = groupRef.current
    if (!group) return
    const p = scrollProgressRef.current
    const t = reducedMotion ? 0 : state.clock.getElapsedTime()

    if (!reducedMotion) {
      group.rotation.z = Math.sin(t * 0.14) * 0.05 + p * 0.15
      group.position.x = Math.sin(t * 0.25) * 0.4
    }

    arcs.forEach((a, i) => {
      const pulse = reducedMotion ? 0.18 : 0.12 + (Math.sin(t * 1.4 + i * 0.9) * 0.5 + 0.5) * 0.16
      a.mat.opacity = pulse
    })
  })

  return (
    <group ref={groupRef}>
      {arcs.map((a, idx) => (
        <primitive key={idx} object={a.line} />
      ))}
    </group>
  )
}

function EmeraldVoidParticles({
  scrollProgressRef,
  isCompact,
  reducedMotion,
}: SceneCanvasProps) {
  const pointsRef = useRef<THREE.Points>(null)
  const count = isCompact ? 160 : 420

  const geometry = useMemo(() => {
    const geo = new THREE.BufferGeometry()
    const positions = new Float32Array(count * 3)
    const colors = new Float32Array(count * 3)

    const emerald = new THREE.Color('#00C997')
    const mint = new THREE.Color('#34D399')
    const charcoal = new THREE.Color('#6B7280')

    for (let i = 0; i < count; i++) {
      positions[i * 3] = (seeded(i * 3 + 1) - 0.5) * 28
      positions[i * 3 + 1] = (seeded(i * 3 + 2) - 0.5) * 18
      positions[i * 3 + 2] = -seeded(i * 3 + 3) * 18 + 2.5

      const c = i % 4 === 0 ? emerald : i % 7 === 0 ? mint : charcoal
      colors[i * 3] = c.r
      colors[i * 3 + 1] = c.g
      colors[i * 3 + 2] = c.b
    }

    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3))
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3))
    return geo
  }, [count])

  useEffect(() => {
    return () => {
      geometry.dispose()
    }
  }, [geometry])

  useFrame((_, delta) => {
    const pts = pointsRef.current
    if (!pts) return
    const p = scrollProgressRef.current
    pts.position.z = p * 4.2
    if (!reducedMotion) {
      pts.rotation.y += Math.min(delta, 0.05) * 0.022
    }
  })

  return (
    <points ref={pointsRef} geometry={geometry}>
      <pointsMaterial
        size={0.048}
        vertexColors
        transparent
        opacity={0.62}
        sizeAttenuation
        depthWrite={false}
      />
    </points>
  )
}

function CameraRig({
  scrollProgressRef,
  reducedMotion,
}: {
  scrollProgressRef: React.MutableRefObject<number>
  reducedMotion: boolean
}) {
  const lookTarget = useMemo(() => new THREE.Vector3(0, 0, -2), [])

  useFrame((state) => {
    const p = scrollProgressRef.current
    const mx = reducedMotion ? 0 : state.pointer.x * 0.36
    const my = reducedMotion ? 0 : state.pointer.y * 0.22

    // Cinematic camera sweep across scenes
    const targetX = mx + Math.sin(p * Math.PI * 2) * 0.45
    const targetY = my + 0.15 - p * 0.55
    const targetZ = 6.4 - Math.sin(p * Math.PI) * 1.15

    state.camera.position.x = THREE.MathUtils.lerp(
      state.camera.position.x,
      targetX,
      0.05
    )
    state.camera.position.y = THREE.MathUtils.lerp(
      state.camera.position.y,
      targetY,
      0.05
    )
    state.camera.position.z = THREE.MathUtils.lerp(
      state.camera.position.z,
      targetZ,
      0.05
    )

    lookTarget.set(
      Math.sin(p * Math.PI) * 0.25,
      -p * 0.25,
      -2.0
    )
    state.camera.lookAt(lookTarget)
  })

  return null
}

export default function SceneCanvas({
  scrollProgressRef,
  isCompact,
  reducedMotion,
}: SceneCanvasProps) {
  return (
    <WebGLErrorBoundary>
      <div
        className="fixed inset-0 pointer-events-none z-0"
        aria-hidden="true"
      >
        <Canvas
          dpr={isCompact ? [1, 1.25] : [1, 1.75]}
          camera={{ position: [0, 0.15, 6.4], fov: 46, near: 0.1, far: 55 }}
          gl={{
            antialias: !isCompact,
            alpha: true,
            powerPreference: 'high-performance',
          }}
          style={{ background: 'transparent' }}
        >
          <fog attach="fog" args={['#050505', 6.5, 24]} />
          <ambientLight intensity={0.38} />
          <directionalLight
            position={[5, 7, 5]}
            intensity={1.15}
            color="#EBEBEB"
          />
          <pointLight
            position={[0, 1, 2.5]}
            intensity={2.2}
            color="#00C997"
            distance={16}
          />
          <pointLight
            position={[-4, -2, -1]}
            intensity={1.2}
            color="#10B981"
            distance={14}
          />

          <CameraRig
            scrollProgressRef={scrollProgressRef}
            reducedMotion={reducedMotion}
          />
          <HorizonLattice
            scrollProgressRef={scrollProgressRef}
            isCompact={isCompact}
            reducedMotion={reducedMotion}
          />
          <DataStreamArcs
            scrollProgressRef={scrollProgressRef}
            isCompact={isCompact}
            reducedMotion={reducedMotion}
          />
          <SyncOpsCore
            scrollProgressRef={scrollProgressRef}
            isCompact={isCompact}
            reducedMotion={reducedMotion}
          />
          <FragmentedConvergenceField
            scrollProgressRef={scrollProgressRef}
            isCompact={isCompact}
            reducedMotion={reducedMotion}
          />
          <EmeraldVoidParticles
            scrollProgressRef={scrollProgressRef}
            isCompact={isCompact}
            reducedMotion={reducedMotion}
          />
        </Canvas>
      </div>
    </WebGLErrorBoundary>
  )
}
