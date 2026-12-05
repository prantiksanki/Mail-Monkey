// Slow blue waves, ported from the "Waves" WebGL background (21st.dev Shader
// Builder). Its settings are fixed here as constants.
#include <flutter/runtime_effect.glsl>

precision highp float;

uniform vec2 u_resolution;
uniform float u_time;

out vec4 fragColor;

const float SCALE = 1.88;
const float INTENSITY = 0.43;
const float WARP = 0.33;
const float DETAIL = 1.728;
const float CONTRAST = 0.915;
const float BRIGHTNESS = -0.03;
const float SATURATION = 1.28;
const float SEED = 3165.0;
const float ROTATE = 3.4034;
const vec2 OFFSET = vec2(0.1, -0.25);
const float DRIFT = 0.156;

float hash21(vec2 p) {
  p = fract(p * vec2(234.34, 435.345));
  p += dot(p, p + 34.23);
  return fract(p.x * p.y);
}

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash21(i), hash21(i + vec2(1.0, 0.0)), u.x),
    mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), u.x),
    u.y);
}

float fbm(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  for (int i = 0; i < 5; i++) {
    v += a * noise(p);
    p = p * 2.03 + vec2(17.0, 9.2);
    a *= 0.5;
  }
  return v;
}

float ease(float t) {
  return smoothstep(0.0, 1.0, clamp(t, 0.0, 1.0));
}

// Deep teal, premium blue, soft blue, near white, premium blue.
vec3 palette(float x) {
  float f = clamp(x, 0.0, 1.0) * 4.0;
  vec3 blue = vec3(0.0, 0.498, 0.678);
  vec3 col = vec3(0.094, 0.271, 0.341);
  col = mix(col, blue, ease(f));
  col = mix(col, vec3(0.341, 0.698, 0.796), ease(f - 1.0));
  col = mix(col, vec3(0.918, 0.976, 1.0), ease(f - 2.0));
  col = mix(col, blue, ease(f - 3.0));
  return col;
}

void main() {
  vec2 coord = FlutterFragCoord().xy;
  coord.y = u_resolution.y - coord.y; // WebGL counts from the bottom.
  float side = min(u_resolution.x, u_resolution.y);
  vec2 p = (coord - 0.5 * u_resolution) / side;
  vec2 uv = coord / u_resolution;

  p *= SCALE;
  float cr = cos(ROTATE);
  float sr = sin(ROTATE);
  p = mat2(cr, -sr, sr, cr) * p;
  p += OFFSET;
  p += DRIFT * vec2(sin(u_time * 0.31), cos(u_time * 0.23));
  p += WARP * (vec2(fbm(p * DETAIL + SEED), fbm(p * DETAIL + vec2(5.2, 1.3))) - 0.5);

  float y = uv.y
    + sin(uv.x * (3.0 + INTENSITY * 9.0) + u_time * 0.8) * 0.08
    + (fbm(p * 2.0 + u_time * 0.1) - 0.5) * INTENSITY * 0.6;
  vec3 col = palette(y);

  col = (col - 0.5) * CONTRAST + 0.5;
  float luma = dot(col, vec3(0.299, 0.587, 0.114));
  col = mix(vec3(luma), col, SATURATION);
  col += BRIGHTNESS;
  fragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}
