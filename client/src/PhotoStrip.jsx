import { useEffect, useState } from 'react';
import { Download } from 'lucide-react';

const STRIP_THEMES = [
  { id: 'white', label: 'Milk', bg: '#fffdf9', text: '#2b213a', border: '#2b213a' },
  { id: 'pink', label: 'Berry', bg: '#ffd6e4', text: '#6b1d45', border: '#2b213a' },
  { id: 'sky', label: 'Sky', bg: '#dbeafe', text: '#1e3a8a', border: '#2b213a' },
  { id: 'matcha', label: 'Mint', bg: '#dcfce7', text: '#14532d', border: '#2b213a' },
  { id: 'butter', label: 'Butter', bg: '#fef3c7', text: '#78350f', border: '#2b213a' },
  { id: 'film', label: 'Night', bg: '#1e1b2e', text: '#fde68a', border: '#2b213a', filmHoles: true },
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

function drawNameTag(ctx, label, x, y, alignRight = false) {
  if (!label) return;
  ctx.save();
  ctx.font = '700 18px "Silkscreen", monospace';
  const paddingX = 12;
  const boxH = 28;
  const textW = ctx.measureText(label).width;
  const boxW = textW + paddingX * 2;
  const boxX = alignRight ? x - boxW : x;
  const boxY = y - boxH;

  ctx.fillStyle = 'rgba(43, 33, 58, 0.86)';
  ctx.fillRect(boxX, boxY, boxW, boxH);
  ctx.strokeStyle = '#fffdf9';
  ctx.lineWidth = 2;
  ctx.strokeRect(boxX, boxY, boxW, boxH);

  ctx.fillStyle = '#fffdf9';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, boxX + paddingX, boxY + boxH / 2 + 1);
  ctx.restore();
}

export default function PhotoStrip({ frames, localName = 'You', remoteName = 'Friend' }) {
  const [themeId, setThemeId] = useState('pink');
  const [borderStyle, setBorderStyle] = useState('classic');
  const [caption, setCaption] = useState('PIXEL BOOTH');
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

      // Pixel frame border
      ctx.strokeStyle = theme.border;
      ctx.lineWidth = 6;
      ctx.strokeRect(3, 3, stripWidth - 6, stripHeight - 6);

      // Optional film holes
      if (theme.filmHoles) {
        ctx.fillStyle = '#0d0b14';
        const holeW = 12;
        const holeH = 18;
        for (let y = 24; y < stripHeight - 24; y += 36) {
          ctx.fillRect(10, y, holeW, holeH);
          ctx.fillRect(stripWidth - 10 - holeW, y, holeW, holeH);
        }
      }

      // Draw shots
      images.forEach((img, index) => {
        const y = spacing.padTop + index * (photoHeight + spacing.gap);
        ctx.drawImage(img, spacing.padX, y, photoWidth, photoHeight);
        ctx.strokeStyle = theme.border;
        ctx.lineWidth = 3;
        ctx.strokeRect(spacing.padX, y, photoWidth, photoHeight);

        if (showNames) {
          const tagY = y + photoHeight - 10;
          drawNameTag(ctx, localName || 'You', spacing.padX + 10, tagY, false);
          drawNameTag(ctx, remoteName || 'Friend', spacing.padX + photoWidth - 10, tagY, true);
        }
      });

      // Footer
      const footerTop = stripHeight - spacing.footer;
      const trimmedCaption = caption.trim();
      ctx.fillStyle = theme.text;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      if (trimmedCaption && showDate) {
        ctx.font = '700 24px "Silkscreen", monospace';
        ctx.fillText(trimmedCaption, stripWidth / 2, footerTop + spacing.footer * 0.38, photoWidth);
        ctx.globalAlpha = 0.78;
        ctx.font = '600 16px "Silkscreen", monospace';
        ctx.fillText(formatDateStamp(), stripWidth / 2, footerTop + spacing.footer * 0.72);
        ctx.globalAlpha = 1;
      } else if (trimmedCaption) {
        ctx.font = '700 26px "Silkscreen", monospace';
        ctx.fillText(trimmedCaption, stripWidth / 2, footerTop + spacing.footer * 0.5, photoWidth);
      } else if (showDate) {
        ctx.globalAlpha = 0.85;
        ctx.font = '600 18px "Silkscreen", monospace';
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
    link.download = `pixel-booth-${formatDateStamp()}.png`;
    link.click();
  };

  if (!frames || frames.length === 0) return null;

  return (
    <section className="strip-section">
      <div className="captured-header">
        <h3>STRIP</h3>
        <button className="btn btn-primary" onClick={handleDownload} disabled={!stripUrl}>
          <Download size={16} />
          <span>SAVE PNG</span>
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
            <label>THEME</label>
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
            <label>BORDER</label>
            <div className="border-pills">
              {['slim', 'classic', 'polaroid'].map((style) => (
                <button
                  key={style}
                  type="button"
                  className={`btn ${borderStyle === style ? 'btn-primary' : 'btn-secondary'}`}
                  onClick={() => setBorderStyle(style)}
                >
                  {style.toUpperCase()}
                </button>
              ))}
            </div>
          </div>

          <div className="custom-group">
            <label htmlFor="strip-caption">CAPTION</label>
            <input
              id="strip-caption"
              type="text"
              maxLength={32}
              value={caption}
              onChange={(e) => setCaption(e.target.value)}
              placeholder="PIXEL BOOTH"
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
              <span>SHOW NAMES</span>
            </label>

            <label className="checkbox-row">
              <input
                type="checkbox"
                checked={showDate}
                onChange={(e) => setShowDate(e.target.checked)}
              />
              <span>DATE</span>
            </label>
          </div>
        </div>
      </div>
    </section>
  );
}
