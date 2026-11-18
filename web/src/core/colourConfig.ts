/**
 * Every colour-naming threshold lives here, in OpenCV 8-bit HSV scale:
 * H 0..179 (degrees / 2), S 0..255, V 0..255. Ranges are inclusive.
 *
 * Rule order in classify(): Black, White, Grey, Brown, Pink (light/desaturated red, magenta-pink),
 * Red, then the hue ranges, then a circular-distance fallback for hues that fall between ranges.
 * Values marked "design" come from your design; values marked "chosen" were picked here and are untuned.
 */
export const COLOUR_CONFIG = {
  /** design: Black when V < 45 */
  blackMaxV: 45,
  /** design: White when S <= 35 and V >= 200 */
  whiteMaxS: 35,
  whiteMinV: 200,
  /** design: Grey when S <= 40 */
  greyMaxS: 40,
  /** design: Brown when H in [0, 24] and 45 <= V <= 150 */
  brownHue: [0, 24] as const,
  brownV: [45, 150] as const,
  /** design: Red wraps around: H 0-9 and 165-179 */
  redHue: [
    [0, 9],
    [165, 179],
  ] as const,
  /** chosen: a red-hued colour that is this desaturated or less is Pink, not Red */
  pinkMaxSaturationForRedHue: 130,
  /** chosen: remaining hue ranges (OpenCV H) */
  hueRanges: [
    { name: 'Orange', range: [10, 22] },
    { name: 'Yellow', range: [23, 33] },
    { name: 'Green', range: [34, 85] },
    { name: 'Cyan', range: [86, 99] },
    { name: 'Blue', range: [100, 129] },
    { name: 'Purple', range: [130, 157] },
    { name: 'Pink', range: [158, 164] },
  ] as const,
  /** chosen: hue centres for the circular-distance fallback */
  hueCentres: {
    Red: 0,
    Orange: 16,
    Yellow: 28,
    Green: 60,
    Cyan: 92,
    Blue: 115,
    Purple: 143,
    Pink: 161,
  } as const,
}

export type ColourConfig = typeof COLOUR_CONFIG
