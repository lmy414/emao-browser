const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

export function minimumJerk(t) {
  const u = clamp(t, 0, 1);
  return u ** 3 * (10 - 15 * u + 6 * u ** 2);
}

export function planMotion(from, to, width = 24, style = 'smooth') {
  const dx = to.x - from.x, dy = to.y - from.y, distance = Math.hypot(dx, dy);
  const start = { ...from, tilt: 0, offset: 0 }, end = { ...to, tilt: 0, offset: 1 };
  if (style === 'off' || !distance) return { duration: 0, points: [start, end] };

  const duration = clamp(280 + 47 * Math.log2(1 + distance / Math.max(1, width)), 280, 520) * (style === 'snappy' ? 0.55 : 1);
  const bend = Math.min(46, distance * 0.15);
  const normalX = -dy / distance, normalY = dx / distance;
  const control1 = { x: dx * 0.28 + normalX * bend, y: dy * 0.28 + normalY * bend };
  const control2 = { x: dx * 0.72 + normalX * bend * 0.7, y: dy * 0.72 + normalY * bend * 0.7 };
  const intervals = 56;
  const points = Array.from({ length: intervals + 1 }, (_, i) => {
    if (i === 0) return start;
    if (i === intervals) return end;
    const offset = i / intervals;
    // Shift the speed peak forward while preserving zero velocity and acceleration at both ends.
    const time = offset + 0.24 * offset * (1 - offset);
    const progress = minimumJerk(time), remaining = 1 - progress;
    const first = 3 * remaining ** 2 * progress, second = 3 * remaining * progress ** 2, third = progress ** 3;
    const velocity = 30 * time ** 2 * (1 - time) ** 2 * (1 + 0.24 * (1 - 2 * offset)) / duration;
    const tangentX = 3 * (remaining ** 2 * control1.x + 2 * remaining * progress * (control2.x - control1.x) + progress ** 2 * (dx - control2.x));
    return {
      x: from.x + first * control1.x + second * control2.x + third * dx,
      y: from.y + first * control1.y + second * control2.y + third * dy,
      tilt: clamp(tangentX * velocity * 7, -15, 15), offset,
    };
  });
  return { duration, points };
}
