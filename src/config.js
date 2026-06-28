export const CONFIG = {
  camera: {
    fov: 50,
    near: 0.01,
    far: 180,
    position: [0, 1.15, 7.5],
  },
  hopf: {
    fiberSegments: 168,
    curveSamples: 44,
    maxBaseSegmentChord: 0.16,
    maxVisibleFibers: 96,
    basePoleMargin: 0.34,
    projectionClipDenominator: 0.08,
    perspectiveDistance: 2.75,
    projectionScale: 2.2,
  },
  vr: {
    initialScale: 0.42,
    position: [0, 1.45, -1.55],
  },
};

export const SECTION_PRESETS = [
  {
    id: "latitude",
    label: "Latitude ring",
    category: "Geometry",
    description: "Fibers over a latitude ring on S2",
    kind: "curves",
    curves: [latitudeCurve(Math.PI * 0.38, 0x45d0b5, 0xffc857)],
  },
  {
    id: "latitudes",
    label: "Stacked latitude rings",
    category: "Geometry",
    description: "Several parallel rings on S2 lifting into nested fiber tori",
    kind: "curves",
    curves: [
      latitudeCurve(Math.PI * 0.2, 0xf26d6d, 0xffc857),
      latitudeCurve(Math.PI * 0.35, 0xffc857, 0x45d0b5),
      latitudeCurve(Math.PI * 0.5, 0x45d0b5, 0x7dd3fc),
      latitudeCurve(Math.PI * 0.65, 0x7dd3fc, 0xb99cff),
      latitudeCurve(Math.PI * 0.8, 0xb99cff, 0xf26d6d),
    ],
  },
  {
    id: "longitude",
    label: "Longitude arc",
    category: "Geometry",
    description: "A meridian on S2 lifted into a ruled torus-like sheet",
    kind: "curves",
    curves: [longitudeCurve(Math.PI * 0.18, 0xe55d87, 0x45d0b5)],
  },
  {
    id: "longitudes",
    label: "Rotated longitude arcs",
    category: "Geometry",
    description: "A fan of meridians showing repeated ruled Hopf sheets",
    kind: "curves",
    curves: [
      longitudeCurve(0, 0xf26d6d, 0xffc857),
      longitudeCurve(Math.PI * 0.25, 0xffc857, 0xa5e65a),
      longitudeCurve(Math.PI * 0.5, 0xa5e65a, 0x45d0b5),
      longitudeCurve(Math.PI * 0.75, 0x45d0b5, 0x7dd3fc),
      longitudeCurve(Math.PI, 0x7dd3fc, 0xb99cff),
      longitudeCurve(Math.PI * 1.25, 0xb99cff, 0xf26d6d),
    ],
  },
  {
    id: "spiral",
    label: "Base spiral",
    category: "Geometry",
    description: "A spiral path on S2 showing a twisting fiber sheet",
    kind: "curves",
    curves: [spiralCurve(5.5, 0.18, 0x7dd3fc, 0xf08a4b)],
  },
  {
    id: "braidedSpirals",
    label: "Braided spirals",
    category: "Geometry",
    description: "Three phase-shifted S2 spirals lifting into interleaved sheets",
    kind: "curves",
    curves: [
      spiralCurve(4.5, 0, 0x45d0b5, 0xffc857),
      spiralCurve(4.5, (Math.PI * 2) / 3, 0xff6f91, 0x7dd3fc),
      spiralCurve(4.5, (Math.PI * 4) / 3, 0xa5e65a, 0xb99cff),
    ],
  },
  {
    id: "smallCircles",
    label: "Tilted small circles",
    category: "Geometry",
    description: "Offset circles on S2, tilted against the main latitude frame",
    kind: "curves",
    curves: [
      tiltedCircleCurve(0.42, 0.38, 0.3, 0xf26d6d, 0xffc857),
      tiltedCircleCurve(0.44, 1.72, 1.38, 0x45d0b5, 0x7dd3fc),
      tiltedCircleCurve(0.36, 2.88, 2.34, 0xb99cff, 0xa5e65a),
    ],
  },
  {
    id: "figureEight",
    label: "Figure-eight loop",
    category: "Geometry",
    description: "A self-crossing-looking path on S2 with a twisting lifted surface",
    kind: "curves",
    curves: [
      {
        colorA: 0xffc857,
        colorB: 0x7dd3fc,
        pointAt(u) {
          const t = u * Math.PI * 2;
          const theta = Math.PI * 0.5 + Math.sin(t * 2) * 0.62;
          const phi = t + Math.sin(t) * 0.55;
          return sphericalPoint(theta, phi);
        },
      },
    ],
  },
  {
    id: "scattered",
    label: "Scattered points",
    category: "Geometry",
    description: "Separate Hopf fibers over a Fibonacci sample on S2",
    kind: "points",
    colorA: 0xa5e65a,
    colorB: 0xf26d6d,
  },
  {
    id: "bandsAndDots",
    label: "Bands and polar dots",
    category: "Geometry",
    description: "Two latitude bands plus point fibers near the poles",
    kind: "mixed",
    curves: [
      latitudeCurve(Math.PI * 0.32, 0xffc857, 0x45d0b5),
      latitudeCurve(Math.PI * 0.68, 0x7dd3fc, 0xf26d6d),
    ],
    points: [
      sphericalPoint(0.18, 0),
      sphericalPoint(0.24, Math.PI * 0.66),
      sphericalPoint(0.22, Math.PI * 1.33),
      sphericalPoint(Math.PI - 0.18, Math.PI * 0.25),
      sphericalPoint(Math.PI - 0.24, Math.PI * 0.95),
      sphericalPoint(Math.PI - 0.22, Math.PI * 1.7),
    ],
    colorA: 0xf26d6d,
    colorB: 0xa5e65a,
  },
  {
    id: "physicsLinkedFieldLines",
    label: "Linked field lines",
    category: "Physics examples",
    description: "Discrete Hopf fibers as pairwise linked magnetic or vortex lines",
    kind: "mixed",
    points: [
      sphericalPoint(Math.PI * 0.5, 0),
      sphericalPoint(Math.PI * 0.5, Math.PI * 0.5),
      sphericalPoint(Math.PI * 0.5, Math.PI),
      sphericalPoint(Math.PI * 0.5, Math.PI * 1.5),
      sphericalPoint(Math.PI * 0.34, Math.PI * 0.25),
      sphericalPoint(Math.PI * 0.66, Math.PI * 1.25),
    ],
    colorA: 0x7dd3fc,
    colorB: 0xffc857,
  },
  {
    id: "physicsFluxTubeTorus",
    label: "Flux tube torus",
    category: "Physics examples",
    description: "A narrow latitude band lifting to a Hopf torus, like an idealized flux tube",
    kind: "curves",
    curves: [
      latitudeCurve(Math.PI * 0.43, 0x45d0b5, 0xffc857),
      latitudeCurve(Math.PI * 0.5, 0xffc857, 0xf26d6d),
      latitudeCurve(Math.PI * 0.57, 0xf26d6d, 0x7dd3fc),
    ],
  },
  {
    id: "physicsBerryPhaseLoop",
    label: "Berry phase loop",
    category: "Physics examples",
    description: "A closed Bloch-sphere path whose lifted fibers emphasize accumulated U(1) phase",
    kind: "curves",
    curves: [
      latitudeCurve(Math.PI * 0.28, 0xb99cff, 0x7dd3fc),
      tiltedCircleCurve(0.34, Math.PI * 0.34, Math.PI * 0.1, 0x7dd3fc, 0xffc857),
    ],
  },
  {
    id: "physicsHelicityBraid",
    label: "Helicity braid",
    category: "Physics examples",
    description: "Counter-wound base spirals suggesting helical field-line twist and helicity",
    kind: "curves",
    curves: [
      spiralCurve(6.5, 0, 0x45d0b5, 0xffc857),
      spiralCurve(-6.5, Math.PI * 0.66, 0xff6f91, 0x7dd3fc),
      spiralCurve(4.25, Math.PI * 1.32, 0xa5e65a, 0xb99cff),
    ],
  },
  {
    id: "physicsHopfionShells",
    label: "Hopfion shells",
    category: "Physics examples",
    description: "Nested preimage loops for a Hopfion-like topological field texture",
    kind: "mixed",
    curves: [
      latitudeCurve(Math.PI * 0.24, 0x7dd3fc, 0x45d0b5),
      latitudeCurve(Math.PI * 0.4, 0x45d0b5, 0xffc857),
      latitudeCurve(Math.PI * 0.6, 0xffc857, 0xf26d6d),
      latitudeCurve(Math.PI * 0.76, 0xf26d6d, 0xb99cff),
    ],
    points: [
      sphericalPoint(Math.PI * 0.5, Math.PI * 0.15),
      sphericalPoint(Math.PI * 0.5, Math.PI * 1.15),
    ],
    colorA: 0xa5e65a,
    colorB: 0xff6f91,
  },
  {
    id: "physicsMonopolePatch",
    label: "Monopole patch paths",
    category: "Physics examples",
    description: "Meridian paths and gauge-like latitude loops for Dirac-monopole intuition",
    kind: "curves",
    curves: [
      longitudeCurve(0, 0xffc857, 0x45d0b5),
      longitudeCurve(Math.PI * 0.5, 0x45d0b5, 0x7dd3fc),
      longitudeCurve(Math.PI, 0x7dd3fc, 0xb99cff),
      longitudeCurve(Math.PI * 1.5, 0xb99cff, 0xf26d6d),
      latitudeCurve(Math.PI * 0.3, 0xf26d6d, 0xffc857),
      latitudeCurve(Math.PI * 0.7, 0xa5e65a, 0x7dd3fc),
    ],
  },
];

export function sphericalPoint(theta, phi) {
  const sinTheta = Math.sin(theta);
  return {
    x: sinTheta * Math.cos(phi),
    y: sinTheta * Math.sin(phi),
    z: Math.cos(theta),
  };
}

function latitudeCurve(theta, colorA, colorB) {
  return {
    colorA,
    colorB,
    pointAt(u) {
      return sphericalPoint(theta, u * Math.PI * 2);
    },
  };
}

function longitudeCurve(phi, colorA, colorB) {
  return {
    colorA,
    colorB,
    pointAt(u) {
      const theta = 0.08 + u * (Math.PI - 0.16);
      return sphericalPoint(theta, phi);
    },
  };
}

function spiralCurve(turns, phase, colorA, colorB) {
  return {
    colorA,
    colorB,
    pointAt(u) {
      const theta = 0.18 + u * (Math.PI - 0.36);
      const phi = phase + u * Math.PI * turns;
      return sphericalPoint(theta, phi);
    },
  };
}

function tiltedCircleCurve(radius, tilt, phase, colorA, colorB) {
  const center = new Vector3(
    Math.sin(tilt) * Math.cos(phase),
    Math.sin(tilt) * Math.sin(phase),
    Math.cos(tilt),
  );
  const tangentA = normalize(cross(center, { x: 0, y: 0, z: 1 }));
  const tangentB = normalize(cross(center, tangentA));

  return {
    colorA,
    colorB,
    pointAt(u) {
      const angle = u * Math.PI * 2;
      return normalize({
        x: center.x + radius * (Math.cos(angle) * tangentA.x + Math.sin(angle) * tangentB.x),
        y: center.y + radius * (Math.cos(angle) * tangentA.y + Math.sin(angle) * tangentB.y),
        z: center.z + radius * (Math.cos(angle) * tangentA.z + Math.sin(angle) * tangentB.z),
      });
    },
  };
}

function Vector3(x, y, z) {
  return { x, y, z };
}

function cross(a, b) {
  return {
    x: a.y * b.z - a.z * b.y,
    y: a.z * b.x - a.x * b.z,
    z: a.x * b.y - a.y * b.x,
  };
}

function normalize(v) {
  const length = Math.hypot(v.x, v.y, v.z) || 1;
  return {
    x: v.x / length,
    y: v.y / length,
    z: v.z / length,
  };
}
