import { useEffect, useState } from 'react';

const STRIP_THEMES = [
  { id: 'white', label: 'Classic White', bg: '#ffffff', text: '#18181b', border: '#e4e4e7' },
  { id: 'black', label: 'Midnight Black', bg: '#11131a', text: '#f4f4f5', border: '#27272a' },
  { id: 'pink', label: 'Blush Pink', bg: '#ffd6e4', text: '#831843', border: '#fbcfe8' },
  { id: 'sky', label: 'Sky Pastel', bg: '#dbeafe', text: '#1e3a8a', border: '#bfdbfe' },
  { id: 'matcha', label: 'Matcha Cream', bg: '#e6f4ea', text: '#14532d', border: '#bbf7d0' },
  { id: 'film', label: 'Retro Film', bg: '#181512', text: '#fde68a', border: '#3f3a34', filmHoles: true },
];

const BORDER_STYLES = {
  slim: { padX: 24, padTop: 24, gap: 14, footer: 84 },
  classic: { padX: 38, padTop: 38, gap: 20, footer: 108 },
  polaroid: { padX: 48, padTop: 48, gap: 24, footer: 136 },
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

export default function PhotoStrip({ frames }) {
  const [themeId, setThemeId] = useState('white');
  const [borderStyle, setBorderStyle] = useState('classic');
  const [caption, setCaption] = useState('Remote Photobooth');
  const [showDate, setShowDate] = useState(true);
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

      // Subtle outer border
      ctx.strokeStyle = theme.border;
      ctx.lineWidth = 4;
      ctx.strokeRect(2, 2, stripWidth - 4, stripHeight - 4);

      // Optional film sprocket holes
      if (theme.filmHoles) {
        ctx.fillStyle = '#09090b';
        const holeW = 12;
        const holeH = 18;
        for (let y = 24; y < stripHeight - 24; y += 36) {
          ctx.fillRect(10, y, holeW, holeH);
          ctx.fillRect(stripWidth - 10 - holeW, y, holeW, holeH);
        }
      }

      // Draw each captured frame
      images.forEach((img, index) => {
        const y = spacing.padTop + index * (photoHeight + spacing.gap);
        ctx.drawImage(img, spacing.padX, y, photoWidth, photoHeight);
      });

      // Footer caption & date
      const footerTop = stripHeight - spacing.footer;
      const trimmedCaption = caption.trim();
      ctx.fillStyle = theme.text;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      if (trimmedCaption && showDate) {
        ctx.font = '700 28px Inter, system-ui, sans-serif';
        ctx.fillText(trimmedCaption, stripWidth / 2, footerTop + spacing.footer * 0.38, photoWidth);
        ctx.globalAlpha = 0.72;
        ctx.font = '500 18px Inter, system-ui, sans-serif';
        ctx.fillText(formatDateStamp(), stripWidth / 2, footerTop + spacing.footer * 0.72);
        ctx.globalAlpha = 1;
      } else if (trimmedCaption) {
        ctx.font = '700 30px Inter, system-ui, sans-serif';
        ctx.fillText(trimmedCaption, stripWidth / 2, footerTop + spacing.footer * 0.5, photoWidth);
      } else if (showDate) {
        ctx.globalAlpha = 0.8;
        ctx.font = '600 20px Inter, system-ui, sans-serif';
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
  }, [frames, themeId, borderStyle, caption, showDate]);

  const handleDownload = () => {
    if (!stripUrl) return;
    const link = document.createElement('a');
    link.href = stripUrl;
    link.download = `photobooth-strip-${formatDateStamp()}.png`;
    link.click();
  };

  if (!frames || frames.length === 0) return null;

  return (
    <section className="strip-section">
      <div className="captured-header">
        <h3>Your Photo Strip ({frames.length} Cuts)</h3>
        <button className="btn btn-primary" onClick={handleDownload} disabled={!stripUrl}>
          ⬇️ Download PNG Strip
        </button>
      </div>

      <div className="strip-layout">
        <div className="strip-preview-wrap">
          {stripUrl && (
            <img
              src={stripUrl}
              alt="Customized photobooth strip"
              className="strip-preview-img"
            />
          )}
        </div>

        <div className="strip-customizer">
          <div className="custom-group">
            <label>Frame Theme</label>
            <div className="theme-swatches">
              {STRIP_THEMES.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  className={`swatch-btn ${themeId === t.id ? 'active' : ''}`}
                  onClick={() => setThemeId(t.id)}
                  title={t.label}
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
            <label>Border Style</label>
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
            <label htmlFor="strip-caption">Bottom Caption</label>
            <input
              id="strip-caption"
              type="text"
              maxLength={40}
              value={caption}
              onChange={(e) => setCaption(e.target.value)}
              placeholder="Write a caption..."
              className="text-input"
            />
          </div>

          <label className="checkbox-row">
            <input
              type="checkbox"
              checked={showDate}
              onChange={(e) => setShowDate(e.target.checked)}
            />
            <span>Include date stamp ({formatDateStamp()})</span>
          </label>
        </div>
      </div>
    </section>
  );
}
