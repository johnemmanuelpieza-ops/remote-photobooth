import { useEffect, useState } from 'react';
import { Download } from './icons.jsx';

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
  const [stripUrl, setStripUrl] = useState('');

  useEffect(() => {
    if (!frames || frames.length === 0) {
      setStripUrl('');
      return undefined;
    }

    let cancelled = false;

    async function renderStrip() {
      const theme = STRIP_THEMES.find((t) => t.id === themeId) || STRIP_THEMES[0];
      const spacing = BORDER_STYLES[borderStyle] || BORDER_STYLES.classic;

      const images = await Promise.all(frames.map(loadImage));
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

      // Draw shots with softly rounded clipping
      images.forEach((img, index) => {
        const y = spacing.padTop + index * (photoHeight + spacing.gap);
        ctx.save();
        drawRoundedRectPath(ctx, spacing.padX, y, photoWidth, photoHeight, 16);
        ctx.clip();
        ctx.drawImage(img, spacing.padX, y, photoWidth, photoHeight);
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
        setStripUrl(canvas.toDataURL('image/png'));
      }
    }

    renderStrip();
    return () => {
      cancelled = true;
    };
  }, [frames, themeId, borderStyle, caption, showDate, showNames, localName, remoteName]);

  const handleDownload = () => {
    if (!stripUrl) return;
    const link = document.createElement('a');
    link.href = stripUrl;
    link.download = `bunny-booth-${formatDateStamp()}.png`;
    link.click();
  };

  if (!frames || frames.length === 0) return null;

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
            <img
              src={stripUrl}
              alt="Photo strip preview"
              className="strip-preview-img"
            />
          )}
        </div>

        <div className="strip-customizer">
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
