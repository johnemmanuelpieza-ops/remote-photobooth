import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Copy,
  Download,
  RotateCw,
  Sparkles,
  Sticker,
  Trash2,
  Upload,
  X,
  ZoomIn,
  ZoomOut,
} from './icons.jsx';
import FilterDropdown from './FilterDropdown.jsx';
import { PHOTO_FILTERS, drawFilteredImage } from './filters.js';
import {
  STICKER_ASSETS,
  STICKER_CATEGORIES,
  getStickerById,
  stickerToDataUri,
} from './stickers.js';

const STRIP_THEMES = [
  { id: 'blush', label: 'Blush', bg: '#ffd9ea', text: '#6b1d45', border: '#f48fb1', flowers: true },
  { id: 'milk', label: 'Milk', bg: '#ffffff', text: '#6b1d45', border: '#f7b2cf', flowers: true },
  { id: 'berry', label: 'Berry', bg: '#ff9ec7', text: '#ffffff', border: '#e85b95', flowers: true },
  { id: 'peach', label: 'Peach', bg: '#ffe8dc', text: '#7a3040', border: '#f5b8a3', flowers: false },
  { id: 'lilac', label: 'Lilac', bg: '#f3e5ff', text: '#57256b', border: '#d3aef5', flowers: true },
  { id: 'mint', label: 'Mint', bg: '#e6faef', text: '#1f593c', border: '#a5dec0', flowers: false },
];

const BORDER_STYLES = {
  slim: { padX: 24, padTop: 24, gap: 14, footer: 84 },
  classic: { padX: 36, padTop: 36, gap: 20, footer: 104 },
  polaroid: { padX: 46, padTop: 46, gap: 24, footer: 130 },
};

const FULLSCREEN_ZOOMS = [1, 1.3, 1.6, 1.9];

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

function formatDateStamp() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}.${m}.${d}`;
}

function drawRoundedRectPath(ctx, x, y, w, h, r) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function drawCanvasFlower(ctx, cx, cy, petalR, petalColor, centerColor) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.fillStyle = petalColor;
  for (let i = 0; i < 5; i += 1) {
    ctx.save();
    ctx.rotate((i * Math.PI * 2) / 5);
    ctx.beginPath();
    ctx.ellipse(0, -petalR * 0.9, petalR * 0.58, petalR * 0.85, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  ctx.fillStyle = centerColor;
  ctx.beginPath();
  ctx.arc(0, 0, petalR * 0.52, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawNameTag(ctx, label, x, y, alignRight = false) {
  if (!label) return;
  ctx.save();
  ctx.font = '600 18px "Fredoka", system-ui, sans-serif';
  const paddingX = 14;
  const boxH = 30;
  const textW = ctx.measureText(label).width;
  const boxW = textW + paddingX * 2;
  const boxX = alignRight ? x - boxW : x;
  const boxY = y - boxH;

  drawRoundedRectPath(ctx, boxX, boxY, boxW, boxH, 15);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
  ctx.fill();
  ctx.strokeStyle = '#f48fb1';
  ctx.lineWidth = 2.5;
  ctx.stroke();

  ctx.fillStyle = '#6b1d45';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, boxX + paddingX, boxY + boxH / 2 + 1);
  ctx.restore();
}

async function processCustomStickerFile(file, roundCrop) {
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await loadImage(objectUrl);
    const maxDim = 320;
    let outW;
    let outH;

    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');

    if (roundCrop) {
      outW = 240;
      outH = 240;
      canvas.width = outW;
      canvas.height = outH;
      const side = Math.min(img.width, img.height);
      const sx = (img.width - side) / 2;
      const sy = (img.height - side) / 2;

      ctx.save();
      ctx.beginPath();
      ctx.arc(outW / 2, outH / 2, outW / 2 - 4, 0, Math.PI * 2);
      ctx.fillStyle = '#ffffff';
      ctx.fill();
      ctx.lineWidth = 5;
      ctx.strokeStyle = '#f48fb1';
      ctx.stroke();
      ctx.restore();

      ctx.save();
      ctx.beginPath();
      ctx.arc(outW / 2, outH / 2, outW / 2 - 12, 0, Math.PI * 2);
      ctx.clip();
      ctx.drawImage(img, sx, sy, side, side, 12, 12, outW - 24, outH - 24);
      ctx.restore();
    } else {
      const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
      outW = Math.max(32, Math.round(img.width * scale));
      outH = Math.max(32, Math.round(img.height * scale));
      canvas.width = outW;
      canvas.height = outH;
      ctx.drawImage(img, 0, 0, outW, outH);
    }

    let dataUrl = canvas.toDataURL('image/png');
    if (dataUrl.length > 260_000) {
      dataUrl = canvas.toDataURL('image/webp', 0.86);
    }

    const baseName = (file.name || 'Custom').replace(/\.[^.]+$/, '').trim().slice(0, 18) || 'Custom';
    return {
      id: `custom-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
      name: baseName,
      dataUrl,
      width: outW,
      height: outH,
    };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export default function PhotoStrip({
  frames,
  localName = 'You',
  remoteName = 'Friend',
  stripFilter: controlledStripFilter,
  onStripFilterChange,
  placedStickers: controlledStickers,
  onStickerAdd,
  onStickerUpdate,
  onStickerDelete,
  onStickersClear,
  customStickers: controlledCustomStickers,
  onCustomStickerAdd,
  onCustomStickerDelete,
  peerCursor = null,
  onCursorMove,
}) {
  const [themeId, setThemeId] = useState('blush');
  const [borderStyle, setBorderStyle] = useState('classic');
  const [caption, setCaption] = useState('Bunny Booth');
  const [showDate, setShowDate] = useState(true);
  const [showNames, setShowNames] = useState(true);
  const [localStripFilter, setLocalStripFilter] = useState('per-shot');
  const [stickerCategory, setStickerCategory] = useState('hats');
  const [localStickers, setLocalStickers] = useState([]);
  const [localCustomStickers, setLocalCustomStickers] = useState([]);
  const [roundCrop, setRoundCrop] = useState(true);
  const [customUploadError, setCustomUploadError] = useState('');
  const [selectedStickerUid, setSelectedStickerUid] = useState(null);
  const [activeGestureUid, setActiveGestureUid] = useState(null);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [zoomIdx, setZoomIdx] = useState(0);
  const [stripSize, setStripSize] = useState({ width: 720, height: 1100 });
  const [stripUrl, setStripUrl] = useState('');

  const stageRef = useRef(null);
  const gestureRef = useRef(null);
  const fileInputRef = useRef(null);

  const stripFilter =
    controlledStripFilter !== undefined ? controlledStripFilter : localStripFilter;
  const placedStickers =
    controlledStickers !== undefined ? controlledStickers : localStickers;
  const customStickers =
    controlledCustomStickers !== undefined ? controlledCustomStickers : localCustomStickers;
  const zoom = FULLSCREEN_ZOOMS[zoomIdx];

  const stripFilterOptions = useMemo(
    () => [
      {
        id: 'per-shot',
        label: 'Per-Shot',
        swatch: 'conic-gradient(#ffb8d6, #ffe28a, #a5dec0, #ffb8d6)',
      },
      ...PHOTO_FILTERS,
    ],
    []
  );

  const handleStripFilterSelect = (nextId) => {
    if (onStripFilterChange) {
      onStripFilterChange(nextId);
    } else {
      setLocalStripFilter(nextId);
    }
  };

  useEffect(() => {
    if (!isFullscreen) return undefined;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        setIsFullscreen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isFullscreen]);

  useEffect(() => {
    if (!frames || frames.length === 0) {
      setStripUrl('');
      return undefined;
    }

    let cancelled = false;

    async function renderStrip() {
      const theme = STRIP_THEMES.find((t) => t.id === themeId) || STRIP_THEMES[0];
      const spacing = BORDER_STYLES[borderStyle] || BORDER_STYLES.classic;
      const normalizedFrames = frames
        .filter(Boolean)
        .map((f) =>
          typeof f === 'string'
            ? { src: f, filterId: 'none' }
            : { src: f.src, filterId: f.filterId || 'none' }
        );
      if (normalizedFrames.length === 0) return;

      const images = await Promise.all(normalizedFrames.map((f) => loadImage(f.src)));
      if (cancelled) return;

      const stripWidth = 720;
      const photoWidth = stripWidth - spacing.padX * 2;
      const sampleImg = images[0];
      const aspect = sampleImg.height / sampleImg.width;
      const photoHeight = Math.round(photoWidth * aspect);

      const stripHeight =
        spacing.padTop +
        images.length * photoHeight +
        (images.length - 1) * spacing.gap +
        spacing.footer;

      const canvas = document.createElement('canvas');
      canvas.width = stripWidth;
      canvas.height = stripHeight;
      const ctx = canvas.getContext('2d');

      ctx.fillStyle = theme.bg;
      ctx.fillRect(0, 0, stripWidth, stripHeight);

      ctx.strokeStyle = theme.border;
      ctx.lineWidth = 6;
      ctx.strokeRect(3, 3, stripWidth - 6, stripHeight - 6);

      images.forEach((img, index) => {
        const y = spacing.padTop + index * (photoHeight + spacing.gap);
        const effectiveFilterId =
          stripFilter === 'per-shot' ? normalizedFrames[index].filterId : stripFilter;

        ctx.save();
        drawRoundedRectPath(ctx, spacing.padX, y, photoWidth, photoHeight, 16);
        ctx.clip();
        drawFilteredImage(ctx, img, spacing.padX, y, photoWidth, photoHeight, effectiveFilterId);
        ctx.restore();

        drawRoundedRectPath(ctx, spacing.padX, y, photoWidth, photoHeight, 16);
        ctx.strokeStyle = theme.border;
        ctx.lineWidth = 3;
        ctx.stroke();

        if (showNames) {
          const tagY = y + photoHeight - 10;
          drawNameTag(ctx, localName || 'You', spacing.padX + 12, tagY, false);
          drawNameTag(ctx, remoteName || 'Friend', spacing.padX + photoWidth - 12, tagY, true);
        }
      });

      if (theme.flowers) {
        const petalCol = theme.id === 'milk' ? '#ffb8d6' : '#ffffff';
        const centerCol = '#ffe28a';
        const footerY = stripHeight - spacing.footer * 0.5;
        drawCanvasFlower(ctx, spacing.padX + 26, footerY, 11, petalCol, centerCol);
        drawCanvasFlower(ctx, stripWidth - spacing.padX - 26, footerY, 11, petalCol, centerCol);
      }

      const footerTop = stripHeight - spacing.footer;
      const trimmedCaption = caption.trim();
      ctx.fillStyle = theme.text;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      if (trimmedCaption && showDate) {
        ctx.font = '700 28px "Fredoka", system-ui, sans-serif';
        ctx.fillText(
          trimmedCaption,
          stripWidth / 2,
          footerTop + spacing.footer * 0.38,
          photoWidth - 96
        );
        ctx.globalAlpha = 0.78;
        ctx.font = '600 18px "Quicksand", system-ui, sans-serif';
        ctx.fillText(formatDateStamp(), stripWidth / 2, footerTop + spacing.footer * 0.72);
        ctx.globalAlpha = 1;
      } else if (trimmedCaption) {
        ctx.font = '700 30px "Fredoka", system-ui, sans-serif';
        ctx.fillText(
          trimmedCaption,
          stripWidth / 2,
          footerTop + spacing.footer * 0.5,
          photoWidth - 96
        );
      } else if (showDate) {
        ctx.globalAlpha = 0.85;
        ctx.font = '600 20px "Quicksand", system-ui, sans-serif';
        ctx.fillText(formatDateStamp(), stripWidth / 2, footerTop + spacing.footer * 0.5);
        ctx.globalAlpha = 1;
      }

      if (!cancelled) {
        setStripSize({ width: stripWidth, height: stripHeight });
        setStripUrl(canvas.toDataURL('image/png'));
      }
    }

    renderStrip();
    return () => {
      cancelled = true;
    };
  }, [frames, themeId, borderStyle, caption, showDate, showNames, localName, remoteName, stripFilter]);

  const resolveStickerAsset = (stickerId) => {
    const custom = customStickers.find((c) => c.id === stickerId);
    if (custom) {
      return {
        src: custom.dataUrl,
        name: custom.name || 'Custom',
        width: custom.width || 200,
        height: custom.height || 200,
      };
    }
    const builtIn = getStickerById(stickerId);
    return {
      src: stickerToDataUri(builtIn.svg),
      name: builtIn.name,
      width: builtIn.width,
      height: builtIn.height,
    };
  };

  const emitStickerUpdate = (uid, patch, forceImmediate = false) => {
    if (onStickerUpdate) {
      onStickerUpdate(uid, patch, forceImmediate);
    } else {
      setLocalStickers((prev) =>
        prev.map((s) => (s.uid === uid ? { ...s, ...patch } : s))
      );
    }
  };

  const handleAddSticker = (stickerId) => {
    const uid = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const offset = ((placedStickers.length % 5) - 2) * 0.04;
    const x = Math.min(0.85, Math.max(0.15, 0.5 + offset));
    const y = Math.min(0.85, Math.max(0.15, 0.28 + (placedStickers.length % 4) * 0.14));
    const newSticker = { uid, stickerId, x, y, scale: 1, rotation: 0 };

    if (onStickerAdd) {
      onStickerAdd(newSticker);
    } else {
      setLocalStickers((prev) => [...prev, newSticker]);
    }
    setSelectedStickerUid(uid);
  };

  const handleCustomUploadChange = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setCustomUploadError('');

    try {
      const customSticker = await processCustomStickerFile(file, roundCrop);
      if (onCustomStickerAdd) {
        onCustomStickerAdd(customSticker);
      } else {
        setLocalCustomStickers((prev) => [...prev, customSticker].slice(-16));
      }
      handleAddSticker(customSticker.id);
    } catch {
      setCustomUploadError('Could not load that image. Try a PNG or JPG.');
    }
  };

  const handleRemoveCustomSticker = (e, id) => {
    e.stopPropagation();
    if (onCustomStickerDelete) {
      onCustomStickerDelete(id);
    } else {
      setLocalCustomStickers((prev) => prev.filter((c) => c.id !== id));
    }
  };

  const duplicateSticker = (uid) => {
    const target = placedStickers.find((s) => s.uid === uid);
    if (!target) return;
    const nextUid = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const copy = {
      ...target,
      uid: nextUid,
      x: Math.min(0.92, target.x + 0.06),
      y: Math.min(0.92, target.y + 0.05),
    };
    if (onStickerAdd) {
      onStickerAdd(copy);
    } else {
      setLocalStickers((prev) => [...prev, copy]);
    }
    setSelectedStickerUid(nextUid);
  };

  const deleteSticker = (uid) => {
    if (onStickerDelete) {
      onStickerDelete(uid);
    } else {
      setLocalStickers((prev) => prev.filter((s) => s.uid !== uid));
    }
    if (selectedStickerUid === uid) {
      setSelectedStickerUid(null);
    }
  };

  const clearAllStickers = () => {
    if (onStickersClear) {
      onStickersClear();
    } else {
      setLocalStickers([]);
    }
    setSelectedStickerUid(null);
  };

  const handleBodyPointerDown = (e, uid) => {
    e.stopPropagation();
    e.preventDefault();
    setSelectedStickerUid(uid);
    const stageEl = stageRef.current;
    const targetSticker = placedStickers.find((s) => s.uid === uid);
    if (!stageEl || !targetSticker) return;

    const rect = stageEl.getBoundingClientRect();
    e.currentTarget.setPointerCapture?.(e.pointerId);
    setActiveGestureUid(uid);
    gestureRef.current = {
      mode: 'move',
      uid,
      startX: e.clientX,
      startY: e.clientY,
      origX: targetSticker.x,
      origY: targetSticker.y,
      rectW: rect.width || 1,
      rectH: rect.height || 1,
      lastPatch: { x: targetSticker.x, y: targetSticker.y },
    };
  };

  const handleResizePointerDown = (e, uid) => {
    e.stopPropagation();
    e.preventDefault();
    setSelectedStickerUid(uid);
    const stageEl = stageRef.current;
    const targetSticker = placedStickers.find((s) => s.uid === uid);
    if (!stageEl || !targetSticker) return;

    const rect = stageEl.getBoundingClientRect();
    const cx = rect.left + targetSticker.x * rect.width;
    const cy = rect.top + targetSticker.y * rect.height;
    const startDist = Math.max(12, Math.hypot(e.clientX - cx, e.clientY - cy));

    e.currentTarget.setPointerCapture?.(e.pointerId);
    setActiveGestureUid(uid);
    gestureRef.current = {
      mode: 'resize',
      uid,
      cx,
      cy,
      startDist,
      origScale: targetSticker.scale || 1,
      lastPatch: { scale: targetSticker.scale || 1 },
    };
  };

  const handleRotatePointerDown = (e, uid) => {
    e.stopPropagation();
    e.preventDefault();
    setSelectedStickerUid(uid);
    const stageEl = stageRef.current;
    const targetSticker = placedStickers.find((s) => s.uid === uid);
    if (!stageEl || !targetSticker) return;

    const rect = stageEl.getBoundingClientRect();
    const cx = rect.left + targetSticker.x * rect.width;
    const cy = rect.top + targetSticker.y * rect.height;
    const startAngle = Math.atan2(e.clientY - cy, e.clientX - cx);

    e.currentTarget.setPointerCapture?.(e.pointerId);
    setActiveGestureUid(uid);
    gestureRef.current = {
      mode: 'rotate',
      uid,
      cx,
      cy,
      startAngle,
      origRotation: targetSticker.rotation || 0,
      lastPatch: { rotation: targetSticker.rotation || 0 },
    };
  };

  const handleGesturePointerMove = (e, uid) => {
    const g = gestureRef.current;
    if (!g || g.uid !== uid) return;

    if (stageRef.current && onCursorMove) {
      const rect = stageRef.current.getBoundingClientRect();
      onCursorMove({
        x: Math.min(1, Math.max(0, (e.clientX - rect.left) / (rect.width || 1))),
        y: Math.min(1, Math.max(0, (e.clientY - rect.top) / (rect.height || 1))),
        active: true,
      });
    }

    if (g.mode === 'move') {
      const dx = (e.clientX - g.startX) / g.rectW;
      const dy = (e.clientY - g.startY) / g.rectH;
      const nextX = Number(Math.min(0.96, Math.max(0.04, g.origX + dx)).toFixed(4));
      const nextY = Number(Math.min(0.97, Math.max(0.03, g.origY + dy)).toFixed(4));
      const patch = { x: nextX, y: nextY };
      g.lastPatch = patch;
      emitStickerUpdate(uid, patch, false);
    } else if (g.mode === 'resize') {
      const currDist = Math.hypot(e.clientX - g.cx, e.clientY - g.cy);
      const nextScale = Number(
        Math.min(2.6, Math.max(0.25, g.origScale * (currDist / g.startDist))).toFixed(3)
      );
      const patch = { scale: nextScale };
      g.lastPatch = patch;
      emitStickerUpdate(uid, patch, false);
    } else if (g.mode === 'rotate') {
      const currAngle = Math.atan2(e.clientY - g.cy, e.clientX - g.cx);
      const deltaDeg = ((currAngle - g.startAngle) * 180) / Math.PI;
      const nextRotation = Math.round(g.origRotation + deltaDeg);
      const patch = { rotation: nextRotation };
      g.lastPatch = patch;
      emitStickerUpdate(uid, patch, false);
    }
  };

  const handleGesturePointerUp = (e, uid) => {
    const g = gestureRef.current;
    if (!g || g.uid !== uid) return;
    emitStickerUpdate(uid, g.lastPatch, true);
    gestureRef.current = null;
    setActiveGestureUid(null);
  };

  const handleStagePointerMove = (e) => {
    if (!stageRef.current || !onCursorMove) return;
    const rect = stageRef.current.getBoundingClientRect();
    onCursorMove({
      x: Math.min(1, Math.max(0, (e.clientX - rect.left) / (rect.width || 1))),
      y: Math.min(1, Math.max(0, (e.clientY - rect.top) / (rect.height || 1))),
      active: true,
    });
  };

  const handleStagePointerLeave = () => {
    onCursorMove?.({ x: 0, y: 0, active: false });
  };

  const handleDownload = async () => {
    if (!stripUrl) return;
    let outputUrl = stripUrl;

    if (placedStickers.length > 0) {
      const exportCanvas = document.createElement('canvas');
      exportCanvas.width = stripSize.width;
      exportCanvas.height = stripSize.height;
      const ctx = exportCanvas.getContext('2d');

      const baseImg = await loadImage(stripUrl);
      ctx.drawImage(baseImg, 0, 0, stripSize.width, stripSize.height);

      for (const s of placedStickers) {
        const asset = resolveStickerAsset(s.stickerId);
        const stickerImg = await loadImage(asset.src);
        const drawW = stripSize.width * 0.22 * s.scale;
        const drawH = drawW * (asset.height / asset.width);
        ctx.save();
        ctx.translate(s.x * stripSize.width, s.y * stripSize.height);
        ctx.rotate((s.rotation * Math.PI) / 180);
        ctx.drawImage(stickerImg, -drawW / 2, -drawH / 2, drawW, drawH);
        ctx.restore();
      }
      outputUrl = exportCanvas.toDataURL('image/png');
    }

    const link = document.createElement('a');
    link.href = outputUrl;
    link.download = `bunny-booth-${formatDateStamp()}.png`;
    link.click();
  };

  if (!frames || frames.length === 0) return null;

  const visibleStickers = STICKER_ASSETS.filter((s) => s.category === stickerCategory);

  const renderInteractiveStage = (widthPx) =>
    stripUrl ? (
      <div
        ref={stageRef}
        className="strip-preview-stage"
        style={{ width: `${widthPx}px` }}
        onPointerDown={() => setSelectedStickerUid(null)}
        onPointerMove={handleStagePointerMove}
        onPointerLeave={handleStagePointerLeave}
      >
        <img
          src={stripUrl}
          alt="Photo strip preview"
          className="strip-preview-img"
          draggable={false}
        />

        {placedStickers.map((s) => {
          const asset = resolveStickerAsset(s.stickerId);
          const isSelected = s.uid === selectedStickerUid;
          const isDragging = s.uid === activeGestureUid;
          return (
            <div
              key={s.uid}
              className={`placed-sticker ${isSelected ? 'selected' : ''} ${
                isDragging ? 'dragging' : ''
              }`}
              style={{
                left: `${s.x * 100}%`,
                top: `${s.y * 100}%`,
                width: `${22 * s.scale}%`,
                transform: `translate(-50%, -50%) rotate(${s.rotation}deg)`,
              }}
              onPointerDown={(e) => handleBodyPointerDown(e, s.uid)}
              onPointerMove={(e) => handleGesturePointerMove(e, s.uid)}
              onPointerUp={(e) => handleGesturePointerUp(e, s.uid)}
            >
              <img src={asset.src} alt={asset.name} draggable={false} />

              {isSelected && (
                <>
                  <button
                    type="button"
                    className="sticker-rotate-handle"
                    onPointerDown={(e) => handleRotatePointerDown(e, s.uid)}
                    onPointerMove={(e) => handleGesturePointerMove(e, s.uid)}
                    onPointerUp={(e) => handleGesturePointerUp(e, s.uid)}
                    aria-label="Rotate sticker"
                    title="Drag to rotate"
                  >
                    <RotateCw size={11} />
                  </button>

                  {['nw', 'ne', 'sw', 'se'].map((corner) => (
                    <span
                      key={corner}
                      className={`sticker-resize-handle ${corner}`}
                      onPointerDown={(e) => handleResizePointerDown(e, s.uid)}
                      onPointerMove={(e) => handleGesturePointerMove(e, s.uid)}
                      onPointerUp={(e) => handleGesturePointerUp(e, s.uid)}
                      role="slider"
                      aria-label={`Resize sticker ${corner}`}
                      aria-valuenow={Math.round((s.scale || 1) * 100)}
                      title="Drag corner to resize"
                    />
                  ))}

                  <div
                    className="sticker-mini-actions"
                    onPointerDown={(e) => e.stopPropagation()}
                  >
                    <button
                      type="button"
                      className="sticker-mini-btn"
                      onClick={() => duplicateSticker(s.uid)}
                      aria-label="Duplicate sticker"
                      title="Duplicate"
                    >
                      <Copy size={11} />
                    </button>
                    <button
                      type="button"
                      className="sticker-mini-btn"
                      onClick={() => deleteSticker(s.uid)}
                      aria-label="Remove sticker"
                      title="Remove"
                    >
                      <X size={11} />
                    </button>
                  </div>
                </>
              )}
            </div>
          );
        })}

        {peerCursor?.active && (
          <div
            className="peer-strip-cursor"
            style={{
              left: `${peerCursor.x * 100}%`,
              top: `${peerCursor.y * 100}%`,
            }}
          >
            <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true">
              <path
                d="M4 3l7.2 17.5 2.7-6.4 6.4-2.7L4 3z"
                fill="#ff5c9f"
                stroke="#ffffff"
                strokeWidth="2.2"
                strokeLinejoin="round"
              />
            </svg>
            <span className="peer-cursor-tag">
              {peerCursor.name || remoteName || 'Friend'}
            </span>
          </div>
        )}
      </div>
    ) : null;

  const renderSettingsPanel = () => (
    <div className="strip-customizer">
      <div className="custom-group">
        <label>
          <Sparkles size={13} /> Photo Filter
        </label>
        <FilterDropdown
          value={stripFilter}
          onChange={handleStripFilterSelect}
          options={stripFilterOptions}
          ariaLabel="Photo strip filter"
          hint="Synced for both of you"
        />
      </div>

      <div className="custom-group">
        <div className="custom-group-header">
          <label>
            <Sticker size={13} /> Stickers
          </label>
          {placedStickers.length > 0 && (
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={clearAllStickers}
            >
              <Trash2 size={12} />
              <span>Clear All</span>
            </button>
          )}
        </div>

        <div className="sticker-tabs">
          {STICKER_CATEGORIES.map((cat) => (
            <button
              key={cat.id}
              type="button"
              className={`btn btn-sm ${stickerCategory === cat.id ? 'btn-primary' : 'btn-secondary'}`}
              onClick={() => setStickerCategory(cat.id)}
            >
              {cat.label}
            </button>
          ))}
        </div>

        {stickerCategory === 'custom' ? (
          <>
            <div className="custom-sticker-bar">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp,image/gif"
                onChange={handleCustomUploadChange}
                className="sr-only-input"
                aria-label="Upload custom sticker image"
              />
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => fileInputRef.current?.click()}
              >
                <Upload size={14} />
                <span>Upload Sticker</span>
              </button>
              <label className="checkbox-row custom-crop-toggle">
                <input
                  type="checkbox"
                  checked={roundCrop}
                  onChange={(e) => setRoundCrop(e.target.checked)}
                />
                <span>Round Cut</span>
              </label>
            </div>
            {customUploadError && <p className="custom-upload-err">{customUploadError}</p>}

            {customStickers.length === 0 ? (
              <p className="custom-empty-msg">
                Upload any photo or PNG to make cute stickers for your strip!
              </p>
            ) : (
              <div className="sticker-grid">
                {customStickers.map((cs) => (
                  <div className="sticker-thumb-wrap" key={cs.id}>
                    <button
                      type="button"
                      className="sticker-thumb-btn"
                      onClick={() => handleAddSticker(cs.id)}
                      title={`Add ${cs.name}`}
                    >
                      <img src={cs.dataUrl} alt={cs.name} />
                      <span>{cs.name}</span>
                    </button>
                    <button
                      type="button"
                      className="custom-sticker-remove"
                      onClick={(e) => handleRemoveCustomSticker(e, cs.id)}
                      aria-label={`Delete ${cs.name}`}
                      title="Delete custom sticker"
                    >
                      <X size={10} />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </>
        ) : (
          <div className="sticker-grid">
            {visibleStickers.map((asset) => (
              <button
                key={asset.id}
                type="button"
                className="sticker-thumb-btn"
                onClick={() => handleAddSticker(asset.id)}
                title={`Add ${asset.name}`}
              >
                <img src={stickerToDataUri(asset.svg)} alt={asset.name} />
                <span>{asset.name}</span>
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="custom-group">
        <label>Theme</label>
        <div className="theme-swatches">
          {STRIP_THEMES.map((t) => (
            <button
              key={t.id}
              type="button"
              className={`swatch-btn ${themeId === t.id ? 'active' : ''}`}
              onClick={() => setThemeId(t.id)}
            >
              <span
                className="swatch-dot"
                style={{ background: t.bg, borderColor: t.border }}
              />
              <span>{t.label}</span>
            </button>
          ))}
        </div>
      </div>

      <div className="custom-group">
        <label>Border</label>
        <div className="border-pills">
          {['slim', 'classic', 'polaroid'].map((style) => (
            <button
              key={style}
              type="button"
              className={`btn ${borderStyle === style ? 'btn-primary' : 'btn-secondary'}`}
              onClick={() => setBorderStyle(style)}
            >
              {style.charAt(0).toUpperCase() + style.slice(1)}
            </button>
          ))}
        </div>
      </div>

      <div className="custom-group">
        <label htmlFor="strip-caption">Caption</label>
        <input
          id="strip-caption"
          type="text"
          maxLength={32}
          value={caption}
          onChange={(e) => setCaption(e.target.value)}
          placeholder="Bunny Booth"
          className="text-input"
        />
      </div>

      <div className="toggle-row">
        <label className="checkbox-row">
          <input
            type="checkbox"
            checked={showNames}
            onChange={(e) => setShowNames(e.target.checked)}
          />
          <span>Show Names</span>
        </label>

        <label className="checkbox-row">
          <input
            type="checkbox"
            checked={showDate}
            onChange={(e) => setShowDate(e.target.checked)}
          />
          <span>Date</span>
        </label>
      </div>
    </div>
  );

  return (
    <section className="strip-section">
      <div className="captured-header">
        <h3>Photo Strip</h3>
        <button className="btn btn-primary" onClick={handleDownload} disabled={!stripUrl}>
          <Download size={16} />
          <span>Save PNG</span>
        </button>
      </div>

      <div className="strip-layout">
        <div className="strip-preview-wrap">
          <button
            type="button"
            className="btn btn-secondary btn-sm strip-expand-btn"
            onClick={() => {
              setZoomIdx(0);
              setIsFullscreen(true);
            }}
            aria-label="Zoom in photo strip"
          >
            <ZoomIn size={15} />
            <span>Zoom In</span>
          </button>

          {!isFullscreen ? (
            renderInteractiveStage(280)
          ) : (
            stripUrl && (
              <img
                src={stripUrl}
                alt="Photo strip preview"
                className="strip-preview-img"
                draggable={false}
              />
            )
          )}
        </div>

        {!isFullscreen && renderSettingsPanel()}
      </div>

      {isFullscreen && (
        <div
          className="strip-fullscreen-overlay"
          role="dialog"
          aria-modal="true"
          aria-label="Photo Strip Studio"
        >
          <div className="strip-fullscreen-shell">
            <div className="strip-fullscreen-header">
              <h3>Photo Strip Studio</h3>

              <div className="strip-zoom-bar" aria-label="Full screen strip zoom">
                <button
                  type="button"
                  className="btn-icon-round"
                  onClick={() => setZoomIdx((i) => Math.max(0, i - 1))}
                  disabled={zoomIdx === 0}
                  aria-label="Zoom out"
                  title="Zoom out"
                >
                  <ZoomOut size={15} />
                </button>
                <button
                  type="button"
                  className="strip-zoom-pill"
                  onClick={() => setZoomIdx(0)}
                  title="Reset zoom"
                >
                  {Math.round(zoom * 100)}%
                </button>
                <button
                  type="button"
                  className="btn-icon-round"
                  onClick={() =>
                    setZoomIdx((i) => Math.min(FULLSCREEN_ZOOMS.length - 1, i + 1))
                  }
                  disabled={zoomIdx === FULLSCREEN_ZOOMS.length - 1}
                  aria-label="Zoom in"
                  title="Zoom in"
                >
                  <ZoomIn size={15} />
                </button>
              </div>

              <div className="strip-fullscreen-actions">
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={handleDownload}
                  disabled={!stripUrl}
                >
                  <Download size={15} />
                  <span>Save PNG</span>
                </button>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => setIsFullscreen(false)}
                  aria-label="Close full screen"
                >
                  <X size={15} />
                  <span>Close</span>
                </button>
              </div>
            </div>

            <div className="strip-fullscreen-body">
              <div className="strip-fullscreen-canvas-pane">
                {renderInteractiveStage(Math.round(400 * zoom))}
              </div>
              <div className="strip-fullscreen-sidebar">{renderSettingsPanel()}</div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
