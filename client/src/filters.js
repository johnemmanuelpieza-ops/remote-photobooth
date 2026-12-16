export const PHOTO_FILTERS = [
  {
    id: 'none',
    label: 'Original',
    css: 'none',
    tint: null,
    swatch: 'linear-gradient(135deg, #ffffff 0%, #ffe6f1 100%)',
  },
  {
    id: 'soft-pink',
    label: 'Soft Pink',
    css: 'brightness(1.06) contrast(0.96) saturate(1.12)',
    tint: 'rgba(255, 168, 206, 0.16)',
    swatch: 'linear-gradient(135deg, #ffd1e6 0%, #ff9ec7 100%)',
  },
  {
    id: 'milk-peach',
    label: 'Peach',
    css: 'brightness(1.08) contrast(0.94) saturate(1.08) sepia(0.14)',
    tint: 'rgba(255, 206, 178, 0.16)',
    swatch: 'linear-gradient(135deg, #ffe8d6 0%, #ffc4a3 100%)',
  },
  {
    id: 'sakura',
    label: 'Sakura',
    css: 'contrast(1.05) saturate(1.22) hue-rotate(-8deg) brightness(1.03)',
    tint: 'rgba(255, 140, 190, 0.14)',
    swatch: 'linear-gradient(135deg, #ffb3d9 0%, #f26ca7 100%)',
  },
  {
    id: 'dreamy',
    label: 'Dreamy',
    css: 'brightness(1.12) contrast(0.88) saturate(0.95)',
    tint: 'rgba(236, 210, 255, 0.16)',
    swatch: 'linear-gradient(135deg, #f3e5ff 0%, #d9b8ff 100%)',
  },
  {
    id: 'vintage',
    label: 'Vintage',
    css: 'sepia(0.32) contrast(1.04) brightness(0.98) saturate(0.9)',
    tint: 'rgba(214, 170, 130, 0.12)',
    swatch: 'linear-gradient(135deg, #f3dec9 0%, #cfa786 100%)',
  },
  {
    id: 'bw-cozy',
    label: 'B&W',
    css: 'grayscale(1) contrast(1.08) brightness(1.03)',
    tint: null,
    swatch: 'linear-gradient(135deg, #f5f5f5 0%, #7d7d7d 100%)',
  },
  {
    id: 'vivid-pop',
    label: 'Pop',
    css: 'contrast(1.12) saturate(1.32) brightness(1.03)',
    tint: null,
    swatch: 'linear-gradient(135deg, #ff7eb3 0%, #ffd166 100%)',
  },
];

export function getFilterById(id) {
  return PHOTO_FILTERS.find((f) => f.id === id) || PHOTO_FILTERS[0];
}

export function drawFilteredImage(ctx, img, x, y, w, h, filterId) {
  const f = getFilterById(filterId);
  ctx.save();
  ctx.filter = f.css && f.css !== 'none' ? f.css : 'none';
  ctx.drawImage(img, x, y, w, h);
  ctx.filter = 'none';
  if (f.tint) {
    ctx.fillStyle = f.tint;
    ctx.fillRect(x, y, w, h);
  }
  ctx.restore();
}
