import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { CONFIG, SECTION_PRESETS } from "./config.js?v=20260627-43";
import {
  buildFiberGeometry,
  buildSurfaceGeometry,
  samplePresetBaseSets,
} from "./hopf_math.js?v=20260627-43";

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
renderer.xr.setFoveation?.(0);

const scene = new THREE.Scene();
scene.fog = new THREE.FogExp2(0xffffff, 0.035);

const camera = new THREE.PerspectiveCamera(
  CONFIG.camera.fov,
  window.innerWidth / window.innerHeight,
  CONFIG.camera.near,
  CONFIG.camera.far,
);
camera.position.fromArray(CONFIG.camera.position);
scene.add(camera);

const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.target.set(0, 0, 0);

const rig = new THREE.Group();
scene.add(rig);

const fiberGroup = new THREE.Group();
const baseGroup = new THREE.Group();
const surfaceGroup = new THREE.Group();
const baseTraceGroup = new THREE.Group();
rig.add(surfaceGroup, fiberGroup);
camera.add(baseGroup);
baseGroup.renderOrder = 20;
baseGroup.scale.setScalar(0.48);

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
const surfaceStyleSelect = document.querySelector("#surfaceStyleSelect");
const surfaceTextureSelect = document.querySelector("#surfaceTextureSelect");
const surfacePaletteSelect = document.querySelector("#surfacePaletteSelect");
const surfaceAlphaSelect = document.querySelector("#surfaceAlphaSelect");
const sectionBuildSelect = document.querySelector("#sectionBuildSelect");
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
const perfText = document.querySelector("#perfText");

populateSectionSelect();
sectionSelect.value = "longitudes";

let state = {
  paused: false,
  stopped: false,
  phase: 0,
  lastPhaseRebuild: 0,
  lastBuildStep: 0,
  orderedVisibleSegments: 1,
  randomVisibleSegments: new Set(),
  randomSegmentCount: 1,
  scanProgress: 0,
  lastVisibleBuildSegments: 0,
  buildSignature: "",
  preset: SECTION_PRESETS[0],
};

let liveSurfaceMaterials = [];
const cameraWorldQuaternion = new THREE.Quaternion();
const rigWorldQuaternion = new THREE.Quaternion();
const controllerWorldQuaternion = new THREE.Quaternion();
const previousControllerQuaternion = new THREE.Quaternion();
const controllerDeltaQuaternion = new THREE.Quaternion();
const controllerWorldPosition = new THREE.Vector3();
const rigWorldPosition = new THREE.Vector3();
const previousGrabVector = new THREE.Vector3();
const currentGrabVector = new THREE.Vector3();
const grabDeltaQuaternion = new THREE.Quaternion();
const surfaceTextures = createSurfaceTextures();
const xrControllers = [renderer.xr.getController(0), renderer.xr.getController(1)];
const xrInputState = {
  rotatingController: null,
  previousExitPressed: false,
};
const perf = {
  clearMs: 0,
  sampleMs: 0,
  fiberGeometryMs: 0,
  surfaceGeometryMs: 0,
  objectMs: 0,
  rebuildTotalMs: 0,
  triangleCount: 0,
  updateMs: 0,
  renderMs: 0,
  frameMs: 0,
  fps: 0,
  lastFrameTime: 0,
  lastDisplayUpdate: 0,
};
const BUILD_STEP_MS = 620;
const SCAN_STEP_MS = 300;
const SCAN_PROGRESS_STEP = 0.008;

for (const [index, controller] of xrControllers.entries()) {
  controller.userData.xrIndex = index;
  controller.userData.isSelecting = false;
  controller.userData.isSqueezing = false;
  controller.userData.handedness = "";
  controller.userData.inputSource = null;
  controller.addEventListener("connected", (event) => {
    controller.userData.handedness = event.data?.handedness ?? "";
    controller.userData.inputSource = event.data ?? null;
  });
  controller.addEventListener("disconnected", () => {
    controller.userData.isSelecting = false;
    controller.userData.isSqueezing = false;
    if (xrInputState.rotatingController === controller) {
      xrInputState.rotatingController = null;
    }
    controller.userData.handedness = "";
    controller.userData.inputSource = null;
  });
  controller.addEventListener("selectstart", () => {
    controller.userData.isSelecting = true;
  });
  controller.addEventListener("selectend", () => {
    controller.userData.isSelecting = false;
  });
  controller.addEventListener("squeezestart", () => {
    controller.userData.isSqueezing = true;
  });
  controller.addEventListener("squeezeend", () => {
    controller.userData.isSqueezing = false;
  });
  scene.add(controller);
}

const baseSphere = new THREE.Mesh(
  new THREE.SphereGeometry(1, 48, 24),
  new THREE.MeshBasicMaterial({
    color: 0x1b3034,
    transparent: true,
    opacity: 0.34,
    depthTest: false,
    depthWrite: false,
  }),
);
baseSphere.scale.setScalar(0.86);
baseGroup.add(baseSphere);

const baseWire = new THREE.LineSegments(
  new THREE.WireframeGeometry(new THREE.SphereGeometry(0.862, 24, 12)),
  new THREE.LineBasicMaterial({
    color: 0x8fb9b4,
    transparent: true,
    opacity: 0.38,
    depthTest: false,
    depthWrite: false,
  }),
);
baseWire.position.copy(baseSphere.position);
baseGroup.add(baseWire);
baseGroup.add(baseTraceGroup);
positionBaseInset();
syncBaseInsetOrientation();

function disposeObject(object) {
  const disposedGeometries = new Set();
  const disposedMaterials = new Set();

  object.traverse((child) => {
    if (child.geometry && !disposedGeometries.has(child.geometry)) {
      child.geometry.dispose();
      disposedGeometries.add(child.geometry);
    }
    if (child.material) {
      if (Array.isArray(child.material)) {
        child.material.forEach((material) => {
          if (!disposedMaterials.has(material)) {
            material.dispose();
            disposedMaterials.add(material);
          }
        });
      } else if (!disposedMaterials.has(child.material)) {
        child.material.dispose();
        disposedMaterials.add(child.material);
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

function makeBaseTraces(baseSets, paletteContext) {
  clearGroup(baseTraceGroup);
  let surfaceIndex = 0;

  for (const baseSet of baseSets) {
    const color = baseSet.colorB ?? baseSet.colorA;
    const positions = [];
    for (const point of baseSet.visibleFiberPoints) {
      positions.push(
        baseSphere.position.x + point.x * 0.89,
        baseSphere.position.y + point.z * 0.89,
        baseSphere.position.z + point.y * 0.89,
      );
    }

    if (baseSet.kind === "curve" && surfaceStyleSelect.value === "textured") {
      const surfaceColor = new THREE.Color(baseSet.colorA).lerp(new THREE.Color(baseSet.colorB), 0.12);
      const { frontColor, backColor } = makeSurfacePalette(
        surfaceColor,
        surfacePaletteSelect.value,
        surfaceIndex,
        paletteContext,
      );
      addBaseTracePoints(positions, backColor, 0.034, 20);
      addBaseTracePoints(scaleBasePositions(positions, 1.028), frontColor, 0.05, 21);
      surfaceIndex += 1;
    } else {
      addBaseTracePoints(positions, color, 0.045, 21);
    }

    if (baseSet.kind === "curve" && baseSet.surfacePoints.length > 2) {
      const linePositions = [];
      for (const point of baseSet.surfacePoints) {
        linePositions.push(
          baseSphere.position.x + point.x * 0.89,
          baseSphere.position.y + point.z * 0.89,
          baseSphere.position.z + point.y * 0.89,
        );
      }

      const lineGeometry = new THREE.BufferGeometry();
      lineGeometry.setAttribute("position", new THREE.Float32BufferAttribute(linePositions, 3));
      const line = new THREE.Line(
        lineGeometry,
        new THREE.LineBasicMaterial({
          color,
          transparent: true,
          opacity: 0.88,
          depthTest: false,
          depthWrite: false,
        }),
      );
      baseTraceGroup.add(line);
    }
  }
}

function addBaseTracePoints(positions, color, size, renderOrder) {
  const pointGeometry = new THREE.BufferGeometry();
  pointGeometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  const points = new THREE.Points(
    pointGeometry,
    new THREE.PointsMaterial({
      color,
      size,
      sizeAttenuation: true,
      depthTest: false,
      depthWrite: false,
    }),
  );
  points.renderOrder = renderOrder;
  baseTraceGroup.add(points);
}

function scaleBasePositions(positions, scale) {
  const scaled = [];
  for (let index = 0; index < positions.length; index += 3) {
    const x = positions[index] - baseSphere.position.x;
    const y = positions[index + 1] - baseSphere.position.y;
    const z = positions[index + 2] - baseSphere.position.z;
    scaled.push(
      baseSphere.position.x + x * scale,
      baseSphere.position.y + y * scale,
      baseSphere.position.z + z * scale,
    );
  }
  return scaled;
}

function rebuildVisualization() {
  const rebuildStart = performance.now();
  const clearStart = performance.now();
  clearGroup(fiberGroup);
  clearGroup(surfaceGroup);
  liveSurfaceMaterials = [];
  perf.clearMs = performance.now() - clearStart;

  state.preset = SECTION_PRESETS.find((preset) => preset.id === sectionSelect.value) ?? SECTION_PRESETS[0];
  const projection = projectionSelect.value;
  const count = Number(fiberCountInput.value);
  const surfaceOpacity = Number(surfaceOpacityInput.value) / 100;
  const sampleStart = performance.now();
  const baseSets = samplePresetBaseSets(
    state.preset,
    count,
    CONFIG.hopf.curveSamples,
    CONFIG.hopf.basePoleMargin,
    CONFIG.hopf.maxBaseSegmentChord,
  );
  perf.sampleMs = performance.now() - sampleStart;
  const buildMode = sectionBuildSelect.value;
  const segmentCount = countBuildSegments(baseSets);
  resetBuildStateIfNeeded(state.preset.id, buildMode, segmentCount);
  const displayBaseSets = applySectionBuildMode(baseSets, buildMode);
  perf.fiberGeometryMs = 0;
  perf.surfaceGeometryMs = 0;
  perf.objectMs = 0;
  perf.triangleCount = 0;
  let totalFibers = 0;
  let surfaceCount = 0;
  const paletteContext = { usedHues: [] };
  const basePaletteContext = { usedHues: [] };

  const baseTraceStart = performance.now();
  makeBaseTraces(displayBaseSets, basePaletteContext);
  perf.objectMs += performance.now() - baseTraceStart;

  for (const baseSet of displayBaseSets) {
    const colorStart = performance.now();
    const colorA = new THREE.Color(baseSet.colorA);
    const colorB = new THREE.Color(baseSet.colorB);
    totalFibers += baseSet.visibleFiberPoints.length;
    perf.objectMs += performance.now() - colorStart;

    baseSet.visibleFiberPoints.forEach((basePoint, index) => {
      const objectStart = performance.now();
      const color = colorA.clone().lerp(colorB, index / Math.max(1, baseSet.visibleFiberPoints.length - 1));
      const material = new THREE.LineBasicMaterial({
        color,
        transparent: true,
        opacity: showDepthInput.checked ? 0.82 : 1,
      });
      perf.objectMs += performance.now() - objectStart;

      const geometryStart = performance.now();
      const geometry = buildFiberGeometry(basePoint, projection, CONFIG.hopf, state.phase);
      perf.fiberGeometryMs += performance.now() - geometryStart;

      const lineStart = performance.now();
      const line = new THREE.LineSegments(
        geometry,
        material,
      );
      fiberGroup.add(line);
      perf.objectMs += performance.now() - lineStart;
    });

    if (baseSet.kind === "curve") {
      const materialStart = performance.now();
      const materials = createSurfaceMaterial(
        baseSet.colorA,
        baseSet.colorB,
        surfaceCount,
        paletteContext,
        surfaceOpacity,
        surfaceStyleSelect.value,
        surfaceAlphaSelect.value,
        surfaceTextureSelect.value,
        surfacePaletteSelect.value,
      );
      perf.objectMs += performance.now() - materialStart;

      const geometryStart = performance.now();
      const geometry = buildSurfaceGeometry(baseSet.surfacePoints, projection, CONFIG.hopf, state.phase);
      perf.triangleCount += geometry.index ? geometry.index.count / 3 : 0;
      perf.surfaceGeometryMs += performance.now() - geometryStart;

      const meshStart = performance.now();
      const surfaceMaterials = Array.isArray(materials) ? materials : [materials];
      surfaceMaterials.forEach((material, index) => {
        const mesh = new THREE.Mesh(geometry, material);
        mesh.renderOrder = index;
        surfaceGroup.add(mesh);
      });
      surfaceCount += 1;
      perf.objectMs += performance.now() - meshStart;
    }
  }

  const visibilityStart = performance.now();
  fiberGroup.visible = showFibersInput.checked;
  surfaceGroup.visible = showSurfaceInput.checked && surfaceCount > 0;
  baseGroup.visible = showBaseInput.checked;
  scene.fog.density = showDepthInput.checked ? 0.035 : 0;
  modeText.textContent = state.preset.description;
  projectionBadge.textContent = projection;
  statsText.textContent = buildMode === "all"
    ? `${totalFibers} fibers, ${surfaceCount} surfaces`
    : `${visibleBuildSegmentCount()} / ${segmentCount} S2 segments`;
  perf.objectMs += performance.now() - visibilityStart;
  perf.rebuildTotalMs = performance.now() - rebuildStart;
  updatePerfReadout();
}

function populateSectionSelect() {
  const categoryGroups = new Map();

  for (const preset of SECTION_PRESETS) {
    const category = preset.category ?? "Sections";
    let parent = categoryGroups.get(category);
    if (!parent) {
      parent = document.createElement("optgroup");
      parent.label = category;
      categoryGroups.set(category, parent);
      sectionSelect.append(parent);
    }

    const option = document.createElement("option");
    option.value = preset.id;
    option.textContent = preset.label;
    parent.append(option);
  }
}

function countBuildSegments(baseSets) {
  return baseSets.reduce((sum, baseSet) => {
    if (baseSet.kind === "curve") {
      return sum + Math.max(1, baseSet.surfacePoints.length - 1);
    }
    return sum + baseSet.visibleFiberPoints.length;
  }, 0);
}

function resetBuildStateIfNeeded(presetId, mode, segmentCount) {
  const signature = `${presetId}:${mode}:${segmentCount}`;
  if (signature === state.buildSignature) {
    return;
  }

  state.buildSignature = signature;
  state.lastBuildStep = performance.now();
  state.orderedVisibleSegments = 1;
  state.randomSegmentCount = Math.min(segmentCount, Math.max(1, Math.round(segmentCount * 0.4)));
  state.randomVisibleSegments = new Set();
  state.scanProgress = 0.25;
  state.lastVisibleBuildSegments = mode === "all" ? segmentCount : 0;

  const initialKeys = Array.from({ length: segmentCount }, (_, index) => index);
  shuffleInPlace(initialKeys);
  for (const key of initialKeys.slice(0, state.randomSegmentCount)) {
    state.randomVisibleSegments.add(key);
  }
}

function applySectionBuildMode(baseSets, mode) {
  if (mode === "all") {
    state.lastVisibleBuildSegments = countBuildSegments(baseSets);
    return baseSets;
  }

  const selected = makeSelectedSegmentSet(baseSets, mode);
  state.lastVisibleBuildSegments = selected.size;
  const result = [];
  let segmentCursor = 0;

  baseSets.forEach((baseSet, baseSetIndex) => {
    if (baseSet.kind !== "curve") {
      const points = [];
      for (const point of baseSet.visibleFiberPoints) {
        if (selected.has(segmentCursor)) {
          points.push(point);
        }
        segmentCursor += 1;
      }
      if (points.length > 0) {
        result.push({
          ...baseSet,
          surfacePoints: points,
          visibleFiberPoints: points,
        });
      }
      return;
    }

    const segmentRuns = [];
    let activeRun = null;
    const segmentTotal = Math.max(1, baseSet.surfacePoints.length - 1);
    for (let segmentIndex = 0; segmentIndex < segmentTotal; segmentIndex += 1) {
      const selectedSegment = selected.has(segmentCursor);
      if (selectedSegment && !activeRun) {
        activeRun = [segmentIndex, segmentIndex + 1];
      } else if (selectedSegment && activeRun) {
        activeRun[1] = segmentIndex + 1;
      } else if (!selectedSegment && activeRun) {
        segmentRuns.push(activeRun);
        activeRun = null;
      }
      segmentCursor += 1;
    }
    if (activeRun) {
      segmentRuns.push(activeRun);
    }

    for (const [start, end] of segmentRuns) {
      const surfacePoints = baseSet.surfacePoints.slice(start, end + 1);
      result.push({
        ...baseSet,
        key: `${baseSetIndex}:${start}:${end}`,
        surfacePoints,
        visibleFiberPoints: pickVisiblePointsFromRun(surfacePoints),
      });
    }
  });

  return result;
}

function makeSelectedSegmentSet(baseSets, mode) {
  if (mode === "ordered") {
    return makeOrderedSegmentSet(baseSets, state.orderedVisibleSegments);
  }
  if (mode === "random") {
    return state.randomVisibleSegments;
  }
  if (mode === "scanNorthSouth") {
    return makeNorthSouthScanSegmentSet(baseSets);
  }
  if (mode === "scanEastWest") {
    return makeLongitudeScanSegmentSet(baseSets);
  }

  return new Set();
}

function makeOrderedSegmentSet(baseSets, visibleCount) {
  const selected = new Set();
  const total = countBuildSegments(baseSets);
  for (let index = 0; index < Math.min(total, visibleCount); index += 1) {
    selected.add(index);
  }
  return selected;
}

function pickVisiblePointsFromRun(points) {
  if (points.length <= 2) {
    return points;
  }

  const middle = points[Math.floor(points.length / 2)];
  return [points[0], middle, points[points.length - 1]];
}

function visibleBuildSegmentCount() {
  return state.lastVisibleBuildSegments;
}

function stepSectionBuildAnimation() {
  const mode = sectionBuildSelect.value;
  if (mode === "all") {
    return;
  }

  const count = Number(fiberCountInput.value);
  const baseSets = samplePresetBaseSets(
    state.preset,
    count,
    CONFIG.hopf.curveSamples,
    CONFIG.hopf.basePoleMargin,
    CONFIG.hopf.maxBaseSegmentChord,
  );
  const segmentCount = countBuildSegments(baseSets);
  resetBuildStateIfNeeded(state.preset.id, mode, segmentCount);

  if (mode === "ordered") {
    state.orderedVisibleSegments = (state.orderedVisibleSegments % Math.max(1, segmentCount)) + 1;
  } else if (isScanBuildMode(mode)) {
    state.scanProgress = (state.scanProgress + SCAN_PROGRESS_STEP) % 1;
  } else {
    stepRandomSegments(segmentCount);
  }

  rebuildVisualization();
}

function isScanBuildMode(mode) {
  return mode === "scanNorthSouth" || mode === "scanEastWest";
}

function makeNorthSouthScanSegmentSet(baseSets) {
  const selected = new Set();
  let segmentCursor = 0;

  for (const baseSet of baseSets) {
    if (baseSet.kind !== "curve") {
      for (const point of baseSet.visibleFiberPoints) {
        if (isInsideSweepWindow((1 - point.z) * 0.5)) {
          selected.add(segmentCursor);
        }
        segmentCursor += 1;
      }
      continue;
    }

    const segmentTotal = Math.max(1, baseSet.surfacePoints.length - 1);
    for (let segmentIndex = 0; segmentIndex < segmentTotal; segmentIndex += 1) {
      const midpoint = midpointOnSphere(
        baseSet.surfacePoints[segmentIndex],
        baseSet.surfacePoints[Math.min(segmentIndex + 1, baseSet.surfacePoints.length - 1)],
      );
      if (isInsideSweepWindow((1 - midpoint.z) * 0.5)) {
        selected.add(segmentCursor);
      }
      segmentCursor += 1;
    }
  }

  return selected;
}

function makeLongitudeScanSegmentSet(baseSets) {
  const selected = new Set();
  let segmentCursor = 0;

  for (const baseSet of baseSets) {
    if (baseSet.kind !== "curve") {
      for (const point of baseSet.visibleFiberPoints) {
        if (isInsideSweepWindow(normalizedLongitude(point))) {
          selected.add(segmentCursor);
        }
        segmentCursor += 1;
      }
      continue;
    }

    const segmentTotal = Math.max(1, baseSet.surfacePoints.length - 1);
    for (let segmentIndex = 0; segmentIndex < segmentTotal; segmentIndex += 1) {
      const midpoint = midpointOnSphere(
        baseSet.surfacePoints[segmentIndex],
        baseSet.surfacePoints[Math.min(segmentIndex + 1, baseSet.surfacePoints.length - 1)],
      );
      if (isInsideSweepWindow(normalizedLongitude(midpoint))) {
        selected.add(segmentCursor);
      }
      segmentCursor += 1;
    }
  }

  return selected;
}

function isInsideSweepWindow(position) {
  if (state.scanProgress < 0.5) {
    return position <= state.scanProgress * 2;
  }
  return position >= (state.scanProgress - 0.5) * 2;
}

function normalizedLongitude(point) {
  return (Math.atan2(point.y, point.x) + Math.PI) / (Math.PI * 2);
}

function midpointOnSphere(a, b) {
  const x = (a.x + b.x) * 0.5;
  const y = (a.y + b.y) * 0.5;
  const z = (a.z + b.z) * 0.5;
  const length = Math.hypot(x, y, z) || 1;
  return {
    x: x / length,
    y: y / length,
    z: z / length,
  };
}

function stepRandomSegments(segmentCount) {
  if (segmentCount <= 1) {
    state.randomVisibleSegments = new Set([0]);
    return;
  }

  const shouldAdd = state.randomVisibleSegments.size <= 1
    || (state.randomVisibleSegments.size < segmentCount && Math.random() > 0.48);
  const candidates = [];

  for (let index = 0; index < segmentCount; index += 1) {
    const visible = state.randomVisibleSegments.has(index);
    if ((shouldAdd && !visible) || (!shouldAdd && visible)) {
      candidates.push(index);
    }
  }

  if (candidates.length === 0) {
    return;
  }

  const key = candidates[Math.floor(Math.random() * candidates.length)];
  if (shouldAdd) {
    state.randomVisibleSegments.add(key);
  } else {
    state.randomVisibleSegments.delete(key);
  }
}

function shuffleInPlace(items) {
  for (let index = items.length - 1; index > 0; index -= 1) {
    const swapIndex = Math.floor(Math.random() * (index + 1));
    [items[index], items[swapIndex]] = [items[swapIndex], items[index]];
  }
}

function createSurfaceMaterial(colorA, colorB, surfaceIndex, paletteContext, opacity, style, alphaMode, textureName, paletteName) {
  const resolvedOpacity = alphaMode === "opaque" ? 1 : opacity;
  const isOpaque = alphaMode === "opaque";
  const isTransparent = !isOpaque;

  if (style === "textured") {
    const texture = surfaceTextures[textureName] ?? surfaceTextures.weave;
    const surfaceColor = new THREE.Color(colorA).lerp(new THREE.Color(colorB), 0.12);
    const { frontColor, backColor } = makeSurfacePalette(surfaceColor, paletteName, surfaceIndex, paletteContext);
    const shared = {
      map: texture,
      transparent: false,
      opacity: 1,
      roughness: 0.58,
      metalness: 0.02,
      depthWrite: true,
    };

    return [
      new THREE.MeshStandardMaterial({
        ...shared,
        color: frontColor,
        side: THREE.FrontSide,
      }),
      new THREE.MeshStandardMaterial({
        ...shared,
        color: backColor,
        side: THREE.BackSide,
      }),
    ];
  }

  if (style === "glass") {
    return new THREE.MeshPhysicalMaterial({
      color: colorA,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: alphaMode === "transparent" ? Math.min(0.55, opacity + 0.18) : Math.min(0.75, opacity + 0.28),
      roughness: 0.12,
      metalness: 0,
      transmission: 0.2,
      thickness: 0.45,
      depthWrite: false,
    });
  }

  if (style === "wire") {
    return new THREE.MeshBasicMaterial({
      color: colorB,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: alphaMode === "opaque" ? 1 : Math.max(0.18, opacity),
      wireframe: true,
      depthWrite: false,
    });
  }

  if (style === "bands" || style === "normals") {
    const material = new THREE.ShaderMaterial({
      side: THREE.DoubleSide,
      transparent: isTransparent,
      depthWrite: isOpaque || resolvedOpacity > 0.5,
      uniforms: {
        colorA: { value: new THREE.Color(colorA) },
        colorB: { value: new THREE.Color(colorB) },
        opacity: { value: resolvedOpacity },
        time: { value: state.phase },
        mode: { value: style === "bands" ? 1 : 2 },
      },
      vertexShader: `
        varying vec3 vNormal;
        varying vec3 vPosition;

        void main() {
          vNormal = normalize(normalMatrix * normal);
          vPosition = position;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform vec3 colorA;
        uniform vec3 colorB;
        uniform float opacity;
        uniform float time;
        uniform int mode;
        varying vec3 vNormal;
        varying vec3 vPosition;

        void main() {
          vec3 normalColor = normalize(vNormal) * 0.5 + 0.5;
          float bands = 0.5 + 0.5 * sin(vPosition.x * 2.8 + vPosition.y * 4.4 + vPosition.z * 3.2 + time * 5.0);
          float rim = pow(1.0 - abs(vNormal.z), 1.7);
          vec3 bandColor = mix(colorA, colorB, smoothstep(0.2, 0.9, bands));
          vec3 color = mode == 2 ? mix(normalColor, colorB, 0.22) : mix(bandColor, vec3(1.0), rim * 0.18);
          gl_FragColor = vec4(color, opacity);
        }
      `,
    });
    liveSurfaceMaterials.push(material);
    return material;
  }

  return new THREE.MeshStandardMaterial({
    color: colorA,
    side: THREE.DoubleSide,
    transparent: isTransparent,
    opacity: resolvedOpacity,
    roughness: 0.48,
    metalness: 0.08,
    depthWrite: isOpaque || resolvedOpacity > 0.42,
  });
}

function createSurfaceTextures() {
  return {
    weave: createProceduralTexture("weave"),
    contours: createProceduralTexture("contours"),
    grain: createProceduralTexture("grain"),
  };
}

function createProceduralTexture(kind) {
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const context = canvas.getContext("2d");
  const image = context.createImageData(size, size);

  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const index = (y * size + x) * 4;
      const u = x / size;
      const v = y / size;
      let shade = 210;
      let accent = 0;

      if (kind === "weave") {
        const vertical = Math.sin(u * Math.PI * 32) > 0.72 ? 1 : 0;
        const horizontal = Math.sin(v * Math.PI * 32) > 0.72 ? 1 : 0;
        const thread = Math.sin((u + v) * Math.PI * 12) * 14;
        shade = 176 + vertical * 48 + horizontal * 34 + thread;
        accent = vertical && horizontal ? 32 : 0;
      } else if (kind === "contours") {
        const radial = Math.hypot(u - 0.5, v - 0.5);
        const rings = Math.sin((radial * 18 + u * 2.4 - v * 1.5) * Math.PI);
        shade = rings > 0.18 ? 232 : 126;
        accent = rings > 0.82 ? 48 : 0;
      } else {
        const noise = fract(Math.sin((x * 12.9898 + y * 78.233) * 0.015) * 43758.5453);
        const fleck = noise > 0.92 ? 62 : 0;
        const soft = Math.sin(u * Math.PI * 10) * Math.sin(v * Math.PI * 8) * 18;
        shade = 168 + noise * 45 + soft + fleck;
        accent = noise < 0.12 ? 36 : 0;
      }

      image.data[index] = clampByte(shade + accent);
      image.data[index + 1] = clampByte(shade + (kind === "contours" ? 18 : 6));
      image.data[index + 2] = clampByte(shade - (kind === "weave" ? 18 : 4));
      image.data[index + 3] = 255;
    }
  }

  context.putImageData(image, 0, 0);
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(kind === "grain" ? 4 : 3, kind === "grain" ? 4 : 3);
  texture.anisotropy = 8;
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  return texture;
}

function fract(value) {
  return value - Math.floor(value);
}

function clampByte(value) {
  return Math.max(0, Math.min(255, Math.round(value)));
}

function makeSurfacePalette(color, paletteName, surfaceIndex, paletteContext) {
  const hsl = {};
  color.getHSL(hsl);

  if (paletteName === "bandedComplement") {
    return makeBandedPalette(surfaceIndex, paletteContext, [0.53, 0.1, 0.78, 0.32, 0.0, 0.62], 0.5, 0.92, 0.58);
  }

  if (paletteName === "bandedSplit") {
    return makeBandedPalette(surfaceIndex, paletteContext, [0.56, 0.08, 0.72, 0.28, 0.9, 0.42], 0.42, 0.9, 0.58);
  }

  if (paletteName === "bandedTriad") {
    return makeBandedPalette(surfaceIndex, paletteContext, [0.0, 0.18, 0.36, 0.54, 0.72, 0.88], 1 / 3, 0.9, 0.58);
  }

  if (paletteName === "split") {
    return {
      frontColor: makeVividSurfaceColor(color, 0.04, 0.92, 0.58),
      backColor: makeVividSurfaceColor(color, 0.42, 0.84, 0.56),
    };
  }

  if (paletteName === "triad") {
    return {
      frontColor: makeVividSurfaceColor(color, 1 / 3, 0.9, 0.57),
      backColor: makeVividSurfaceColor(color, 2 / 3, 0.9, 0.55),
    };
  }

  if (paletteName === "thermal") {
    return {
      frontColor: new THREE.Color().setHSL(0.06 + hsl.h * 0.08, 0.92, 0.58),
      backColor: new THREE.Color().setHSL(0.56 + hsl.h * 0.08, 0.74, 0.54),
    };
  }

  if (paletteName === "spectral") {
    return {
      frontColor: makeVividSurfaceColor(color, 0.16, 0.96, 0.6),
      backColor: makeVividSurfaceColor(color, 0.64, 0.88, 0.58),
    };
  }

  return {
    frontColor: makeVividSurfaceColor(color, 0, 0.92, 0.58),
    backColor: makeVividSurfaceColor(color, 0.5, 0.88, 0.56),
  };
}

function makeBandedPalette(surfaceIndex, paletteContext, frontBands, backOffset, saturation, lightness) {
  const usedHues = paletteContext.usedHues;
  const frontHue = chooseSeparatedHue(frontBands, surfaceIndex, usedHues);
  usedHues.push(frontHue);
  const backHue = chooseSeparatedHue(
    frontBands.map((hue) => wrapUnit(hue + backOffset)),
    surfaceIndex,
    usedHues,
  );
  usedHues.push(backHue);

  return {
    frontColor: hslColor(frontHue, saturation, lightness),
    backColor: hslColor(backHue, saturation * 0.9, lightness * 0.96),
  };
}

function chooseSeparatedHue(baseHues, surfaceIndex, usedHues) {
  const goldenStep = 0.61803398875;
  let bestHue = baseHues[surfaceIndex % baseHues.length];
  let bestDistance = -1;

  for (let attempt = 0; attempt < baseHues.length + 5; attempt += 1) {
    const baseHue = baseHues[(surfaceIndex + attempt) % baseHues.length];
    const hue = wrapUnit(baseHue + Math.floor(surfaceIndex / baseHues.length) * goldenStep);
    const distance = usedHues.length === 0
      ? 1
      : Math.min(...usedHues.map((usedHue) => circularHueDistance(hue, usedHue)));
    if (distance > bestDistance) {
      bestHue = hue;
      bestDistance = distance;
    }
    if (distance >= 0.18) {
      return hue;
    }
  }

  return bestHue;
}

function hslColor(hue, saturation, lightness) {
  return new THREE.Color().setHSL(wrapUnit(hue), saturation, lightness);
}

function circularHueDistance(a, b) {
  const distance = Math.abs(wrapUnit(a) - wrapUnit(b));
  return Math.min(distance, 1 - distance);
}

function wrapUnit(value) {
  return ((value % 1) + 1) % 1;
}

function makeVividSurfaceColor(color, hueShift, saturation = 0.9, lightness = 0.56) {
  const hsl = {};
  color.getHSL(hsl);
  return new THREE.Color().setHSL(
    (hsl.h + hueShift) % 1,
    THREE.MathUtils.clamp(Math.max(hsl.s, saturation), 0, 1),
    THREE.MathUtils.clamp(Math.max(hsl.l, lightness), 0, 0.74),
  );
}

function resetView() {
  rig.position.set(0, 0, 0);
  rig.rotation.set(0, 0, 0);
  rig.scale.setScalar(1);
  camera.position.fromArray(CONFIG.camera.position);
  controls.target.set(0, 0, 0);
  controls.update();
  positionBaseInset();
  syncBaseInsetOrientation();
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
  const frameStart = performance.now();
  if (perf.lastFrameTime > 0) {
    perf.frameMs = time - perf.lastFrameTime;
    perf.fps = perf.frameMs > 0 ? 1000 / perf.frameMs : 0;
  }
  perf.lastFrameTime = time;

  for (const material of liveSurfaceMaterials) {
    material.uniforms.time.value = state.phase;
  }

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

  if (!state.paused && shouldStepSectionBuild(time)) {
    state.lastBuildStep = time;
    stepSectionBuildAnimation();
  }

  updateVrControllerControls();
  controls.update();
  syncBaseInsetOrientation();
  perf.updateMs = performance.now() - frameStart;

  const renderStart = performance.now();
  renderer.render(scene, camera);
  perf.renderMs = performance.now() - renderStart;

  if (time - perf.lastDisplayUpdate > 250) {
    perf.lastDisplayUpdate = time;
    updatePerfReadout();
  }
}

function updatePerfReadout() {
  if (!perfText) {
    return;
  }

  perfText.textContent = [
    `rebuild ${formatMs(perf.rebuildTotalMs)} | sample ${formatMs(perf.sampleMs)} | clear ${formatMs(perf.clearMs)}`,
    `geom fiber ${formatMs(perf.fiberGeometryMs)} | surface ${formatMs(perf.surfaceGeometryMs)} | ${formatCount(perf.triangleCount)} tris`,
    `objects ${formatMs(perf.objectMs)} | frame ${formatMs(perf.frameMs)} (${Math.round(perf.fps)} fps)`,
    `update ${formatMs(perf.updateMs)} | render ${formatMs(perf.renderMs)}`,
  ].join("\n");
}

function formatMs(value) {
  return `${value.toFixed(value < 10 ? 1 : 0)}ms`;
}

function formatCount(value) {
  return Math.round(value).toLocaleString("en-US");
}

function shouldStepSectionBuild(time) {
  const mode = sectionBuildSelect.value;
  if (mode === "all") {
    return false;
  }

  const interval = isScanBuildMode(mode) ? SCAN_STEP_MS : BUILD_STEP_MS;
  return time - state.lastBuildStep > interval;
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
    xrInputState.rotatingController = null;
    xrInputState.previousExitPressed = false;
    session.addEventListener("end", () => {
      xrInputState.rotatingController = null;
      xrInputState.previousExitPressed = false;
      vrButton.textContent = "Enter VR";
      positionBaseInset();
    });
    await renderer.xr.setSession(session);
    positionBaseInset();
  } catch (error) {
    console.warn("Unable to start WebXR session", error);
    vrButton.textContent = "VR blocked";
  }
}

function updateVrControllerControls() {
  const session = renderer.xr.getSession();
  if (!session) {
    return;
  }

  let exitPressed = false;
  let activeController = null;

  for (const controller of xrControllers) {
    const inputSource = controller.inputSource ?? controller.userData.inputSource;
    const gamepad = inputSource?.gamepad;
    if (gamepad) {
      exitPressed = exitPressed || Boolean(gamepad.buttons[4]?.pressed || gamepad.buttons[5]?.pressed);
      updateVrThumbstickZoom(controller, gamepad);
    }

    if ((controller.userData.isSelecting || controller.userData.isSqueezing) && !activeController) {
      activeController = controller;
    }
  }

  if (exitPressed && !xrInputState.previousExitPressed) {
    session.end();
    xrInputState.previousExitPressed = true;
    return;
  }
  xrInputState.previousExitPressed = exitPressed;

  if (!activeController) {
    xrInputState.rotatingController = null;
    return;
  }

  rig.getWorldPosition(rigWorldPosition);
  activeController.getWorldPosition(controllerWorldPosition);
  currentGrabVector.copy(controllerWorldPosition).sub(rigWorldPosition);
  if (xrInputState.rotatingController !== activeController) {
    xrInputState.rotatingController = activeController;
    previousGrabVector.copy(currentGrabVector);
    activeController.getWorldQuaternion(controllerWorldQuaternion);
    previousControllerQuaternion.copy(controllerWorldQuaternion);
    return;
  }

  if (previousGrabVector.lengthSq() > 0.0001 && currentGrabVector.lengthSq() > 0.0001) {
    grabDeltaQuaternion.setFromUnitVectors(
      currentGrabVector.clone().normalize(),
      previousGrabVector.clone().normalize(),
    );
    rig.quaternion.premultiply(grabDeltaQuaternion);
  }

  activeController.getWorldQuaternion(controllerWorldQuaternion);
  controllerDeltaQuaternion.copy(previousControllerQuaternion).multiply(controllerWorldQuaternion.clone().invert());
  rig.quaternion.premultiply(controllerDeltaQuaternion);
  previousGrabVector.copy(currentGrabVector);
  previousControllerQuaternion.copy(controllerWorldQuaternion);
}

function updateVrThumbstickZoom(controller, gamepad) {
  if (!isZoomController(controller)) {
    return;
  }

  const yAxis = getVrThumbstickYAxis(gamepad);
  if (Math.abs(yAxis) < 0.18) {
    return;
  }

  const zoomFactor = Math.exp(-yAxis * 0.045);
  const nextScale = THREE.MathUtils.clamp(rig.scale.x * zoomFactor, 0.08, 2.4);
  rig.scale.setScalar(nextScale);
}

function isZoomController(controller) {
  if (controller.userData.handedness === "right") {
    return true;
  }

  return controller.userData.handedness === "";
}

function getVrThumbstickYAxis(gamepad) {
  const verticalAxisIndices = [3, 1, 5];
  let bestAxis = 0;

  for (const index of verticalAxisIndices) {
    const axis = gamepad.axes[index] ?? 0;
    if (Math.abs(axis) > Math.abs(bestAxis)) {
      bestAxis = axis;
    }
  }

  if (Math.abs(bestAxis) > 0.01) {
    return bestAxis;
  }

  for (let index = 1; index < gamepad.axes.length; index += 2) {
    const axis = gamepad.axes[index] ?? 0;
    if (Math.abs(axis) > Math.abs(bestAxis)) {
      bestAxis = axis;
    }
  }

  return bestAxis;
}

function onResize() {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  positionBaseInset();
  renderer.setSize(window.innerWidth, window.innerHeight);
}

function positionBaseInset() {
  const inVr = renderer.xr.isPresenting;
  const distance = inVr ? 2.55 : 3.25;
  const padding = inVr ? 1.18 : window.innerWidth < 680 ? 0.58 : 0.68;
  baseGroup.scale.setScalar(inVr ? 0.42 : 0.48);
  const halfHeight = Math.tan(THREE.MathUtils.degToRad(camera.fov * 0.5)) * distance;
  const halfWidth = halfHeight * camera.aspect;
  baseGroup.position.set(halfWidth - padding, halfHeight - padding, -distance);
}

function syncBaseInsetOrientation() {
  camera.getWorldQuaternion(cameraWorldQuaternion);
  rig.getWorldQuaternion(rigWorldQuaternion);
  baseGroup.quaternion.copy(cameraWorldQuaternion).invert().multiply(rigWorldQuaternion);
}

[
  sectionSelect,
  projectionSelect,
  surfaceStyleSelect,
  surfaceTextureSelect,
  surfacePaletteSelect,
  surfaceAlphaSelect,
  sectionBuildSelect,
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
