precision highp float;

varying vec2 v_uv;

uniform sampler2D u_image;
uniform vec2 u_viewportPx;   // CSS px
uniform vec2 u_imageSizePx;  // natural image px
uniform vec2 u_directionPx;  // blur direction in CSS px
uniform int u_radius;

#define MAX_RADIUS 64
uniform float u_kernel[MAX_RADIUS];

vec3 sampleImage(vec2 uv) {
  return texture2D(u_image, clamp(uv, 0.0, 1.0)).rgb;
}

void main() {
  // v_uv 为 GL 坐标（原点在左下），转成 DOM 坐标（原点在左上）
  vec2 domUv = vec2(v_uv.x, 1.0 - v_uv.y);
  vec2 px = domUv * u_viewportPx;

  // 与 CSS background-size: cover 完全一致的映射
  float scale = max(u_viewportPx.x / max(u_imageSizePx.x, 1.0), u_viewportPx.y / max(u_imageSizePx.y, 1.0));
  vec2 drawSize = u_imageSizePx * max(scale, 0.0001);
  vec2 offset = (u_viewportPx - drawSize) * 0.5;

  vec2 uv = (px - offset) / drawSize;
  vec2 dirUv = u_directionPx / drawSize;

  vec3 res = sampleImage(uv) * u_kernel[0];
  vec2 l = uv - dirUv;
  vec2 r = uv + dirUv;

  for (int i = 1; i < MAX_RADIUS; i++) {
    if (i < u_radius) {
      float w = u_kernel[i];
      res += sampleImage(l) * w;
      res += sampleImage(r) * w;
    }
    l -= dirUv;
    r += dirUv;
  }

  gl_FragColor = vec4(res, 1.0);
}
