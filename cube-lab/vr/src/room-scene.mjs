import {
  mat4Identity, mat4Mul, mat4Translate, mat4Scale, mat4FromAxisAngle, mat4Invert,
  mat4TransformPoint, mat4TransformDir, rayPolygonIntersect,
  vAdd, vCross, vDot, vNorm, vScale, vSub, rotateVecAxisAngle,
} from './math3d.mjs';

const VS_SRC = `#version 300 es
precision highp float;
layout(location=0) in vec3 a_pos;
layout(location=1) in vec3 a_norm;
layout(location=2) in vec3 a_col;
layout(location=3) in vec2 a_mat;

uniform mat4 u_proj;
uniform mat4 u_view;
uniform mat4 u_model;

out vec3 v_worldPos;
out vec3 v_norm;
out vec3 v_col;
out vec2 v_mat;

void main() {
  vec4 wp = u_model * vec4(a_pos, 1.0);
  v_worldPos = wp.xyz;
  v_norm = normalize(mat3(u_model) * a_norm);
  v_col = a_col;
  v_mat = a_mat;
  gl_Position = u_proj * u_view * wp;
}
`;

const FS_SRC = `#version 300 es
precision highp float;
in vec3 v_worldPos;
in vec3 v_norm;
in vec3 v_col;
in vec2 v_mat;

uniform vec3 u_camPos;
uniform float u_ambientBoost;

out vec4 outColor;

void main() {
  vec3 N = normalize(v_norm);
  if (!gl_FrontFacing) N = -N;
  vec3 V = normalize(u_camPos - v_worldPos);
  vec3 L1 = normalize(vec3(0.45, 0.85, 0.55));
  vec3 L2 = normalize(vec3(-0.6, 0.4, -0.5));

  float diff1 = max(dot(N, L1), 0.0);
  float diff2 = max(dot(N, L2), 0.0) * 0.35;
  float hemi = 0.5 + 0.5 * N.y;
  vec3 amb = mix(vec3(0.16, 0.19, 0.25), vec3(0.36, 0.40, 0.49), hemi) * u_ambientBoost;

  vec3 H = normalize(L1 + V);
  float specPow = mix(12.0, 64.0, v_mat.x);
  float spec = pow(max(dot(N, H), 0.0), specPow) * mix(0.08, 0.42, v_mat.x);

  vec3 lit = v_col * (amb + diff1 * 0.78 + diff2) + vec3(spec);
  lit = mix(lit, v_col * 1.15, v_mat.y);

  float dist = length(u_camPos - v_worldPos);
  float fog = clamp((dist - 5.0) / 12.0, 0.0, 0.5);
  lit = mix(lit, vec3(0.04, 0.06, 0.09), fog);

  outColor = vec4(lit, 1.0);
}
`;

const TEX_VS_SRC = `#version 300 es
precision highp float;
layout(location=0) in vec3 a_pos;
layout(location=1) in vec2 a_uv;
uniform mat4 u_proj;
uniform mat4 u_view;
out vec2 v_uv;
void main() {
  v_uv = a_uv;
  gl_Position = u_proj * u_view * vec4(a_pos, 1.0);
}
`;

const TEX_FS_SRC = `#version 300 es
precision highp float;
in vec2 v_uv;
uniform sampler2D u_tex;
out vec4 outColor;
void main() {
  outColor = texture(u_tex, v_uv);
}
`;

function compileShader(gl, type, src) {
  const sh = gl.createShader(type);
  gl.shaderSource(sh, src);
  gl.compileShader(sh);
  if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
    throw new Error('Shader compile error: ' + gl.getShaderInfoLog(sh));
  }
  return sh;
}

function createProgram(gl, vs, fs) {
  const prog = gl.createProgram();
  gl.attachShader(prog, compileShader(gl, gl.VERTEX_SHADER, vs));
  gl.attachShader(prog, compileShader(gl, gl.FRAGMENT_SHADER, fs));
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
    throw new Error('Program link error: ' + gl.getProgramInfoLog(prog));
  }
  return prog;
}

function pushQuad(out, p0, p1, p2, p3, n, col, shininess = 0.2, emissive = 0.0) {
  const tris = [[p0, p1, p2], [p0, p2, p3]];
  for (const tri of tris) {
    for (const p of tri) {
      out.push(p[0], p[1], p[2], n[0], n[1], n[2], col[0], col[1], col[2], shininess, emissive);
    }
  }
}

function pushBox(out, cx, cy, cz, sx, sy, sz, col, shininess = 0.2, emissive = 0.0) {
  const hx = sx * 0.5, hy = sy * 0.5, hz = sz * 0.5;
  const x0 = cx - hx, x1 = cx + hx, y0 = cy - hy, y1 = cy + hy, z0 = cz - hz, z1 = cz + hz;
  pushQuad(out, [x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], [0, 1, 0], col, shininess, emissive);
  pushQuad(out, [x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], [0, -1, 0], col, shininess, emissive);
  pushQuad(out, [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], [0, 0, 1], col, shininess, emissive);
  pushQuad(out, [x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], [0, 0, -1], col, shininess, emissive);
  pushQuad(out, [x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [1, 0, 0], col, shininess, emissive);
  pushQuad(out, [x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], [-1, 0, 0], col, shininess, emissive);
}

function pushCylinder(out, cx, y0, y1, cz, radius, segs, col, shininess = 0.35, emissive = 0.0) {
  for (let i = 0; i < segs; i++) {
    const a0 = (i / segs) * Math.PI * 2;
    const a1 = ((i + 1) / segs) * Math.PI * 2;
    const c0 = Math.cos(a0), s0 = Math.sin(a0);
    const c1 = Math.cos(a1), s1 = Math.sin(a1);
    const p00 = [cx + c0 * radius, y0, cz + s0 * radius];
    const p10 = [cx + c1 * radius, y0, cz + s1 * radius];
    const p11 = [cx + c1 * radius, y1, cz + s1 * radius];
    const p01 = [cx + c0 * radius, y1, cz + s0 * radius];
    const n = vNorm([c0 + c1, 0, s0 + s1]);
    pushQuad(out, p00, p10, p11, p01, n, col, shininess, emissive);
    const tc = [cx, y1, cz];
    out.push(tc[0], tc[1], tc[2], 0, 1, 0, col[0], col[1], col[2], shininess, emissive);
    out.push(p11[0], p11[1], p11[2], 0, 1, 0, col[0], col[1], col[2], shininess, emissive);
    out.push(p01[0], p01[1], p01[2], 0, 1, 0, col[0], col[1], col[2], shininess, emissive);
  }
}

function buildRoomGeometry(cylinderSegs = 32) {
  const out = [];
  const segs = Math.max(16, cylinderSegs);
  // Floor (10m x 10m at y=0) so user can walk freely around the hero puzzle
  pushQuad(out, [-5, 0, 5], [5, 0, 5], [5, 0, -5], [-5, 0, -5], [0, 1, 0], [0.09, 0.11, 0.15], 0.25, 0.0);
  const gridCol = [0.16, 0.21, 0.29];
  for (let i = -4; i <= 4; i++) {
    pushQuad(out, [i - 0.008, 0.002, 4.5], [i + 0.008, 0.002, 4.5], [i + 0.008, 0.002, -4.5], [i - 0.008, 0.002, -4.5], [0, 1, 0], gridCol, 0.1, 0.15);
    pushQuad(out, [-4.5, 0.002, i + 0.008], [4.5, 0.002, i + 0.008], [4.5, 0.002, i - 0.008], [-4.5, 0.002, i - 0.008], [0, 1, 0], gridCol, 0.1, 0.15);
  }

  // Gallery studio walls (10m x 3.6m)
  const wallCol = [0.11, 0.13, 0.18];
  pushQuad(out, [-5, 0, -5], [5, 0, -5], [5, 3.6, -5], [-5, 3.6, -5], [0, 0, 1], wallCol, 0.1, 0.0);
  pushQuad(out, [5, 0, 5], [-5, 0, 5], [-5, 3.6, 5], [5, 3.6, 5], [0, 0, -1], wallCol, 0.1, 0.0);
  pushQuad(out, [-5, 0, 5], [-5, 0, -5], [-5, 3.6, -5], [-5, 3.6, 5], [1, 0, 0], wallCol, 0.1, 0.0);
  pushQuad(out, [5, 0, -5], [5, 0, 5], [5, 3.6, 5], [5, 3.6, -5], [-1, 0, 0], wallCol, 0.1, 0.0);

  // Ceiling + studio skylight
  pushQuad(out, [-5, 3.6, -5], [5, 3.6, -5], [5, 3.6, 5], [-5, 3.6, 5], [0, -1, 0], [0.08, 0.1, 0.13], 0.05, 0.0);
  pushQuad(out, [-1.8, 3.58, -2.4], [1.8, 3.58, -2.4], [1.8, 3.58, 0.8], [-1.8, 3.58, 0.8], [0, -1, 0], [0.78, 0.87, 0.98], 0.0, 0.9);

  // Accent light pillars
  for (const x of [-2.8, 2.8]) {
    pushBox(out, x, 1.8, -4.95, 0.07, 2.8, 0.05, [0.28, 0.62, 0.95], 0.0, 0.85);
  }

  // Exhibition Pedestal centered at (0, 0, -1.05) beneath the large hero puzzle
  pushCylinder(out, 0, 0.0, 0.08, -1.05, 0.72, segs, [0.14, 0.17, 0.22], 0.4, 0.0);
  pushCylinder(out, 0, 0.08, 0.76, -1.05, 0.34, Math.max(16, Math.floor(segs * 0.8)), [0.12, 0.14, 0.19], 0.35, 0.0);
  pushCylinder(out, 0, 0.76, 0.82, -1.05, 0.62, segs, [0.18, 0.21, 0.27], 0.55, 0.0);
  pushCylinder(out, 0, 0.818, 0.826, -1.05, 0.60, segs, [0.25, 0.58, 0.92], 0.2, 0.55);

  return new Float32Array(out);
}

// Floating 3D VR Studio Console positioned comfortably below sightline at z = -0.58, y = 0.94, tilted 32 deg
const CONSOLE_W = 0.84;
const CONSOLE_H = 0.48;
const CONSOLE_CENTER = [0, 0.94, -0.58];
const CONSOLE_TILT = -0.56; // tilted back toward viewer

function consoleLocalToWorld(u, v) {
  // u in [0,1] left->right, v in [0,1] top->bottom
  const lx = (u - 0.5) * CONSOLE_W;
  const ly = (0.5 - v) * CONSOLE_H;
  const cosT = Math.cos(CONSOLE_TILT);
  const sinT = Math.sin(CONSOLE_TILT);
  return [
    CONSOLE_CENTER[0] + lx,
    CONSOLE_CENTER[1] + ly * cosT,
    CONSOLE_CENTER[2] - ly * sinT,
  ];
}

// 16 crisp ray-clickable buttons laid out in normalized UV coordinates on the 3D VR Console
export const VR_PANEL_BUTTONS = [
  // Row 1: Full Catalog & Category Navigation
  { id: 'prev-family',  label: '◀ Family',    u0: 0.03, v0: 0.42, u1: 0.21, v1: 0.56, fill: '#223654' },
  { id: 'prev',         label: '◀ Puzzle',    u0: 0.22, v0: 0.42, u1: 0.40, v1: 0.56, fill: '#25436e' },
  { id: 'next',         label: 'Puzzle ▶',    u0: 0.41, v0: 0.42, u1: 0.59, v1: 0.56, fill: '#25436e' },
  { id: 'next-family',  label: 'Family ▶',    u0: 0.60, v0: 0.42, u1: 0.78, v1: 0.56, fill: '#223654' },
  { id: 'toggle-scope', label: 'All Catalog',  u0: 0.79, v0: 0.42, u1: 0.97, v1: 0.56, fill: '#2d3b59' },
  // Row 2: Core Simulation, Manual Move & Honest Solver
  { id: 'scramble',     label: 'Scramble',     u0: 0.03, v0: 0.60, u1: 0.21, v1: 0.75, fill: '#8a5519' },
  { id: 'solve',        label: 'Solve',        u0: 0.22, v0: 0.60, u1: 0.40, v1: 0.75, fill: '#176b44' },
  { id: 'manual-move',  label: 'Turn Move',    u0: 0.41, v0: 0.60, u1: 0.59, v1: 0.75, fill: '#27596e' },
  { id: 'play-pause',   label: 'Play/Pause',   u0: 0.60, v0: 0.60, u1: 0.78, v1: 0.75, fill: '#3a3480' },
  { id: 'reset',        label: 'Reset',        u0: 0.79, v0: 0.60, u1: 0.97, v1: 0.75, fill: '#354052' },
  // Row 3: Playback Stepping, Speed, & Comfortable Viewing
  { id: 'step-back',    label: 'Step ◀',       u0: 0.03, v0: 0.79, u1: 0.17, v1: 0.94, fill: '#283449' },
  { id: 'step-fwd',     label: 'Step ▶',       u0: 0.19, v0: 0.79, u1: 0.33, v1: 0.94, fill: '#283449' },
  { id: 'speed-down',   label: 'Speed -',      u0: 0.35, v0: 0.79, u1: 0.49, v1: 0.94, fill: '#283449' },
  { id: 'speed-up',     label: 'Speed +',      u0: 0.51, v0: 0.79, u1: 0.65, v1: 0.94, fill: '#283449' },
  { id: 'auto-orbit',   label: 'Auto-Orbit',   u0: 0.67, v0: 0.79, u1: 0.81, v1: 0.94, fill: '#1f4e5f' },
  { id: 'recenter',     label: 'Recenter',     u0: 0.83, v0: 0.79, u1: 0.97, v1: 0.94, fill: '#283449' },
].map((btn) => ({
  ...btn,
  quad: [
    consoleLocalToWorld(btn.u0, btn.v1),
    consoleLocalToWorld(btn.u1, btn.v1),
    consoleLocalToWorld(btn.u1, btn.v0),
    consoleLocalToWorld(btn.u0, btn.v0),
  ],
}));

export class RoomSceneRenderer {
  constructor(canvas) {
    this.canvas = canvas;
    const glOpts = {
      antialias: true,
      alpha: false,
      depth: true,
      xrCompatible: true,
      preserveDrawingBuffer: false,
      powerPreference: 'high-performance',
    };
    const gl = canvas.getContext('webgl2', glOpts) || canvas.getContext('webgl2', { antialias: false, alpha: false, depth: true });
    if (!gl) throw new Error('WebGL2 context unavailable.');
    this.gl = gl;
    this.program = createProgram(gl, VS_SRC, FS_SRC);
    this.uProj = gl.getUniformLocation(this.program, 'u_proj');
    this.uView = gl.getUniformLocation(this.program, 'u_view');
    this.uModel = gl.getUniformLocation(this.program, 'u_model');
    this.uCamPos = gl.getUniformLocation(this.program, 'u_camPos');
    this.uAmbientBoost = gl.getUniformLocation(this.program, 'u_ambientBoost');
    this.ambientBoost = 1.05;

    // Textured 3D Console shader & canvas texture
    this.texProgram = createProgram(gl, TEX_VS_SRC, TEX_FS_SRC);
    this.uTexProj = gl.getUniformLocation(this.texProgram, 'u_proj');
    this.uTexView = gl.getUniformLocation(this.texProgram, 'u_view');
    this.uTexSampler = gl.getUniformLocation(this.texProgram, 'u_tex');
    this._initConsoleQuad();

    // Room + puzzle + overlay meshes
    this.cylinderSegments = 32;
    this.roomMesh = this._createDynamicMesh(buildRoomGeometry(this.cylinderSegments), gl.STATIC_DRAW);
    this.puzzleMesh = this._createDynamicMesh(new Float32Array(0), gl.DYNAMIC_DRAW);
    this.overlayMesh = this._createDynamicMesh(new Float32Array(0), gl.DYNAMIC_DRAW);

    // Large, detailed hero-scale 3D puzzle (~0.56m diameter) floating above the pedestal
    this.puzzlePos = [0, 1.42, -1.05];
    this.puzzleRot = mat4Identity();
    this.puzzleScale = 0.28;

    this.hoveredStickerId = -1;
    this.hoveredPanelBtn = null;
    this.controllers = [];
    this.lastRenderData = null;
    this.consoleState = {
      title: 'Loading…',
      family: '',
      solverContract: '',
      solverSupported: true,
      catalogPosition: '',
      scopeFilterLabel: 'All Catalog',
      status: 'Ready',
      solved: true,
      paused: false,
      autoOrbit: false,
      turnSpeed: 6,
      playbackText: 'Idle',
    };
    this.consoleDirty = true;
    this.consoleMinRedrawMs = 33;
    this.lastConsoleRedrawAt = 0;
    this.puzzleUploadCount = 0;
    this.lastDrawCallsPerView = 0;
    this.lastTrianglesPerView = 0;
  }

  _initConsoleQuad() {
    const gl = this.gl;
    this.consoleCanvas = document.createElement('canvas');
    this.consoleCanvas.width = 1024;
    this.consoleCanvas.height = 580;
    this.consoleCtx = this.consoleCanvas.getContext('2d');

    this.consoleTex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, this.consoleTex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

    const p00 = consoleLocalToWorld(0, 0);
    const p10 = consoleLocalToWorld(1, 0);
    const p11 = consoleLocalToWorld(1, 1);
    const p01 = consoleLocalToWorld(0, 1);
    const verts = new Float32Array([
      p00[0], p00[1], p00[2], 0, 0,
      p01[0], p01[1], p01[2], 0, 1,
      p11[0], p11[1], p11[2], 1, 1,
      p00[0], p00[1], p00[2], 0, 0,
      p11[0], p11[1], p11[2], 1, 1,
      p10[0], p10[1], p10[2], 1, 0,
    ]);
    this.consoleVao = gl.createVertexArray();
    this.consoleVbo = gl.createBuffer();
    gl.bindVertexArray(this.consoleVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.consoleVbo);
    gl.bufferData(gl.ARRAY_BUFFER, verts, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 20, 0);
    gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 2, gl.FLOAT, false, 20, 12);
    gl.bindVertexArray(null);
  }

  setConsoleState(patch) {
    Object.assign(this.consoleState, patch);
    this.consoleDirty = true;
  }

  applyQualityProfile(profile) {
    if (!profile) return;
    this.consoleMinRedrawMs = profile.consoleMinRedrawMs ?? 33;
    if (this.consoleCanvas && (this.consoleCanvas.width !== profile.consoleWidth || this.consoleCanvas.height !== profile.consoleHeight)) {
      this.consoleCanvas.width = profile.consoleWidth;
      this.consoleCanvas.height = profile.consoleHeight;
      this.consoleDirty = true;
    }
    if (profile.cylinderSegments && profile.cylinderSegments !== this.cylinderSegments) {
      this.cylinderSegments = profile.cylinderSegments;
      this._uploadMesh(this.roomMesh, buildRoomGeometry(this.cylinderSegments));
    }
  }

  getRenderTelemetry() {
    return {
      drawCallsPerView: this.lastDrawCallsPerView,
      trianglesPerView: this.lastTrianglesPerView,
      roomTriangles: Math.round(this.roomMesh.count / 3),
      puzzleTriangles: Math.round(this.puzzleMesh.count / 3),
      overlayTriangles: Math.round(this.overlayMesh.count / 3),
      puzzleUploadCount: this.puzzleUploadCount,
      consoleResolution: [this.consoleCanvas.width, this.consoleCanvas.height],
      consoleMinRedrawMs: this.consoleMinRedrawMs,
      cylinderSegments: this.cylinderSegments,
    };
  }

  measureSyncRenderWorkMs(projMatrix, viewMatrix, camPos, iterations = 20) {
    const gl = this.gl;
    this.clearFrame();
    this.renderView(projMatrix, viewMatrix, camPos, null);
    gl.finish?.();
    const samples = [];
    for (let i = 0; i < iterations; i++) {
      const t0 = performance.now();
      this.clearFrame();
      this.renderView(projMatrix, viewMatrix, camPos, null);
      gl.finish?.();
      samples.push(performance.now() - t0);
    }
    samples.sort((a, b) => a - b);
    const avg = samples.reduce((a, b) => a + b, 0) / Math.max(1, samples.length);
    const p95 = samples[Math.min(samples.length - 1, Math.floor(samples.length * 0.95))] || 0;
    return {
      iterations: samples.length,
      avgRenderWorkMs: Math.round(avg * 1000) / 1000,
      p95RenderWorkMs: Math.round(p95 * 1000) / 1000,
      drawCallsPerView: this.lastDrawCallsPerView,
      trianglesPerView: this.lastTrianglesPerView,
      roomTriangles: Math.round(this.roomMesh.count / 3),
      consoleResolution: [this.consoleCanvas.width, this.consoleCanvas.height],
    };
  }

  _redrawConsoleTexture() {
    if (!this.consoleDirty) return;
    const now = performance.now();
    if (this.lastConsoleRedrawAt > 0 && now - this.lastConsoleRedrawAt < this.consoleMinRedrawMs) return;
    this.lastConsoleRedrawAt = now;
    this.consoleDirty = false;
    const ctx = this.consoleCtx;
    const W = this.consoleCanvas.width;
    const H = this.consoleCanvas.height;
    const s = this.consoleState;
    const sx = W / 1024;
    const sy = H / 580;
    ctx.save();
    ctx.scale(sx, sy);
    const VW = 1024;
    const VH = 580;

    ctx.fillStyle = '#0c1320';
    ctx.fillRect(0, 0, VW, VH);
    ctx.strokeStyle = '#38588a';
    ctx.lineWidth = 6;
    ctx.strokeRect(4, 4, VW - 8, VH - 8);

    // Header: Title + State Badge
    ctx.fillStyle = '#eef4ff';
    ctx.font = 'bold 34px system-ui, sans-serif';
    ctx.fillText(s.title.slice(0, 38), 30, 52);

    const badgeText = s.solved ? 'SOLVED' : (s.paused ? 'PAUSED' : 'ACTIVE');
    ctx.fillStyle = s.solved ? '#175e3d' : (s.paused ? '#6b4c14' : '#1f4a85');
    ctx.fillRect(VW - 190, 20, 160, 40);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 22px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(badgeText, VW - 110, 47);
    ctx.textAlign = 'left';

    // Family & Solver Contract
    ctx.fillStyle = '#92b2df';
    ctx.font = '20px system-ui, sans-serif';
    const solverBadge = s.solverSupported ? 'SOLVER: VERIFIED' : 'SIMULATOR ONLY (No Solver)';
    ctx.fillText(`${s.family}  ·  ${s.catalogPosition}  ·  ${solverBadge}`, 30, 92);
    ctx.fillStyle = s.solverSupported ? '#7bc9a4' : '#e0b36c';
    ctx.font = '18px system-ui, sans-serif';
    ctx.fillText(`${s.solverContract.slice(0, 62)}  ·  Speed: ${s.turnSpeed}/s`, 30, 124);

    // Live playback / status bar
    ctx.fillStyle = '#131f33';
    ctx.fillRect(28, 144, VW - 56, 76);
    ctx.strokeStyle = '#263b5e';
    ctx.lineWidth = 2;
    ctx.strokeRect(28, 144, VW - 56, 76);
    ctx.fillStyle = '#d7e6ff';
    ctx.font = 'bold 22px system-ui, sans-serif';
    ctx.fillText(s.playbackText.slice(0, 68), 44, 176);
    ctx.fillStyle = '#9ab6db';
    ctx.font = '18px system-ui, sans-serif';
    ctx.fillText(s.status.slice(0, 84), 44, 206);

    // Buttons
    for (const btn of VR_PANEL_BUTTONS) {
      const x = btn.u0 * VW, y = btn.v0 * VH, bw = (btn.u1 - btn.u0) * VW, bh = (btn.v1 - btn.v0) * VH;
      const hovered = this.hoveredPanelBtn === btn.id;
      const isDisabledSolve = btn.id === 'solve' && !s.solverSupported;
      ctx.fillStyle = isDisabledSolve ? '#252b36' : (hovered ? '#3e78d4' : btn.fill);
      ctx.fillRect(x, y, bw, bh);
      ctx.strokeStyle = hovered ? '#a6ccff' : (isDisabledSolve ? '#3d4554' : '#4a6999');
      ctx.lineWidth = hovered ? 4 : 2;
      ctx.strokeRect(x, y, bw, bh);

      let label = btn.label;
      if (btn.id === 'play-pause') label = s.paused ? '▶ Play' : '⏸ Pause';
      if (btn.id === 'auto-orbit') label = s.autoOrbit ? 'Orbit: ON' : 'Auto-Orbit';
      if (btn.id === 'solve' && !s.solverSupported) label = 'No Solver';
      if (btn.id === 'toggle-scope') label = s.scopeFilterLabel || 'All Catalog';
      ctx.fillStyle = isDisabledSolve ? '#8c97a8' : '#ffffff';
      ctx.font = 'bold 20px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(label, x + bw * 0.5, y + bh * 0.62);
      ctx.textAlign = 'left';
    }

    ctx.restore();
    const gl = this.gl;
    gl.bindTexture(gl.TEXTURE_2D, this.consoleTex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, this.consoleCanvas);
  }

  _createDynamicMesh(data, usage) {
    const gl = this.gl;
    const vao = gl.createVertexArray();
    const vbo = gl.createBuffer();
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
    gl.bufferData(gl.ARRAY_BUFFER, data, usage);
    const stride = 11 * 4;
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, stride, 0);
    gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, stride, 12);
    gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 3, gl.FLOAT, false, stride, 24);
    gl.enableVertexAttribArray(3); gl.vertexAttribPointer(3, 2, gl.FLOAT, false, stride, 36);
    gl.bindVertexArray(null);
    return { vao, vbo, count: data.length / 11 };
  }

  _uploadMesh(mesh, floatData) {
    const gl = this.gl;
    gl.bindBuffer(gl.ARRAY_BUFFER, mesh.vbo);
    gl.bufferData(gl.ARRAY_BUFFER, floatData, gl.DYNAMIC_DRAW);
    mesh.count = floatData.length / 11;
  }

  getPuzzleModelMatrix() {
    const s = this.puzzleScale * (this.lastRenderData?.scaleToUnit ?? 1);
    return mat4Mul(
      mat4Translate(this.puzzlePos[0], this.puzzlePos[1], this.puzzlePos[2]),
      mat4Mul(this.puzzleRot, mat4Scale(s, s, s)),
    );
  }

  resetPuzzlePose() {
    this.puzzlePos = [0, 1.42, -1.05];
    this.puzzleRot = mat4Identity();
    this.puzzleScale = 0.28;
  }

  updatePuzzleMesh(renderData) {
    this.lastRenderData = renderData;
    const out = [];
    const rot = renderData.activeTurnRotation;
    const hoverId = this.hoveredStickerId;

    for (const f of renderData.faces) {
      const poly = f.polygon;
      if (!poly || poly.length < 3) continue;
      let pts = poly;
      let norm = f.normal;
      if (rot && f.inActiveTurn) {
        const base = rot.base || [0, 0, 0];
        pts = poly.map((p) => vAdd(base, rotateVecAxisAngle(vSub(p, base), rot.axis, rot.angle)));
        norm = rotateVecAxisAngle(f.normal, rot.axis, rot.angle);
      }
      let col = f.color;
      let emissive = 0.0;
      if (f.isSticker && f.stickerId === hoverId) {
        col = [Math.min(1, col[0] + 0.16), Math.min(1, col[1] + 0.16), Math.min(1, col[2] + 0.16)];
        emissive = 0.14;
      }
      const shininess = f.isSticker ? 0.72 : 0.25;
      for (let i = 1; i < pts.length - 1; i++) {
        const tri = [pts[0], pts[i], pts[i + 1]];
        for (const p of tri) {
          out.push(p[0], p[1], p[2], norm[0], norm[1], norm[2], col[0], col[1], col[2], shininess, emissive);
        }
      }
    }
    this._uploadMesh(this.puzzleMesh, new Float32Array(out));
    this.puzzleUploadCount++;
  }

  _updateOverlayMesh() {
    const out = [];
    for (const ctrl of this.controllers) {
      if (!ctrl) continue;
      const rayCol = ctrl.active ? [0.35, 0.95, 0.65] : [0.42, 0.72, 1.0];
      if (ctrl.gripPos) {
        pushBox(out, ctrl.gripPos[0], ctrl.gripPos[1], ctrl.gripPos[2], 0.032, 0.032, 0.09, [0.22, 0.25, 0.32], 0.6, 0.1);
      }
      if (ctrl.origin && ctrl.dir) {
        const end = ctrl.hitPoint || vAdd(ctrl.origin, vScale(ctrl.dir, 2.2));
        const d = vSub(end, ctrl.origin);
        if (Math.hypot(d[0], d[1], d[2]) > 0.01) {
          const side = vNorm(vCross(ctrl.dir, Math.abs(ctrl.dir[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0]));
          const up = vNorm(vCross(side, ctrl.dir));
          const r = 0.003;
          const sOff = vScale(side, r);
          const uOff = vScale(up, r);
          pushQuad(out, vSub(ctrl.origin, sOff), vAdd(ctrl.origin, sOff), vAdd(end, sOff), vSub(end, sOff), up, rayCol, 0.0, 0.95);
          pushQuad(out, vSub(ctrl.origin, uOff), vAdd(ctrl.origin, uOff), vAdd(end, uOff), vSub(end, uOff), side, rayCol, 0.0, 0.95);
        }
        if (ctrl.hitPoint) {
          pushBox(out, ctrl.hitPoint[0], ctrl.hitPoint[1], ctrl.hitPoint[2], 0.016, 0.016, 0.016, rayCol, 0.1, 0.95);
        }
      }
    }
    this._uploadMesh(this.overlayMesh, new Float32Array(out));
  }

  pickPuzzle(worldOrigin, worldDir) {
    if (!this.lastRenderData) return null;
    const model = this.getPuzzleModelMatrix();
    const invModel = mat4Invert(model);
    const localOrig = mat4TransformPoint(invModel, worldOrigin);
    const localDir = vNorm(mat4TransformDir(invModel, worldDir));
    let best = null;
    for (const f of this.lastRenderData.faces) {
      if (!f.isSticker || f.stickerId < 0) continue;
      const t = rayPolygonIntersect(localOrig, localDir, f.polygon);
      if (t !== null && (!best || t < best.t)) {
        const localHit = vAdd(localOrig, vScale(localDir, t));
        const worldHit = mat4TransformPoint(model, localHit);
        best = {
          t,
          stickerId: f.stickerId,
          localHit,
          localNormal: f.normal,
          worldHit,
          worldDist: Math.hypot(worldHit[0] - worldOrigin[0], worldHit[1] - worldOrigin[1], worldHit[2] - worldOrigin[2]),
        };
      }
    }
    return best;
  }

  pickNearestStickerToPoint(worldPoint, maxWorldDist = 0.22) {
    if (!this.lastRenderData) return null;
    const model = this.getPuzzleModelMatrix();
    let best = null;
    for (const f of this.lastRenderData.faces) {
      if (!f.isSticker || f.stickerId < 0 || !f.polygon.length) continue;
      let cx = 0, cy = 0, cz = 0;
      for (const p of f.polygon) { cx += p[0]; cy += p[1]; cz += p[2]; }
      const n = f.polygon.length;
      const lc = [cx / n, cy / n, cz / n];
      const wc = mat4TransformPoint(model, lc);
      const dist = Math.hypot(wc[0] - worldPoint[0], wc[1] - worldPoint[1], wc[2] - worldPoint[2]);
      if (dist <= maxWorldDist && (!best || dist < best.worldDist)) {
        best = { stickerId: f.stickerId, localHit: lc, localNormal: f.normal, worldHit: wc, worldDist: dist };
      }
    }
    return best;
  }

  pickPanelButton(worldOrigin, worldDir) {
    let best = null;
    for (const btn of VR_PANEL_BUTTONS) {
      const t = rayPolygonIntersect(worldOrigin, worldDir, btn.quad);
      if (t !== null && (!best || t < best.t)) {
        best = { t, id: btn.id, label: btn.label, worldHit: vAdd(worldOrigin, vScale(worldDir, t)) };
      }
    }
    return best;
  }

  worldDirToPuzzleLocal(worldDir) {
    const invModel = mat4Invert(this.getPuzzleModelMatrix());
    return vNorm(mat4TransformDir(invModel, worldDir));
  }

  renderView(projMatrix, viewMatrix, camPos, viewport = null) {
    const gl = this.gl;
    this._updateOverlayMesh();
    this._redrawConsoleTexture();

    if (viewport) gl.viewport(viewport.x, viewport.y, viewport.width, viewport.height);
    else gl.viewport(0, 0, this.canvas.width, this.canvas.height);

    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    gl.disable(gl.CULL_FACE);

    gl.useProgram(this.program);
    gl.uniformMatrix4fv(this.uProj, false, projMatrix);
    gl.uniformMatrix4fv(this.uView, false, viewMatrix);
    gl.uniform3fv(this.uCamPos, camPos);
    gl.uniform1f(this.uAmbientBoost, this.ambientBoost);

    let drawCalls = 0;
    let vertsDrawn = 0;
    const ident = mat4Identity();
    gl.uniformMatrix4fv(this.uModel, false, ident);
    gl.bindVertexArray(this.roomMesh.vao);
    gl.drawArrays(gl.TRIANGLES, 0, this.roomMesh.count);
    drawCalls++; vertsDrawn += this.roomMesh.count;

    gl.uniformMatrix4fv(this.uModel, false, this.getPuzzleModelMatrix());
    gl.bindVertexArray(this.puzzleMesh.vao);
    gl.drawArrays(gl.TRIANGLES, 0, this.puzzleMesh.count);
    drawCalls++; vertsDrawn += this.puzzleMesh.count;

    if (this.overlayMesh.count > 0) {
      gl.uniformMatrix4fv(this.uModel, false, ident);
      gl.bindVertexArray(this.overlayMesh.vao);
      gl.drawArrays(gl.TRIANGLES, 0, this.overlayMesh.count);
      drawCalls++; vertsDrawn += this.overlayMesh.count;
    }

    // Textured 3D VR Studio Console
    gl.useProgram(this.texProgram);
    gl.uniformMatrix4fv(this.uTexProj, false, projMatrix);
    gl.uniformMatrix4fv(this.uTexView, false, viewMatrix);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.consoleTex);
    gl.uniform1i(this.uTexSampler, 0);
    gl.bindVertexArray(this.consoleVao);
    gl.drawArrays(gl.TRIANGLES, 0, 6);
    drawCalls++; vertsDrawn += 6;

    this.lastDrawCallsPerView = drawCalls;
    this.lastTrianglesPerView = Math.round(vertsDrawn / 3);
    gl.bindVertexArray(null);
  }

  clearFrame() {
    const gl = this.gl;
    gl.clearColor(0.04, 0.06, 0.09, 1.0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
  }
}
