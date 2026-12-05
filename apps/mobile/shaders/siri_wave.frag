// The "wave" voice shader from the siri-wave component. uLevel scales its
// height so it can rest, listen and speak.
#include <flutter/runtime_effect.glsl>

precision highp float;

uniform vec2 uResolution;
uniform float uTime;
uniform float uLevel;

out vec4 fragColor;

const float PI = 3.14159265359;
const float AMPLITUDE = 0.32;
const float FREQ = 1.1;
const float ABER_FREQ = 1.0;
const float SPEED = 2.4;
const float WAVE_SCALE = 0.9;
const float ABERRATION = 2.6;
const float THICKNESS = 3.0;
const float INTENSITY = 2.0;
const float FALLOFF = 1.7;
const float EDGE_MASK = 0.4;
const float BAND_FILL = 30000.0;
const float BAND_THICK = 0.08;
const float SOFTNESS = 2.5;
const float LOW_AMP = 6.0;
const float LOW_INT = 1.5;
const float MID_ABER = 0.8;
const float MID_ABAMP = 0.05;
const float MID_SOFT = 0.4;
const float HIGH_ABER = 0.5;
const float HIGH_ABAMP = 0.06;

vec3 spectral4(float x) {
  return clamp(vec3(abs(x - 3.0) - 1.0, 2.0 - abs(x - 2.0), 2.0 - abs(x - 4.0)), 0.0, 1.0);
}

void main() {
  vec2 R = uResolution;
  float aspect = R.x / R.y;
  vec2 p = (FlutterFragCoord().xy + 0.5) * 2.0 / R - 1.0;
  p.x *= aspect;
  float yScreen = p.y;
  p /= WAVE_SCALE;

  float t = uTime;
  float low = clamp(0.45 + 0.45 * sin(t * 0.8) * sin(t * 0.37 + 1.0), 0.0, 1.0);
  float mid = clamp(0.40 + 0.40 * sin(t * 1.7 + 2.0) * sin(t * 0.53), 0.0, 1.0);
  float high = clamp(0.30 + 0.30 * sin(t * 2.9 + 4.0) * sin(t * 0.71 + 2.0), 0.0, 1.0);

  float drift = mod(t, 20.0 * PI) * SPEED;
  float xN = p.x / max(aspect, 1.0);
  float env = cos(PI * 0.5 * min(abs(0.9 * xN), 1.0));
  env *= env;

  float A1 = (AMPLITUDE + 0.01 * low * LOW_AMP) * uLevel;
  float A2 = A1 + (mid * MID_ABAMP + high * HIGH_ABAMP) * uLevel;
  float AB = ABERRATION + mid * MID_ABER + high * HIGH_ABER;
  float th = 0.01 * THICKNESS;
  float inten = 0.01 * (INTENSITY + low * LOW_INT);
  float soft = 0.01 * (SOFTNESS + mid * MID_SOFT);

  float yMain = A1 * env * sin(p.x * FREQ + drift);
  float bandAmt = 1e-4 * BAND_FILL * inten;
  vec3 num = vec3(0.0);
  vec3 den = vec3(0.0);
  for (int s = 0; s < 4; s++) {
    vec3 hue = spectral4(float(s));
    den += hue;
    float ab = mix(-AB, AB, float(s) / 3.0);
    float yL = A2 * env * sin(p.x * ABER_FREQ + drift + ab);
    float d = abs(p.y - yL);
    float line = inten / (sqrt(d * d + soft * soft) + th);
    float lo = min(yMain, yL);
    float hi = max(yMain, yL);
    float dBand = max(0.0, max(p.y - hi, lo - p.y));
    num += hue * (line + bandAmt / (dBand + BAND_THICK));
  }
  vec3 col = num / den;

  float dM = abs(p.y - yMain);
  col += 0.5 * inten / (sqrt(dM * dM + soft * soft) + th);

  col = pow(max(col, vec3(0.0)), vec3(1.5));
  float emT = clamp((abs(yScreen) - 1.0) / -EDGE_MASK, 0.0, 1.0);
  float em = emT * emT * (3.0 - 2.0 * emT);
  float g = xN * FALLOFF;
  float gauss = exp(-g * g); // pow() of a negative number is undefined.
  col *= em * gauss;
  // The component's own colours. Brightness becomes opacity, so that its black
  // is see-through and the app's background shows around the wave.
  col = min(col, vec3(1.0));
  float peak = max(col.r, max(col.g, col.b));
  vec3 hue = col / max(peak, 1e-4);
  float alpha = clamp(peak * 1.6, 0.0, 1.0);
  fragColor = vec4(hue * alpha, alpha);
}
