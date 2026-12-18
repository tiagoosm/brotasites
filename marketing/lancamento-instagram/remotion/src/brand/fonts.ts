import { loadFont } from "@remotion/fonts";
import { useEffect, useState } from "react";
import { staticFile, useDelayRender } from "remotion";
import { displayFont, textFont } from "./tokens";

// Local font files copied from ../project/assets/fonts (SIL OFL 1.1, licenses in public/fonts).
// loadFont() holds the render until each file is ready.
export const fontsReady = Promise.all([
  loadFont({
    family: displayFont,
    url: staticFile("fonts/young-serif-latin-400-normal.woff2"),
    weight: "400",
  }),
  loadFont({
    family: textFont,
    url: staticFile("fonts/hanken-grotesk-latin-400-normal.woff2"),
    weight: "400",
  }),
  loadFont({
    family: textFont,
    url: staticFile("fonts/hanken-grotesk-latin-500-normal.woff2"),
    weight: "500",
  }),
  loadFont({
    family: textFont,
    url: staticFile("fonts/hanken-grotesk-latin-600-normal.woff2"),
    weight: "600",
  }),
  loadFont({
    family: textFont,
    url: staticFile("fonts/hanken-grotesk-latin-700-normal.woff2"),
    weight: "700",
  }),
]);

// Text measurement must wait for the fonts (measuring-text.md, "Load fonts first").
export const useFontsReady = (): boolean => {
  const { delayRender, continueRender, cancelRender } = useDelayRender();
  const [handle] = useState(() => delayRender("Waiting for brand fonts"));
  const [ready, setReady] = useState(false);

  useEffect(() => {
    fontsReady
      .then(() => {
        setReady(true);
        continueRender(handle);
      })
      .catch((err) => cancelRender(err));
  }, [handle, continueRender, cancelRender]);

  return ready;
};
