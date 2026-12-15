import { useCallback, useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import {
  isSfxMuted,
  playKeyClick,
  playPs2Confirm,
  playPs2Hover,
  setSfxMuted,
} from './sound.js';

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
  uniform vec2 uResolution;

  varying vec2 vUv;

  float roundedBoxSDF(vec2 p, vec2 b, float r) {
    vec2 q = abs(p) - b + r;
    return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
  }

  void main() {
    // Centered coordinates in [-1, 1]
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

    // Subtle dark satin bezel & warm inner rim highlight
    vec3 bezelColor = vec3(0.055, 0.068, 0.082);
    float rimHighlight = smoothstep(0.04, 0.0, abs(tubeDist - 0.015)) * 0.18;
    bezelColor += vec3(0.14, 0.18, 0.16) * rimHighlight;

    if (tubeMask <= 0.001 || cuv.x < 0.0 || cuv.x > 1.0 || cuv.y < 0.0 || cuv.y > 1.0) {
      gl_FragColor = vec4(bezelColor, 1.0);
      return;
    }

    // Radial chromatic aberration (RGB phosphor subpixel fringing)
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

    // Composite 3D PS2 background + crisp pixel HUD
    vec3 col = mix(sceneCol, uiRgb, clamp(uiAlpha, 0.0, 1.0));

    // Gentle horizontal scanlines + fine RGB phosphor triad grid
    float scan = 0.94 + 0.06 * sin(cuv.y * 768.0 * 3.14159);
    float triad = 0.96 + 0.04 * sin(cuv.x * 1024.0 * 1.5);
    col *= scan * triad;

    // Convex CRT glass specular reflection in top-left
    float glare = smoothstep(0.95, 0.05, length(distP - vec2(-0.48, 0.52))) * 0.14;
    col += vec3(0.88, 0.98, 0.90) * glare;

    // Warm, cozy CRT edge falloff (gentle, not dark/scary)
    float vig = smoothstep(1.52, 0.68, length(distP));
    col *= mix(0.68, 1.0, vig);

    // Warm-up glow boost during initial CRT beam expansion
    col += vec3(0.25, 0.45, 0.30) * (1.0 - bootEase) * 0.8;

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
  grad.addColorStop(0, 'rgba(245, 255, 240, 1.0)');
  grad.addColorStop(0.25, 'rgba(180, 255, 220, 0.75)');
  grad.addColorStop(0.6, 'rgba(120, 225, 195, 0.25)');
  grad.addColorStop(1, 'rgba(120, 225, 195, 0.0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.needsUpdate = true;
  return tex;
}

function drawSteppedCursor(ctx, x, y, unit, alpha) {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = '#182913';
  // Stepped 3-row pixel ">" arrow matching retro CRT look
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
  hasActiveRoom,
}) {
  const containerRef = useRef(null);
  const canvasRef = useRef(null);
  const inputRef = useRef(null);

  const [activeIdx, setActiveIdx] = useState(0);
  const [nickFocused, setNickFocused] = useState(false);
  const [muted, setMuted] = useState(() => isSfxMuted());
  const [webglFailed, setWebglFailed] = useState(false);

  // Refs synced to animation loop so Three.js never restarts on prop/state changes
  const activeIdxRef = useRef(activeIdx);
  const nicknameRef = useRef(nickname);
  const nickFocusedRef = useRef(nickFocused);
  const hasActiveRoomRef = useRef(hasActiveRoom);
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
    hasActiveRoomRef.current = hasActiveRoom;
  }, [hasActiveRoom]);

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

  const handleToggleMute = () => {
    const next = !muted;
    setMuted(next);
    setSfxMuted(next);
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

    // --- Pass 1: 3D PS2 Crystal Towers & Orbiting Light Orbs ---
    const sceneRT = new THREE.WebGLRenderTarget(WIDTH, HEIGHT, {
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
    });

    const scene3D = new THREE.Scene();
    scene3D.background = new THREE.Color(0x9fd19c);
    scene3D.fog = new THREE.FogExp2(0x93c796, 0.044);

    const camera3D = new THREE.PerspectiveCamera(45, WIDTH / HEIGHT, 0.1, 100);
    camera3D.position.set(0, 2.2, 10.5);
    camera3D.lookAt(0, 0.3, 0);

    const hemiLight = new THREE.HemisphereLight(0xf0ffe8, 0x35604d, 1.35);
    scene3D.add(hemiLight);

    const dirLight = new THREE.DirectionalLight(0xe4fff8, 1.15);
    dirLight.position.set(5, 9, 7);
    scene3D.add(dirLight);

    const accentLightA = new THREE.PointLight(0x88f7d6, 2.4, 24);
    accentLightA.position.set(-4, 3, 4);
    scene3D.add(accentLightA);

    const accentLightB = new THREE.PointLight(0xc8ffb8, 2.0, 24);
    accentLightB.position.set(4, -1, 5);
    scene3D.add(accentLightB);

    // PS2-style translucent crystal pillars arranged in depth
    const pillars = [];
    const pillarGeo = new THREE.BoxGeometry(0.95, 4.2, 0.95);
    const pillarEdgesGeo = new THREE.EdgesGeometry(pillarGeo);
    const pillarMat = new THREE.MeshPhongMaterial({
      color: 0xcfffe0,
      emissive: 0x2f684e,
      emissiveIntensity: 0.32,
      specular: 0xffffff,
      shininess: 110,
      transparent: true,
      opacity: 0.44,
    });
    const edgeMat = new THREE.LineBasicMaterial({
      color: 0xeaffea,
      transparent: true,
      opacity: 0.38,
    });

    const gridCols = 6;
    const gridRows = 5;
    for (let r = 0; r < gridRows; r += 1) {
      for (let c = 0; c < gridCols; c += 1) {
        const px = (c - (gridCols - 1) / 2) * 2.5 + (r % 2 === 0 ? 0.5 : -0.5);
        const pz = -r * 2.7 + 1.5;
        // Leave a slight open corridor down the middle
        if (Math.abs(px) < 1.1 && r < 2) continue;

        const mesh = new THREE.Mesh(pillarGeo, pillarMat);
        const edges = new THREE.LineSegments(pillarEdgesGeo, edgeMat);
        mesh.add(edges);

        const baseY = -2.4 - r * 0.18 + Math.sin(c * 1.4 + r) * 0.45;
        const scaleH = 0.7 + ((c * 3 + r * 5) % 5) * 0.16;
        mesh.scale.set(1, scaleH, 1);
        mesh.position.set(px, baseY, pz);
        scene3D.add(mesh);
        pillars.push({
          mesh,
          baseY,
          phase: c * 0.75 + r * 1.15,
          speed: 0.65 + ((c + r) % 3) * 0.18,
        });
      }
    }

    // Orbiting PS2 light orbs + soft sprite halos
    const orbGlowTex = createOrbGlowTexture();
    const orbGeo = new THREE.SphereGeometry(0.16, 16, 16);
    const orbMat = new THREE.MeshBasicMaterial({ color: 0xf4ffea });
    const orbs = [];
    for (let i = 0; i < 7; i += 1) {
      const group = new THREE.Group();
      const core = new THREE.Mesh(orbGeo, orbMat);
      const spriteMat = new THREE.SpriteMaterial({
        map: orbGlowTex,
        color: i % 2 === 0 ? 0xd8fff0 : 0xe9ffbe,
        transparent: true,
        opacity: 0.85,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const halo = new THREE.Sprite(spriteMat);
      halo.scale.set(1.75, 1.75, 1);
      group.add(core);
      group.add(halo);
      scene3D.add(group);
      orbs.push({
        group,
        haloMat: spriteMat,
        radiusX: 2.8 + (i % 3) * 1.15,
        radiusY: 1.25 + (i % 2) * 0.65,
        radiusZ: 2.2 + (i % 4) * 0.75,
        speed: 0.45 + i * 0.08,
        offset: (i * Math.PI * 2) / 7,
        tilt: (i - 3) * 0.18,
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
        uResolution: { value: new THREE.Vector2(WIDTH, HEIGHT) },
      },
    });
    const postMesh = new THREE.Mesh(postGeo, postMat);
    postScene.add(postMesh);

    let visualIdx = activeIdxRef.current;
    let rafId = 0;
    const startMs = performance.now();
    let prevMs = startMs;

    const drawHud = (elapsedSec) => {
      uiCtx.clearRect(0, 0, WIDTH, HEIGHT);

      // 1. Title across top (wide enough to bow visibly along CRT curvature)
      uiCtx.save();
      uiCtx.textAlign = 'center';
      uiCtx.textBaseline = 'middle';
      uiCtx.font = '700 84px "Silkscreen", monospace';
      uiCtx.fillStyle = 'rgba(235, 255, 224, 0.45)';
      uiCtx.fillText('Pixel Booth', WIDTH / 2 + 4, 118 + 4);
      uiCtx.fillStyle = '#182913';
      uiCtx.fillText('Pixel Booth', WIDTH / 2, 118);
      uiCtx.restore();

      // 2. Middle free space: Nickname input box
      const boxW = 400;
      const boxH = 60;
      const boxX = (WIDTH - boxW) / 2;
      const boxY = 304;
      const focused = nickFocusedRef.current;

      uiCtx.save();
      uiCtx.textAlign = 'center';
      uiCtx.textBaseline = 'middle';
      uiCtx.font = '700 18px "Silkscreen", monospace';
      uiCtx.fillStyle = '#203819';
      uiCtx.fillText('NICKNAME', WIDTH / 2, boxY - 22);

      // Pixel drop shadow
      uiCtx.fillStyle = 'rgba(24, 41, 19, 0.36)';
      uiCtx.fillRect(boxX + 5, boxY + 5, boxW, boxH);

      // Box background & border
      uiCtx.fillStyle = focused
        ? 'rgba(244, 255, 236, 0.92)'
        : 'rgba(230, 248, 218, 0.80)';
      uiCtx.fillRect(boxX, boxY, boxW, boxH);
      uiCtx.strokeStyle = '#182913';
      uiCtx.lineWidth = focused ? 5 : 4;
      uiCtx.strokeRect(boxX, boxY, boxW, boxH);

      // Typed text + blinking block cursor
      const rawNick = nicknameRef.current || '';
      const blinkOn = Math.floor(elapsedSec * 2.2) % 2 === 0;
      uiCtx.font = '700 28px "Silkscreen", monospace';
      if (rawNick.length > 0) {
        uiCtx.fillStyle = '#182913';
        const displayStr = focused && blinkOn ? `${rawNick}_` : rawNick;
        uiCtx.fillText(displayStr, WIDTH / 2, boxY + boxH / 2 + 2, boxW - 28);
      } else {
        uiCtx.fillStyle = focused ? '#2a4621' : 'rgba(24, 41, 19, 0.45)';
        const placeholder = focused && blinkOn ? '_' : 'YOUR NAME...';
        uiCtx.fillText(placeholder, WIDTH / 2, boxY + boxH / 2 + 2, boxW - 28);
      }
      uiCtx.restore();

      // 3. Bottom Vertical Receding Carousel Menu
      const items = [
        'New Room',
        'About',
        hasActiveRoomRef.current ? 'Room \u25CF' : 'Room',
      ];
      // Row Y positions aligned with invisible DOM hitboxes
      const rowY = [498, 566, 620];
      const targetIdx = activeIdxRef.current;

      // Smooth spring interpolation toward hovered/selected item
      visualIdx += (targetIdx - visualIdx) * 0.18;

      items.forEach((label, idx) => {
        const dist = Math.abs(idx - visualIdx);
        const t = Math.min(dist, 2);
        // Smooth scale & perspective compression matching reference photo
        const scale =
          t <= 1 ? 1.12 - t * 0.34 : 0.78 - (t - 1) * 0.22;
        const scaleY = scale * (1 - t * 0.06);
        const alpha =
          t <= 1 ? 1.0 - t * 0.28 : 0.72 - (t - 1) * 0.22;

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

        // Subtle phosphor halo on active item
        if (dist < 0.4) {
          uiCtx.fillStyle = 'rgba(235, 255, 224, 0.55)';
          uiCtx.fillText(label, startX + cursorUnit * 2 + gap + 2, 2);
        }

        drawSteppedCursor(
          uiCtx,
          startX + bobX,
          0,
          cursorUnit,
          dist < 0.5 ? 1 : 0.75
        );

        uiCtx.fillStyle = '#182913';
        uiCtx.fillText(label, startX + cursorUnit * 2 + gap, 1);
        uiCtx.restore();
      });
    };

    const animate = (nowMs) => {
      rafId = requestAnimationFrame(animate);
      const elapsedSec = (nowMs - startMs) / 1000;
      const dt = Math.min((nowMs - prevMs) / 1000, 0.05);
      prevMs = nowMs;

      // Update PS2 pillars
      for (let i = 0; i < pillars.length; i += 1) {
        const p = pillars[i];
        p.mesh.position.y = p.baseY + Math.sin(elapsedSec * p.speed + p.phase) * 0.35;
      }

      // Update orbiting PS2 orbs
      for (let i = 0; i < orbs.length; i += 1) {
        const o = orbs[i];
        const a = elapsedSec * o.speed + o.offset;
        const ox = Math.cos(a) * o.radiusX;
        const oy = Math.sin(a * 1.2) * o.radiusY + Math.sin(o.tilt) * ox * 0.3;
        const oz = Math.sin(a) * o.radiusZ - 2.2;
        o.group.position.set(ox, oy, oz);
        o.haloMat.opacity = 0.65 + 0.25 * Math.sin(elapsedSec * 2.2 + i);
      }

      // Subtle light motion
      accentLightA.position.x = -4 + Math.sin(elapsedSec * 0.5) * 1.5;
      accentLightB.position.y = -0.5 + Math.cos(elapsedSec * 0.45) * 1.2;

      // Smooth 3D mouse parallax
      const targetCamX = mouseRef.current.x * 0.85;
      const targetCamY = 2.1 - mouseRef.current.y * 0.45;
      camera3D.position.x += (targetCamX - camera3D.position.x) * Math.min(1, dt * 5);
      camera3D.position.y += (targetCamY - camera3D.position.y) * Math.min(1, dt * 5);
      camera3D.lookAt(mouseRef.current.x * 0.25, 0.2, -2);

      // Render 3D scene -> offscreen target
      renderer.setRenderTarget(sceneRT);
      renderer.render(scene3D, camera3D);

      // Update HUD texture
      drawHud(elapsedSec);
      uiTex.needsUpdate = true;

      // Render CRT barrel shader -> canvas
      postMat.uniforms.uTime.value = elapsedSec;
      postMat.uniforms.uBoot.value = Math.min(1, elapsedSec / 0.45);
      renderer.setRenderTarget(null);
      renderer.render(postScene, postCam);
    };

    rafId = requestAnimationFrame(animate);

    return () => {
      cancelAnimationFrame(rafId);
      sceneRT.dispose();
      uiTex.dispose();
      orbGlowTex.dispose();
      pillarGeo.dispose();
      pillarEdgesGeo.dispose();
      pillarMat.dispose();
      edgeMat.dispose();
      orbGeo.dispose();
      orbMat.dispose();
      orbs.forEach((o) => o.haloMat.dispose());
      postGeo.dispose();
      postMat.dispose();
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

  // Fallback if WebGL is unavailable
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
            &gt; {hasActiveRoom ? 'Room ●' : 'Room'}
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
      <div className="crt3d-frame" ref={containerRef}>
        <canvas
          ref={canvasRef}
          width={1024}
          height={768}
          className="crt3d-canvas"
          aria-label="Pixel Booth 3D CRT Home"
        />

        <div className="crt3d-overlay">
          {/* Nickname input positioned over the WebGL-rendered center box */}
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

          {/* 3 invisible hitboxes aligned with the barrel-distorted carousel rows */}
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
            {hasActiveRoom ? 'Room (Active)' : 'Room'}
          </button>

          <button
            type="button"
            className="crt3d-sfx-btn"
            onClick={handleToggleMute}
            title="Toggle sound effects"
          >
            {muted ? 'SFX OFF' : 'SFX ON'}
          </button>
        </div>
      </div>
    </section>
  );
}
