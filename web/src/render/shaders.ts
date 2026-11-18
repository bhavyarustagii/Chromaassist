export const VERTEX_SRC = `
attribute vec2 aPos;
uniform vec2 uScale;
uniform float uMirror;
varying vec2 vUv;
void main() {
  vec2 uv = vec2(aPos.x * 0.5 + 0.5, 0.5 - aPos.y * 0.5);
  if (uMirror > 0.5) uv.x = 1.0 - uv.x;
  vUv = uv;
  gl_Position = vec4(aPos * uScale, 0.0, 1.0);
}`

// Video textures are sRGB-encoded, so: decode -> 3x3 matrix in linear light -> encode.
export const FRAGMENT_SRC = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
uniform sampler2D uTex;
uniform mat3 uMatrix;
varying vec2 vUv;

vec3 toLinear(vec3 c) {
  return mix(c / 12.92, pow((c + 0.055) / 1.055, vec3(2.4)), step(0.04045, c));
}
vec3 toSrgb(vec3 c) {
  return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
}
void main() {
  vec3 lin = toLinear(texture2D(uTex, vUv).rgb);
  lin = clamp(uMatrix * lin, 0.0, 1.0);
  gl_FragColor = vec4(toSrgb(lin), 1.0);
}`
