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
    const near = options.projectionClipDenominator ?? 0.08;
    const denominator = distance - point4.w;
    if (denominator <= near) {
      return null;
    }
    const factor = distance / denominator;
    return new THREE.Vector3(point4.x, point4.y, point4.z).multiplyScalar(factor * scale);
  }

  const denominator = 1 - point4.w;
  if (denominator <= (options.projectionClipDenominator ?? 0.08)) {
    return null;
  }
  return new THREE.Vector3(point4.x, point4.y, point4.z).multiplyScalar(scale / denominator);
}

export function buildFiberGeometry(basePoint, projection, options, phaseOffset = 0) {
  const segments = options.fiberSegments ?? 160;
  const vertices = [];
  let previousPoint = null;

  for (let i = 0; i <= segments; i += 1) {
    const phase = (i / segments) * Math.PI * 2 + phaseOffset;
    const point = hopfFiberPoint(basePoint, phase, projection, options);
    if (point && previousPoint) {
      vertices.push(
        previousPoint.x,
        previousPoint.y,
        previousPoint.z,
        point.x,
        point.y,
        point.z,
      );
    }
    previousPoint = point;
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
  const validVertices = [];

  for (let row = 0; row < basePoints.length; row += 1) {
    const rowUv = basePoints.length === 1 ? 0 : row / (basePoints.length - 1);
    for (let col = 0; col <= fiberSegments; col += 1) {
      const columnUv = col / fiberSegments;
      const phase = columnUv * Math.PI * 2 + phaseOffset;
      const point = hopfFiberPoint(basePoints[row], phase, projection, options);
      validVertices.push(Boolean(point));
      vertices.push(point?.x ?? 0, point?.y ?? 0, point?.z ?? 0);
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
      if (validVertices[a] && validVertices[b] && validVertices[c]) {
        indices.push(a, c, b);
      }
      if (validVertices[b] && validVertices[c] && validVertices[d]) {
        indices.push(b, c, d);
      }
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(vertices, 3));
  geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  if (indices.length > 0) {
    geometry.computeVertexNormals();
  }
  return geometry;
}

export function samplePresetBasePoints(preset, count, poleMargin = 0) {
  if (preset.kind === "points" || !preset.curves) {
    return clipBasePoints(fibonacciSphere(count), poleMargin);
  }

  const runs = sampleCurvePointRuns(preset.curves[0], count, poleMargin);
  return runs[0] ?? [];
}

export function samplePresetBaseSets(preset, count, curveSamples, poleMargin = 0, maxSegmentChord = 0.16) {
  const sets = [];

  const points = [];
  if (preset.kind === "points") {
    points.push(...fibonacciSphere(count));
  } else if (preset.points) {
    points.push(...preset.points);
  }

  if (points.length > 0) {
    const clippedPoints = clipBasePoints(points, poleMargin);
    sets.push({
      kind: "points",
      colorA: preset.colorA ?? 0xa5e65a,
      colorB: preset.colorB ?? 0xf26d6d,
      surfacePoints: clippedPoints,
      visibleFiberPoints: clippedPoints,
    });
  }

  if (preset.curves) {
    const curveCount = preset.curves.length;
    const visibleCount = Math.max(4, Math.floor(count / Math.max(1, Math.sqrt(curveCount))));
    for (const curve of preset.curves) {
      const surfaceRuns = sampleCurvePointRuns(curve, curveSamples, poleMargin, maxSegmentChord);

      for (const surfacePoints of surfaceRuns) {
        const visibleFiberPoints = pickEvenlySpacedPoints(surfacePoints, visibleCount);
        if (surfacePoints.length < 2 || visibleFiberPoints.length < 1) {
          continue;
        }

        sets.push({
          kind: "curve",
          colorA: curve.colorA,
          colorB: curve.colorB,
          surfacePoints,
          visibleFiberPoints,
        });
      }
    }
  }

  return sets;
}

function sampleCurvePointRuns(curve, count, poleMargin, maxSegmentChord = 0.16) {
  const runs = [];
  let currentRun = [];
  let previousAccepted = null;
  const maxDepth = 8;

  for (let i = 0; i < count; i += 1) {
    if (i === 0) {
      const point = sampleCurvePoint(curve, 0, poleMargin);
      if (point) {
        currentRun.push(point);
        previousAccepted = point;
      }
      continue;
    }

    const u0 = (i - 1) / Math.max(1, count - 1);
    const u1 = i / Math.max(1, count - 1);
    const points = sampleAdaptiveSegment(curve, u0, u1, poleMargin, maxSegmentChord, maxDepth);

    for (const point of points) {
      if (!point) {
        if (currentRun.length > 0) {
          runs.push(currentRun);
          currentRun = [];
        }
        previousAccepted = null;
        continue;
      }

      if (previousAccepted && sphericalChordDistance(previousAccepted, point) > maxSegmentChord * 2.5) {
        if (currentRun.length > 0) {
          runs.push(currentRun);
        }
        currentRun = [];
      }

      currentRun.push(point);
      previousAccepted = point;
    }
  }

  if (currentRun.length > 0) {
    runs.push(currentRun);
  }

  return runs;
}

function sampleAdaptiveSegment(curve, u0, u1, poleMargin, maxSegmentChord, depth) {
  const p0 = sampleCurvePoint(curve, u0, poleMargin);
  const p1 = sampleCurvePoint(curve, u1, poleMargin);
  const midpoint = (u0 + u1) * 0.5;
  const pMid = sampleCurvePoint(curve, midpoint, poleMargin);

  if (!p0 || !p1 || !pMid) {
    if (depth <= 0) {
      return p1 ? [null, p1] : [null];
    }

    return [
      ...sampleAdaptiveSegment(curve, u0, midpoint, poleMargin, maxSegmentChord, depth - 1),
      ...sampleAdaptiveSegment(curve, midpoint, u1, poleMargin, maxSegmentChord, depth - 1),
    ];
  }

  if (depth <= 0 || sphericalChordDistance(p0, p1) <= maxSegmentChord) {
    return [p1];
  }

  return [
    ...sampleAdaptiveSegment(curve, u0, midpoint, poleMargin, maxSegmentChord, depth - 1),
    ...sampleAdaptiveSegment(curve, midpoint, u1, poleMargin, maxSegmentChord, depth - 1),
  ];
}

function sampleCurvePoint(curve, u, poleMargin) {
  const point = normalizeBasePoint(curve.pointAt(u));
  return isInsidePoleClip(point, poleMargin) ? point : null;
}

function pickEvenlySpacedPoints(points, targetCount) {
  if (points.length <= targetCount) {
    return points;
  }

  const result = [];
  for (let i = 0; i < targetCount; i += 1) {
    const index = Math.round((i / Math.max(1, targetCount - 1)) * (points.length - 1));
    result.push(points[index]);
  }
  return result;
}

function clipBasePoints(points, poleMargin) {
  return points
    .map((point) => normalizeBasePoint(point))
    .filter((point) => isInsidePoleClip(point, poleMargin));
}

function normalizeBasePoint(point) {
  const length = Math.hypot(point.x, point.y, point.z) || 1;
  return {
    x: point.x / length,
    y: point.y / length,
    z: point.z / length,
  };
}

function sphericalChordDistance(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
}

function isInsidePoleClip(point, poleMargin) {
  if (!poleMargin) {
    return true;
  }

  const minTheta = poleMargin;
  const maxTheta = Math.PI - poleMargin;
  const theta = Math.acos(THREE.MathUtils.clamp(point.z, -1, 1));
  return theta >= minTheta && theta <= maxTheta;
}
