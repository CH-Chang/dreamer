export const SPLATS = 16
export const NOISE = `
precision highp float;
varying vec2 v;
uniform float aspect, time, dt;
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + 1.0), f.x), f.y);
}
float fbm(vec2 p) {
  float s = 0.0, a = 0.5;
  for (int i = 0; i < 3; i++) { s += a * noise(p); p = p * 2.03 + 7.1; a *= 0.5; }
  return s;
}
uniform vec4 bowl;
float bowlAt(vec2 p) { return length((p - bowl.xy) / bowl.zw); }
`
const POUR = `uniform vec4 at[${SPLATS}], add[${SPLATS}]; uniform int count;`
export const SCREEN_VERTEX = 'varying vec2 v; void main() { v = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }'
const vec3 = (parts: number[]) => `vec3(${parts.map((part) => part.toFixed(4)).join(', ')})`

// The paper is ground-950 in light, and ink never dims it below the least share behind text.
export const DAY = { paper: [245 / 255, 238 / 255, 224 / 255], least: 0.9, edge: 0.08 }

const LOOK = `
  uniform sampler2D dye, vel, title, sign;
  uniform vec2 res, dyePx;
  uniform vec4 moon, titleBox, circle, flood, ripples[6], candles[2], zones[10];
  uniform float caps[10], bends[2];
  uniform float disc, strength, titleOn, sink, circleOn, inner, familiar, rimOn;
  uniform vec2 gaze;
  float cloudAt(vec2 p) {
    return smoothstep(0.42, 0.80, fbm(vec2(p.x * 1.5 - time * 0.013, p.y * 4.0 + time * 0.007) + 0.8 * noise(p * 3.0 + time * 0.02)));
  }
  float mareAt(vec2 q) {
    return smoothstep(0.38, 0.78, fbm(q * 1.5 + 0.9 * fbm(q * 2.3 + 3.1) + 4.2) * 1.12 + 0.10 * (noise(q * 17.0) - 0.5));
  }
  vec4 flameAt(vec2 q, vec4 c, float bend) {
    float gut = noise(vec2(time * 5.3, c.x * 47.0));
    float y = q.y / (1.05 + 0.4 * gut);
    float x = q.x - bend * y * y - 0.34 * (noise(vec2(q.y * 2.0 - time * 3.1, c.x * 31.0)) - 0.5) * max(y, 0.0);
    float width = 0.42 * pow(clamp(y, 0.001, 1.0), 0.45) * (1.0 - clamp(y, 0.0, 1.0));
    float flame = step(0.0, y) * step(y, 1.0) * smoothstep(width, width * 0.3, abs(x));
    float edge = 0.30 + 0.05 * noise(vec2(q.y * 1.3, c.x * 9.0)) + 0.07 * smoothstep(-1.2, -3.0, q.y);
    float body = smoothstep(edge, edge - 0.05, abs(q.x)) * smoothstep(-0.10, -0.16, q.y + 0.05 * sin(q.x * 9.0));
    return vec4(flame, body, y, gut);
  }
  float glyph(vec2 p) {
    vec2 s = (p - titleBox.xy) / titleBox.zw;
    return s.x < 0.01 || s.x > 0.99 || s.y < 0.01 || s.y > 0.99 ? 0.0 : texture2D(title, s).a * titleOn;
  }
  vec2 sealAt(vec2 p, vec2 slope) {
    vec2 c = p - circle.xy + slope * mix(0.07, 0.4, rimOn);
    c.y /= circle.w;
    float r = length(c) / circle.z;
    float turn = time * 0.021, a = atan(c.y, c.x);
    vec2 s = mat2(cos(turn), sin(turn), -sin(turn), cos(turn)) * c / circle.z * 0.5 + 0.5;
    vec4 t = texture2D(sign, s);
    if (r > 1.02 || circleOn < 0.01) return vec2(0.0);
    float age = fract(a / 6.28318 - time * 0.031);
    float line = (t.r + t.g * inner) * smoothstep(0.0, 0.10, age) * (0.75 + 0.75 * age);
    float nib = smoothstep(0.965, 1.0, age);
    return vec2(line * (0.55 + 1.9 * nib) * circleOn, 0.25 + 0.4 * noise(c * 5.0 / circle.z + time * 0.2));
  }
  float ball(vec2 p, vec2 at) {
    vec2 q = (p - at) / (moon.z * 0.115);
    float lid = familiar * (1.0 - smoothstep(0.93, 1.0, sin(time * 0.83)) * step(0.0, sin(time * 0.29)));
    float cut = 0.72 * lid * (1.0 - q.x * q.x);
    if (abs(q.x) > 1.0) return 0.0;
    float slit = smoothstep(0.10, 0.20, abs(q.x - gaze.x * 0.35) + 0.12 * abs(q.y));
    return smoothstep(cut, cut - 0.18, abs(q.y - gaze.y * 0.1)) * slit;
  }
  vec2 dyeAt() {
    vec2 D = texture2D(dye, v).xy;
    vec2 a = 0.25 * (texture2D(dye, v + dyePx).xy + texture2D(dye, v - dyePx).xy + texture2D(dye, v + vec2(dyePx.x, -dyePx.y)).xy + texture2D(dye, v + vec2(-dyePx.x, dyePx.y)).xy);
    return max(D + (D - a) * 1.6, 0.0) * strength;
  }
  float quiet(vec2 q, inout vec2 D) {
    float hush = 1.0, wander = 50.0 * noise(q * 0.012 + time * 0.09);
    for (int i = 0; i < 10; i++) {
      if (caps[i] <= 0.0) continue;
      vec2 e = abs(q - zones[i].xy) - zones[i].zw;
      float near = 1.0 - smoothstep(0.0, 110.0, length(max(e, 0.0)) - wander);
      D *= mix(1.0, caps[i] / (caps[i] + D.x + D.y), near);
      hush = min(hush, 1.0 - 0.7 * near);
    }
    return hush;
  }
  float swell(vec2 p, float shore, vec2 V, out vec2 slope) {
    vec2 s = vec2(p.x, (p.y - shore) * 2.6) * 5.0;
    float h = noise(s + time * vec2(0.13, 0.21)) + 0.5 * noise(s * 2.3 - time * vec2(0.17, 0.11));
    float h2 = noise(s + vec2(0.35, 0.0) + time * vec2(0.13, 0.21)) + 0.5 * noise(s * 2.3 + vec2(0.8, 0.0) - time * vec2(0.17, 0.11));
    slope = V * 0.085 + vec2(h - h2, h - 0.75) * vec2(0.018, 0.012);
    return h;
  }
  float rings(vec2 p, inout vec2 slope) {
    float ring = 0.0, squash = mix(1.0, 0.42, rimOn);
    for (int i = 0; i < 6; i++) {
      vec4 k = ripples[i];
      if (k.w <= 0.0) continue;
      vec2 w = (p - k.xy) / vec2(1.0, squash);
      float d = length(w), band = exp(-pow((d - k.z * 0.30) * 13.0, 2.0)) * k.w * exp(-k.z * 1.1);
      float crest = sin((d - k.z * 0.30) * 70.0);
      slope += w / max(d, 0.02) * crest * band * 0.05;
      ring += band * (0.3 + 0.7 * crest);
    }
    return ring;
  }
  vec2 mirrored(vec2 p, vec2 slope, float shore) {
    return vec2(p.x + slope.x * 1.4 + 0.012 * (noise(vec2(p.x * 3.0, p.y * 70.0 + time * 1.1)) - 0.5) * rimOn, 2.0 * shore - p.y + slope.y * 2.2);
  }
  float brimAt(vec2 p) {
    return sink + 0.0035 * sin(p.x * 31.0 + time * 1.3) + 0.004 * (noise(vec2(p.x * 17.0, time * 0.7)) - 0.5);
  }
  float stainAt(vec2 p, float brim) {
    return smoothstep(0.0, 0.34, (p.y - brim) / titleBox.w + 0.24 * (noise(vec2(p.x * 42.0, p.y * 5.0)) - 0.42));
  }
  vec2 floodAt(vec2 q) {
    float d = distance(q, flood.xy) / length(res), n = 0.16 * (fbm(q * 0.0055 + time * 0.2) + 0.35 * noise(q * 0.03) - 0.6);
    return vec2(smoothstep(0.0, 0.035, flood.z * 1.35 - 0.08 - d - n), smoothstep(0.0, 0.05, flood.w * 1.35 - 0.08 - d - n));
  }
`

export const SCREENS = {
  curl: `uniform sampler2D vel; uniform vec2 px;
  void main() {
    float l = texture2D(vel, v - vec2(px.x, 0.0)).y, r = texture2D(vel, v + vec2(px.x, 0.0)).y;
    float b = texture2D(vel, v - vec2(0.0, px.y)).x, t = texture2D(vel, v + vec2(0.0, px.y)).x;
    gl_FragColor = vec4(0.5 * (r - l - t + b), 0.0, 0.0, 1.0);
  }`,
  move: `${POUR} uniform sampler2D vel, curl, dye; uniform vec2 px; uniform float flow;
  void main() {
    vec2 o = vec2(aspect, 1.0), V = texture2D(vel, v - dt * texture2D(vel, v).xy / o).xy;
    vec2 g = vec2(
      abs(texture2D(curl, v + vec2(px.x, 0.0)).x) - abs(texture2D(curl, v - vec2(px.x, 0.0)).x),
      abs(texture2D(curl, v + vec2(0.0, px.y)).x) - abs(texture2D(curl, v - vec2(0.0, px.y)).x));
    g /= length(g) + 1e-4;
    V += dt * 6.0 * texture2D(curl, v).x * vec2(g.y, -g.x);
    vec2 q = v * o, d = texture2D(dye, v).xy;
    float ink = smoothstep(1.04, 0.92, bowlAt(vec2(q.x - 0.5 * aspect, q.y)));
    V.y += dt * mix(0.30, 0.02, ink) * min(d.x + d.y, 1.5);
    V += dt * 0.24 * (vec2(noise(q * 2.3 + time * 0.11), noise(q * 2.1 - time * 0.13 + 9.0)) - 0.5);
    vec2 c = q - vec2(bowl.x + 0.5 * aspect, 0.42);
    V += dt * 0.05 * ink * vec2(-c.y, c.x * 0.4) / (0.3 + length(c));
    V.y += dt * flow * (0.35 + 1.3 * noise(vec2(v.x * 7.0, time * 0.6)));
    V *= exp(-dt * vec2(0.42, mix(0.42, 1.1, ink)));
    for (int i = 0; i < ${SPLATS}; i++) {
      if (i >= count) break;
      vec2 e = q - at[i].xy;
      V += add[i].xy * exp(-dot(e, e) / (at[i].z * at[i].z * 2.2));
    }
    gl_FragColor = vec4(clamp(V, -3.0, 3.0), 0.0, 1.0);
  }`,
  div: `uniform sampler2D vel; uniform vec2 px;
  void main() {
    gl_FragColor = vec4(0.5 * (texture2D(vel, v + vec2(px.x, 0.0)).x - texture2D(vel, v - vec2(px.x, 0.0)).x + texture2D(vel, v + vec2(0.0, px.y)).y - texture2D(vel, v - vec2(0.0, px.y)).y), 0.0, 0.0, 1.0);
  }`,
  press: `uniform sampler2D p, div; uniform vec2 px; uniform float keep;
  void main() {
    float s = texture2D(p, v + vec2(px.x, 0.0)).x + texture2D(p, v - vec2(px.x, 0.0)).x + texture2D(p, v + vec2(0.0, px.y)).x + texture2D(p, v - vec2(0.0, px.y)).x;
    gl_FragColor = vec4((keep * s - texture2D(div, v).x) * 0.25, 0.0, 0.0, 1.0);
  }`,
  free: `uniform sampler2D vel, p; uniform vec2 px;
  void main() {
    vec2 g = 0.5 * vec2(texture2D(p, v + vec2(px.x, 0.0)).x - texture2D(p, v - vec2(px.x, 0.0)).x, texture2D(p, v + vec2(0.0, px.y)).x - texture2D(p, v - vec2(0.0, px.y)).x);
    gl_FragColor = vec4(texture2D(vel, v).xy - g, 0.0, 1.0);
  }`,
  ink: `${POUR} uniform sampler2D vel, dye;
  void main() {
    vec2 o = vec2(aspect, 1.0), from = v - dt * texture2D(vel, v).xy / o, q = v * o;
    vec2 open = step(vec2(0.0), from) * step(from, vec2(1.0));
    float ink = smoothstep(1.04, 0.92, bowlAt(vec2(q.x - 0.5 * aspect, q.y)));
    vec2 D = texture2D(dye, from).xy * open.x * open.y * exp(-dt * mix(vec2(0.55, 0.42), vec2(0.17, 0.19), ink));
    for (int i = 0; i < ${SPLATS}; i++) {
      if (i >= count) break;
      vec2 e = q - at[i].xy;
      D += add[i].zw * exp(-dot(e, e) / (at[i].z * at[i].z));
    }
    gl_FragColor = vec4(min(D, 2.4), 0.0, 1.0);
  }`,
  seed: `void main() {
    vec2 q = v * vec2(aspect, 1.0) * 1.7, w = vec2(fbm(q + time * 0.05), fbm(q + 5.2 - time * 0.04));
    float f = fbm(q + 2.6 * w), g = fbm(q * 1.3 + 2.2 * w.yx + 11.0);
    gl_FragColor = vec4(0.55 * smoothstep(0.46, 0.74, f), 0.45 * smoothstep(0.5, 0.75, g), 0.0, 1.0);
  }`,
  night: `${LOOK}  const vec3 GOLD = vec3(1.0, 0.80, 0.46), HOT = vec3(1.0, 0.93, 0.74), WORT = vec3(0.66, 0.86, 0.22), BONE = vec3(0.945, 0.92, 0.86);

  vec3 glow(vec2 p) {
    float d = length(p - moon.xy);
    return GOLD * moon.w * (0.20 * exp(-d * 4.6) + 0.032 * exp(-d * 1.7));
  }
  vec3 sky(vec2 p) {
    vec3 col = mix(vec3(0.026, 0.044, 0.078), vec3(0.008, 0.014, 0.032), clamp(p.y, 0.0, 1.0)) + glow(p);
    float d = length(p - moon.xy);
    float cloud = cloudAt(p);
    col += cloud * (vec3(0.022, 0.028, 0.040) + GOLD * 0.17 * moon.w * exp(-d * 3.2));
    vec2 cell = p * 30.0, id = floor(cell);
    float seed = hash(id);
    vec2 star = fract(cell) - 0.2 - 0.6 * vec2(hash(id + 3.7), hash(id + 9.1));
    return col + step(0.87, seed) * smoothstep(0.08, 0.0, length(star)) * (0.5 + 0.5 * sin(time * (0.4 + seed * 1.9) + seed * 90.0)) * (1.0 - cloud) * 0.5;
  }
  vec4 luna(vec2 p) {
    vec2 q = (p - moon.xy) / moon.z;
    float r = length(q);
    if (r > 1.02) return vec4(0.0);
    vec3 face = mix(vec3(1.0, 0.93, 0.74), vec3(0.88, 0.68, 0.40), mareAt(q));
    return vec4(face * (0.66 + 0.42 * sqrt(max(1.0 - r * r, 0.0))), smoothstep(1.0, 0.975, r) * disc);
  }
  vec4 candle(vec2 p, vec4 c, float bend) {
    vec2 q = (p - c.xy) / c.z;
    if (c.w < 0.01 || length(q * vec2(1.0, 0.6)) > 6.0) return vec4(0.0);
    vec4 k = flameAt(q, c, bend);
    float flame = k.x, body = k.y, y = k.z, gut = k.w;
    float d = length((q - vec2(bend * 0.3, 0.45)) * vec2(1.0, 0.8));
    vec3 col = mix(WORT * 0.8, HOT * 1.2, smoothstep(0.02, 0.4, y)) * flame;
    col += GOLD * (0.20 * exp(-d * 0.95) + 0.45 * exp(-d * 3.2)) * (0.7 + 0.45 * gut);
    col += body * (vec3(0.62, 0.50, 0.32) * exp(q.y * 0.75) + vec3(0.035, 0.032, 0.03)) * (0.75 + q.x);
    col += smoothstep(0.03, 0.01, abs(q.x - 0.02)) * step(-0.14, q.y) * step(q.y, 0.16) * -0.6;
    return vec4(max(col, 0.0), body) * c.w;
  }
  vec3 seal(vec2 p, vec2 slope) {
    vec2 line = sealAt(p, slope);
    return mix(GOLD, WORT, line.y) * line.x;
  }

  void main() {
    vec2 p = vec2((v.x - 0.5) * aspect, v.y), q = v * res;
    vec2 D = dyeAt(), V = texture2D(vel, v).xy;
    float hush = quiet(q, D);

    float r = bowlAt(p), px = 1.6 / (res.y * bowl.w);
    float inside = smoothstep(1.0 + px, 1.0 - px, r);
    float shore = bowl.y + bowl.w;
    vec3 col = vec3(0.0);
    vec2 slope = vec2(0.0);

    if (r < 1.0 + px) {
      float far = smoothstep(0.35, 0.0, shore - p.y);
      float h = swell(p, shore, V, slope), ring = rings(p, slope);
      vec2 m = mirrored(p, slope, shore);
      col = vec3(0.009, 0.013, 0.024) + vec3(0.018, 0.028, 0.050) * mix(0.5, 1.6, far) * (0.6 + 0.5 * h);
      col += glow(m) * 0.75;
      vec4 l = luna(m);
      col += l.rgb * l.a * 0.46;
      float across = (p.x - moon.x + slope.x * 2.0) / (moon.z * 0.55 + (shore - p.y) * 0.30);
      col += GOLD * moon.w * exp(-across * across * 1.8) * smoothstep(0.86, 1.18, h + 6.0 * abs(slope.y)) * 0.30 * rimOn * exp(-max(shore - p.y - 0.42, 0.0) * 7.0);
      for (int i = 0; i < 2; i++) col += candle(vec2(p.x + slope.x * 1.2, 2.0 * (candles[i].y - candles[i].z * 2.4) - p.y + slope.y * 1.6), candles[i], bends[i]).rgb * 0.35 * rimOn;
      col += seal(p, slope) * mix(1.0, hush, 0.35) * mix(0.8, 0.40, rimOn);
      float echo = glyph(vec2(p.x + slope.x * 0.9, 2.0 * sink - p.y + slope.y * 1.3));
      col = mix(col, BONE * vec3(0.52, 0.49, 0.43), echo * step(p.y, sink) * exp(-(sink - p.y) * 5.0) * 0.72);
      col += mix(GOLD, WORT, 0.45) * max(ring, 0.0) * 0.30;
      col *= mix(1.0, 0.72, smoothstep(0.93, 1.0, r) * rimOn);
    }
    if (inside < 1.0) {
      vec3 air = sky(p);
      vec4 l = luna(p);
      air = mix(air, l.rgb, l.a);
      air *= mix(1.0, smoothstep(-0.30, 0.10, p.y - shore + 0.42 * pow(abs(p.x - bowl.x) / bowl.z, 2.0)), rimOn);
      for (int i = 0; i < 2; i++) { vec4 c = candle(p, candles[i], bends[i]); air = air * (1.0 - c.a) + c.rgb; }
      float lip = (r - 1.0) * bowl.w / 0.020;
      if (lip < 1.0 && lip > -1.0) {
        float lit = 0.10 + 0.9 * exp(-pow((p.x - moon.x) * 2.1, 2.0));
        for (int i = 0; i < 2; i++) lit += candles[i].w * exp(-pow((p.x - candles[i].x) * 9.0, 2.0));
        vec3 metal = vec3(0.020, 0.020, 0.024) + GOLD * lit * (0.10 + 0.75 * smoothstep(0.55, 0.95, lip) + 0.5 * smoothstep(0.35, 0.0, lip)) * (0.7 + 0.5 * noise(vec2(p.x * 60.0, lip * 3.0)));
        air = mix(air, metal, smoothstep(1.0, 0.92, lip) * rimOn);
      }
      col = mix(air, col, inside);
    }
    if (rimOn < 1.0) for (int i = 0; i < 2; i++) { vec4 c = candle(p, candles[i], bends[i]) * (1.0 - rimOn); col = col * (1.0 - c.a) + c.rgb; }

    float brim = brimAt(p);
    float letter = glyph(p + V * 0.004) * smoothstep(brim - 0.001, brim + 0.0015, p.y);
    if (letter > 0.0) {
      float stain = stainAt(p, brim);
      float lit = exp(-pow((p.x - moon.x) * 1.3, 2.0));
      vec3 bone = mix(BONE, HOT, lit * 0.8) * (0.90 + 0.12 * noise(p * vec2(60.0, 9.0)));
      bone = mix(vec3(0.33, 0.29, 0.23), bone, stain) + GOLD * 0.12 * smoothstep(0.55, 0.8, noise(vec2(p.x * 1.6 - time * 0.11, p.y * 0.7)));
      bone += WORT * 0.55 * exp(-(p.y - brim) * 130.0);
      col = mix(col, bone, letter);
    }

    float g = 1.0 - exp(-D.x * 1.25), w = 1.0 - exp(-D.y * 1.35);
    float veil = 1.0 - 0.8 * letter;
    col += (mix(GOLD, HOT, g * g) * g * 0.62 + mix(WORT * 0.8, vec3(0.80, 0.95, 0.42), w * w) * w * 0.74) * veil;

    if (familiar > 0.01) {
      float look = ball(p, moon.xy + vec2(-0.90, 0.20) * moon.z) + ball(p, moon.xy + vec2(-0.62, 0.21) * moon.z);
      col = mix(col, HOT * 1.15, clamp(look, 0.0, 1.0));
      col += WORT * 0.25 * familiar * exp(-length(p - moon.xy - vec2(-0.76, 0.2) * moon.z) / moon.z * 4.0);
    }
    if (flood.z > 0.0) {
      vec2 tide = floodAt(q);
      float on = tide.x, off = tide.y;
      float cover = on * (1.0 - off);
      col = mix(col, vec3(0.006, 0.008, 0.013) + col * 0.12, cover);
      col += (on * (1.0 - on) * 3.4 * step(flood.w, 0.001) + off * (1.0 - off) * 3.0) * mix(WORT, GOLD, noise(q * 0.02));
    }
    col *= 1.0 - 0.7 * dot(v - 0.5, v - 0.5);
    gl_FragColor = vec4(col + (hash(q + fract(time)) - 0.5) * 0.012, 1.0);
  }`,
  day: `${LOOK}
  const vec3 PAPER = ${vec3(DAY.paper)}, INK = vec3(0.16, 0.145, 0.125), GOLD = vec3(0.66, 0.46, 0.15), MOSS = vec3(0.40, 0.49, 0.20), AMBER = vec3(0.88, 0.55, 0.16);

  vec3 sheet(vec2 p) {
    return PAPER * (0.985 + 0.03 * noise(p * vec2(260.0, 34.0)) * noise(p * vec2(38.0, 240.0) + 7.0));
  }
  vec3 sky(vec2 p) {
    float d = length(p - moon.xy);
    vec3 col = mix(vec3(0.965, 0.895, 0.815), vec3(0.900, 0.915, 0.900), smoothstep(0.30, 1.0, p.y));
    col = mix(col, vec3(0.985, 0.965, 0.915), moon.w * 0.7 * exp(-d * 3.4));
    return mix(col, vec3(0.775, 0.795, 0.795), cloudAt(p) * 0.45);
  }
  vec4 luna(vec2 p) {
    vec2 q = (p - moon.xy) / moon.z;
    float r = length(q);
    if (r > 1.02) return vec4(0.0);
    vec3 face = mix(vec3(0.995, 0.985, 0.955), vec3(0.785, 0.805, 0.810), mareAt(q) * 0.75);
    return vec4(face * (1.0 - 0.24 * smoothstep(0.88, 1.0, r)), smoothstep(1.0, 0.975, r) * disc);
  }
  vec3 candle(vec3 col, vec2 p, vec4 c, float bend) {
    vec2 q = (p - c.xy) / c.z;
    if (c.w < 0.01 || length(q * vec2(1.0, 0.6)) > 6.0) return col;
    vec4 k = flameAt(q, c, bend);
    float d = length((q - vec2(bend * 0.3, 0.45)) * vec2(1.0, 0.8));
    col = mix(col, vec3(0.985, 0.835, 0.560), 0.55 * exp(-d * 1.1) * (0.7 + 0.45 * k.w) * c.w);
    col = mix(col, vec3(0.90, 0.80, 0.61) * (0.88 + 0.35 * q.x), k.y * c.w);
    col = mix(col, INK, smoothstep(0.03, 0.01, abs(q.x - 0.02)) * step(-0.14, q.y) * step(q.y, 0.16) * 0.8 * c.w);
    return mix(col, mix(vec3(0.80, 0.36, 0.10), vec3(0.98, 0.74, 0.28), smoothstep(0.05, 0.6, k.z)), k.x * 0.92 * c.w);
  }

  void main() {
    vec2 p = vec2((v.x - 0.5) * aspect, v.y), q = v * res;
    vec2 D = dyeAt(), V = texture2D(vel, v).xy;
    float hush = quiet(q, D);

    float r = bowlAt(p), px = 1.6 / (res.y * bowl.w);
    float inside = smoothstep(1.0 + px, 1.0 - px, r);
    float shore = bowl.y + bowl.w;
    vec3 col = vec3(0.0);
    vec2 slope = vec2(0.0);

    if (r < 1.0 + px) {
      float h = swell(p, shore, V, slope), ring = rings(p, slope);
      col = sheet(p);
      if (rimOn > 0.0) {
        vec2 m = mirrored(p, slope, shore);
        vec3 water = mix(vec3(0.800, 0.835, 0.820), vec3(0.930, 0.905, 0.850), smoothstep(0.35, 0.0, shore - p.y));
        vec4 l = luna(m);
        water = mix(water, l.rgb, l.a * 0.6);
        float across = (p.x - moon.x + slope.x * 2.0) / (moon.z * 0.55 + (shore - p.y) * 0.30);
        water += moon.w * 0.10 * exp(-across * across * 1.8) * smoothstep(0.86, 1.18, h + 6.0 * abs(slope.y));
        for (int i = 0; i < 2; i++) water = mix(water, candle(water, vec2(p.x + slope.x * 1.2, 2.0 * (candles[i].y - candles[i].z * 2.4) - p.y + slope.y * 1.6), candles[i], bends[i]), 0.35);
        col = mix(col, water, rimOn);
      }
      col += (h - 0.75) * 0.016;
      vec2 line = sealAt(p, slope);
      col = mix(col, mix(GOLD, MOSS, line.y), min(line.x * mix(1.0, hush, 0.35) * mix(0.62, 0.42, rimOn), 0.85));
      float echo = glyph(vec2(p.x + slope.x * 0.9, 2.0 * sink - p.y + slope.y * 1.3));
      col = mix(col, vec3(0.42, 0.42, 0.40), echo * step(p.y, sink) * exp(-(sink - p.y) * 5.0) * 0.6);
      col = mix(col, INK * 2.4, clamp(ring * 0.32, 0.0, 0.4)) + max(-ring, 0.0) * 0.10;
      col *= mix(1.0, 0.82, smoothstep(0.90, 1.0, r) * rimOn);
    }
    if (inside < 1.0) {
      vec3 air = sky(p);
      vec4 l = luna(p);
      air = mix(air, l.rgb, l.a);
      air = mix(air, mix(vec3(0.74, 0.70, 0.62), air, smoothstep(-0.30, 0.10, p.y - shore + 0.42 * pow(abs(p.x - bowl.x) / bowl.z, 2.0))), rimOn);
      for (int i = 0; i < 2; i++) air = candle(air, p, candles[i], bends[i]);
      float lip = (r - 1.0) * bowl.w / 0.020;
      if (lip < 1.0 && lip > -1.0) {
        float lit = exp(-pow((p.x - moon.x) * 2.1, 2.0));
        float brush = smoothstep(1.0, 0.55, abs(lip)) * (0.5 + 0.5 * noise(vec2(p.x * 60.0, lip * 3.0)));
        air = mix(air, mix(INK, GOLD, 0.25 + 0.6 * lit), brush * 0.9 * rimOn);
      }
      col = mix(air, col, inside);
    }
    if (rimOn < 1.0) for (int i = 0; i < 2; i++) col = mix(candle(col, p, candles[i], bends[i]), col, rimOn);

    float brim = brimAt(p);
    float letter = glyph(p + V * 0.004) * smoothstep(brim - 0.001, brim + 0.0015, p.y);
    if (letter > 0.0) {
      vec3 brush = mix(vec3(0.40, 0.39, 0.36), INK, stainAt(p, brim)) * (0.85 + 0.35 * noise(p * vec2(60.0, 9.0)));
      col = mix(col, mix(brush, MOSS, 0.6 * exp(-(p.y - brim) * 130.0)), letter);
    }

    vec2 soak = (1.0 - exp(-D * vec2(1.25, 1.35))) * mix(0.42, 0.75, rimOn);
    vec3 wash = mix(vec3(1.0), vec3(0.47, 0.50, 0.55), soak.x) * mix(vec3(1.0), vec3(0.72, 0.76, 0.46), soak.y);
    float least = mix(${DAY.least.toFixed(2)}, 0.74, rimOn);
    col *= mix(max(wash, vec3(least, least, least - 0.08)), vec3(1.0), 0.8 * letter);

    if (familiar > 0.01) {
      float look = ball(p, moon.xy + vec2(-0.90, 0.20) * moon.z) + ball(p, moon.xy + vec2(-0.62, 0.21) * moon.z);
      col = mix(col, AMBER * 0.85, clamp(look, 0.0, 1.0));
    }
    if (flood.z > 0.0) {
      vec2 tide = floodAt(q);
      float on = tide.x, off = tide.y;
      col = mix(col, vec3(0.80, 0.79, 0.74), on * (1.0 - off) * 0.94);
      float shoreline = on * (1.0 - on) * 3.4 * step(flood.w, 0.001) + off * (1.0 - off) * 3.0;
      col = mix(col, mix(INK * 1.8, MOSS, noise(q * 0.02)), min(shoreline, 1.0) * 0.7);
    }
    col *= 1.0 - ${DAY.edge.toFixed(2)} * dot(v - 0.5, v - 0.5);
    gl_FragColor = vec4(col + (hash(q + fract(time)) - 0.5) * 0.010, 1.0);
  }`,
}

const DRAG = `
uniform sampler2D vel;
uniform float time, aspect, pixel;
uniform vec3 hand;
varying vec4 tint;
vec2 drag(vec2 p, float k) {
  vec2 away = p - hand.xy;
  p += away * exp(-dot(away, away) * 85.0) * hand.z;
  return p + texture2D(vel, clamp(vec2(p.x / aspect + 0.5, p.y), 0.0, 1.0)).xy * k;
}
vec4 put(vec2 p) { return vec4(p.x / aspect * 2.0, p.y * 2.0 - 1.0, 0.0, 1.0); }
`
export const GATHER_VERTEX = `
attribute vec3 baku, cloud;
attribute vec4 seed;
uniform vec4 moon, before, after;
uniform float progress, gather, shore, mirror;
uniform vec3 tints[4];
${DRAG}
vec3 loose() {
  float a = seed.x * 6.2832 + time * (0.02 + 0.03 * seed.y);
  float r = 1.3 + 2.6 * seed.z;
  return vec3(cos(a) * r, sin(a * 1.3 + seed.w * 6.0) * r * 0.55, seed.y - 0.5);
}
vec3 moonShape() {
  float a = time * 0.075;
  vec3 q = position;
  q.xz = mat2(cos(a), sin(a), -sin(a), cos(a)) * q.xz;
  float halo = step(0.72, seed.w);
  q *= 1.03 + halo * (0.12 + seed.y * seed.y * 0.65) + 0.015 * sin(time * 0.9 + seed.x * 40.0);
  return q;
}
vec3 bakuShape() {
  vec3 q = baku;
  float trunk = smoothstep(-0.55, -1.25, q.x);
  float tail = smoothstep(0.95, 1.3, q.x);
  q.y += trunk * 0.07 * sin(time * 0.83 + q.x * 2.0) + tail * 0.05 * sin(time * 1.31);
  q.x += trunk * 0.05 * sin(time * 0.57) + tail * 0.06 * sin(time * 1.07);
  q.y += smoothstep(-0.55, 0.0, q.y) * 0.022 * sin(time * 1.13);
  return q;
}
vec3 cloudShape() {
  vec3 q = cloud;
  q.x += 0.10 * sin(time * 0.17 + q.y * 3.0);
  q.y += 0.035 * sin(time * 0.43 + q.x * 2.0);
  return q;
}
void main() {
  float turn = smoothstep(0.0, 1.0, clamp(progress * 1.7 - seed.x * 0.7, 0.0, 1.0));
  vec4 w = mix(before, after, turn);
  vec3 q = loose() * w.x + moonShape() * w.y + bakuShape() * w.z + cloudShape() * w.w;
  q += sin(turn * 3.14159) * 0.55 * vec3(sin(q.y * 2.1 + time * 0.7 + seed.y * 5.0), cos(q.x * 1.7 - time * 0.6 + seed.z * 5.0) + 0.3, 0.0);
  vec2 p = moon.xy + q.xy * (1.0 + q.z * 0.12) * moon.z;
  float alpha = gather * (0.6 + 0.4 * sin(time * (0.5 + seed.y * 2.1) + seed.z * 70.0)) * mix(0.30, 0.85, 1.0 - w.x) * mix(1.0, 0.45, w.w);
  if (mirror > 0.5) {
    p.y = 2.0 * shore - p.y;
    p = drag(p, 0.16);
    p.x += sin(p.y * 95.0 + time * 1.7) * 0.006;
    alpha *= 0.30 * step(p.y, shore);
  } else p = drag(p, 0.11);
  vec3 col = mix(tints[0], tints[1], step(mix(0.84, 0.55, w.w), seed.y));
  tint = vec4(col, alpha);
  gl_PointSize = pixel * (1.5 + 2.1 * seed.z * seed.z + 5.0 * step(0.985, seed.y));
  gl_Position = put(p);
}
`
export const MOTE_VERTEX = `
attribute vec4 seed;
uniform float drift, day;
uniform vec2 wind;
uniform vec3 tints[4];
varying float plume;
${DRAG}
void main() {
  float near = position.z;
  vec2 p = position.xy;
  p.x += time * wind.x * (0.4 + near) + 0.035 * sin(time * (0.09 + seed.x * 0.13) + seed.y * 40.0) + 0.012 * sin(time * 0.61 + seed.z * 60.0);
  p.y += time * wind.y * (0.004 + 0.014 * seed.z) * (0.4 + near) + drift * (0.25 + near * 0.8) + 0.018 * sin(time * (0.21 + seed.w * 0.2) + seed.x * 30.0);
  p = fract(p) * 1.16 - 0.08;
  p = drag(vec2((p.x - 0.5) * aspect, p.y), 0.09 + near * 0.12);
  float ember = 0.5 + 0.5 * sin(time * (0.3 + seed.y * 1.3) + seed.x * 80.0);
  plume = day * step(0.6, near);
  tint = vec4(mix(tints[2], tints[3], step(0.72, seed.w)), ember * mix(0.62, 0.15, near));
  gl_PointSize = pixel * (1.8 + near * near * 18.0 * (0.35 + seed.y));
  gl_Position = put(p);
}
`
export const POINT_FRAGMENT = 'varying vec4 tint; void main() { gl_FragColor = vec4(tint.rgb, tint.a * smoothstep(1.0, 0.15, length(gl_PointCoord - 0.5) * 2.0)); }'
export const MOTE_FRAGMENT = `
varying vec4 tint;
varying float plume;
void main() {
  vec2 q = (gl_PointCoord - 0.5) * 2.0;
  float r = length(q), dust = smoothstep(1.0, 0.15, r);
  float hairs = smoothstep(0.35, 0.05, abs(sin(atan(q.y, q.x + 1e-4) * 4.0))) * smoothstep(1.0, 0.7, r) + smoothstep(0.25, 0.1, r);
  gl_FragColor = vec4(tint.rgb, tint.a * mix(dust, min(hairs, 1.0) * 3.0, plume));
}
`
