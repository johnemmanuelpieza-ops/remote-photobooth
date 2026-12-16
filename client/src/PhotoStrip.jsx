import { useEffect, useRef, useState } from 'react';
import { Copy, Download, RotateCw, Sparkles, Sticker, Trash2, X } from './icons.jsx';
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

export default function PhotoStrip({ frames, localName = 'You', remoteName = 'Friend' }) {
  const [themeId, setThemeId] = useState('blush');
  const [borderStyle, setBorderStyle] = useState('classic');
  const [caption, setCaption] = useState('Bunny Booth');
  const [showDate, setShowDate] = useState(true);
  const [showNames, setShowNames] = useState(true);
  const [stripFilter, setStripFilter] = useState('per-shot');
  const [stickerCategory, setStickerCategory] = useState('hats');
  const [placedStickers, setPlacedStickers] = useState([]);
  const [selectedStickerUid, setSelectedStickerUid] = useState(null);
  const [stripSize, setStripSize] = useState({ width: 720, height: 1100 });
  const [stripUrl, setStripUrl] = useState('');

  const stageRef = useRef(null);
  const dragRef = useRef(null);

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
          typeof f === 'string' ? { src: f, filterId: 'none' } : { src: f.src, filterId: f.filterId || 'none' }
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

      // Background
      ctx.fillStyle = theme.bg;
      ctx.fillRect(0, 0, stripWidth, stripHeight);

      // Soft outer border
      ctx.strokeStyle = theme.border;
      ctx.lineWidth = 6;
      ctx.strokeRect(3, 3, stripWidth - 6, stripHeight - 6);

      // Draw shots with softly rounded clipping + selected filter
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

      // Decorative flowers on strip footer corners
      if (theme.flowers) {
        const petalCol = theme.id === 'milk' ? '#ffb8d6' : '#ffffff';
        const centerCol = '#ffe28a';
        const footerY = stripHeight - spacing.footer * 0.5;
        drawCanvasFlower(ctx, spacing.padX + 26, footerY, 11, petalCol, centerCol);
        drawCanvasFlower(ctx, stripWidth - spacing.padX - 26, footerY, 11, petalCol, centerCol);
      }

      // Footer
      const footerTop = stripHeight - spacing.footer;
      const trimmedCaption = caption.trim();
      ctx.fillStyle = theme.text;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      if (trimmedCaption && showDate) {
        ctx.font = '700 28px "Fredoka", system-ui, sans-serif';
        ctx.fillText(trimmedCaption, stripWidth / 2, footerTop + spacing.footer * 0.38, photoWidth - 96);
        ctx.globalAlpha = 0.78;
        ctx.font = '600 18px "Quicksand", system-ui, sans-serif';
        ctx.fillText(formatDateStamp(), stripWidth / 2, footerTop + spacing.footer * 0.72);
        ctx.globalAlpha = 1;
      } else if (trimmedCaption) {
        ctx.font = '700 30px "Fredoka", system-ui, sans-serif';
        ctx.fillText(trimmedCaption, stripWidth / 2, footerTop + spacing.footer * 0.5, photoWidth - 96);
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

  const handleAddSticker = (stickerId) => {
    const uid = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const offset = ((placedStickers.length % 5) - 2) * 0.04;
    const x = Math.min(0.85, Math.max(0.15, 0.5 + offset));
    const y = Math.min(0.85, Math.max(0.15, 0.28 + ((placedStickers.length % 4) * 0.14)));

    setPlacedStickers((prev) => [
      ...prev,
      { uid, stickerId, x, y, scale: 1, rotation: 0 },
    ]);
    setSelectedStickerUid(uid);
  };

  const handleStickerPointerDown = (e, uid) => {
    e.stopPropagation();
    e.preventDefault();
    setSelectedStickerUid(uid);
    const stageEl = stageRef.current;
    const targetSticker = placedStickers.find((s) => s.uid === uid);
    if (!stageEl || !targetSticker) return;

    const rect = stageEl.getBoundingClientRect();
    e.currentTarget.setPointerCapture?.(e.pointerId);
    dragRef.current = {
      uid,
      startX: e.clientX,
      startY: e.clientY,
      origX: targetSticker.x,
      origY: targetSticker.y,
      rectW: rect.width || 1,
      rectH: rect.height || 1,
    };
  };

  const handleStickerPointerMove = (e, uid) => {
    const drag = dragRef.current;
    if (!drag || drag.uid !== uid) return;
    const dx = (e.clientX - drag.startX) / drag.rectW;
    const dy = (e.clientY - drag.startY) / drag.rectH;
    const nextX = Math.min(0.96, Math.max(0.04, drag.origX + dx));
    const nextY = Math.min(0.97, Math.max(0.03, drag.origY + dy));

    setPlacedStickers((prev) =>
      prev.map((s) => (s.uid === uid ? { ...s, x: nextX, y: nextY } : s))
    );
  };

  const handleStickerPointerUp = (e, uid) => {
    if (dragRef.current?.uid === uid) {
      dragRef.current = null;
    }
  };

  const updateSelectedSticker = (patch) => {
    if (!selectedStickerUid) return;
    setPlacedStickers((prev) =>
      prev.map((s) => (s.uid === selectedStickerUid ? { ...s, ...patch } : s))
    );
  };

  const duplicateSelectedSticker = () => {
    const target = placedStickers.find((s) => s.uid === selectedStickerUid);
    if (!target) return;
    const uid = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setPlacedStickers((prev) => [
      ...prev,
      {
        ...target,
        uid,
        x: Math.min(0.92, target.x + 0.06),
        y: Math.min(0.92, target.y + 0.05),
      },
    ]);
    setSelectedStickerUid(uid);
  };

  const deleteSticker = (uid) => {
    setPlacedStickers((prev) => prev.filter((s) => s.uid !== uid));
    if (selectedStickerUid === uid) {
      setSelectedStickerUid(null);
    }
  };

  const clearAllStickers = () => {
    setPlacedStickers([]);
    setSelectedStickerUid(null);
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
        const asset = getStickerById(s.stickerId);
        const stickerImg = await loadImage(stickerToDataUri(asset.svg));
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

  const selectedSticker = placedStickers.find((s) => s.uid === selectedStickerUid) || null;
  const visibleStickers = STICKER_ASSETS.filter((s) => s.category === stickerCategory);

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
          {stripUrl && (
            <div
              ref={stageRef}
              className="strip-preview-stage"
              onPointerDown={() => setSelectedStickerUid(null)}
            >
              <img
                src={stripUrl}
                alt="Photo strip preview"
                className="strip-preview-img"
                draggable={false}
              />
              {placedStickers.map((s) => {
                const asset = getStickerById(s.stickerId);
                const isSelected = s.uid === selectedStickerUid;
                return (
                  <div
                    key={s.uid}
                    className={`placed-sticker ${isSelected ? 'selected' : ''}`}
                    style={{
                      left: `${s.x * 100}%`,
                      top: `${s.y * 100}%`,
                      width: `${22 * s.scale}%`,
                      transform: `translate(-50%, -50%) rotate(${s.rotation}deg)`,
                    }}
                    onPointerDown={(e) => handleStickerPointerDown(e, s.uid)}
                    onPointerMove={(e) => handleStickerPointerMove(e, s.uid)}
                    onPointerUp={(e) => handleStickerPointerUp(e, s.uid)}
                  >
                    <img
                      src={stickerToDataUri(asset.svg)}
                      alt={asset.name}
                      draggable={false}
                    />
                    {isSelected && (
                      <button
                        type="button"
                        className="sticker-delete-badge"
                        onPointerDown={(e) => e.stopPropagation()}
                        onClick={() => deleteSticker(s.uid)}
                        aria-label="Remove sticker"
                        title="Remove"
                      >
                        <X size={11} />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {placedStickers.length > 0 && (
            <p className="sticker-hint">Drag stickers anywhere on your strip!</p>
          )}

          {selectedSticker && (
            <div className="sticker-inspector">
              <label className="inspector-row">
                <span>Size</span>
                <input
                  type="range"
                  min="0.4"
                  max="2.2"
                  step="0.05"
                  value={selectedSticker.scale}
                  onChange={(e) =>
                    updateSelectedSticker({ scale: parseFloat(e.target.value) })
                  }
                />
              </label>
              <label className="inspector-row">
                <span>
                  <RotateCw size={12} /> Angle
                </span>
                <input
                  type="range"
                  min="-180"
                  max="180"
                  step="1"
                  value={selectedSticker.rotation}
                  onChange={(e) =>
                    updateSelectedSticker({ rotation: parseInt(e.target.value, 10) })
                  }
                />
              </label>
              <div className="inspector-actions">
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={duplicateSelectedSticker}
                >
                  <Copy size={13} />
                  <span>Duplicate</span>
                </button>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => deleteSticker(selectedSticker.uid)}
                >
                  <Trash2 size={13} />
                  <span>Remove</span>
                </button>
              </div>
            </div>
          )}
        </div>

        <div className="strip-customizer">
          <div className="custom-group">
            <label>
              <Sparkles size={13} /> Photo Filter
            </label>
            <div className="theme-swatches">
              <button
                type="button"
                className={`swatch-btn ${stripFilter === 'per-shot' ? 'active' : ''}`}
                onClick={() => setStripFilter('per-shot')}
              >
                <span
                  className="swatch-dot"
                  style={{
                    background: 'conic-gradient(#ffb8d6, #ffe28a, #a5dec0, #ffb8d6)',
                    borderColor: '#f48fb1',
                  }}
                />
                <span>Per-Shot</span>
              </button>
              {PHOTO_FILTERS.map((f) => (
                <button
                  key={f.id}
                  type="button"
                  className={`swatch-btn ${stripFilter === f.id ? 'active' : ''}`}
                  onClick={() => setStripFilter(f.id)}
                >
                  <span
                    className="swatch-dot"
                    style={{ background: f.swatch, borderColor: '#f48fb1' }}
                  />
                  <span>{f.label}</span>
                </button>
              ))}
            </div>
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
      </div>
    </section>
  );
}
