import type React from "react";
import {
  Easing,
  Img,
  Interactive,
  interpolate,
  staticFile,
  useCurrentFrame,
} from "remotion";
import { brand, textFont } from "../../brand/tokens";

type DirectionCardProps = {
  readonly src: string;
  readonly title: string;
  readonly width: number;
  readonly style?: React.CSSProperties;
};

// One art direction of the Padaria do Zé (fictional business, P05, P22). It drops in from above
// and lands with a short squash.
const DirectionCardInner: React.FC<DirectionCardProps> = ({
  src,
  title,
  width,
  style,
}) => {
  const frame = useCurrentFrame();
  return (
    <div
      style={{
        position: "absolute",
        width,
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        gap: 18,
        translate: `0px ${interpolate(frame, [0, 7], [-520, 0], {
          extrapolateLeft: "clamp",
          extrapolateRight: "clamp",
          easing: Easing.bezier(0.55, 0, 1, 0.45),
        })}px`,
        scale: `${interpolate(frame, [7, 10, 14], [1, 1.06, 1], {
          extrapolateLeft: "clamp",
          extrapolateRight: "clamp",
        })} ${interpolate(frame, [7, 10, 14], [1, 0.92, 1], {
          extrapolateLeft: "clamp",
          extrapolateRight: "clamp",
        })}`,
        transformOrigin: "50% 100%",
        ...style,
      }}
    >
      <div
        style={{
          width,
          height: Math.round((width * 1920) / 1080),
          borderRadius: 24,
          overflow: "hidden",
          border: `3px solid ${brand.ink}`,
          boxShadow: "0 12px 0 rgba(20, 36, 27, 0.9)",
        }}
      >
        <Img
          name="Direction screenshot"
          src={staticFile(src)}
          style={{ width, display: "block" }}
        />
      </div>
      <div
        style={{
          fontFamily: textFont,
          fontWeight: 700,
          fontSize: 34,
          lineHeight: 1.1,
          color: brand.ink,
          whiteSpace: "nowrap",
        }}
      >
        {title}
      </div>
    </div>
  );
};

export const DirectionCard = Interactive.create({
  Component: DirectionCardInner,
  layout: "none",
  schema: {
    src: {
      type: "asset",
      default: "img/padaria-do-seu-jeito.png",
      description: "Image",
    },
    title: {
      type: "string",
      default: "Do seu jeito",
      description: "Direction name",
    },
    width: {
      type: "number",
      hiddenFromList: false,
      default: 255,
      min: 100,
      max: 864,
      description: "Width (px)",
    },
  },
});
