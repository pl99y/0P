const wrap = (value, span) => ((value % span) + span) % span;

function unit(index, salt) {
  let value = Math.imul(index + 1, 0x9e3779b1) ^ salt;
  value = Math.imul(value ^ (value >>> 16), 0x7feb352d);
  value = Math.imul(value ^ (value >>> 15), 0x846ca68b);
  return ((value ^ (value >>> 16)) >>> 0) / 2**32;
}

const WEATHER = {
  rain: {limit: 168, density: 2250, color: '#b4dded'},
  snow: {limit: 112, density: 3100, color: '#f7f3df'},
  dust: {limit: 96, density: 3500, color: '#e6bd83'},
};

/** Overlay seeded pixel weather in CSS coordinates; time is in seconds. */
export function atmosphere(ctx, w, h, kind, time, intensity) {
  if (!Object.prototype.hasOwnProperty.call(WEATHER, kind)
      || !Number.isFinite(w) || !Number.isFinite(h) || w <= 0 || h <= 0
      || !Number.isFinite(time) || !Number.isFinite(intensity) || intensity <= 0) return;

  const weather = WEATHER[kind];
  const amount = Math.min(1, intensity);
  const count = Math.max(1, Math.round(Math.min(weather.limit, w * h / weather.density) * amount));
  const margin = 14;
  const spanX = w + 2 * margin, spanY = h + 2 * margin;

  ctx.save();
  try {
    const alpha = ctx.globalAlpha;
    ctx.fillStyle = weather.color;
    for (let i = 0; i < count; i++) {
      const originX = unit(i, 0xa7137213) * spanX;
      const originY = unit(i, 0x6b3e46cd) * spanY;
      const depth = unit(i, 0x324554c1);
      const phase = unit(i, 0x8dfc42b5) * 2 * Math.PI;

      if (kind === 'rain') {
        const fall = 118 + depth * 148;
        const x = Math.round(wrap(originX - time * fall * 0.37, spanX) - margin);
        const y = Math.round(wrap(originY + time * fall, spanY) - margin);
        const length = 3 + Math.floor(depth * 4);
        ctx.globalAlpha = alpha * amount * (0.22 + depth * 0.34);
        for (let step = 0; step < length; step++) {
          ctx.fillRect(x - step, y + step * 2, 1, 2);
        }
        if (depth > 0.84) ctx.fillRect(x - length, y + length * 2, 1, 1);
      } else if (kind === 'snow') {
        const swaying = Math.sin(time * (1.0 + depth) + phase) * (4 + depth * 8);
        const x = Math.round(wrap(originX + time * (6 + depth * 16) + swaying, spanX) - margin);
        const y = Math.round(wrap(originY + time * (13 + depth * 31), spanY) - margin);
        ctx.globalAlpha = alpha * amount * (0.32 + depth * 0.47);
        if (depth > 0.88) {
          ctx.fillRect(x - 1, y, 3, 1);
          ctx.fillRect(x, y - 1, 1, 3);
        } else {
          const size = depth > 0.62 ? 2 : 1;
          ctx.fillRect(x, y, size, size);
        }
      } else {
        const x = Math.round(wrap(originX + time * (31 + depth * 83), spanX) - margin);
        const rise = Math.sin(time * 0.8 + phase) * (2 + depth * 6);
        const y = Math.round(wrap(originY - time * (2 + depth * 5) + rise, spanY) - margin);
        const trailing = 1 + Math.floor(depth * 7);
        ctx.globalAlpha = alpha * amount * (0.14 + depth * 0.29);
        ctx.fillRect(x, y, trailing, 1);
        if (depth > 0.64) {
          ctx.globalAlpha *= 0.56;
          ctx.fillRect(x - trailing - 2, y + 1, trailing, 1);
        }
      }
    }
  } finally {
    ctx.restore();
  }
}
