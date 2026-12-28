import * as THREE from 'three'

const CAMERA_Z = 10
const FOV = 50
const ENTRANCE_MS = 1000

let renderer = null
let starRenderer = null
let scene = null
let starScene = null
let camera = null
let group = null
let crystal = null
let crystalEdges = null
let ring = null
let cubes = []
let starLayers = []
let rafId = null
let lastTime = 0
let hoverBoost = 0
let cubeIndex = 0
let halfW = 0
let halfH = 0
let baseScale = 1
let objFade = 1
let objScale = 1
let entranceStart = 0
const crystalHome = new THREE.Vector3()
const ringHome = new THREE.Vector3()
const mouse = { x: 0, y: 0, px: -9999, py: -9999 }
const parallax = { x: 0, y: 0 }

const easeOutCubic = (t) => 1 - Math.pow(1 - t, 3)
const easeInOut = (t) => t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2
const entranceK = (now, delay) =>
  1 - easeOutCubic(THREE.MathUtils.clamp((now - entranceStart - delay) / ENTRANCE_MS, 0, 1))

function computeHalfExtents() {
  halfH = Math.tan(THREE.MathUtils.degToRad(FOV / 2)) * CAMERA_Z
  halfW = halfH * camera.aspect
}

// Смещения кубиков от правого нижнего угла в CSS-пикселях;
// сдвинуты левее, чтобы не перекрывать панель отладки в правом нижнем углу
const CUBE_OFFSETS = [[126, 60], [190, 44], [150, 130], [230, 110], [185, 185]]

function layoutAnchors() {
  baseScale = THREE.MathUtils.clamp(window.innerWidth / 1200, 0.5, 1)
  if (window.innerWidth < 900) { objFade = 0.2; objScale = 0.5 }
  else if (window.innerWidth < 1200) { objFade = 0.3; objScale = 1 }
  else { objFade = 1; objScale = 1 }
  const px = (2 * halfW) / window.innerWidth
  // Кристалл: левый край, по центру вертикали — вне колонки приложения,
  // чтобы не перекрывать список клиентов
  crystalHome.set(-halfW + 40 * px, 0, 0)
  // Кольцо: правый край, ниже центра
  ringHome.set(halfW - 80 * px, -halfH * 0.35, -0.5)
  cubes.forEach((cube, i) => {
    const [ox, oy] = CUBE_OFFSETS[i % CUBE_OFFSETS.length]
    cube.userData.home.set(halfW - ox * px, -halfH + oy * px, (i % 3) * 0.35 - 0.3)
    if (!cube.userData.flight) {
      cube.position.copy(cube.userData.home)
      cube.scale.setScalar(baseScale * objScale)
    }
  })
}

function scatterStars() {
  for (const layer of starLayers) {
    const pos = layer.geometry.attributes.position
    for (let i = 0; i < pos.count; i++) {
      pos.setXYZ(
        i,
        (Math.random() * 2 - 1) * halfW * 1.15,
        (Math.random() * 2 - 1) * halfH * 1.15,
        -2 - Math.random() * 3,
      )
    }
    pos.needsUpdate = true
  }
}

function screenToWorld(px, py) {
  return new THREE.Vector3(
    (px / window.innerWidth) * 2 * halfW - halfW,
    -((py / window.innerHeight) * 2 * halfH - halfH),
    0.4,
  )
}

export function initScene() {
  if (renderer) return

  const canvas = document.createElement('canvas')
  canvas.className = 'scene-canvas'
  document.body.appendChild(canvas)

  const starCanvas = document.createElement('canvas')
  starCanvas.className = 'stars-canvas'
  document.body.appendChild(starCanvas)

  const dotGrid = document.createElement('div')
  dotGrid.className = 'dot-grid'
  document.body.appendChild(dotGrid)

  renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true })
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
  renderer.setSize(window.innerWidth, window.innerHeight)

  starRenderer = new THREE.WebGLRenderer({ canvas: starCanvas, alpha: true })
  starRenderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5))
  starRenderer.setSize(window.innerWidth, window.innerHeight)

  scene = new THREE.Scene()
  starScene = new THREE.Scene()
  camera = new THREE.PerspectiveCamera(FOV, window.innerWidth / window.innerHeight, 0.1, 100)
  camera.position.z = CAMERA_Z
  computeHalfExtents()

  scene.add(new THREE.AmbientLight(0x8890ff, 0.6))
  const blueKey = new THREE.DirectionalLight(0x4facfe, 1.7)
  blueKey.position.set(-4, 5, 6)
  scene.add(blueKey)
  const purpleRim = new THREE.PointLight(0xa855f7, 16, 32)
  purpleRim.position.set(4, -3, 4)
  scene.add(purpleRim)

  group = new THREE.Group()
  scene.add(group)

  crystal = new THREE.Mesh(
    new THREE.IcosahedronGeometry(0.95, 0),
    new THREE.MeshPhongMaterial({
      color: 0x7c3aed,
      emissive: 0x3b1d8f,
      specular: 0xffffff,
      shininess: 120,
      transparent: true,
      opacity: 0.4,
      side: THREE.DoubleSide,
    }),
  )
  crystalEdges = new THREE.LineSegments(
    new THREE.EdgesGeometry(crystal.geometry),
    new THREE.LineBasicMaterial({ color: 0xc4b5fd, transparent: true, opacity: 0.6 }),
  )
  group.add(crystal, crystalEdges)

  ring = new THREE.Mesh(
    new THREE.TorusGeometry(0.72, 0.2, 24, 64),
    new THREE.MeshPhongMaterial({
      color: 0xa855f7,
      emissive: 0xa855f7,
      emissiveIntensity: 0.5,
      specular: 0xffffff,
      shininess: 80,
      transparent: true,
      opacity: 0.5,
    }),
  )
  ring.rotation.x = Math.PI / 4
  group.add(ring)

  for (let i = 0; i < 5; i++) {
    const size = 0.22 + (i % 3) * 0.14
    const geometry = new THREE.BoxGeometry(size, size, size)
    const cube = new THREE.Mesh(
      geometry,
      new THREE.MeshPhongMaterial({
        color: 0x00f2fe,
        emissive: 0x00f2fe,
        emissiveIntensity: 0.08,
        specular: 0xffffff,
        shininess: 100,
        transparent: true,
        opacity: 0.4,
      }),
    )
    cube.add(new THREE.LineSegments(
      new THREE.EdgesGeometry(geometry),
      new THREE.LineBasicMaterial({ color: 0x9ffcff, transparent: true, opacity: 0.55 }),
    ))
    cube.userData = {
      index: i,
      home: new THREE.Vector3(),
      spin: { x: 0.2 + i * 0.06, y: 0.3 - i * 0.04 },
      floatPhase: i * 1.3,
      floatSpeed: 0.5 + i * 0.1,
      flight: null,
    }
    cubes.push(cube)
    group.add(cube)
  }

  for (const [count, size, speed, phase] of [[130, 0.02, 3.5, 0], [70, 0.035, 5.0, 2.1]]) {
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(count * 3), 3))
    const points = new THREE.Points(geometry, new THREE.PointsMaterial({
      color: 0xffffff,
      size,
      transparent: true,
      opacity: 0.7,
      sizeAttenuation: true,
      depthWrite: false,
    }))
    points.userData = { speed, phase }
    starLayers.push(points)
    starScene.add(points)
  }

  layoutAnchors()
  scatterStars()

  window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight
    camera.updateProjectionMatrix()
    renderer.setSize(window.innerWidth, window.innerHeight)
    starRenderer.setSize(window.innerWidth, window.innerHeight)
    computeHalfExtents()
    layoutAnchors()
    scatterStars()
  })

  window.addEventListener('mousemove', (e) => {
    mouse.px = e.clientX
    mouse.py = e.clientY
    mouse.x = (e.clientX / window.innerWidth) * 2 - 1
    mouse.y = (e.clientY / window.innerHeight) * 2 - 1
    document.documentElement.style.setProperty('--mx', mouse.x.toFixed(3))
    document.documentElement.style.setProperty('--my', mouse.y.toFixed(3))
  })

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      cancelAnimationFrame(rafId)
      rafId = null
    } else if (!rafId) {
      lastTime = performance.now()
      rafId = requestAnimationFrame(tick)
    }
  })

  entranceStart = performance.now()
  lastTime = entranceStart
  rafId = requestAnimationFrame(tick)
}

export function flyToClient(rect) {
  if (!renderer || !cubes.length) return
  const cube = cubes[cubeIndex % cubes.length]
  cubeIndex++
  const target = screenToWorld(
    rect.left + Math.min(rect.width * 0.5, 260),
    rect.top + Math.min(rect.height * 0.5, 70),
  )
  cube.userData.flight = {
    phase: 'fly',
    start: performance.now(),
    from: cube.position.clone(),
    to: target,
  }
  cube.material.emissiveIntensity = 1.6
  cube.material.opacity = 0.95 * objFade
}

function updateFlight(cube, now) {
  const flight = cube.userData.flight
  if (!flight) return false
  if (flight.phase === 'fly') {
    const t = Math.min((now - flight.start) / 500, 1)
    cube.position.lerpVectors(flight.from, flight.to, easeOutCubic(t))
    const s = 1 + Math.sin(t * Math.PI) * 0.6
    cube.scale.setScalar(s * baseScale * objScale)
    if (t >= 1) {
      cube.userData.flight = { phase: 'return', start: now, from: cube.position.clone(), to: cube.userData.home.clone() }
    }
  } else {
    const t = Math.min((now - flight.start) / 650, 1)
    const k = easeInOut(t)
    cube.position.lerpVectors(flight.from, flight.to, k)
    cube.scale.setScalar((1 + (1 - k) * 0.3) * baseScale * objScale)
    cube.material.emissiveIntensity = 1.6 - k * 1.52
    cube.material.opacity = (0.95 - k * 0.55) * objFade
    if (t >= 1) {
      cube.userData.flight = null
      cube.scale.setScalar(baseScale * objScale)
      cube.material.emissiveIntensity = 0.08
      cube.material.opacity = 0.4 * objFade
    }
  }
  return true
}

function tick(now) {
  rafId = requestAnimationFrame(tick)
  const dt = Math.min((now - lastTime) / 1000, 0.05)
  lastTime = now
  const time = now / 1000

  const crystalScreenX = ((crystalHome.x + halfW) / (2 * halfW)) * window.innerWidth
  const crystalScreenY = ((halfH - crystalHome.y) / (2 * halfH)) * window.innerHeight
  const near = Math.hypot(mouse.px - crystalScreenX, mouse.py - crystalScreenY) < 190
  hoverBoost += ((near ? 1 : 0) - hoverBoost) * Math.min(dt * 5, 1)

  const spin = 0.25 + hoverBoost * 1.5
  crystal.rotation.x += dt * spin * 0.6
  crystal.rotation.y += dt * spin
  const ck = entranceK(now, 0)
  crystal.position.set(crystalHome.x - ck * 4, crystalHome.y + ck * 1.2, 0)
  crystalEdges.position.copy(crystal.position)
  crystalEdges.rotation.copy(crystal.rotation)
  const scale = (1 + hoverBoost * 0.16) * baseScale * 0.45 * objScale
  crystal.scale.setScalar(scale)
  crystalEdges.scale.setScalar(scale)
  crystal.material.opacity = (0.4 + hoverBoost * 0.12) * objFade
  crystalEdges.material.opacity = 0.6 * objFade

  const rk = entranceK(now, 150)
  ring.position.set(ringHome.x + rk * 4, ringHome.y + Math.sin(time * 0.6) * 0.12, ringHome.z)
  ring.rotation.x = Math.PI / 4 + Math.sin(time * 0.3) * 0.08
  ring.rotation.z += dt * 0.25
  ring.scale.setScalar(baseScale * 0.67 * objScale)
  ring.material.opacity = 0.5 * objFade

  for (const cube of cubes) {
    cube.rotation.x += dt * cube.userData.spin.x
    cube.rotation.y += dt * cube.userData.spin.y
    if (!updateFlight(cube, now)) {
      const home = cube.userData.home
      const k = entranceK(now, 250 + cube.userData.index * 90)
      cube.position.set(
        home.x + Math.sin(time * cube.userData.floatSpeed * 0.7 + cube.userData.floatPhase) * 0.08,
        home.y + Math.sin(time * cube.userData.floatSpeed + cube.userData.floatPhase) * 0.16 - k * 3.5,
        home.z,
      )
      cube.material.opacity = 0.4 * objFade
    }
  }

  for (const layer of starLayers) {
    layer.material.opacity = (0.4 + 0.55 * (0.5 + 0.5 * Math.sin(time * layer.userData.speed + layer.userData.phase))) * objFade
  }

  const targetX = -mouse.x * 0.18
  const targetY = mouse.y * 0.12 + window.scrollY * 0.0006
  parallax.x += (targetX - parallax.x) * Math.min(dt * 3, 1)
  parallax.y += (targetY - parallax.y) * Math.min(dt * 3, 1)
  group.position.set(parallax.x, parallax.y, 0)
  starScene.position.set(parallax.x * 0.4, parallax.y * 0.4, 0)

  // На мобильных canvas скрыт CSS — не тратим GPU на невидимую отрисовку
  if (window.innerWidth >= 600) {
    starRenderer.render(starScene, camera)
    renderer.render(scene, camera)
  }
}
