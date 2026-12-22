import type React from "react";
import { useId } from "react";
import { useVideoConfig } from "remotion";

/** Speed of a value at time t, per second. */
export const velocidade = (f: (t: number) => number, t: number) =>
  (f(t + 0.002) - f(t - 0.002)) / 0.004;

/**
 * Vertical motion smear, sized by the real speed (px per second). At 30 fps it stands in for the
 * whole shutter; at 240 fps it only bridges the gap between two samples, so the average is smooth.
 */
export const Arrasto: React.FC<{
  readonly v: number;
  readonly style?: React.CSSProperties;
  readonly children: React.ReactNode;
}> = ({ v, style, children }) => {
  const { fps } = useVideoConfig();
  const id = `arrasto${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  const s = Math.abs(v) * (fps > 100 ? 0.55 / fps : 0.18 / fps);
  const ligado = s > 0.7;
  return (
    <div style={{ ...style, filter: ligado ? `url(#${id})` : undefined }}>
      {children}
      {ligado ? (
        <svg width={0} height={0} style={{ position: "absolute" }} aria-hidden>
          <filter
            id={id}
            x="-5%"
            y="-20%"
            width="110%"
            height="140%"
            colorInterpolationFilters="sRGB"
          >
            <feGaussianBlur stdDeviation={`0 ${s}`} />
          </filter>
        </svg>
      ) : null}
    </div>
  );
};
