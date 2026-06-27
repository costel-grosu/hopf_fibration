import * as THREE from "three";

export function fibonacciSphere(count) {
  const points = [];
  const goldenAngle = Math.PI * (3 - Math.sqrt(5));

  for (let i = 0; i < count; i += 1) {
    const y = 1 - (i / Math.max(1, count - 1)) * 2;
    const radius = Math.sqrt(Math.max(0, 1 - y * y));
    const theta = goldenAngle * i;
    points.push({
      x: Math.cos(theta) * radius,
      y: Math.sin(theta) * radius,
      z: y,
    });
  }

  return points;
}

export function hopfFiberPoint(basePoint, phase, projection, options) {
  const clampedZ = THREE.MathUtils.clamp(basePoint.z, -1, 1);
  const theta = Math.acos(clampedZ);
  const phi = Math.atan2(basePoint.y, basePoint.x);
  const z1Radius = Math.cos(theta / 2);
  const z2Radius = Math.sin(theta / 2);

  const x = z1Radius * Math.cos(phase);
  const y = z1Radius * Math.sin(phase);
  const z = z2Radius * Math.cos(phase - phi);
  const w = z2Radius * Math.sin(phase - phi);

  return projectS3ToR3({ x, y, z, w }, projection, options);
}

export function projectS3ToR3(point4, projection, options) {
  const scale = options.projectionScale ?? 2.2;

  if (projection === "perspective") {
    const distance = options.perspectiveDistance ?? 2.75;
    const factor = distance / Math.max(0.08, distance - point4.w);
    return new THREE.Vector3(point4.x, point4.y, point4.z).multiplyScalar(factor * scale);
  }

  const denominator = Math.max(0.08, 1 - point4.w);
  return new THREE.Vector3(point4.x, point4.y, point4.z).multiplyScalar(scale / denominator);
}

export function buildFiberGeometry(basePoint, projection, options, phaseOffset = 0) {
  const segments = options.fiberSegments ?? 160;
  const vertices = [];

  for (let i = 0; i <= segments; i += 1) {
    const phase = (i / segments) * Math.PI * 2 + phaseOffset;
    const point = hopfFiberPoint(basePoint, phase, projection, options);
    vertices.push(point.x, point.y, point.z);
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(vertices, 3));
  return geometry;
}

export function buildSurfaceGeometry(basePoints, projection, options, phaseOffset = 0) {
  const fiberSegments = options.fiberSegments ?? 160;
  const vertices = [];
  const indices = [];

  for (let row = 0; row < basePoints.length; row += 1) {
    for (let col = 0; col <= fiberSegments; col += 1) {
      const phase = (col / fiberSegments) * Math.PI * 2 + phaseOffset;
      const point = hopfFiberPoint(basePoints[row], phase, projection, options);
      vertices.push(point.x, point.y, point.z);
    }
  }

  const stride = fiberSegments + 1;
  for (let row = 0; row < basePoints.length - 1; row += 1) {
    for (let col = 0; col < fiberSegments; col += 1) {
      const a = row * stride + col;
      const b = a + 1;
      const c = (row + 1) * stride + col;
      const d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(vertices, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

export function samplePresetBasePoints(preset, count) {
  if (preset.kind === "points") {
    return fibonacciSphere(count);
  }

  const points = [];
  for (let i = 0; i < count; i += 1) {
    const u = count === 1 ? 0 : i / (count - 1);
    points.push(preset.pointAt(u));
  }
  return points;
}
