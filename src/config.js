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
    description: "Fibers over a latitude ring on S2",
    kind: "curve",
    colorA: 0x45d0b5,
    colorB: 0xffc857,
    pointAt(u) {
      const theta = Math.PI * 0.38;
      const phi = u * Math.PI * 2;
      return sphericalPoint(theta, phi);
    },
  },
  {
    id: "longitude",
    label: "Longitude arc",
    description: "A meridian on S2 lifted into a ruled torus-like sheet",
    kind: "curve",
    colorA: 0xe55d87,
    colorB: 0x45d0b5,
    pointAt(u) {
      const theta = 0.08 + u * (Math.PI - 0.16);
      const phi = Math.PI * 0.18;
      return sphericalPoint(theta, phi);
    },
  },
  {
    id: "spiral",
    label: "Base spiral",
    description: "A spiral path on S2 showing a twisting fiber sheet",
    kind: "curve",
    colorA: 0x7dd3fc,
    colorB: 0xf08a4b,
    pointAt(u) {
      const theta = 0.18 + u * (Math.PI - 0.36);
      const phi = u * Math.PI * 5.5;
      return sphericalPoint(theta, phi);
    },
  },
  {
    id: "scattered",
    label: "Scattered points",
    description: "Separate Hopf fibers over a Fibonacci sample on S2",
    kind: "points",
    colorA: 0xa5e65a,
    colorB: 0xf26d6d,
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
