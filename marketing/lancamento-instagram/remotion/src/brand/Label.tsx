import type React from "react";
import { Interactive } from "remotion";
import { brand, textFont } from "./tokens";

type LabelProps = {
  readonly children: React.ReactNode;
  readonly style?: React.CSSProperties;
};

// Honesty label shown whenever a real image is on screen (P21, P22).
const LabelInner: React.FC<LabelProps> = ({ children, style }) => {
  return (
    <div
      style={{
        fontFamily: textFont,
        fontWeight: 600,
        fontSize: 34,
        lineHeight: 1.2,
        color: brand.stem,
        backgroundColor: brand.paper,
        border: `2px solid ${brand.line}`,
        borderRadius: 999,
        padding: "10px 24px",
        whiteSpace: "nowrap",
        ...style,
      }}
    >
      {children}
    </div>
  );
};

export const Label = Interactive.create({
  Component: LabelInner,
  layout: "none",
  schema: {
    ...Interactive.textSchema,
    ...Interactive.childrenSchema,
  },
});
