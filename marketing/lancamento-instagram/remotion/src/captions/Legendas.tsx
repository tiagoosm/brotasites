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

const WORD_GAP = 9;
const MAX_FONT = 68;

// Burned-in captions, TikTok style: one page at a time (max 2 lines, fitted with
// fitTextOnNLines), Ink letters with no plate behind them, the current word in Leaf.
// The last line's bottom edge sits at y 1580, inside the Reels safe area.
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
      maxBoxWidth: safe.width - words.length * WORD_GAP * 2,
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
    config: { damping: 200 },
  });

  return (
    <div
      style={{
        position: "absolute",
        left: safe.left,
        width: safe.width,
        bottom: 1920 - 1580,
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        fontFamily: textFont,
        fontWeight: 700,
        fontSize: layout.fontSize,
        lineHeight: 1.18,
        color: brand.ink,
        textAlign: "center",
        letterSpacing: "-0.01em",
        // No plate: a soft Paper halo keeps the words readable over images.
        textShadow:
          "0 0 14px rgba(247, 248, 243, 0.95), 0 0 4px rgba(247, 248, 243, 0.95)",
        opacity: interpolate(pageFrame, [0, 4], [0, 1], {
          extrapolateLeft: "clamp",
          extrapolateRight: "clamp",
        }),
        translate: `0px ${(1 - pop) * 18}px`,
        ...style,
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
                  margin: `0px ${WORD_GAP}px`,
                  // The word being said turns Leaf: only the letters change color.
                  color: active ? brand.leaf : brand.ink,
                  opacity: shown ? 1 : 0.35,
                  translate: active
                    ? `0px ${interpolate(ms - token.fromMs, [0, 110], [-8, 0], {
                        extrapolateLeft: "clamp",
                        extrapolateRight: "clamp",
                      })}px`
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
  );
};

export const Legendas = Interactive.create({
  Component: LegendasInner,
  layout: "none",
  schema: {
    ...Interactive.captionsSchema,
  },
});
