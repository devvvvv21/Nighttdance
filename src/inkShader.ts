// The ink itself, drawn on the graphics chip: falling drops that splash and
// creep, a tide from the edges, curling warped outlines and wet sepia borders.

/** Seconds the whole fill takes; the word opens up between about 12 and 16. */
export const INK_FILL_SEC = 18;

/** Each drop: across (0..// The ink itself, drawn on the graphics chip: falling drops that splash and
// creep, a tide from the edges, curling warped outlines and wet sepia borders.

/** Seconds the whole fill takes; the word opens up between about 12 and 16. */
export const INK_FILL_SEC = 18;

/** Each drop: across (0..1), down (0..1), impact time (s), size (screen widths). */
export const INK_DROPS: Array<[number, number, number, number]> = [
  [0.22, 0.16, 0.5, 0.36],
  [0.83, 0.83, 1.5, 0.4],
  [0.86, 0.22, 2.7, 0.32],
  [0.14, 0.78, 3.7, 0.38],
  [0.52, 0.05, 4.8, 0.34],
  [0.48, 0.95, 5.7, 0.38],
  [0.05, 0.36, 6.6, 0.36],
  [0.95, 0.62, 7.4, 0.36],
  [0.66, 0.3, 8.3, 0.34],
  [0.3, 0.71, 9.1, 0.36],
  [0.92, 0.4, 10.0, 0.34],
  [0.1, 0.57, 10.7, 0.34],
  [0.3, 0.34, 11.4, 0.34],
  [0.7, 0.68, 12.0, 0.36],
  [0.58, 0.43, 12.7, 0.3],
  [0.4, 0.58, 13.3, 0.3],
];

const VERT = 'attribute vec2 p; void main(){ gl_Position = vec4(p, 0.0, 1.0); }';

const FRAG = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
uniform vec2 uRes;
uniform float uT;
uniform vec4 uDrops[16];

float hash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p){
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
             mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
}
float fbm(vec2 p){
  float v = 0.0, a = 0.5;
  for (int i = 0; i < 4; i++) { v += a * noise(p); p = mat2(1.6, 1.2, -1.2, 1.6) * p; a *= 0.5; }
  return v;
}

void main(){
  // width is 1 unit; y runs downwards
  vec2 q = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y) / uRes.x;
  float H = uRes.y / uRes.x;

  // two rounds of warping make the outlines curl like ink in water
  vec2 a = vec2(fbm(q * 2.4 + vec2(0.0, uT * 0.11)), fbm(q * 2.4 + vec2(5.2, -uT * 0.09)));
  vec2 b = vec2(fbm(q * 4.6 + a * 2.6 + uT * 0.07), fbm(q * 4.6 + a * 2.6 - uT * 0.06 + 3.1));
  vec2 w = q + (a - 0.47) * 0.16 + (b - 0.47) * 0.09;
  float fine = fbm(w * 17.0 - uT * 0.05);

  // signed depth into the ink: positive means covered
  float depth = -1.0;
  for (int i = 0; i < 16; i++) {
    vec4 d = uDrops[i];
    float age = uT - d.z;
    if (age <= 0.0) continue;
    vec2 v = w - vec2(d.x, d.y * H);
    float len = length(v);
    if (len > d.w * 1.9) continue;
    vec2 dir = v / max(len, 0.0001);
    // a fast splash, then a slow creep
    float r = d.w * (0.42 * (1.0 - exp(-age * 3.2)) + 0.5 * smoothstep(0.0, 9.0, age));
    float fingers = pow(noise(dir * 7.0 + float(i) * 11.0), 3.0);
    r *= 0.86 + 0.28 * noise(dir * 2.6 + float(i) * 5.0) + fingers * 0.55 * exp(-age * 0.35);
    float here = r - len + (fine - 0.47) * 0.09;
    // flecks thrown just beyond the splash
    vec2 cell = floor(w * 38.0);
    vec2 spot = fract(w * 38.0) - 0.5;
    float fleck = step(0.9, hash(cell + float(i))) * (0.12 + 0.3 * hash(cell * 1.7)) - length(spot);
    if (fleck > 0.0 && here < 0.0 && here > -0.14) here = max(here, min(fleck * 0.08, 0.02));
    depth = max(depth, here);
  }

  // the tide from the four edges
  float edge = min(min(q.x, 1.0 - q.x), min(q.y, H - q.y));
  float tide = smoothstep(0.0, 17.0, uT) * 0.44 - 0.04;
  depth = max(depth, tide - edge + (b.x - 0.47) * 0.34 + (fine - 0.47) * 0.08);

  // the last pools close every gap
  float closing = smoothstep(13.5, 17.6, uT);
  depth = max(depth, (closing * 1.5 - 0.25 - a.y - fine * 0.3) * 0.35);
  if (uT >= 17.8) depth = 1.0;

  // the middle, where the word sits, opens last; everywhere else is free
  vec2 m = (w - vec2(0.5, H * 0.5)) / vec2(0.5, 0.22);
  float hold = 1.15 * (1.0 - smoothstep(9.0, 12.4, uT));
  float allow = length(m) - hold + (a.x - 0.47) * 1.1 + (fine - 0.47) * 0.35;
  float gate = max(smoothstep(-0.2, 0.25, allow), smoothstep(16.0, 17.0, uT));
  depth = mix(min(depth, -0.012 - (1.0 - gate) * 0.12), depth, gate);

  float body = smoothstep(-0.006, 0.006, depth);
  float wet = smoothstep(-0.075, 0.0, depth);
  float veil = smoothstep(-0.2, -0.02, depth + (b.y - 0.47) * 0.22);

  // inside: slow dark-coffee currents that settle to near black
  float swirl = fbm(w * 3.2 + b * 2.0 + vec2(uT * 0.13, -uT * 0.08));
  float settle = smoothstep(14.0, 18.0, uT);
  vec3 ink = vec3(0.018, 0.012, 0.009) + vec3(0.17, 0.085, 0.04) * pow(smoothstep(0.38, 0.8, swirl), 2.0) * (1.0 - settle);
  // a warm glint riding the advancing front
  float rim = exp(-pow((depth - 0.012) / 0.012, 2.0)) * (1.0 - settle);
  ink += vec3(0.34, 0.17, 0.07) * rim * (0.35 + 0.65 * b.x);

  vec3 sepia = vec3(0.2, 0.095, 0.045);
  float alpha = max(body, max(wet * wet * 0.62, veil * 0.24 * (1.0 - body)));
  vec3 col = mix(sepia, ink, body);
  gl_FragColor = vec4(col * alpha, alpha);
}`;

/** Returns null on a phone without WebGL. */
export function createInkRenderer() {
  const canvas = document.createElement('canvas');
  const gl = canvas.getContext('webgl', { premultipliedAlpha: true, preserveDrawingBuffer: true });
  if (!gl) return null;
  const shader = (type: number, source: string) => {
    const s = gl.createShader(type)!;
    gl.shaderSource(s, source);
    gl.compileShader(s);
    return s;
  };
  const program = gl.createProgram()!;
  gl.attachShader(program, shader(gl.VERTEX_SHADER, VERT));
  gl.attachShader(program, shader(gl.FRAGMENT_SHADER, FRAG));
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
  gl.useProgram(program);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const p = gl.getAttribLocation(program, 'p');
  gl.enableVertexAttribArray(p);
  gl.vertexAttribPointer(p, 2, gl.FLOAT, false, 0, 0);
  const uRes = gl.getUniformLocation(program, 'uRes');
  const uT = gl.getUniformLocation(program, 'uT');
  gl.uniform4fv(gl.getUniformLocation(program, 'uDrops[0]'), new Float32Array(INK_DROPS.flat()));

  return {
    canvas,
    resize(width: number, height: number) {
      canvas.width = width;
      canvas.height = height;
      gl.viewport(0, 0, width, height);
      gl.uniform2f(uRes, width, height);
    },
    draw(seconds: number) {
      gl.uniform1f(uT, seconds);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
  };
}
 down (0..1), impact time (s), size (screen widths). */
export const INK_DROPS: Array<[number, number, number, number]> = [
  [0.22, 0.16, 0.5, 0.36],
  [0.83, 0.83, 1.5, 0.4],
  [0.86, 0.22, 2.7, 0.32],
  [0.14, 0.78, 3.7, 0.38],
  [0.52, 0.05, 4.8, 0.34],
  [0.48, 0.95, 5.7, 0.38],
  [0.05, 0.36, 6.6, 0.36],
  [0.95, 0.62, 7.4, 0.36],
  [0.66, 0.3, 8.3, 0.34],
  [0.3, 0.71, 9.1, 0.36],
  [0.92, 0.4, 10.0, 0.34],
  [0.1, 0.57, 10.7, 0.34],
  [0.3, 0.34, 11.4, 0.34],
  [0.7, 0.68, 12.0, 0.36],
  [0.58, 0.43, 12.7, 0.3],
  [0.4, 0.58, 13.3, 0.3],
];

const VERT = 'attribute vec2 p; void main(){ gl_Position = vec4(p, 0.0, 1.0); }';

const FRAG = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
uniform vec2 uRes;
uniform float uT;
uniform vec4 uDrops[16];

float hash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p){
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
             mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
}
float fbm(vec2 p){
  float v = 0.0, a = 0.5;
  for (int i = 0; i < 4; i++) { v += a * noise(p); p = mat2(1.6, 1.2, -1.2, 1.6) * p; a *= 0.5; }
  return v;
}

void main(){
  // width is 1 unit; y runs downwards
  vec2 q = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y) / uRes.x;
  float H = uRes.y / uRes.x;

  // two rounds of warping make the outlines curl like ink in water
  vec2 a = vec2(fbm(q * 2.4 + vec2(0.0, uT * 0.11)), fbm(q * 2.4 + vec2(5.2, -uT * 0.09)));
  vec2 b = vec2(fbm(q * 4.6 + a * 2.6 + uT * 0.07), fbm(q * 4.6 + a * 2.6 - uT * 0.06 + 3.1));
  vec2 w = q + (a - 0.47) * 0.16 + (b - 0.47) * 0.09;
  float fine = fbm(w * 17.0 - uT * 0.05);

  // signed depth into the ink: positive means covered
  float depth = -1.0;
  for (int i = 0; i < 16; i++) {
    vec4 d = uDrops[i];
    float age = uT - d.z;
    if (age <= 0.0) continue;
    vec2 v = w - vec2(d.x, d.y * H);
    float len = length(v);
    if (len > d.w * 1.9) continue;
    vec2 dir = v / max(len, 0.0001);
    // a fast splash, then a slow creep
    float r = d.w * (0.42 * (1.0 - exp(-age * 3.2)) + 0.5 * smoothstep(0.0, 9.0, age));
    float fingers = pow(noise(dir * 7.0 + float(i) * 11.0), 3.0);
    r *= 0.86 + 0.28 * noise(dir * 2.6 + float(i) * 5.0) + fingers * 0.55 * exp(-age * 0.35);
    float here = r - len + (fine - 0.47) * 0.09;
    // flecks thrown just beyond the splash
    vec2 cell = floor(w * 38.0);
    vec2 spot = fract(w * 38.0) - 0.5;
    float fleck = step(0.9, hash(cell + float(i))) * (0.12 + 0.3 * hash(cell * 1.7)) - length(spot);
    if (fleck > 0.0 && here < 0.0 && here > -0.14) here = max(here, min(fleck * 0.08, 0.02));
    depth = max(depth, here);
  }

  // the tide from the four edges
  float edge = min(min(q.x, 1.0 - q.x), min(q.y, H - q.y));
  float tide = smoothstep(0.0, 17.0, uT) * 0.44 - 0.04;
  depth = max(depth, tide - edge + (b.x - 0.47) * 0.34 + (fine - 0.47) * 0.08);

  // the last pools close every gap
  float closing = smoothstep(13.5, 17.6, uT);
  depth = max(depth, (closing * 1.5 - 0.25 - a.y - fine * 0.3) * 0.35);
  if (uT >= 17.8) depth = 1.0;

  // the middle, where the word sits, opens last; everywhere else is free
  vec2 m = (w - vec2(0.5, H * 0.5)) / vec2(0.5, 0.22);
  float hold = 1.15 * (1.0 - smoothstep(13.0, 16.6, uT));
  float allow = length(m) - hold + (a.x - 0.47) * 1.1 + (fine - 0.47) * 0.35;
  float gate = max(smoothstep(-0.2, 0.25, allow), smoothstep(16.0, 17.0, uT));
  depth = mix(min(depth, -0.012 - (1.0 - gate) * 0.12), depth, gate);

  float body = smoothstep(-0.006, 0.006, depth);
  float wet = smoothstep(-0.075, 0.0, depth);
  float veil = smoothstep(-0.2, -0.02, depth + (b.y - 0.47) * 0.22);

  // inside: slow dark-coffee currents that settle to near black
  float swirl = fbm(w * 3.2 + b * 2.0 + vec2(uT * 0.13, -uT * 0.08));
  float settle = smoothstep(14.0, 18.0, uT);
  vec3 ink = vec3(0.018, 0.012, 0.009) + vec3(0.17, 0.085, 0.04) * pow(smoothstep(0.38, 0.8, swirl), 2.0) * (1.0 - settle);
  // a warm glint riding the advancing front
  float rim = exp(-pow((depth - 0.012) / 0.012, 2.0)) * (1.0 - settle);
  ink += vec3(0.34, 0.17, 0.07) * rim * (0.35 + 0.65 * b.x);

  vec3 sepia = vec3(0.2, 0.095, 0.045);
  float alpha = max(body, max(wet * wet * 0.62, veil * 0.24 * (1.0 - body)));
  vec3 col = mix(sepia, ink, body);
  gl_FragColor = vec4(col * alpha, alpha);
}`;

/** Returns null on a phone without WebGL. */
export function createInkRenderer() {
  const canvas = document.createElement('canvas');
  const gl = canvas.getContext('webgl', { premultipliedAlpha: true, preserveDrawingBuffer: true });
  if (!gl) return null;
  const shader = (type: number, source: string) => {
    const s = gl.createShader(type)!;
    gl.shaderSource(s, source);
    gl.compileShader(s);
    return s;
  };
  const program = gl.createProgram()!;
  gl.attachShader(program, shader(gl.VERTEX_SHADER, VERT));
  gl.attachShader(program, shader(gl.FRAGMENT_SHADER, FRAG));
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
  gl.useProgram(program);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const p = gl.getAttribLocation(program, 'p');
  gl.enableVertexAttribArray(p);
  gl.vertexAttribPointer(p, 2, gl.FLOAT, false, 0, 0);
  const uRes = gl.getUniformLocation(program, 'uRes');
  const uT = gl.getUniformLocation(program, 'uT');
  gl.uniform4fv(gl.getUniformLocation(program, 'uDrops[0]'), new Float32Array(INK_DROPS.flat()));

  return {
    canvas,
    resize(width: number, height: number) {
      canvas.width = width;
      canvas.height = height;
      gl.viewport(0, 0, width, height);
      gl.uniform2f(uRes, width, height);
    },
    draw(seconds: number) {
      gl.uniform1f(uT, seconds);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
  };
}
