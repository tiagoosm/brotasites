import type React from "react";
import { Interactive } from "remotion";
import { Sprout } from "./Sprout";
import { brand, displayFont } from "./tokens";

type LogoProps = {
  readonly size: number;
  readonly style?: React.CSSProperties;
};

// Brand lockup: the growing sprout and the "BrotaSites" wordmark in Young Serif.
const LogoInner: React.FC<LogoProps> = ({ size, style }) => {
  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        gap: size * 0.22,
        fontFamily: displayFont,
        fontSize: size,
        lineHeight: 1,
        color: brand.ink,
        ...style,
      }}
    >
      <Sprout
        name="Logo sprout"
        size={size * 1.15}
        color={brand.leaf}
        style={{ marginBottom: size * 0.12 }}
      />
      <span>BrotaSites</span>
    </div>
  );
};

export const Logo = Interactive.create({
  Component: LogoInner,
  layout: "none",
  schema: {
    size: {
      type: "number",
      hiddenFromList: false,
      default: 64,
      min: 16,
      max: 300,
      description: "Wordmark size (px)",
    },
  },
});
