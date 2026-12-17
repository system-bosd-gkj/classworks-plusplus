precision highp float;

varying vec2 v_uv;

uniform sampler2D u_blurTex;
uniform vec2 u_viewportPx;      // 视口尺寸（CSS px）
uniform vec2 u_rectOriginPx;    // 当前玻璃控件的左上角（CSS px，视口坐标）
uniform vec2 u_rectSizePx;      // 当前玻璃控件尺寸（CSS px）
uniform float u_edgeMapStartPx;
uniform float u_edgeMapMaxPx;
uniform float u_borderRadiusPx;
uniform float u_press;
uniform vec2 u_velocity;
uniform float u_surfaceAlpha;   // 整体不透明度（可做淡入）

// 圆角矩形 SDF，圆角区域用超椭圆过渡，模拟 G2 连续曲率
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
  float e = 1.0;
  float dx = sdRoundBox(p + vec2(e, 0.0), halfSize, r) - sdRoundBox(p - vec2(e, 0.0), halfSize, r);
  float dy = sdRoundBox(p + vec2(0.0, e), halfSize, r) - sdRoundBox(p - vec2(0.0, e), halfSize, r);
  vec2 g = vec2(dx, dy);
  float lg = length(g);
  if (lg < 1e-4) return vec2(0.0, 1.0);
  return g / lg;
}

// 沿法线反方向到对边的距离（透镜厚度），WebGL1 安全的常数循环
float roundBoxOppositeDistance(vec2 p, vec2 halfSize, float r, vec2 n) {
  const int STEPS = 16;
  const int REFINE = 6;

  float d0 = sdRoundBox(p, halfSize, r);
  if (d0 >= 0.0) return 0.0;

  float t = 1.0;
  float lo = 0.0;
  float hi = 0.0;
  bool foundHi = false;

  for (int i = 0; i < STEPS; i++) {
    float d = sdRoundBox(p - n * t, halfSize, r);
    if (!foundHi) {
      if (d > 0.0) {
        hi = t;
        foundHi = true;
      } else {
        lo = t;
        t += max(1.0, abs(d));
      }
    }
  }

  if (!foundHi) hi = max(lo + 1.0, length(halfSize) * 4.0);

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

// 模糊缓冲与视口一一对应（左上原点），因此这里直接用 DOM 坐标采样
vec3 sampleViewport(vec2 viewportPx) {
  vec2 uv = viewportPx / u_viewportPx;
  return texture2D(u_blurTex, uv).rgb;
}

void main() {
  // v_uv 覆盖当前控件的绘制区域
  vec2 domUv = vec2(v_uv.x, 1.0 - v_uv.y);
  vec2 localPx = domUv * u_rectSizePx;

  vec2 p = localPx - 0.5 * u_rectSizePx;
  vec2 halfSize = max(0.5 * u_rectSizePx, vec2(0.5));
  float r = u_borderRadiusPx;
  float sdf = sdRoundBox(p, halfSize, r);

  float alpha = (1.0 - smoothstep(-1.5, 1.5, sdf)) * u_surfaceAlpha;
  if (alpha <= 0.001) {
    gl_FragColor = vec4(0.0);
    return;
  }

  float distIn = max(0.0, -sdf);
  float startPx = max(0.001, u_edgeMapStartPx);

  float u = clamp((startPx - distIn) / startPx, 0.0, 1.0);
  float t = 1.0 - pow(1.0 - u, 0.3333333333);
  float q = t * t;
  q *= 1.0 + 0.38 * u_press;

  vec2 n = roundBoxOutwardNormal(p, halfSize, r);
  float maxDelta = roundBoxOppositeDistance(p, halfSize, r, n);
  float cappedMaxDelta = (u_edgeMapMaxPx > 0.0) ? min(maxDelta, u_edgeMapMaxPx) : maxDelta;
  vec2 mappedP = p - n * (cappedMaxDelta * q);

  vec2 mappedViewportPx = u_rectOriginPx + mappedP + 0.5 * u_rectSizePx;
  vec3 color = sampleViewport(mappedViewportPx);

  // 自适应亮度：亮背景减少染色，暗背景保留通透
  vec3 avg = sampleViewport(u_rectOriginPx + u_rectSizePx * vec2(0.5, 0.5));
  avg += sampleViewport(u_rectOriginPx + u_rectSizePx * vec2(0.25, 0.35));
  avg += sampleViewport(u_rectOriginPx + u_rectSizePx * vec2(0.75, 0.35));
  avg += sampleViewport(u_rectOriginPx + u_rectSizePx * vec2(0.25, 0.7));
  avg += sampleViewport(u_rectOriginPx + u_rectSizePx * vec2(0.75, 0.7));
  avg /= 5.0;
  float bgLum = dot(avg, vec3(0.299, 0.587, 0.114));

  float lum = dot(color, vec3(0.299, 0.587, 0.114));
  color = mix(vec3(lum), color, 1.16 + 0.08 * u_press);
  color = pow(max(color, vec3(0.0)), vec3(0.96));

  float rim = smoothstep(0.45, 1.0, u);
  vec2 lightDir = normalize(vec2(-0.55, 0.84) + u_velocity * 0.18);
  float spec = pow(max(dot(n, lightDir), 0.0), 3.0);

  // 色散折射
  float disp = (0.8 + 2.2 * rim) * (1.0 + 0.35 * u_press);
  vec2 chroma = n * disp;
  float cr = sampleViewport(mappedViewportPx + chroma).r;
  float cb = sampleViewport(mappedViewportPx - chroma).b;
  color.r = mix(color.r, cr, 0.55 + 0.2 * rim);
  color.b = mix(color.b, cb, 0.55 + 0.2 * rim);

  // 透镜纵深
  vec3 deep = sampleViewport(mappedViewportPx + n * (cappedMaxDelta * q * 0.45));
  color = mix(color, deep, 0.18 * rim);

  // 环境染色
  vec3 tint = mix(vec3(0.72, 0.85, 1.0), vec3(0.9, 0.94, 1.0), smoothstep(0.15, 0.8, bgLum));
  float tintStrength = mix(0.18, 0.06, smoothstep(0.1, 0.75, bgLum));
  color = mix(color, color * tint * 1.12, tintStrength);

  // 顶部高光 + 内阴影
  float topSheen = smoothstep(0.32, 0.0, domUv.y);
  float bottomShade = smoothstep(0.55, 1.0, domUv.y);
  color += vec3(1.0) * topSheen * (0.05 + 0.10 * spec);
  color *= 1.0 - 0.12 * bottomShade * rim;

  // 冷调玻璃边
  vec3 glassTint = vec3(0.74, 0.86, 1.0);
  color *= 1.0 + 0.10 * rim;
  color += glassTint * rim * (0.10 + 0.38 * spec) * (1.0 + 0.25 * u_press);
  color *= 1.0 - 0.10 * rim * (1.0 - spec);

  color += (hash21(domUv * u_rectSizePx) - 0.5) / 255.0;

  gl_FragColor = vec4(color * alpha, alpha);
}
