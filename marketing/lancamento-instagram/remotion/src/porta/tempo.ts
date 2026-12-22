import { Easing, interpolate, useCurrentFrame, useVideoConfig } from "remotion";

// The whole Reel is a pure function of time in seconds, so it can be rendered at any frame rate
// (scripts/render-porta.mjs renders the fast moves at 240 fps to build real shutter blur).
export const useTempo = (): number => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  return frame / fps;
};

export const easeOut = Easing.bezier(0.23, 1, 0.32, 1);
export const easeInOut = Easing.bezier(0.77, 0, 0.175, 1);
export const easeDrawer = Easing.bezier(0.32, 0.72, 0, 1);
export const easeSoft = Easing.inOut(Easing.sin);

type Ease = (x: number) => number;

/** 0 before `from`, 1 after `to`. */
export const ramp = (
  t: number,
  from: number,
  to: number,
  ease: Ease = easeInOut,
) =>
  interpolate(t, [from, to], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: ease,
  });

export type Key = readonly [time: number, value: number, ease?: Ease];

/** Keyed value: each key says where the value lands and how it gets there. */
export const keyed = (t: number, keys: readonly Key[]): number => {
  let value = keys[0][1];
  for (let i = 1; i < keys.length; i++) {
    const [at, next, ease] = keys[i];
    const from = keys[i - 1][0];
    if (t <= from) return value;
    if (t < at)
      return (
        value + (next - value) * (ease ?? easeInOut)((t - from) / (at - from))
      );
    value = next;
  }
  return value;
};

/** Closed-form damped spring from 0 to 1 that starts at `from`. */
export const mola = (
  t: number,
  from: number,
  frequency = 2.2,
  damping = 0.72,
): number => {
  const x = t - from;
  if (x <= 0) return 0;
  const w = 2 * Math.PI * frequency;
  const d = w * Math.sqrt(1 - damping * damping);
  return (
    1 -
    Math.exp(-damping * w * x) *
      (Math.cos(d * x) + ((damping * w) / d) * Math.sin(d * x))
  );
};

/** A short impact that rings out: used when the door lands. */
export const impacto = (t: number, at: number, size: number) =>
  t < at ? 0 : Math.sin((t - at) * 46) * Math.exp(-(t - at) * 9) * size;

export const lerp = (a: number, b: number, p: number) => a + (b - a) * p;
