import { useCallback, useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import {
  isSfxMuted,
  playKeyClick,
  playPs2Confirm,
  playPs2Hover,
  playTvKnobClick,
  playTvPowerOn,
  setSfxMuted,
} from './sound.js';

const THEMES = [
  {
    name: 'MINT',
    bg: 0x9fd19c,
    fog: 0x93c796,
    lightA: 0x88f7d6,
    lightB: 0xc8ffb8,
    orbA: 0xd8fff0,
    orbB: 0xe9ffbe,
    ink: '#182913',
    boxFill: 'rgba(232,250,222,0.84)',
    boxFocus: 'rgba(246,255,238,0.94)',
    halo: 'rgba(235,255,224,0.55)',
    osd: '#182913',
  },
  {
    name: 'PS2 BLUE',
    bg: 0x84b9e8,
    fog: 0x79aee0,
    lightA: 0x88e6ff,
    lightB: 0xb8d4ff,
    orbA: 0xd6f4ff,
    orbB: 0xc2d8ff,
    ink: '#0d1d3b',
    boxFill: 'rgba(226,242,255,0.84)',
    boxFocus: 'rgba(242,250,255,0.95)',
    halo: 'rgba(225,244,255,0.55)',
    osd: '#0d1d3b',
  },
  {
    name: 'PEACH',
    bg: 0xe4b898,
    fog: 0xdca987,
    lightA: 0xffd7a8,
    lightB: 0xffe4c4,
    orbA: 0xfff0d8,
    orbB: 0xffd8be,
    ink: '#33190d',
    boxFill: 'rgba(255,242,228,0.84)',
    boxFocus: 'rgba(255,250,242,0.95)',
    halo: 'rgba(255,242,226,0.55)',
    osd: '#33190d',
  },
  {
    name: 'SAKURA',
    bg: 0xdcb4d6,
    fog: 0xd1a4cb,
    lightA: 0xffc4ec,
    lightB: 0xe4d0ff,
    orbA: 0xffe6f8,
    orbB: 0xf0dcff,
    ink: '#2d122c',
    boxFill: 'rgba(255,236,250,0.84)',
    boxFocus: 'rgba(255,246,253,0.95)',
    halo: 'rgba(255,238,252,0.55)',
    osd: '#2d122c',
  },
];

const BRIGHT_LEVELS = [
  { label: 'LOW', val: 0.86 },
  { label: 'MED', val: 1.0 },
  { label: 'HIGH', val: 1.13 },
];

const SCAN_MODES = [
  { label: 'FULL', val: 1.0 },
  { label: 'SOFT', val: 0.45 },
  { label: 'OFF', val: 0.0 },
];

const MOTION_MODES = [
  { label: 'CALM', val: 1.0 },
  { label: 'FAST', val: 2.1 },
  { label: 'STILL', val: 0.0 },
];

const CRT_VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

const CRT_FRAGMENT_SHADER = /* glsl */ `
  precision highp float;

  uniform sampler2D uSceneTex;
  uniform sampler2D uUiTex;
  uniform float uTime;
  uniform float uBoot;
  uniform float uBrightness;
  uniform float uScanStrength;
  uniform vec2 uResolution;

  varying vec2 vUv;

  float roundedBoxSDF(vec2 p, vec2 b, float r) {
    vec2 q = abs(p) - b + r;
    return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
  }

  void main() {
    vec2 p = vUv * 2.0 - 1.0;

    // CRT warm-up vertical aperture animation
    float bootEase = clamp(uBoot, 0.001, 1.0);
    float vertAperture = mix(0.015, 1.0, smoothstep(0.0, 1.0, bootEase));
    vec2 bp = vec2(p.x, p.y / vertAperture);

    // Barrel distortion for convex CRT glass curvature
    float r2 = dot(bp, bp);
    vec2 distP = bp * (1.0 + 0.21 * r2);
    vec2 cuv = distP * 0.5 + 0.5;

    // Rounded CRT tube mask inside the bezel
    float tubeDist = roundedBoxSDF(distP, vec2(0.985, 0.985), 0.14);
    float tubeMask = 1.0 - smoothstep(-0.012, 0.012, tubeDist);

    // Dark satin tube rim
    vec3 bezelColor = vec3(0.06, 0.065, 0.075);
    float rimHighlight = smoothstep(0.04, 0.0, abs(tubeDist - 0.015)) * 0.16;
    bezelColor += vec3(0.16, 0.18, 0.16) * rimHighlight;

    if (tubeMask <= 0.001 || cuv.x < 0.0 || cuv.x > 1.0 || cuv.y < 0.0 || cuv.y > 1.0) {
      gl_FragColor = vec4(bezelColor, 1.0);
      return;
    }

    // Radial chromatic aberration
    float chroma = 0.0024 * length(distP);
    vec2 chromaDir = length(distP) > 0.0001 ? normalize(distP) : vec2(0.0);

    vec3 sceneCol;
    sceneCol.r = texture2D(uSceneTex, cuv + chromaDir * chroma * 0.6).r;
    sceneCol.g = texture2D(uSceneTex, cuv).g;
    sceneCol.b = texture2D(uSceneTex, cuv - chromaDir * chroma * 0.6).b;

    vec4 uiR = texture2D(uUiTex, cuv + chromaDir * chroma);
    vec4 uiG = texture2D(uUiTex, cuv);
    vec4 uiB = texture2D(uUiTex, cuv - chromaDir * chroma);

    vec3 uiRgb = vec3(uiR.r, uiG.g, uiB.b);
    float uiAlpha = max(uiG.a, max(uiR.a, uiB.a) * 0.85);

    vec3 col = mix(sceneCol, uiRgb, clamp(uiAlpha, 0.0, 1.0));

    // Gentle horizontal scanlines + fine RGB phosphor triad grid scaled by uScanStrength
    float scan = 0.94 + 0.06 * sin(cuv.y * 768.0 * 3.14159);
    float triad = 0.96 + 0.04 * sin(cuv.x * 1024.0 * 1.5);
    col *= mix(1.0, scan * triad, clamp(uScanStrength, 0.0, 1.0));

    // Convex CRT glass specular reflection in top-left
    float glare = smoothstep(0.95, 0.05, length(distP - vec2(-0.48, 0.52))) * 0.14;
    col += vec3(0.90, 0.98, 0.92) * glare;

    // Gentle edge falloff
    float vig = smoothstep(1.52, 0.68, length(distP));
    col *= mix(0.70, 1.0, vig);

    // Warm-up glow boost during beam expansion
    col += vec3(0.25, 0.45, 0.30) * (1.0 - bootEase) * 0.8;

    // User brightness dial
    col *= uBrightness;

    col = mix(bezelColor, col, tubeMask);
    gl_FragColor = vec4(col, 1.0);
  }
`;

function createOrbGlowTexture() {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(64, 64, 4, 64, 64, 62);
  grad.addColorStop(0, 'rgba(248, 255, 245, 1.0)');
  grad.addColorStop(0.25, 'rgba(200, 255, 230, 0.72)');
  grad.addColorStop(0.6, 'rgba(140, 235, 210, 0.24)');
  grad.addColorStop(1, 'rgba(140, 235, 210, 0.0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.needsUpdate = true;
  return tex;
}

function drawPixelMotif(g, motif, cx, cy, col) {
  g.fillStyle = col;
  if (motif === 0) {
    // Mini pixel heart
    const u = 6;
    g.fillRect(cx - u * 2, cy - u, u, u);
    g.fillRect(cx + u, cy - u, u, u);
    g.fillRect(cx - u * 2.5, cy, u * 5, u);
    g.fillRect(cx - u * 1.5, cy + u, u * 3, u);
    g.fillRect(cx - u * 0.5, cy + u * 2, u, u);
  } else if (motif === 1) {
    // Mini pixel camera
    g.fillRect(cx - 14, cy - 8, 28, 18);
    g.fillRect(cx - 6, cy - 13, 12, 5);
    g.fillStyle = '#f8fff5';
    g.fillRect(cx - 5, cy - 3, 10, 10);
  } else if (motif === 2) {
    // Two little pixel friends
    g.fillRect(cx - 14, cy - 10, 10, 10);
    g.fillRect(cx - 16, cy + 2, 14, 10);
    g.fillRect(cx + 4, cy - 10, 10, 10);
    g.fillRect(cx + 2, cy + 2, 14, 10);
  } else {
    // Mini pixel sparkle star
    g.fillRect(cx - 2, cy - 14, 4, 28);
    g.fillRect(cx - 14, cy - 2, 28, 4);
    g.fillRect(cx - 7, cy - 7, 14, 14);
  }
}

function createPhotoStripTexture(variant) {
  const palettes = [
    { bg: '#f7f5eb', frame: '#2a4a3a', motif: '#a5f3c8' },
    { bg: '#ffeaf2', frame: '#442b48', motif: '#ffc2dc' },
    { bg: '#e6f4ff', frame: '#213a5c', motif: '#9cd8ff' },
    { bg: '#fff4d8', frame: '#4a3520', motif: '#ffe082' },
  ];
  const pal = palettes[variant % palettes.length];

  const c = document.createElement('canvas');
  c.width = 160;
  c.height = 420;
  const g = c.getContext('2d');

  g.fillStyle = pal.bg;
  g.fillRect(0, 0, c.width, c.height);
  g.strokeStyle = 'rgba(24, 41, 19, 0.25)';
  g.lineWidth = 4;
  g.strokeRect(2, 2, c.width - 4, c.height - 4);

  for (let i = 0; i < 4; i += 1) {
    const fy = 16 + i * 90;
    g.fillStyle = pal.frame;
    g.fillRect(16, fy, 128, 78);
    drawPixelMotif(g, (i + variant) % 4, 80, fy + 39, pal.motif);
  }

  // Thin bottom caption bar
  g.fillStyle = pal.frame;
  g.fillRect(42, 386, 76, 8);
  g.fillRect(58, 400, 44, 5);

  const tex = new THREE.CanvasTexture(c);
  tex.needsUpdate = true;
  return tex;
}

function createPolaroidTexture(variant) {
  const palettes = [
    { bg: '#fbf8ee', frame: '#2b4d3e', motif: '#a9f5cd' },
    { bg: '#ffeef5', frame: '#462c4a', motif: '#ffb8d6' },
    { bg: '#e9f6ff', frame: '#244166', motif: '#9ad6ff' },
  ];
  const pal = palettes[variant % palettes.length];

  const c = document.createElement('canvas');
  c.width = 180;
  c.height = 210;
  const g = c.getContext('2d');

  g.fillStyle = pal.bg;
  g.fillRect(0, 0, c.width, c.height);
  g.strokeStyle = 'rgba(24, 41, 19, 0.22)';
  g.lineWidth = 4;
  g.strokeRect(2, 2, c.width - 4, c.height - 4);

  g.fillStyle = pal.frame;
  g.fillRect(16, 16, 148, 140);
  drawPixelMotif(g, variant % 4, 90, 86, pal.motif);

  g.fillStyle = pal.frame;
  g.fillRect(48, 176, 84, 7);

  const tex = new THREE.CanvasTexture(c);
  tex.needsUpdate = true;
  return tex;
}

function drawSteppedCursor(ctx, x, y, unit, alpha, color) {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = color;
  ctx.fillRect(x, y - unit * 1.5, unit, unit);
  ctx.fillRect(x + unit, y - unit * 0.5, unit, unit);
  ctx.fillRect(x, y + unit * 0.5, unit, unit);
  ctx.restore();
}

export default function CrtHome3D({
  nickname,
  onNicknameChange,
  onNewRoom,
  onAbout,
  onRoom,
}) {
  const containerRef = useRef(null);
  const canvasRef = useRef(null);
  const inputRef = useRef(null);

  const [activeIdx, setActiveIdx] = useState(0);
  const [nickFocused, setNickFocused] = useState(false);
  const [muted, setMuted] = useState(() => isSfxMuted());
  const [webglFailed, setWebglFailed] = useState(false);

  // Live TV hardware settings
  const [themeIdx, setThemeIdx] = useState(0);
  const [brightLevel, setBrightLevel] = useState(1);
  const [scanMode, setScanMode] = useState(0);
  const [motionMode, setMotionMode] = useState(0);

  // Refs synced to animation loop
  const activeIdxRef = useRef(activeIdx);
  const nicknameRef = useRef(nickname);
  const nickFocusedRef = useRef(nickFocused);
  const themeIdxRef = useRef(themeIdx);
  const brightLevelRef = useRef(brightLevel);
  const scanModeRef = useRef(scanMode);
  const motionModeRef = useRef(motionMode);
  const bootStartRef = useRef(performance.now());
  const osdRef = useRef({ text: '', until: 0 });
  const mouseRef = useRef({ x: 0, y: 0 });

  useEffect(() => {
    activeIdxRef.current = activeIdx;
  }, [activeIdx]);

  useEffect(() => {
    nicknameRef.current = nickname;
  }, [nickname]);

  useEffect(() => {
    nickFocusedRef.current = nickFocused;
  }, [nickFocused]);

  useEffect(() => {
    themeIdxRef.current = themeIdx;
  }, [themeIdx]);

  useEffect(() => {
    brightLevelRef.current = brightLevel;
  }, [brightLevel]);

  useEffect(() => {
    scanModeRef.current = scanMode;
  }, [scanMode]);

  useEffect(() => {
    motionModeRef.current = motionMode;
  }, [motionMode]);

  const showOsd = (text) => {
    osdRef.current = { text, until: performance.now() + 2000 };
  };

  const menuActions = [
    () => {
      playPs2Confirm();
      onNewRoom();
    },
    () => {
      playPs2Confirm();
      onAbout();
    },
    () => {
      playPs2Confirm();
      onRoom();
    },
  ];

  const handleSelectIndex = useCallback((idx) => {
    if (activeIdxRef.current !== idx) {
      playPs2Hover();
      setActiveIdx(idx);
    }
  }, []);

  const handleCycleTheme = () => {
    const next = (themeIdx + 1) % THEMES.length;
    setThemeIdx(next);
    playTvKnobClick();
    showOsd(`THEME: ${THEMES[next].name}`);
  };

  const handleCycleBright = () => {
    const next = (brightLevel + 1) % BRIGHT_LEVELS.length;
    setBrightLevel(next);
    playTvKnobClick();
    showOsd(`BRIGHT: ${BRIGHT_LEVELS[next].label}`);
  };

  const handleCycleScan = () => {
    const next = (scanMode + 1) % SCAN_MODES.length;
    setScanMode(next);
    playTvKnobClick();
    showOsd(`SCAN: ${SCAN_MODES[next].label}`);
  };

  const handleCycleMotion = () => {
    const next = (motionMode + 1) % MOTION_MODES.length;
    setMotionMode(next);
    playTvKnobClick();
    showOsd(`SPIN: ${MOTION_MODES[next].label}`);
  };

  const handleToggleMute = () => {
    const next = !muted;
    setMuted(next);
    setSfxMuted(next);
    if (!next) playTvKnobClick();
    showOsd(`SFX: ${next ? 'OFF' : 'ON'}`);
  };

  const handleReplayPower = () => {
    bootStartRef.current = performance.now();
    playTvPowerOn();
    showOsd('CRT REBOOT');
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;

    let renderer;
    try {
      renderer = new THREE.WebGLRenderer({
        canvas,
        antialias: true,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglFailed(true);
      return undefined;
    }

    const WIDTH = 1024;
    const HEIGHT = 768;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(WIDTH, HEIGHT, false);

    const initTheme = THEMES[themeIdxRef.current];

    // --- Pass 1: 3D PS2 Photobooth Props & Orbiting Orbs ---
    const sceneRT = new THREE.WebGLRenderTarget(WIDTH, HEIGHT, {
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
    });

    const scene3D = new THREE.Scene();
    scene3D.background = new THREE.Color(initTheme.bg);
    scene3D.fog = new THREE.FogExp2(initTheme.fog, 0.042);

    const camera3D = new THREE.PerspectiveCamera(45, WIDTH / HEIGHT, 0.1, 100);
    camera3D.position.set(0, 1.6, 11.2);
    camera3D.lookAt(0, 0.1, -1.5);

    const hemiLight = new THREE.HemisphereLight(0xf6fff2, 0x35604d, 1.38);
    scene3D.add(hemiLight);

    const dirLight = new THREE.DirectionalLight(0xeafffa, 1.15);
    dirLight.position.set(5, 9, 7);
    scene3D.add(dirLight);

    const accentLightA = new THREE.PointLight(initTheme.lightA, 2.3, 26);
    accentLightA.position.set(-4.5, 3, 4);
    scene3D.add(accentLightA);

    const accentLightB = new THREE.PointLight(initTheme.lightB, 2.0, 26);
    accentLightB.position.set(4.5, -1, 5);
    scene3D.add(accentLightB);

    const disposables = { geos: [], mats: [], texs: [] };

    // 1) Floating 3D 4-Cut Photo Strips (left/right & deep background framing)
    const stripGeo = new THREE.BoxGeometry(0.92, 2.42, 0.05);
    const stripEdgeGeo = new THREE.EdgesGeometry(stripGeo);
    const stripEdgeMat = new THREE.LineBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.45,
    });
    disposables.geos.push(stripGeo, stripEdgeGeo);
    disposables.mats.push(stripEdgeMat);

    const stripTextures = [0, 1, 2, 3].map((v) => {
      const tex = createPhotoStripTexture(v);
      disposables.texs.push(tex);
      return tex;
    });
    const stripMaterials = stripTextures.map((tex) => {
      const mat = new THREE.MeshPhongMaterial({
        map: tex,
        shininess: 95,
        specular: 0xffffff,
        transparent: true,
        opacity: 0.84,
      });
      disposables.mats.push(mat);
      return mat;
    });

    const stripPlacements = [
      { x: -5.4, y: 1.4, z: -2.2, rz: 0.18, ry: 0.35 },
      { x: 5.5, y: 1.1, z: -2.4, rz: -0.16, ry: -0.35 },
      { x: -4.2, y: -2.2, z: -3.8, rz: -0.22, ry: 0.48 },
      { x: 4.3, y: -2.1, z: -4.1, rz: 0.2, ry: -0.42 },
      { x: -6.8, y: -0.5, z: -5.4, rz: 0.12, ry: 0.25 },
      { x: 6.7, y: -0.4, z: -5.6, rz: -0.14, ry: -0.25 },
      { x: -2.2, y: -2.9, z: -6.8, rz: 0.08, ry: 0.18 },
      { x: 2.3, y: -2.8, z: -7.0, rz: -0.09, ry: -0.18 },
    ];

    const floatingProps = [];
    stripPlacements.forEach((p, idx) => {
      const mesh = new THREE.Mesh(stripGeo, stripMaterials[idx % stripMaterials.length]);
      mesh.add(new THREE.LineSegments(stripEdgeGeo, stripEdgeMat));
      mesh.position.set(p.x, p.y, p.z);
      mesh.rotation.set(0.08, p.ry, p.rz);
      scene3D.add(mesh);
      floatingProps.push({
        obj: mesh,
        baseY: p.y,
        baseRx: 0.08,
        baseRy: p.ry,
        baseRz: p.rz,
        bobAmp: 0.26,
        bobSpeed: 0.75 + (idx % 3) * 0.15,
        spinSpeed: (idx % 2 === 0 ? 1 : -1) * 0.16,
        phase: idx * 0.9,
      });
    });

    // 2) Floating 3D Low-Poly Retro Cameras
    const camBodyGeo = new THREE.BoxGeometry(1.12, 0.74, 0.48);
    const camBodyEdgesGeo = new THREE.EdgesGeometry(camBodyGeo);
    const camFinderGeo = new THREE.BoxGeometry(0.42, 0.2, 0.32);
    const camShutterGeo = new THREE.CylinderGeometry(0.08, 0.08, 0.12, 12);
    const camBarrelGeo = new THREE.CylinderGeometry(0.26, 0.31, 0.3, 18);
    const camGlassGeo = new THREE.CylinderGeometry(0.2, 0.2, 0.05, 16);
    disposables.geos.push(
      camBodyGeo,
      camBodyEdgesGeo,
      camFinderGeo,
      camShutterGeo,
      camBarrelGeo,
      camGlassGeo
    );

    const camGlassMat = new THREE.MeshPhongMaterial({
      color: 0x162b26,
      emissive: 0x1a4236,
      shininess: 140,
      specular: 0xffffff,
    });
    const camShellMat = new THREE.MeshPhongMaterial({
      color: 0xe6fff2,
      emissive: 0x2c634b,
      emissiveIntensity: 0.28,
      shininess: 120,
      specular: 0xffffff,
      transparent: true,
      opacity: 0.74,
    });
    const camEdgeMat = new THREE.LineBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.55,
    });
    disposables.mats.push(camGlassMat, camShellMat, camEdgeMat);

    const camPlacements = [
      { x: -4.7, y: 2.8, z: -4.2, s: 1.05 },
      { x: 4.9, y: 2.6, z: -4.5, s: 1.0 },
      { x: -3.2, y: 0.2, z: -5.8, s: 0.92 },
      { x: 3.4, y: 0.1, z: -5.6, s: 0.95 },
      { x: 0.0, y: -2.4, z: -6.2, s: 1.1 },
    ];

    camPlacements.forEach((cp, idx) => {
      const group = new THREE.Group();
      const body = new THREE.Mesh(camBodyGeo, camShellMat);
      body.add(new THREE.LineSegments(camBodyEdgesGeo, camEdgeMat));
      group.add(body);

      const finder = new THREE.Mesh(camFinderGeo, camShellMat);
      finder.position.set(0, 0.45, -0.02);
      group.add(finder);

      const shutter = new THREE.Mesh(camShutterGeo, camShellMat);
      shutter.position.set(0.36, 0.41, 0.05);
      group.add(shutter);

      const barrel = new THREE.Mesh(camBarrelGeo, camShellMat);
      barrel.rotation.x = Math.PI / 2;
      barrel.position.set(0, -0.02, 0.36);
      group.add(barrel);

      const glass = new THREE.Mesh(camGlassGeo, camGlassMat);
      glass.rotation.x = Math.PI / 2;
      glass.position.set(0, -0.02, 0.5);
      group.add(glass);

      group.scale.setScalar(cp.s);
      group.position.set(cp.x, cp.y, cp.z);
      scene3D.add(group);
      floatingProps.push({
        obj: group,
        baseY: cp.y,
        baseRx: 0.14,
        baseRy: idx % 2 === 0 ? 0.55 : -0.55,
        baseRz: (idx % 2 === 0 ? -1 : 1) * 0.1,
        bobAmp: 0.3,
        bobSpeed: 0.85 + idx * 0.12,
        spinSpeed: (idx % 2 === 0 ? 1 : -1) * 0.28,
        phase: idx * 1.4,
      });
    });

    // 3) Floating 3D Polaroid Frames
    const polaroidGeo = new THREE.BoxGeometry(1.18, 1.38, 0.05);
    const polaroidEdgeGeo = new THREE.EdgesGeometry(polaroidGeo);
    disposables.geos.push(polaroidGeo, polaroidEdgeGeo);

    const polaroidMaterials = [0, 1, 2].map((v) => {
      const tex = createPolaroidTexture(v);
      const mat = new THREE.MeshPhongMaterial({
        map: tex,
        shininess: 90,
        specular: 0xffffff,
        transparent: true,
        opacity: 0.82,
      });
      disposables.texs.push(tex);
      disposables.mats.push(mat);
      return mat;
    });

    const polaroidPlacements = [
      { x: -5.8, y: -1.8, z: -1.6, rz: 0.28 },
      { x: 5.9, y: -1.6, z: -1.8, rz: -0.26 },
      { x: -2.7, y: 2.9, z: -6.4, rz: -0.18 },
      { x: 2.8, y: 2.8, z: -6.6, rz: 0.19 },
      { x: -6.5, y: 1.9, z: -6.2, rz: 0.14 },
      { x: 6.4, y: 2.0, z: -6.0, rz: -0.16 },
    ];

    polaroidPlacements.forEach((pp, idx) => {
      const mesh = new THREE.Mesh(
        polaroidGeo,
        polaroidMaterials[idx % polaroidMaterials.length]
      );
      mesh.add(new THREE.LineSegments(polaroidEdgeGeo, stripEdgeMat));
      mesh.position.set(pp.x, pp.y, pp.z);
      scene3D.add(mesh);
      floatingProps.push({
        obj: mesh,
        baseY: pp.y,
        baseRx: -0.06,
        baseRy: (idx % 2 === 0 ? 1 : -1) * 0.3,
        baseRz: pp.rz,
        bobAmp: 0.24,
        bobSpeed: 0.7 + (idx % 3) * 0.14,
        spinSpeed: (idx % 2 === 0 ? -1 : 1) * 0.2,
        phase: idx * 1.15,
      });
    });

    // 4) Orbiting PS2 Light Orbs
    const orbGlowTex = createOrbGlowTexture();
    const orbGeo = new THREE.SphereGeometry(0.15, 16, 16);
    const orbMat = new THREE.MeshBasicMaterial({ color: 0xf6ffec });
    disposables.texs.push(orbGlowTex);
    disposables.geos.push(orbGeo);
    disposables.mats.push(orbMat);

    const orbs = [];
    for (let i = 0; i < 6; i += 1) {
      const group = new THREE.Group();
      const core = new THREE.Mesh(orbGeo, orbMat);
      const spriteMat = new THREE.SpriteMaterial({
        map: orbGlowTex,
        color: i % 2 === 0 ? initTheme.orbA : initTheme.orbB,
        transparent: true,
        opacity: 0.8,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      disposables.mats.push(spriteMat);
      const halo = new THREE.Sprite(spriteMat);
      halo.scale.set(1.65, 1.65, 1);
      group.add(core);
      group.add(halo);
      scene3D.add(group);
      orbs.push({
        group,
        haloMat: spriteMat,
        isA: i % 2 === 0,
        radiusX: 3.1 + (i % 3) * 1.25,
        radiusY: 1.3 + (i % 2) * 0.65,
        radiusZ: 2.4 + (i % 3) * 0.9,
        speed: 0.42 + i * 0.08,
        offset: (i * Math.PI * 2) / 6,
        tilt: (i - 2.5) * 0.2,
      });
    }

    // --- 2D Pixel HUD Canvas -> CanvasTexture ---
    const uiCanvas = document.createElement('canvas');
    uiCanvas.width = WIDTH;
    uiCanvas.height = HEIGHT;
    const uiCtx = uiCanvas.getContext('2d');
    const uiTex = new THREE.CanvasTexture(uiCanvas);
    uiTex.minFilter = THREE.LinearFilter;
    uiTex.magFilter = THREE.LinearFilter;
    disposables.texs.push(uiTex);

    // --- Pass 2: CRT Barrel Shader Quad ---
    const postScene = new THREE.Scene();
    const postCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const postGeo = new THREE.PlaneGeometry(2, 2);
    const postMat = new THREE.ShaderMaterial({
      vertexShader: CRT_VERTEX_SHADER,
      fragmentShader: CRT_FRAGMENT_SHADER,
      uniforms: {
        uSceneTex: { value: sceneRT.texture },
        uUiTex: { value: uiTex },
        uTime: { value: 0 },
        uBoot: { value: 0 },
        uBrightness: { value: BRIGHT_LEVELS[brightLevelRef.current].val },
        uScanStrength: { value: SCAN_MODES[scanModeRef.current].val },
        uResolution: { value: new THREE.Vector2(WIDTH, HEIGHT) },
      },
    });
    disposables.geos.push(postGeo);
    disposables.mats.push(postMat);
    postScene.add(new THREE.Mesh(postGeo, postMat));

    const targetBg = new THREE.Color();
    const targetFog = new THREE.Color();
    const targetLA = new THREE.Color();
    const targetLB = new THREE.Color();
    const targetOrbA = new THREE.Color();
    const targetOrbB = new THREE.Color();

    let visualIdx = activeIdxRef.current;
    let simTime = 0;
    let rafId = 0;
    let prevMs = performance.now();

    const drawHud = (nowMs, theme) => {
      const elapsedSec = nowMs / 1000;
      uiCtx.clearRect(0, 0, WIDTH, HEIGHT);

      // 1. Title across top
      uiCtx.save();
      uiCtx.textAlign = 'center';
      uiCtx.textBaseline = 'middle';
      uiCtx.font = '700 84px "Silkscreen", monospace';
      uiCtx.fillStyle = theme.halo;
      uiCtx.fillText('Pixel Booth', WIDTH / 2 + 4, 118 + 4);
      uiCtx.fillStyle = theme.ink;
      uiCtx.fillText('Pixel Booth', WIDTH / 2, 118);
      uiCtx.restore();

      // 2. Retro OSD banner (top-right when a TV dial/button was pressed)
      const osd = osdRef.current;
      if (osd.text && nowMs < osd.until) {
        const remain = Math.min(1, (osd.until - nowMs) / 350);
        uiCtx.save();
        uiCtx.globalAlpha = remain;
        uiCtx.font = '700 18px "Silkscreen", monospace';
        const padX = 14;
        const tw = uiCtx.measureText(osd.text).width;
        const boxW = tw + padX * 2;
        const boxH = 34;
        const bx = WIDTH - 64 - boxW;
        const by = 44;

        uiCtx.fillStyle = theme.osd;
        uiCtx.fillRect(bx, by, boxW, boxH);
        uiCtx.strokeStyle = theme.boxFocus;
        uiCtx.lineWidth = 2;
        uiCtx.strokeRect(bx, by, boxW, boxH);

        uiCtx.fillStyle = '#f8fff2';
        uiCtx.textAlign = 'left';
        uiCtx.textBaseline = 'middle';
        uiCtx.fillText(osd.text, bx + padX, by + boxH / 2 + 1);
        uiCtx.restore();
      }

      // 3. Middle free space: Nickname input box
      const boxW = 400;
      const boxH = 60;
      const boxX = (WIDTH - boxW) / 2;
      const boxY = 304;
      const focused = nickFocusedRef.current;

      uiCtx.save();
      uiCtx.textAlign = 'center';
      uiCtx.textBaseline = 'middle';
      uiCtx.font = '700 18px "Silkscreen", monospace';
      uiCtx.fillStyle = theme.ink;
      uiCtx.fillText('NICKNAME', WIDTH / 2, boxY - 22);

      uiCtx.fillStyle = 'rgba(0, 0, 0, 0.25)';
      uiCtx.fillRect(boxX + 5, boxY + 5, boxW, boxH);

      uiCtx.fillStyle = focused ? theme.boxFocus : theme.boxFill;
      uiCtx.fillRect(boxX, boxY, boxW, boxH);
      uiCtx.strokeStyle = theme.ink;
      uiCtx.lineWidth = focused ? 5 : 4;
      uiCtx.strokeRect(boxX, boxY, boxW, boxH);

      const rawNick = nicknameRef.current || '';
      const blinkOn = Math.floor(elapsedSec * 2.2) % 2 === 0;
      uiCtx.font = '700 28px "Silkscreen", monospace';
      if (rawNick.length > 0) {
        uiCtx.fillStyle = theme.ink;
        const displayStr = focused && blinkOn ? `${rawNick}_` : rawNick;
        uiCtx.fillText(displayStr, WIDTH / 2, boxY + boxH / 2 + 2, boxW - 28);
      } else {
        uiCtx.fillStyle = focused ? theme.ink : 'rgba(24, 41, 19, 0.45)';
        const placeholder = focused && blinkOn ? '_' : 'YOUR NAME...';
        uiCtx.fillText(placeholder, WIDTH / 2, boxY + boxH / 2 + 2, boxW - 28);
      }
      uiCtx.restore();

      // 4. Bottom Vertical Receding Carousel Menu (no circle beside Room)
      const items = ['New Room', 'About', 'Room'];
      const rowY = [498, 566, 620];
      const targetIdx = activeIdxRef.current;

      visualIdx += (targetIdx - visualIdx) * 0.18;

      items.forEach((label, idx) => {
        const dist = Math.abs(idx - visualIdx);
        const t = Math.min(dist, 2);
        const scale = t <= 1 ? 1.12 - t * 0.34 : 0.78 - (t - 1) * 0.22;
        const scaleY = scale * (1 - t * 0.06);
        const alpha = t <= 1 ? 1.0 - t * 0.28 : 0.72 - (t - 1) * 0.22;

        const baseFontPx = 38;
        const bobX = dist < 0.35 ? Math.sin(elapsedSec * 5.5) * 4 : 0;

        uiCtx.save();
        uiCtx.translate(WIDTH / 2, rowY[idx]);
        uiCtx.scale(scale, scaleY);
        uiCtx.globalAlpha = Math.max(0.35, alpha);

        uiCtx.font = `700 ${baseFontPx}px "Silkscreen", monospace`;
        uiCtx.textAlign = 'left';
        uiCtx.textBaseline = 'middle';

        const textW = uiCtx.measureText(label).width;
        const cursorUnit = 7;
        const gap = 16;
        const totalW = cursorUnit * 2 + gap + textW;
        const startX = -totalW / 2;

        if (dist < 0.4) {
          uiCtx.fillStyle = theme.halo;
          uiCtx.fillText(label, startX + cursorUnit * 2 + gap + 2, 2);
        }

        drawSteppedCursor(
          uiCtx,
          startX + bobX,
          0,
          cursorUnit,
          dist < 0.5 ? 1 : 0.75,
          theme.ink
        );

        uiCtx.fillStyle = theme.ink;
        uiCtx.fillText(label, startX + cursorUnit * 2 + gap, 1);
        uiCtx.restore();
      });
    };

    const animate = (nowMs) => {
      rafId = requestAnimationFrame(animate);
      const dt = Math.min((nowMs - prevMs) / 1000, 0.05);
      prevMs = nowMs;

      const speedMult = MOTION_MODES[motionModeRef.current].val;
      simTime += dt * speedMult;

      const theme = THEMES[themeIdxRef.current];
      const lerpAlpha = Math.min(1, dt * 6);
      targetBg.setHex(theme.bg);
      targetFog.setHex(theme.fog);
      targetLA.setHex(theme.lightA);
      targetLB.setHex(theme.lightB);
      targetOrbA.setHex(theme.orbA);
      targetOrbB.setHex(theme.orbB);

      scene3D.background.lerp(targetBg, lerpAlpha);
      scene3D.fog.color.lerp(targetFog, lerpAlpha);
      accentLightA.color.lerp(targetLA, lerpAlpha);
      accentLightB.color.lerp(targetLB, lerpAlpha);

      // Animate photobooth props
      for (let i = 0; i < floatingProps.length; i += 1) {
        const p = floatingProps[i];
        p.obj.position.y = p.baseY + Math.sin(simTime * p.bobSpeed + p.phase) * p.bobAmp;
        p.obj.rotation.x = p.baseRx + Math.sin(simTime * 0.5 + p.phase) * 0.08;
        p.obj.rotation.y = p.baseRy + simTime * p.spinSpeed;
        p.obj.rotation.z = p.baseRz + Math.cos(simTime * 0.45 + p.phase) * 0.06;
      }

      // Animate orbiting orbs
      for (let i = 0; i < orbs.length; i += 1) {
        const o = orbs[i];
        const a = simTime * o.speed + o.offset;
        const ox = Math.cos(a) * o.radiusX;
        const oy = Math.sin(a * 1.2) * o.radiusY + Math.sin(o.tilt) * ox * 0.3;
        const oz = Math.sin(a) * o.radiusZ - 2.4;
        o.group.position.set(ox, oy, oz);
        o.haloMat.color.lerp(o.isA ? targetOrbA : targetOrbB, lerpAlpha);
        o.haloMat.opacity = 0.6 + 0.24 * Math.sin(simTime * 2.2 + i);
      }

      // Smooth 3D mouse parallax
      const targetCamX = mouseRef.current.x * 0.85;
      const targetCamY = 1.6 - mouseRef.current.y * 0.45;
      camera3D.position.x += (targetCamX - camera3D.position.x) * Math.min(1, dt * 5);
      camera3D.position.y += (targetCamY - camera3D.position.y) * Math.min(1, dt * 5);
      camera3D.lookAt(mouseRef.current.x * 0.25, 0.1, -2.0);

      renderer.setRenderTarget(sceneRT);
      renderer.render(scene3D, camera3D);

      drawHud(nowMs, theme);
      uiTex.needsUpdate = true;

      postMat.uniforms.uTime.value = nowMs / 1000;
      postMat.uniforms.uBoot.value = Math.min(1, (nowMs - bootStartRef.current) / 450);
      postMat.uniforms.uBrightness.value = BRIGHT_LEVELS[brightLevelRef.current].val;
      postMat.uniforms.uScanStrength.value = SCAN_MODES[scanModeRef.current].val;

      renderer.setRenderTarget(null);
      renderer.render(postScene, postCam);
    };

    rafId = requestAnimationFrame(animate);

    return () => {
      cancelAnimationFrame(rafId);
      sceneRT.dispose();
      disposables.geos.forEach((g) => g.dispose());
      disposables.mats.forEach((m) => m.dispose());
      disposables.texs.forEach((t) => t.dispose());
      renderer.dispose();
    };
  }, []);

  const handleMouseMove = (e) => {
    const rect = containerRef.current?.getBoundingClientRect();
    if (!rect) return;
    const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    const ny = ((e.clientY - rect.top) / rect.height) * 2 - 1;
    mouseRef.current = {
      x: Math.max(-1, Math.min(1, nx)),
      y: Math.max(-1, Math.min(1, ny)),
    };
  };

  const handleWheel = (e) => {
    if (Math.abs(e.deltaY) < 8) return;
    const dir = e.deltaY > 0 ? 1 : -1;
    const next = (activeIdxRef.current + dir + 3) % 3;
    handleSelectIndex(next);
  };

  const handleKeyDown = (e) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      handleSelectIndex((activeIdxRef.current + 1) % 3);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      handleSelectIndex((activeIdxRef.current + 2) % 3);
    } else if (e.key === 'Enter' && document.activeElement !== inputRef.current) {
      e.preventDefault();
      menuActions[activeIdxRef.current]();
    }
  };

  if (webglFailed) {
    return (
      <section className="crt-home-fallback">
        <h1>Pixel Booth</h1>
        <input
          type="text"
          maxLength={18}
          value={nickname}
          onChange={(e) => onNicknameChange(e.target.value)}
          placeholder="YOUR NAME..."
          className="crt-nick-input"
        />
        <div className="crt-fallback-nav">
          <button type="button" onClick={onNewRoom}>
            &gt; New Room
          </button>
          <button type="button" onClick={onAbout}>
            &gt; About
          </button>
          <button type="button" onClick={onRoom}>
            &gt; Room
          </button>
        </div>
      </section>
    );
  }

  return (
    <section
      className="crt3d-stage"
      onMouseMove={handleMouseMove}
      onWheel={handleWheel}
      onKeyDown={handleKeyDown}
    >
      <div className="crt3d-tv-wrap">
        {/* Rabbit-Ear Antennas */}
        <div className="crt3d-antennas" aria-hidden="true">
          <div className="crt3d-antenna-base" />
          <span className="crt3d-antenna crt3d-antenna-l" />
          <span className="crt3d-antenna crt3d-antenna-r" />
        </div>

        {/* Walnut Wood-Grain CRT TV Cabinet */}
        <div className="crt3d-tv-cabinet">
          {/* Left: Champagne Bezel + 4:3 CRT Tube */}
          <div className="crt3d-screen-bay">
            <div className="crt3d-screen-inner" ref={containerRef}>
              <canvas
                ref={canvasRef}
                width={1024}
                height={768}
                className="crt3d-canvas"
                aria-label="Pixel Booth 3D CRT Home"
              />

              <div className="crt3d-overlay">
                <input
                  ref={inputRef}
                  type="text"
                  maxLength={18}
                  value={nickname}
                  onChange={(e) => {
                    playKeyClick();
                    onNicknameChange(e.target.value);
                  }}
                  onFocus={() => setNickFocused(true)}
                  onBlur={() => setNickFocused(false)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      menuActions[0]();
                    }
                  }}
                  aria-label="Nickname"
                  className="crt3d-nick-hit"
                />

                <button
                  type="button"
                  className="crt3d-hit-btn crt3d-hit-0"
                  onMouseEnter={() => handleSelectIndex(0)}
                  onFocus={() => handleSelectIndex(0)}
                  onClick={menuActions[0]}
                >
                  New Room
                </button>

                <button
                  type="button"
                  className="crt3d-hit-btn crt3d-hit-1"
                  onMouseEnter={() => handleSelectIndex(1)}
                  onFocus={() => handleSelectIndex(1)}
                  onClick={menuActions[1]}
                >
                  About
                </button>

                <button
                  type="button"
                  className="crt3d-hit-btn crt3d-hit-2"
                  onMouseEnter={() => handleSelectIndex(2)}
                  onFocus={() => handleSelectIndex(2)}
                  onClick={menuActions[2]}
                >
                  Room
                </button>
              </div>
            </div>
          </div>

          {/* Right: Retro TV Control Panel (Knobs, Hardware Buttons, Speaker Grille) */}
          <aside className="crt3d-tv-panel" aria-label="TV Controls">
            <div className="tv-knob-group">
              <button
                type="button"
                className="tv-knob knob-main"
                onClick={handleCycleTheme}
                title={`Theme: ${THEMES[themeIdx].name}`}
                style={{ transform: `rotate(${themeIdx * 90 - 45}deg)` }}
                aria-label={`Change TV theme (current: ${THEMES[themeIdx].name})`}
              >
                <span className="tv-knob-cap" />
                <span className="tv-knob-notch" />
              </button>
              <span className="tv-ctrl-label">THEME · {THEMES[themeIdx].name}</span>
            </div>

            <div className="tv-knob-row">
              <span className="tv-pilot-led" title="Power On" />
              <div className="tv-knob-group">
                <button
                  type="button"
                  className="tv-knob knob-sub"
                  onClick={handleCycleBright}
                  title={`Brightness: ${BRIGHT_LEVELS[brightLevel].label}`}
                  style={{ transform: `rotate(${(brightLevel - 1) * 45}deg)` }}
                  aria-label={`Change brightness (current: ${BRIGHT_LEVELS[brightLevel].label})`}
                >
                  <span className="tv-knob-cap" />
                  <span className="tv-knob-notch" />
                </button>
                <span className="tv-ctrl-label">BRIGHT · {BRIGHT_LEVELS[brightLevel].label}</span>
              </div>
            </div>

            <div className="tv-hw-buttons">
              <button
                type="button"
                className="tv-hw-btn"
                onClick={handleToggleMute}
                title="Toggle sound effects"
              >
                <span className={`hw-led ${!muted ? 'on' : ''}`} />
                <span>SFX</span>
              </button>

              <button
                type="button"
                className="tv-hw-btn"
                onClick={handleCycleScan}
                title={`Scanlines: ${SCAN_MODES[scanMode].label}`}
              >
                <span className={`hw-led ${scanMode !== 2 ? 'on' : ''}`} />
                <span>SCAN</span>
              </button>

              <button
                type="button"
                className="tv-hw-btn"
                onClick={handleCycleMotion}
                title={`3D Motion: ${MOTION_MODES[motionMode].label}`}
              >
                <span className={`hw-led ${motionMode !== 2 ? 'on' : ''}`} />
                <span>SPIN</span>
              </button>

              <button
                type="button"
                className="tv-hw-btn tv-hw-pwr"
                onClick={handleReplayPower}
                title="Replay CRT warm-up"
              >
                <span className="hw-led on pwr" />
                <span>PWR</span>
              </button>
            </div>

            <div className="tv-speaker-louver" aria-hidden="true" />
            <div className="tv-brand-badge">PIXEL-VISION 2000</div>
          </aside>
        </div>

        {/* Molded TV Feet */}
        <div className="crt3d-tv-feet" aria-hidden="true">
          <span className="tv-foot" />
          <span className="tv-foot" />
        </div>
      </div>
    </section>
  );
}
