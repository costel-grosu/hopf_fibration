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
  const uvs = [];
  const indices = [];

  for (let row = 0; row < basePoints.length; row += 1) {
    const rowUv = basePoints.length === 1 ? 0 : row / (basePoints.length - 1);
    for (let col = 0; col <= fiberSegments; col += 1) {
      const columnUv = col / fiberSegments;
      const phase = columnUv * Math.PI * 2 + phaseOffset;
      const point = hopfFiberPoint(basePoints[row], phase, projection, options);
      vertices.push(point.x, point.y, point.z);
      uvs.push(columnUv, rowUv);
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
  geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

export function samplePresetBasePoints(preset, count, poleMargin = 0) {
  if (preset.kind === "points" || !preset.curves) {
    return constrainBasePoints(fibonacciSphere(count), poleMargin);
  }

  return sampleCurvePoints(preset.curves[0], count, poleMargin);
}

export function samplePresetBaseSets(preset, count, curveSamples, poleMargin = 0) {
  const sets = [];

  const points = [];
  if (preset.kind === "points") {
    points.push(...fibonacciSphere(count));
  } else if (preset.points) {
    points.push(...preset.points);
  }

  if (points.length > 0) {
    sets.push({
      kind: "points",
      colorA: preset.colorA ?? 0xa5e65a,
      colorB: preset.colorB ?? 0xf26d6d,
      surfacePoints: constrainBasePoints(points, poleMargin),
      visibleFiberPoints: constrainBasePoints(points, poleMargin),
    });
  }

  if (preset.curves) {
    const curveCount = preset.curves.length;
    const visibleCount = Math.max(4, Math.floor(count / Math.max(1, Math.sqrt(curveCount))));
    for (const curve of preset.curves) {
      sets.push({
        kind: "curve",
        colorA: curve.colorA,
        colorB: curve.colorB,
        surfacePoints: sampleCurvePoints(curve, curveSamples, poleMargin),
        visibleFiberPoints: sampleCurvePoints(curve, visibleCount, poleMargin),
      });
    }
  }

  return sets;
}

function sampleCurvePoints(curve, count, poleMargin) {
  const points = [];
  for (let i = 0; i < count; i += 1) {
    const u = count === 1 ? 0 : i / (count - 1);
    points.push(constrainBasePoint(curve.pointAt(u), poleMargin));
  }
  return points;
}

function constrainBasePoints(points, poleMargin) {
  return points.map((point) => constrainBasePoint(point, poleMargin));
}

function constrainBasePoint(point, poleMargin) {
  if (!poleMargin) {
    return point;
  }

  const length = Math.hypot(point.x, point.y, point.z) || 1;
  const normalized = {
    x: point.x / length,
    y: point.y / length,
    z: point.z / length,
  };
  const minTheta = poleMargin;
  const maxTheta = Math.PI - poleMargin;
  const theta = THREE.MathUtils.clamp(Math.acos(THREE.MathUtils.clamp(normalized.z, -1, 1)), minTheta, maxTheta);
  const phi = Math.atan2(normalized.y, normalized.x);
  const sinTheta = Math.sin(theta);

  return {
    x: sinTheta * Math.cos(phi),
    y: sinTheta * Math.sin(phi),
    z: Math.cos(theta),
  };
}
