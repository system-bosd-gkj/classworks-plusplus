precision highp float;

varying vec2 v_uv;

uniform sampler2D u_tex;
uniform vec2 u_viewportPx;
uniform vec2 u_directionPx;
uniform int u_radius;

#define MAX_RADIUS 64
uniform float u_kernel[MAX_RADIUS];

vec3 sampleTex(vec2 uv) {
  return texture2D(u_tex, clamp(uv, 0.0, 1.0)).rgb;
}

void main() {
  // 缓冲纹理与视口一一对应（同为左上原点），因此这里直接用 v_uv
  vec2 uv = v_uv;
  vec2 dirUv = u_directionPx / u_viewportPx;

  vec3 res = sampleTex(uv) * u_kernel[0];
  vec2 l = uv - dirUv;
  vec2 r = uv + dirUv;

  for (int i = 1; i < MAX_RADIUS; i++) {
    if (i < u_radius) {
      float w = u_kernel[i];
      res += sampleTex(l) * w;
      res += sampleTex(r) * w;
    }
    l -= dirUv;
    r += dirUv;
  }

  gl_FragColor = vec4(res, 1.0);
}
