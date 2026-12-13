precision highp float;

varying vec2 v_uv;

uniform sampler2D u_blurTex;
uniform vec2 u_canvasSize;
uniform float u_edgeMapStartPx;
uniform float u_edgeMapMaxPx;     // px cap for mapping distance (<=0 means unlimited)
uniform float u_borderRadiusPx;
uniform float u_press;            // 0..1, 按压缩放
uniform vec2 u_velocity;          // 指针速度，驱动高光方向

// Signed distance to a rounded rectangle centered at origin.
// 圆角区域用四次超椭圆过渡，模拟 G2 连续曲率（曲率在直边与圆角接合处连续）。
float sdRoundBox(vec2 p, vec2 halfSize, float r) {
  r = clamp(r, 0.0, min(halfSize.x, halfSize.y));
  vec2 q = abs(p) - (halfSize - vec2(r));
  float dRound = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;

  vec2 c = max(q, 0.0);
  float se = pow(pow(c.x, 4.0) + pow(c.y, 4.0), 0.25);
  float dSquircle = se - r;
  float w = smoothstep(0.0, max(1.0, r * 0.5), min(c.x, c.y));
  return mix(dRound, dSquircle, w);
}

vec2 roundBoxOutwardNormal(vec2 p, vec2 halfSize, float r) {
  // Finite-difference gradient for a stable normal near corners.
  float e = 1.0;
  float dx = sdRoundBox(p + vec2(e, 0.0), halfSize, r) - sdRoundBox(p - vec2(e, 0.0), halfSize, r);
  float dy = sdRoundBox(p + vec2(0.0, e), halfSize, r) - sdRoundBox(p - vec2(0.0, e), halfSize, r);
  vec2 g = vec2(dx, dy);
  float lg = length(g);
  if (lg < 1e-4) return vec2(0.0, 1.0);
  return g / lg;
}

// Distance along inward normal (-n) from p to the opposite boundary of the same rounded box.
// Uses constant-step sphere tracing + bisection; WebGL1-safe (constant loop bounds).
float roundBoxOppositeDistance(vec2 p, vec2 halfSize, float r, vec2 n) {
  const int STEPS = 16;
  const int REFINE = 6;

  float d0 = sdRoundBox(p, halfSize, r);
  if (d0 >= 0.0) return 0.0;

  float t = 1.0;
  float lo = 0.0;
  float hi = 0.0;
  bool foundHi = false;

  // Find a bracket [lo, hi] where sdf crosses 0 along the ray p - n*t.
  for (int i = 0; i < STEPS; i++) {
    float d = sdRoundBox(p - n * t, halfSize, r);
    if (!foundHi) {
      if (d > 0.0) {
        hi = t;
        foundHi = true;
      } else {
        lo = t;
        // Sphere tracing step. Clamp to avoid too many tiny steps.
        t += max(1.0, abs(d));
      }
    }
  }

  if (!foundHi) {
    // Fallback upper bound (should be rare).
    hi = max(lo + 1.0, length(halfSize) * 4.0);
  }

  for (int j = 0; j < REFINE; j++) {
    float mid = 0.5 * (lo + hi);
    float d = sdRoundBox(p - n * mid, halfSize, r);
    if (d < 0.0) lo = mid;
    else hi = mid;
  }

  return hi;
}

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

void main() {
  // v_uv is GL (origin bottom-left). We'll compute in DOM-like for pixel math.
  vec2 domUv = vec2(v_uv.x, 1.0 - v_uv.y);
  vec2 localPx = domUv * u_canvasSize;

  vec2 p = localPx - 0.5 * u_canvasSize;
  vec2 halfSize = 0.5 * u_canvasSize;
  float r = u_borderRadiusPx;
  float sdf = sdRoundBox(p, halfSize, r);

  // dist to edge (inside capsule)
  float distIn = max(0.0, -sdf);
  float startPx = max(0.001, u_edgeMapStartPx);

  // u=0 at mapping start (distIn==startPx), u=1 at the very edge (distIn==0).
  float u = clamp((startPx - distIn) / startPx, 0.0, 1.0);
  float t = 1.0 - pow(1.0 - u, 0.3333333333);
  float q = t * t; // mapping strength (distance curve)
  q *= 1.0 + 0.38 * u_press;

  vec2 n = roundBoxOutwardNormal(p, halfSize, r);
  float maxDelta = roundBoxOppositeDistance(p, halfSize, r, n);
  float cappedMaxDelta = (u_edgeMapMaxPx > 0.0) ? min(maxDelta, u_edgeMapMaxPx) : maxDelta;
  vec2 mappedP = p - n * (cappedMaxDelta * q);

  vec2 mappedLocalPx = mappedP + 0.5 * u_canvasSize;
  vec2 mappedDomUv = mappedLocalPx / u_canvasSize;
  vec2 mappedGlUv = vec2(mappedDomUv.x, 1.0 - mappedDomUv.y);

  vec3 color = texture2D(u_blurTex, mappedGlUv).rgb;

  // 自适应亮度：从模糊背景估计环境亮度，亮背景减少白色染色，暗背景保留通透感
  vec3 avg = texture2D(u_blurTex, vec2(0.5)).rgb;
  avg += texture2D(u_blurTex, vec2(0.25, 0.35)).rgb;
  avg += texture2D(u_blurTex, vec2(0.75, 0.35)).rgb;
  avg += texture2D(u_blurTex, vec2(0.25, 0.7)).rgb;
  avg += texture2D(u_blurTex, vec2(0.75, 0.7)).rgb;
  avg /= 5.0;
  float bgLum = dot(avg, vec3(0.299, 0.587, 0.114));

  // Apple Liquid Glass：提高饱和度，增加边缘高光与轻微色散
  float lum = dot(color, vec3(0.299, 0.587, 0.114));
  color = mix(vec3(lum), color, 1.18 + 0.08 * u_press);
  color = pow(max(color, vec3(0.0)), vec3(0.96));

  float rim = smoothstep(0.45, 1.0, u);
  vec2 lightDir = normalize(vec2(-0.55, 0.84) + u_velocity * 0.18);
  float spec = pow(max(dot(n, lightDir), 0.0), 3.0);

  // 色差折射：沿法线方向分离 R/B 通道，边缘更强
  float disp = (0.8 + 2.2 * rim) * (1.0 + 0.35 * u_press);
  vec2 chroma = n * (disp / u_canvasSize);
  float cr = texture2D(u_blurTex, mappedGlUv + chroma).r;
  float cb = texture2D(u_blurTex, mappedGlUv - chroma).b;
  color.r = mix(color.r, cr, 0.55 + 0.2 * rim);
  color.b = mix(color.b, cb, 0.55 + 0.2 * rim);

  // 第二层折射采样：制造厚度感（透镜纵深）
  vec3 deep = texture2D(u_blurTex, mappedGlUv + n * (cappedMaxDelta * q * 0.45) / u_canvasSize).rgb;
  color = mix(color, deep, 0.18 * rim);

  // 环境染色：亮背景偏中性，暗背景偏冷蓝
  vec3 tint = mix(vec3(0.72, 0.85, 1.0), vec3(0.9, 0.94, 1.0), smoothstep(0.15, 0.8, bgLum));
  float tintStrength = mix(0.16, 0.05, smoothstep(0.1, 0.75, bgLum));
  color = mix(color, color * tint * 1.12, tintStrength);

  // 顶部高光 + 内阴影
  float topSheen = smoothstep(0.32, 0.0, domUv.y);
  float bottomShade = smoothstep(0.55, 1.0, domUv.y);
  color += vec3(1.0) * topSheen * (0.05 + 0.10 * spec);
  color *= 1.0 - 0.12 * bottomShade * rim;

  // 冷调玻璃边 + 边缘高光
  vec3 glassTint = vec3(0.74, 0.86, 1.0);
  color *= 1.0 + 0.10 * rim;
  color += glassTint * rim * (0.10 + 0.38 * spec) * (1.0 + 0.25 * u_press);
  color *= 1.0 - 0.10 * rim * (1.0 - spec);

  // 轻微抖动，消除大面积渐变条带
  color += (hash21(domUv * u_canvasSize) - 0.5) / 255.0;

  gl_FragColor = vec4(color, 1.0);
}
