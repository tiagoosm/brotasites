import type { Caption } from "@remotion/captions";
import { createTikTokStyleCaptions } from "@remotion/captions";
import { fitTextOnNLines } from "@remotion/layout-utils";
import type React from "react";
import { useMemo } from "react";
import {
  Interactive,
  interpolate,
  spring,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import { useFontsReady } from "../brand/fonts";
import { brand, safe, textFont } from "../brand/tokens";

type LegendasProps = {
  readonly captions: Caption[];
  readonly style?: React.CSSProperties;
};

const PLATE_PADDING = 36;
const WORD_PADDING = 10;
const MAX_FONT = 66;

// Burned-in captions, TikTok style: one page at a time (max 2 lines, fitted with
// fitTextOnNLines), Ink on a Paper plate, the current word in Paper on a Leaf pill.
// The plate's bottom edge sits at y 1580, inside the Reels safe area.
const LegendasInner: React.FC<LegendasProps> = ({ captions, style }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const fontsReady = useFontsReady();

  const { pages } = useMemo(
    () =>
      createTikTokStyleCaptions({
        captions,
        combineTokensWithinMilliseconds: 100000,
      }),
    [captions],
  );

  const ms = (frame / fps) * 1000;
  const page = pages.find(
    (p) => ms >= p.startMs && ms < p.startMs + p.durationMs,
  );

  const layout = useMemo(() => {
    if (!page || !fontsReady) {
      return null;
    }
    const words = page.tokens.map((t) => t.text.trim());
    const fitted = fitTextOnNLines({
      text: words.join(" "),
      maxLines: 2,
      maxBoxWidth:
        safe.width - PLATE_PADDING * 2 - words.length * WORD_PADDING * 2,
      fontFamily: textFont,
      fontWeight: 700,
      maxFontSize: MAX_FONT,
    });
    // Hand the tokens out to the fitted lines, word by word.
    const lines: number[][] = [];
    let index = 0;
    for (const line of fitted.lines) {
      const count = line.trim().split(/\s+/).filter(Boolean).length;
      lines.push(new Array(count).fill(0).map((_, i) => index + i));
      index += count;
    }
    if (index < words.length) {
      lines[lines.length - 1].push(
        ...new Array(words.length - index).fill(0).map((_, i) => index + i),
      );
    }
    return { fontSize: Math.min(MAX_FONT, fitted.fontSize), lines };
  }, [page, fontsReady]);

  if (!page || !layout) {
    return null;
  }

  const pageFrame = frame - (page.startMs / 1000) * fps;
  const pop = spring({
    frame: pageFrame,
    fps,
    config: { damping: 14, stiffness: 260 },
  });

  return (
    <div
      style={{
        position: "absolute",
        left: safe.left,
        width: safe.width,
        bottom: 1920 - 1580,
        display: "flex",
        justifyContent: "center",
        ...style,
      }}
    >
      <div
        style={{
          backgroundColor: brand.paper,
          border: `3px solid ${brand.ink}`,
          borderRadius: 32,
          padding: `20px ${PLATE_PADDING}px`,
          boxShadow: "0 14px 0 rgba(20, 36, 27, 0.9)",
          fontFamily: textFont,
          fontWeight: 700,
          fontSize: layout.fontSize,
          lineHeight: 1.22,
          color: brand.ink,
          textAlign: "center",
          scale: String(0.9 + 0.1 * pop),
          translate: `0px ${(1 - pop) * 24}px`,
        }}
      >
        {layout.lines.map((line) => (
          <div key={line.join("-")} style={{ whiteSpace: "nowrap" }}>
            {line.map((i) => {
              const token = page.tokens[i];
              const active = ms >= token.fromMs && ms < token.toMs;
              const shown = ms >= token.fromMs;
              return (
                <span
                  key={`${token.fromMs}-${i}`}
                  style={{
                    display: "inline-block",
                    padding: `0px ${WORD_PADDING}px`,
                    borderRadius: 14,
                    backgroundColor: active ? brand.leaf : "transparent",
                    color: active ? brand.paper : brand.ink,
                    opacity: shown ? 1 : 0.5,
                    margin: "0px 3px",
                    scale: active ? "1.06" : "1",
                    translate: active
                      ? `0px ${interpolate(
                          ms - token.fromMs,
                          [0, 90],
                          [-10, 0],
                          {
                            extrapolateLeft: "clamp",
                            extrapolateRight: "clamp",
                          },
                        )}px`
                      : "0px 0px",
                  }}
                >
                  {token.text.trim()}
                </span>
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
};

export const Legendas = Interactive.create({
  Component: LegendasInner,
  layout: "none",
  schema: {
    ...Interactive.captionsSchema,
  },
});
