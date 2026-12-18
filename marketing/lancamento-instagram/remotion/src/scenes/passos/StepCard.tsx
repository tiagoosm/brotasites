import { HtmlInCanvasMotionBlur } from "@remotion/motion-blur";
import type React from "react";
import {
  Easing,
  Img,
  Interactive,
  interpolate,
  spring,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import { brand, safe } from "../../brand/tokens";

type StepCardProps = {
  readonly src: string;
  readonly cropHeight: number;
  readonly entrance: "whip" | "punch";
  readonly reframeAt: number;
};

// Crop of the home page illustration (P21): the home's own stem on the left (140 px) is cut,
// so only the video's stem shows. 940 px of the 1080 px image fill the 864 px card.
const IMAGE_SCALE = safe.width / 940;

const CardBody: React.FC<StepCardProps> = ({
  src,
  cropHeight,
  entrance,
  reframeAt,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const punch = spring({ frame, fps, config: { damping: 12, stiffness: 240 } });
  const reframe =
    reframeAt < 0
      ? 0
      : interpolate(frame, [reframeAt, reframeAt + 6], [0, 1], {
          extrapolateLeft: "clamp",
          extrapolateRight: "clamp",
          easing: Easing.bezier(0.23, 1, 0.32, 1),
        });
  const whipX = interpolate(frame, [0, 9], [720, 0], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: Easing.bezier(0.23, 1, 0.32, 1),
  });

  return (
    <div
      style={{
        position: "absolute",
        left: safe.left,
        top: 370,
        width: safe.width,
        height: Math.round(cropHeight * IMAGE_SCALE),
        borderRadius: 32,
        overflow: "hidden",
        backgroundColor: "#FFFFFF",
        border: `3px solid ${brand.ink}`,
        boxShadow: "0 16px 0 rgba(20, 36, 27, 0.9)",
        translate:
          entrance === "whip" ? `${whipX}px 0px` : `0px ${(1 - punch) * 90}px`,
        scale: String(
          (entrance === "whip" ? 1 : 1.12 - 0.12 * punch) *
            (1 + 0.14 * reframe),
        ),
        rotate: `${-3 * reframe}deg`,
        transformOrigin: "30% 40%",
      }}
    >
      <Img
        name="Step illustration"
        src={staticFile(src)}
        style={{
          position: "absolute",
          left: -140 * IMAGE_SCALE,
          top: 0,
          width: 1080 * IMAGE_SCALE,
        }}
      />
    </div>
  );
};

// One step of the form: the card enters (whip with motion blur on step 1, impact punch after).
const StepCardInner: React.FC<StepCardProps> = (props) => {
  if (props.entrance === "whip") {
    return (
      <HtmlInCanvasMotionBlur
        name="Whip motion blur"
        width={1080}
        height={1920}
        samples={10}
        shutterAngle={300}
      >
        <CardBody {...props} />
      </HtmlInCanvasMotionBlur>
    );
  }
  return <CardBody {...props} />;
};

export const StepCard = Interactive.create({
  Component: StepCardInner,
  layout: "absolute-fill",
  schema: {
    src: { type: "asset", default: "img/passo-1.png", description: "Image" },
    cropHeight: {
      type: "number",
      hiddenFromList: false,
      default: 1020,
      min: 200,
      max: 1400,
      step: 1,
      description: "Visible image height (source px)",
    },
    entrance: {
      type: "enum",
      default: "punch",
      description: "Entrance",
      variants: { whip: {}, punch: {} },
    },
    reframeAt: {
      type: "number",
      hiddenFromList: false,
      default: -1,
      step: 1,
      description: "Reframe at frame (-1 = never)",
    },
  },
});
