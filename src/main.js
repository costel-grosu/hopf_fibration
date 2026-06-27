import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { CONFIG, SECTION_PRESETS } from "./config.js?v=20260627-2";
import {
  buildFiberGeometry,
  buildSurfaceGeometry,
  samplePresetBasePoints,
} from "./hopf_math.js?v=20260627-2";

const errorPanel = document.querySelector("#errorPanel");

window.addEventListener("error", (event) => {
  if (!errorPanel) {
    return;
  }
  errorPanel.hidden = false;
  errorPanel.textContent = `Startup error: ${event.message}`;
});

window.addEventListener("unhandledrejection", (event) => {
  if (!errorPanel) {
    return;
  }
  errorPanel.hidden = false;
  errorPanel.textContent = `Async error: ${event.reason?.message ?? event.reason}`;
});

const canvas = document.querySelector("#scene");
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.xr.enabled = true;

const scene = new THREE.Scene();
scene.fog = new THREE.FogExp2(0x090a0d, 0.035);

const camera = new THREE.PerspectiveCamera(
  CONFIG.camera.fov,
  window.innerWidth / window.innerHeight,
  CONFIG.camera.near,
  CONFIG.camera.far,
);
camera.position.fromArray(CONFIG.camera.position);

const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.target.set(0, 0, 0);

const rig = new THREE.Group();
scene.add(rig);

const fiberGroup = new THREE.Group();
const baseGroup = new THREE.Group();
const surfaceGroup = new THREE.Group();
const baseTraceGroup = new THREE.Group();
rig.add(surfaceGroup, fiberGroup, baseGroup);

const ambient = new THREE.HemisphereLight(0xddeffd, 0x182017, 1.7);
scene.add(ambient);

const key = new THREE.DirectionalLight(0xffffff, 2.4);
key.position.set(3.5, 4.2, 5);
scene.add(key);

const fill = new THREE.PointLight(0x45d0b5, 18, 14);
fill.position.set(-3, -1.5, 2.2);
scene.add(fill);

const sectionSelect = document.querySelector("#sectionSelect");
const projectionSelect = document.querySelector("#projectionSelect");
const fiberCountInput = document.querySelector("#fiberCount");
const surfaceOpacityInput = document.querySelector("#surfaceOpacity");
const showFibersInput = document.querySelector("#showFibers");
const showSurfaceInput = document.querySelector("#showSurface");
const showBaseInput = document.querySelector("#showBase");
const showDepthInput = document.querySelector("#showDepth");
const animatePhaseInput = document.querySelector("#animatePhase");
const pauseButton = document.querySelector("#pauseButton");
const stopButton = document.querySelector("#stopButton");
const resetButton = document.querySelector("#resetButton");
const vrButton = document.querySelector("#vrButton");
const modeText = document.querySelector("#modeText");
const projectionBadge = document.querySelector("#projectionBadge");
const statsText = document.querySelector("#statsText");

for (const preset of SECTION_PRESETS) {
  const option = document.createElement("option");
  option.value = preset.id;
  option.textContent = preset.label;
  sectionSelect.append(option);
}

let state = {
  paused: false,
  stopped: false,
  phase: 0,
  lastPhaseRebuild: 0,
  preset: SECTION_PRESETS[0],
};

const baseSphere = new THREE.Mesh(
  new THREE.SphereGeometry(1, 48, 24),
  new THREE.MeshStandardMaterial({
    color: 0x1b3034,
    transparent: true,
    opacity: 0.16,
    roughness: 0.75,
    metalness: 0,
  }),
);
baseSphere.scale.setScalar(0.86);
baseSphere.position.set(-3.1, -1.8, 0);
baseGroup.add(baseSphere);

const baseWire = new THREE.LineSegments(
  new THREE.WireframeGeometry(new THREE.SphereGeometry(0.862, 24, 12)),
  new THREE.LineBasicMaterial({ color: 0x8fb9b4, transparent: true, opacity: 0.22 }),
);
baseWire.position.copy(baseSphere.position);
baseGroup.add(baseWire);
baseGroup.add(baseTraceGroup);

function disposeObject(object) {
  object.traverse((child) => {
    if (child.geometry) {
      child.geometry.dispose();
    }
    if (child.material) {
      if (Array.isArray(child.material)) {
        child.material.forEach((material) => material.dispose());
      } else {
        child.material.dispose();
      }
    }
  });
}

function clearGroup(group) {
  for (const child of [...group.children]) {
    group.remove(child);
    disposeObject(child);
  }
}

function makeBaseTrace(basePoints, color) {
  clearGroup(baseTraceGroup);

  const positions = [];
  for (const point of basePoints) {
    positions.push(
      baseSphere.position.x + point.x * 0.89,
      baseSphere.position.y + point.z * 0.89,
      baseSphere.position.z + point.y * 0.89,
    );
  }

  const pointGeometry = new THREE.BufferGeometry();
  pointGeometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  const points = new THREE.Points(
    pointGeometry,
    new THREE.PointsMaterial({ color, size: 0.045, sizeAttenuation: true }),
  );
  baseTraceGroup.add(points);

  if (basePoints.length > 2 && state.preset.kind === "curve") {
    const lineGeometry = new THREE.BufferGeometry();
    lineGeometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    baseTraceGroup.add(
      new THREE.Line(
        lineGeometry,
        new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.8 }),
      ),
    );
  }
}

function rebuildVisualization() {
  clearGroup(fiberGroup);
  clearGroup(surfaceGroup);

  state.preset = SECTION_PRESETS.find((preset) => preset.id === sectionSelect.value) ?? SECTION_PRESETS[0];
  const projection = projectionSelect.value;
  const count = Number(fiberCountInput.value);
  const surfaceOpacity = Number(surfaceOpacityInput.value) / 100;
  const basePoints = samplePresetBasePoints(
    state.preset,
    state.preset.kind === "points" ? count : CONFIG.hopf.curveSamples,
  );
  const visibleFiberPoints =
    state.preset.kind === "points" ? basePoints : samplePresetBasePoints(state.preset, count);

  const colorA = new THREE.Color(state.preset.colorA);
  const colorB = new THREE.Color(state.preset.colorB);
  makeBaseTrace(visibleFiberPoints, state.preset.colorB);

  visibleFiberPoints.forEach((basePoint, index) => {
    const color = colorA.clone().lerp(colorB, index / Math.max(1, visibleFiberPoints.length - 1));
    const material = new THREE.LineBasicMaterial({
      color,
      transparent: true,
      opacity: showDepthInput.checked ? 0.82 : 1,
    });
    const line = new THREE.Line(
      buildFiberGeometry(basePoint, projection, CONFIG.hopf, state.phase),
      material,
    );
    fiberGroup.add(line);
  });

  if (state.preset.kind === "curve") {
    const material = new THREE.MeshStandardMaterial({
      color: state.preset.colorA,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: surfaceOpacity,
      roughness: 0.48,
      metalness: 0.08,
      depthWrite: surfaceOpacity > 0.42,
    });
    const mesh = new THREE.Mesh(
      buildSurfaceGeometry(basePoints, projection, CONFIG.hopf, state.phase),
      material,
    );
    surfaceGroup.add(mesh);
  }

  fiberGroup.visible = showFibersInput.checked;
  surfaceGroup.visible = showSurfaceInput.checked && state.preset.kind === "curve";
  baseGroup.visible = showBaseInput.checked;
  scene.fog.density = showDepthInput.checked ? 0.035 : 0;
  modeText.textContent = state.preset.description;
  projectionBadge.textContent = projection;
  statsText.textContent = `${visibleFiberPoints.length} fibers`;
}

function resetView() {
  rig.position.set(0, 0, 0);
  rig.rotation.set(0, 0, 0);
  rig.scale.setScalar(1);
  camera.position.fromArray(CONFIG.camera.position);
  controls.target.set(0, 0, 0);
  controls.update();
}

function setPaused(paused) {
  state.paused = paused;
  pauseButton.textContent = paused ? "Resume simulation" : "Pause simulation";
}

function stopRendering() {
  state.stopped = true;
  stopButton.textContent = "Rendering stopped";
  renderer.setAnimationLoop(null);
}

function render(time) {
  if (!state.paused && animatePhaseInput.checked) {
    rig.rotation.y = Math.sin(time * 0.00018) * 0.18;
    rig.rotation.z = Math.cos(time * 0.00013) * 0.08;
    const nextPhase = time * 0.00022;
    if (time - state.lastPhaseRebuild > 140) {
      state.phase = nextPhase;
      state.lastPhaseRebuild = time;
      rebuildVisualization();
    }
  }

  controls.update();
  renderer.render(scene, camera);
}

async function enterVr() {
  if (!navigator.xr) {
    vrButton.textContent = "VR unavailable";
    return;
  }

  try {
    const supported = await navigator.xr.isSessionSupported("immersive-vr");
    if (!supported) {
      vrButton.textContent = "VR unavailable";
      return;
    }

    const session = await navigator.xr.requestSession("immersive-vr", {
      optionalFeatures: ["local-floor", "bounded-floor", "hand-tracking"],
    });
    rig.position.fromArray(CONFIG.vr.position);
    rig.scale.setScalar(CONFIG.vr.initialScale);
    await renderer.xr.setSession(session);
  } catch (error) {
    console.warn("Unable to start WebXR session", error);
    vrButton.textContent = "VR blocked";
  }
}

function onResize() {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
}

[
  sectionSelect,
  projectionSelect,
  fiberCountInput,
  surfaceOpacityInput,
  showFibersInput,
  showSurfaceInput,
  showBaseInput,
  showDepthInput,
].forEach((control) => control.addEventListener("input", rebuildVisualization));

pauseButton.addEventListener("click", () => setPaused(!state.paused));
stopButton.addEventListener("click", stopRendering);
resetButton.addEventListener("click", resetView);
vrButton.addEventListener("click", enterVr);
window.addEventListener("resize", onResize);
window.addEventListener("keydown", (event) => {
  if (event.code === "Space" && event.target === document.body) {
    event.preventDefault();
    setPaused(!state.paused);
  }
});

rebuildVisualization();
renderer.setAnimationLoop(render);
