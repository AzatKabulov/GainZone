// The GLSL of the 3D mannequin (see components/MuscleBody3D.tsx).

/**
 * Each vertex carries its coverage by up to two muscles (0.5 = on the muscle's outline, see
 * scripts/anatomy/muscle_regions.py). The vertex shader looks up their state (with an unrolled
 * helper, as uniform arrays cannot be indexed freely everywhere) and hands the fragment shader
 * the coverage of the selected muscle and of the others apart, so each keeps a sharp edge.
 */
export const MANNEQUIN_VERT = /* glsl */ `
precision highp float;

attribute float aAo;
attribute vec2 aMuscleIdx;
attribute vec2 aMuscleWeight;

// Per-muscle state (index 0..12 corresponds to muscleIdx 1..13):
//   x = blend alpha (0..1)
//   y = emissive glow strength (0..1)
//   z = selected factor (0..1)
//   w = isGlute flag (1.0 for glutes, 0.0 otherwise)
uniform vec4 uMuscleState[13];
uniform vec3 uMuscleColor[13];
uniform float uAbsIdx;

varying vec3 vWorldNormal;
varying vec3 vWorldPos;
varying vec3 vObjPos;
varying float vAo;
// Sums weighted by coverage. vSel: coverage, alpha, glow, selectedness. vRest: coverage, alpha, glow.
varying vec4 vSel;
varying vec3 vSelColor;
varying vec3 vRest;
varying vec3 vRestColor;
// The abs keep their own sums (coverage, alpha, glow, selectedness): they are drawn as separate cubes.
varying vec4 vAbs;
varying vec3 vAbsColor;
varying float vGluteCover;

void sampleMuscle(float idx, out vec3 col, out vec4 st) {
  col = vec3(0.0);
  st = vec4(0.0);
  if (idx < 0.5) return;
  if (idx < 1.5) { col = uMuscleColor[0]; st = uMuscleState[0]; return; }
  if (idx < 2.5) { col = uMuscleColor[1]; st = uMuscleState[1]; return; }
  if (idx < 3.5) { col = uMuscleColor[2]; st = uMuscleState[2]; return; }
  if (idx < 4.5) { col = uMuscleColor[3]; st = uMuscleState[3]; return; }
  if (idx < 5.5) { col = uMuscleColor[4]; st = uMuscleState[4]; return; }
  if (idx < 6.5) { col = uMuscleColor[5]; st = uMuscleState[5]; return; }
  if (idx < 7.5) { col = uMuscleColor[6]; st = uMuscleState[6]; return; }
  if (idx < 8.5) { col = uMuscleColor[7]; st = uMuscleState[7]; return; }
  if (idx < 9.5) { col = uMuscleColor[8]; st = uMuscleState[8]; return; }
  if (idx < 10.5) { col = uMuscleColor[9]; st = uMuscleState[9]; return; }
  if (idx < 11.5) { col = uMuscleColor[10]; st = uMuscleState[10]; return; }
  if (idx < 12.5) { col = uMuscleColor[11]; st = uMuscleState[11]; return; }
  col = uMuscleColor[12];
  st = uMuscleState[12];
}

void addMuscle(float idx, vec3 col, vec4 st, float weight) {
  // A muscle with nothing to show takes no part, so it cannot blur a neighbour's edge.
  float cover = weight * smoothstep(0.0, 0.05, st.x);
  float alpha = cover * st.x;
  if (abs(idx - uAbsIdx) < 0.5) {
    vAbs += vec4(cover, alpha, cover * st.y, cover * st.z);
    vAbsColor += col * alpha;
  } else if (st.z > 0.004) {
    vSel += vec4(cover, alpha, cover * st.y, cover * st.z);
    vSelColor += col * alpha;
  } else {
    vRest += vec3(cover, alpha, cover * st.y);
    vRestColor += col * alpha;
  }
}

void main() {
  vObjPos = position;
  vAo = aAo;

  vec3 c0; vec4 s0;
  vec3 c1; vec4 s1;
  sampleMuscle(aMuscleIdx.x, c0, s0);
  sampleMuscle(aMuscleIdx.y, c1, s1);

  vSel = vec4(0.0);
  vSelColor = vec3(0.0);
  vRest = vec3(0.0);
  vRestColor = vec3(0.0);
  vAbs = vec4(0.0);
  vAbsColor = vec3(0.0);
  addMuscle(aMuscleIdx.x, c0, s0, aMuscleWeight.x);
  addMuscle(aMuscleIdx.y, c1, s1, aMuscleWeight.y);
  // Only glutes that are showing may shine through the shorts.
  vGluteCover =
    aMuscleWeight.x * s0.w * smoothstep(0.0, 0.05, s0.x) +
    aMuscleWeight.y * s1.w * smoothstep(0.0, 0.05, s1.x);

  vec4 worldPos = modelMatrix * vec4(position, 1.0);
  vWorldPos = worldPos.xyz;
  vWorldNormal = normalize(mat3(modelMatrix) * normal);

  gl_Position = projectionMatrix * viewMatrix * worldPos;
}
`;

/**
 * Fragment shader renders:
 * - Luminous pearl-alabaster sculptural ceramic physique with baked 64-ray studio AO
 * - Soft wrap studio 4-light shading + satin Blinn-GGX specular + cool studio Fresnel rim halo
 * - Per-fragment analytical compression boxer-brief shorts (vector-sharp waistband & leg hems!)
 * - Muscle highlights cut sharply along their anatomical outlines, with a thin selection rim
 * - Smooth ACES Filmic tone mapping + sRGB gamma output
 */
export const MANNEQUIN_FRAG = /* glsl */ `
precision highp float;

uniform vec3 uSkinLight;
uniform vec3 uSkinShadow;
uniform vec3 uShortsColor;
uniform vec3 uWaistbandColor;
uniform vec3 uRimColor;
uniform vec3 uAccentLinear;
uniform float uRimStrength;
uniform float uIsDark;
uniform float uHasSelection;
uniform float uPulse;

varying vec3 vWorldNormal;
varying vec3 vWorldPos;
varying vec3 vObjPos;
varying float vAo;
varying vec4 vSel;
varying vec3 vSelColor;
varying vec3 vRest;
varying vec3 vRestColor;
varying vec4 vAbs;
varying vec3 vAbsColor;
varying float vGluteCover;

float roundedBox(vec2 p, vec2 centre, vec2 halfSize, float r) {
  vec2 q = abs(p - centre) - halfSize + r;
  return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
}

// max() with a rounded corner
float roundMax(float a, float b, float k) {
  float h = clamp(0.5 + 0.5 * (a - b) / k, 0.0, 1.0);
  return mix(b, a, h) + k * h * (1.0 - h);
}

// Signed distance (model units, negative inside) to the six-pack and the obliques, laid over the
// grooves sculpted into the mannequin. Its middle line sits 5 mm right of x = 0.
float absShape(vec3 p) {
  float u = abs(p.x - 0.005);
  float v = p.y + 0.08 * u; // the grooves dip a little towards the sides
  vec2 q = vec2(u, v);
  float d = roundedBox(q, vec2(0.0355, 0.3655), vec2(0.0295, 0.0245), 0.013);
  d = min(d, roundedBox(q, vec2(0.0375, 0.3005), vec2(0.0315, 0.0290), 0.014));
  d = min(d, roundedBox(q, vec2(0.0350, 0.2370), vec2(0.0290, 0.0240), 0.012));
  // the lower pair narrows towards the waistband
  float lowerEdge = mix(0.034, 0.060, clamp((p.y - 0.150) / 0.050, 0.0, 1.0));
  d = min(d, roundMax(roundedBox(q, vec2(0.0330, 0.1760), vec2(0.0270, 0.0260), 0.012), u - lowerEdge, 0.012));
  // obliques: a strip down each flank, its top rounded and slanting up towards the back
  float flankEdge = mix(0.064, 0.081, clamp((p.y - 0.150) / 0.090, 0.0, 1.0));
  float top = min(0.300 + 0.8 * (u - flankEdge), 0.335);
  float obliques = roundMax(flankEdge - u, p.y - top, 0.022);
  return min(d, roundMax(obliques, 0.156 - p.y, 0.012));
}

/* The lines that part each muscle into its heads. Each is a short tapered groove, drawn on the body
 * per pixel, so it stays sharp however coarse the mesh. Arms and legs are unwrapped the same way as
 * in scripts/anatomy/muscle_regions.py: (degrees round the limb, distance along it). The degrees are
 * scaled by the limb's radius, to keep the groove's width true. */

// Half width of a full groove, and of its fading tip.
#define GROOVE 0.0037
#define TIP 0.0006
// A straight groove from (ax, ay) to (bx, by) in chart units, going from half width wa to wb.
#define CUT(ax, ay, bx, by, wa, wb) d = min(d, cut(p, vec2((ax) * K, ay), vec2((bx) * K, by), wa, wb));
// A curved one through (mx, my), of half width wa, wm and wb at its start, middle and end.
#define ARC(ax, ay, mx, my, bx, by, wa, wm, wb) d = min(d, arc(p, vec2((ax) * K, ay), vec2((mx) * K, my), vec2((bx) * K, by), wa, wm, wb));

// Signed distance to a tapered groove, negative inside it.
float cut(vec2 p, vec2 a, vec2 b, float wa, float wb) {
  vec2 pa = p - a;
  vec2 ba = b - a;
  float t = clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0);
  return length(pa - ba * t) - mix(wa, wb, t);
}

// The same along the parabola from a to b that passes through m, in a few straight steps.
float arc(vec2 p, vec2 a, vec2 m, vec2 b, float wa, float wm, float wb) {
  // far from the whole curve: no need to walk it
  vec2 lo = min(min(a, b), 2.0 * m - 0.5 * (a + b)) - 0.03;
  vec2 hi = max(max(a, b), 2.0 * m - 0.5 * (a + b)) + 0.03;
  if (any(lessThan(p, lo)) || any(greaterThan(p, hi))) return 0.03;
  vec2 c = 2.0 * m - 0.5 * (a + b);
  float d = 1.0;
  vec2 from = a;
  float wFrom = wa;
  for (int i = 1; i <= 7; i++) {
    float t = float(i) / 7.0;
    vec2 to = mix(mix(a, c, t), mix(c, b, t), t);
    float wTo = t < 0.5 ? mix(wa, wm, t * 2.0) : mix(wm, wb, t * 2.0 - 1.0);
    d = min(d, cut(p, from, to, wFrom, wTo));
    from = to;
    wFrom = wTo;
  }
  return d;
}

const vec3 SHOULDER = vec3(0.252, 0.545, -0.052);
const vec3 ELBOW = vec3(0.362, 0.298, -0.066);
const vec3 WRIST = vec3(0.502, 0.090, 0.012);

// (degrees round the arm: 0 front, 90 outer; distance from the shoulder joint; distance off the bone)
vec3 armChart(vec3 p) {
  vec3 d1 = normalize(ELBOW - SHOULDER);
  vec3 d2 = normalize(WRIST - ELBOW);
  vec3 front1 = normalize(vec3(0.0, 0.0, 1.0) - d1.z * d1);
  vec3 front2 = normalize(vec3(0.0, 0.0, 1.0) - d2.z * d2);
  vec3 outer1 = cross(front1, d1);
  vec3 outer2 = cross(front2, d2);
  outer1 *= sign(outer1.x);
  outer2 *= sign(outer2.x);
  vec3 q = vec3(abs(p.x), p.y, p.z) - ELBOW;
  float t1 = dot(q, d1);
  float t2 = dot(q, d2);
  float w = smoothstep(0.0, 1.0, (dot(q, normalize(d1 + d2)) + 0.06) / 0.12);
  vec3 rel = mix(q - t1 * d1, q - t2 * d2, w);
  float ang = degrees(atan(dot(rel, mix(outer1, outer2, w)), dot(rel, mix(front1, front2, w))));
  return vec3(ang, length(ELBOW - SHOULDER) + mix(t1, t2, w), length(rel));
}

float armCuts(float ang, float s) {
  float d = 1.0;
  float back = mod(ang + 360.0, 360.0);
  vec2 p;
  float K;
  // deltoid: front, side and rear heads, meeting low at the insertion
  K = 0.00122; p = vec2(ang * K, s);
  ARC(8.0, -0.075, 46.0, 0.060, 91.0, 0.186, GROOVE * 0.6, GROOVE, GROOVE * 0.4)
  ARC(172.0, -0.075, 134.0, 0.060, 91.0, 0.186, GROOVE * 0.6, GROOVE, GROOVE * 0.4)
  // biceps: its two heads
  K = 0.00096; p = vec2(ang * K, s);
  ARC(-22.0, 0.070, -3.0, 0.170, -12.0, 0.285, GROOVE * 0.5, GROOVE * 0.9, GROOVE * 0.5)
  // triceps: a groove that opens into the tendon, leaving the horseshoe
  p = vec2(back * K, s);
  CUT(184.0, 0.060, 180.0, 0.178, GROOVE * 0.7, GROOVE)
  CUT(180.0, 0.178, 180.0, 0.262, GROOVE, 0.011)
  // forearm: long bellies twisting towards the wrist, ending in tendons
  K = 0.00080; p = vec2(ang * K, s);
  ARC(-148.0, 0.275, -122.0, 0.385, -108.0, 0.500, TIP, GROOVE, GROOVE * 0.6)
  ARC(-50.0, 0.285, -22.0, 0.385, -8.0, 0.500, TIP, GROOVE, GROOVE * 0.6)
  ARC(62.0, 0.270, 90.0, 0.385, 104.0, 0.500, TIP, GROOVE, GROOVE * 0.6)
  return min(d, 0.458 + 0.024 * cos(radians(ang) * 4.0 + 0.6) - s);
}

float legCuts(vec3 p3) {
  float y = p3.y;
  // the leg's axis by height, as LEG_X / LEG_Z
  float cx = y > -0.40
    ? mix(0.142, 0.125, clamp((y + 0.40) / 0.40, 0.0, 1.0))
    : mix(0.191, 0.142, clamp((y + 0.85) / 0.45, 0.0, 1.0));
  float cz = y > -0.40
    ? mix(0.000, 0.013, clamp((y + 0.40) / 0.30, 0.0, 1.0))
    : y > -0.60 ? mix(-0.051, 0.000, (y + 0.60) / 0.20) : mix(-0.044, -0.051, clamp((y + 0.85) / 0.25, 0.0, 1.0));
  // 0 front, 90 outer, -90 inner
  float ang = degrees(atan(abs(p3.x) - cx, p3.z - cz));
  float back = mod(ang + 360.0, 360.0);
  float d = 1.0;
  vec2 p;
  float K;
  // quadriceps: the middle head stands between the outer and inner ones, above the tendon
  K = 0.00140; p = vec2(ang * K, y);
  ARC(24.0, -0.020, 43.0, -0.185, 12.0, -0.328, GROOVE * 0.7, GROOVE * 1.1, GROOVE)
  ARC(-1.0, -0.030, -10.0, -0.190, 12.0, -0.328, GROOVE * 0.7, GROOVE * 1.1, GROOVE)
  CUT(12.0, -0.322, 12.0, -0.415, GROOVE, 0.020)
  // hamstrings: two bellies parting above the back of the knee
  K = 0.00130; p = vec2(back * K, y);
  ARC(174.0, -0.100, 179.0, -0.230, 178.0, -0.325, GROOVE, GROOVE, GROOVE)
  CUT(178.0, -0.320, 178.0, -0.430, GROOVE, 0.024)
  ARC(212.0, -0.110, 207.0, -0.270, 186.0, -0.385, TIP, GROOVE * 0.9, GROOVE * 0.7)
  // calf: the two heads of the gastrocnemius over the soleus and the Achilles tendon
  K = 0.00098; p = vec2(back * K, y);
  CUT(182.0, -0.440, 182.0, -0.540, GROOVE * 0.5, GROOVE)
  CUT(182.0, -0.540, 182.0, -0.636, GROOVE, GROOVE)
  ARC(182.0, -0.634, 224.0, -0.668, 274.0, -0.572, GROOVE, GROOVE, TIP)
  ARC(182.0, -0.634, 146.0, -0.648, 94.0, -0.545, GROOVE, GROOVE, TIP)
  CUT(182.0, -0.690, 182.0, -0.810, GROOVE * 0.4, 0.016)
  return d;
}

float torsoCuts(vec3 p3) {
  float d = 1.0;
  float K = 1.0;
  if (p3.z < -0.02) {
    vec2 p = vec2(abs(p3.x - 0.004), p3.y);
    // the spine, and the trapezius' diamond on it
    CUT(0.0, 0.095, 0.0, 0.740, 0.0055, 0.0045)
    CUT(0.0, 0.600, 0.0, 0.648, TIP, 0.020)
    CUT(0.0, 0.648, 0.0, 0.712, 0.020, TIP)
    // trapezius: the upper fibres, and the V of its lower border against the back
    ARC(0.010, 0.650, 0.090, 0.638, 0.172, 0.650, GROOVE, GROOVE, TIP)
    ARC(0.000, 0.456, 0.048, 0.546, 0.100, 0.600, GROOVE * 0.6, GROOVE, GROOVE)
    ARC(0.100, 0.600, 0.138, 0.622, 0.176, 0.652, GROOVE, GROOVE, TIP)
    // the lats: their upper border under the arm, and the lower one running down to the hip
    ARC(0.225, 0.515, 0.125, 0.495, 0.046, 0.540, GROOVE * 0.6, GROOVE, GROOVE * 0.8)
    ARC(0.000, 0.385, 0.056, 0.235, 0.172, 0.112, GROOVE * 0.7, GROOVE, GROOVE * 0.5)
    // the two columns of the lower back
    ARC(0.042, 0.080, 0.045, 0.200, 0.004, 0.318, GROOVE, GROOVE * 0.8, GROOVE * 0.6)
  } else {
    vec2 p = vec2(abs(p3.x - 0.003), p3.y);
    // chest: the breastbone, and the upper part along the collarbone
    d = min(d, cut(vec2(abs(p3.x), p3.y), vec2(0.0, 0.420), vec2(0.0, 0.660), 0.0098, 0.0098));
    ARC(0.000, 0.610, 0.108, 0.588, 0.205, 0.528, GROOVE, GROOVE * 0.9, GROOVE * 0.5)
  }
  return d;
}

// Signed distance to the nearest groove, negative inside one.
float muscleCuts(vec3 p) {
  if (p.y < 0.0) return legCuts(p);
  float ax = abs(p.x);
  float d = torsoCuts(p);
  // above the armpit the deltoid reaches further in than the rest of the arm
  float armpit = p.y > 0.50 ? 0.155 : p.y > 0.36 ? 0.205 : 0.19;
  if (ax > armpit) {
    vec3 arm = armChart(p);
    if (arm.z < 0.12) d = min(d, armCuts(arm.x, arm.y));
  }
  return d;
}

vec3 acesToneMap(vec3 x) {
  const float a = 2.51;
  const float b = 0.03;
  const float c = 2.43;
  const float d = 0.59;
  const float e = 0.14;
  return clamp((x * (a * x + b)) / (x * (c * x + d) + e), 0.0, 1.0);
}

void main() {
  vec3 N = normalize(vWorldNormal);
  vec3 V = normalize(cameraPosition - vWorldPos);
  float NdotV = max(dot(N, V), 0.0);

  // ── 1. Vector-sharp per-fragment athletic compression boxer-brief shorts ──
  float ax = abs(vObjPos.x);
  float y = vObjPos.y;
  float z = vObjPos.z;

  float notArm = smoothstep(0.280, 0.258, ax);
  float frontFactor = smoothstep(-0.04, 0.08, z);

  float waistY = 0.148 - 0.010 * frontFactor * exp(-pow(ax / 0.14, 2.0));
  float belowWaist = smoothstep(waistY + 0.0028, waistY - 0.0028, y);

  float hemY = -0.162 + 0.012 * frontFactor + 0.016 * smoothstep(0.08, 0.21, ax) * frontFactor;
  float aboveHem = smoothstep(hemY - 0.0028, hemY + 0.0028, y);

  float shortsMask = clamp(notArm * belowWaist * aboveHem, 0.0, 1.0);

  // Subtle tailored elastic waistband accent strip & crisp leg-hem trim
  float waistbandMask = shortsMask * smoothstep(waistY - 0.022, waistY - 0.015, y);
  float hemTrimMask = shortsMask * smoothstep(hemY + 0.014, hemY + 0.008, y);
  float shortsTrim = max(waistbandMask, hemTrimMask);

  // Crisp micro-seam occlusion right along waistband & leg-hem edges
  float seamShadow = 1.0
    - 0.16 * notArm * exp(-pow((y - waistY) / 0.0055, 2.0))
    - 0.12 * notArm * exp(-pow((y - hemY) / 0.0055, 2.0));

  // ── 2. Base sculptural surface (pearl alabaster skin vs matte obsidian compression shorts) ──
  vec3 fabricBase = mix(uShortsColor, uWaistbandColor, waistbandMask);
  // Crisp Cycles-style crevice AO contrast (carves out 6-pack abs, pecs, lats, spinal furrow, quads)
  float aoSculpt = mix(0.16, 1.0, pow(clamp(vAo, 0.0, 1.0), 1.85));
  vec3 baseAlbedo = mix(uSkinLight, fabricBase, shortsMask);

  // ── 3. Muscle activity heat + selection highlight ──
  // Coverage crosses 0.5 on a muscle's outline: cut it there, about a pixel wide.
  float aa = clamp(fwidth(vSel.x + vRest.x), 0.02, 0.2);
  float selCover = smoothstep(0.5 - aa, 0.5 + aa, vSel.x);
  float restCover = smoothstep(0.5 - aa, 0.5 + aa, vRest.x) * (1.0 - selCover);
  // Grooves part the muscle into its heads.
  // Only highlighted pixels pay for them.
  float cutDist = selCover + restCover > 0.0 ? muscleCuts(vObjPos) : 1.0;
  float cutAa = clamp(fwidth(cutDist), 0.0004, 0.004);
  float keep = mix(smoothstep(-cutAa, cutAa, cutDist), 1.0, shortsMask);
  // only narrow grooves are shaded: a wide bare tendon stays plain skin
  float crease = (1.0 - keep) * max(selCover, restCover) * smoothstep(-0.011, -0.003, cutDist);
  // the glutes show through the shorts, parted by one straight cleft
  if (vObjPos.z < -0.02 && vObjPos.y > -0.19 && vObjPos.y < 0.095) {
    keep *= smoothstep(0.0075, 0.0092, abs(vObjPos.x));
  }
  selCover *= keep;
  restCover *= keep;
  float selInk = selCover * vSel.y / max(vSel.x, 0.001);
  float restInk = restCover * vRest.y / max(vRest.x, 0.001);

  // The abs: cubes with bare gaps between them, never the whole belly.
  float absDist = absShape(vObjPos);
  float absAa = clamp(fwidth(absDist), 0.0004, 0.004);
  float absCover = (1.0 - smoothstep(-absAa, absAa, absDist)) * smoothstep(0.5 - aa, 0.5 + aa, vAbs.x) * (1.0 - selCover);
  float absInk = absCover * vAbs.y / max(vAbs.x, 0.001);
  float absSelected = absCover * clamp(vAbs.w / max(vAbs.x, 0.001), 0.0, 1.0);

  float muscleAlpha = selInk + restInk + absInk;
  vec3 muscleColor =
    (vSelColor / max(vSel.y, 0.001) * selInk +
      vRestColor / max(vRest.y, 0.001) * restInk +
      vAbsColor / max(vAbs.y, 0.001) * absInk) /
    max(muscleAlpha, 0.001);
  float muscleGlow =
    selCover * vSel.z / max(vSel.x, 0.001) +
    restCover * vRest.z / max(vRest.x, 0.001) +
    absCover * vAbs.z / max(vAbs.x, 0.001);
  float selected = max(selCover * clamp(vSel.w / max(vSel.x, 0.001), 0.0, 1.0), absSelected);

  // Front compression shorts & tailored waistband/hem stay 100% pure matte charcoal (zero quad bleed);
  // posterior glutes radiate smoothly inside the glute contours while keeping waistband & hem dark!
  float gluteInterior = smoothstep(0.5 - aa, 0.5 + aa, vGluteCover) * (1.0 - shortsTrim * 0.92);
  float shortsSuppress = mix(1.0, mix(0.54, 0.24, selected), gluteInterior);
  float effectiveAlpha = clamp(muscleAlpha * (1.0 - shortsMask * shortsSuppress), 0.0, 1.0);
  float effectiveGlow = muscleGlow * (1.0 - shortsMask * shortsSuppress);

  // Gently subdue neutral skin when a specific muscle is selected so the chosen region commands focus
  float nonSelectedDim = 1.0 - uHasSelection * (1.0 - selected) * (uIsDark > 0.5 ? 0.18 : 0.08);
  vec3 albedo = baseAlbedo * nonSelectedDim;

  // How far inside its own shape this pixel is: the nearest groove or outline.
  float outline = (mix(vRest.x, vSel.x, step(0.001, selCover)) - 0.5) * 0.06;
  float edge = mix(min(mix(cutDist, 1.0, shortsMask), outline), -absDist, step(0.001, absCover));

  // ── 4. Sculptural 4-point raking studio lighting (carves heroic athletic anatomy on front & back!) ──
  vec3 Lkey = normalize(vec3(0.56, 0.78, 0.44));
  vec3 Lfill = normalize(vec3(-0.78, 0.20, 0.48));
  vec3 Lrim = normalize(vec3(-0.12, 0.55, -0.82));
  vec3 Lbounce = normalize(vec3(0.0, -0.90, 0.42));

  // Sculptural studio diffuse with crisp anatomical form modeling
  float diffKey = clamp((dot(N, Lkey) + 0.12) / 1.12, 0.0, 1.0);
  diffKey = pow(diffKey, 1.24);
  float diffFill = clamp((dot(N, Lfill) + 0.22) / 1.22, 0.0, 1.0);
  float diffRim = clamp(dot(N, Lrim), 0.0, 1.0);
  float diffBounce = clamp(dot(N, Lbounce), 0.0, 1.0);

  // Clean studio hemisphere ambient (deeper shadows in dark mode for sculptural marble contrast)
  float hemiT = N.y * 0.5 + 0.5;
  vec3 ambientCol = mix(uSkinShadow, vec3(0.88, 0.92, 1.0), hemiT) * (uIsDark > 0.5 ? 0.22 : 0.42);

  vec3 diffuseLight =
    ambientCol * aoSculpt +
    vec3(1.00, 0.98, 0.96) * diffKey * (uIsDark > 0.5 ? 1.08 : 0.92) * mix(0.32, 1.0, aoSculpt) +
    vec3(0.76, 0.86, 1.00) * diffFill * (uIsDark > 0.5 ? 0.30 : 0.32) * aoSculpt +
    vec3(0.82, 0.90, 1.00) * diffRim * 0.28 +
    vec3(0.55, 0.60, 0.70) * diffBounce * 0.12;

  // Satin ceramic specular (crisp studio highlight on sculpted muscles, matte microfiber on shorts)
  vec3 Hkey = normalize(Lkey + V);
  vec3 Hfill = normalize(Lfill + V);
  float specPower = mix(42.0, 14.0, shortsMask);
  float specStrength = mix(0.28, 0.05, shortsMask);
  float spec = pow(max(dot(N, Hkey), 0.0), specPower) * specStrength
             + pow(max(dot(N, Hfill), 0.0), specPower * 0.6) * (specStrength * 0.32);

  vec3 lit = albedo * diffuseLight * seamShadow + vec3(0.95, 0.98, 1.0) * spec * aoSculpt;

  // ── 5. Signature cool blue-white studio Fresnel rim halo (matching reference silhouette!) ──
  float fresnel = pow(1.0 - NdotV, 2.55);
  float topMask = mix(0.50, 1.0, smoothstep(-0.35, 0.65, N.y));
  float rimAtten = mix(1.0, 0.34, shortsMask) * mix(0.42, 1.0, aoSculpt);
  lit += uRimColor * fresnel * uRimStrength * topMask * rimAtten;

  // ── 6. The muscle, shaded on its own so it keeps the true accent colour ──
  // Each head is domed: a little darker towards its edges and grooves.
  float dome = mix(0.62, 1.0, smoothstep(0.0, 0.017, edge));
  float shade = (0.30 + 0.70 * diffKey + 0.22 * diffFill + 0.12 * hemiT) * mix(0.50, 1.0, aoSculpt) * dome;
  float sculptPreservation = mix(0.48, 1.0, aoSculpt) * (0.64 + 0.36 * diffKey);
  float glowLift = effectiveGlow * sculptPreservation * (uIsDark > 0.5 ? 0.34 : 0.12);
  vec3 muscleLit = muscleColor * (shade * seamShadow + glowLift) + vec3(spec * 0.45 * aoSculpt);
  muscleLit += mix(muscleColor, uRimColor, 0.4) * fresnel * uRimStrength * 0.30 * rimAtten;

  // Thin bright rim just inside every edge of the selected muscle
  float selEdge = selected * (1.0 - smoothstep(0.0006, 0.0046, edge)) *
    (1.0 - shortsMask * (1.0 - 0.2 * gluteInterior));
  muscleLit = mix(muscleLit, mix(vec3(1.0), uAccentLinear, 0.45), selEdge * (0.46 + 0.22 * uPulse));

  // ── 7. Tone-map the skin & encode sRGB, then lay the muscle over it ──
  vec3 mapped = acesToneMap(lit * (uIsDark > 0.5 ? 1.04 : 0.98));
  vec3 skin = pow(max(mapped, vec3(0.0)), vec3(1.0 / 2.2));
  vec3 muscle = pow(clamp(muscleLit, 0.0, 1.0), vec3(1.0 / 2.2));
  vec3 srgb = mix(skin * (1.0 - 0.17 * crease), muscle, effectiveAlpha);
  gl_FragColor = vec4(srgb, 1.0);
}
`;
