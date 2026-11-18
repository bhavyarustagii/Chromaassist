export const VERTEX_SRC = `
attribute vec2 aPos;
uniform vec2 uScale;
uniform float uMirror;
varying vec2 vUv;
varying float vScreenX; // 0..1 across the displayed video, NOT mirrored
void main() {
  vec2 uv = vec2(aPos.x * 0.5 + 0.5, 0.5 - aPos.y * 0.5);
  vScreenX = uv.x;
  if (uMirror > 0.5) uv.x = 1.0 - uv.x;
  vUv = uv;
  gl_Position = vec4(aPos * uScale, 0.0, 1.0);
}`

// Video textures are sRGB-encoded: decode -> linear-light maths -> encode.
// Left of uSplit = ORIGINAL, right = CORRECTED. With uSimulateView both sides are
// then passed through the simulation matrix (what a CVD viewer would see).
// Keep in sync with applyToRgb() in core/Recolourer.ts.
export const FRAGMENT_SRC = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
uniform sampler2D uTex;
uniform mat3 uSim;
uniform mat3 uShift;
uniform float uStrength;
uniform float uSplit;
uniform bool uSimulateView;
uniform bool uLightOn;
uniform vec2 uLight; // x = exposure gain (2^stops), y = contrast
varying vec2 vUv;
varying float vScreenX;

vec3 toLinear(vec3 c) {
  return mix(c / 12.92, pow((c + 0.055) / 1.055, vec3(2.4)), step(0.04045, c));
}
vec3 toSrgb(vec3 c) {
  return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
}
// Keep in sync with adjustLinear() in core/lighting.ts.
vec3 light(vec3 c) {
  return clamp(pow(max(c * uLight.x, vec3(1e-6)) / 0.18, vec3(uLight.y)) * 0.18, 0.0, 1.0);
}
void main() {
  vec3 src = texture2D(uTex, vUv).rgb;
  bool corrected = vScreenX >= uSplit;
  vec3 color = src;
  // Fast path: an untouched pixel skips the sRGB round trip (the costly pow() calls).
  bool untouched = !uSimulateView && !uLightOn && (!corrected || uStrength <= 0.0);
  if (!untouched) {
    vec3 lin = toLinear(src);
    if (uLightOn) lin = light(lin);
    vec3 outLin = lin;
    if (corrected) {
      vec3 lost = lin - uSim * lin;
      outLin = clamp(lin + uStrength * (uShift * lost), 0.0, 1.0);
    }
    if (uSimulateView) outLin = clamp(uSim * outLin, 0.0, 1.0);
    color = toSrgb(outLin);
  }
  // thin divider so the split position is visible
  if (uSplit > 0.002 && uSplit < 0.998 && abs(vScreenX - uSplit) < 0.0015) color = vec3(1.0);
  gl_FragColor = vec4(color, 1.0);
}`
