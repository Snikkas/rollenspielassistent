const TAU = Math.PI * 2;
const EPS = 1e-6;

export const FACING_BASE_DEG = {
  north: -90,
  east: 0,
  south: 90,
  west: 180
};

export function normalizeVision(raw) {
  if (!raw || typeof raw !== 'object') {
    return { on: false, radius: 10, angle: 360, facing: 'north' };
  }
  const rad = Number(raw.radius);
  const ang = Number(raw.angle);
  const facing = ['north', 'east', 'south', 'west'].includes(raw.facing) ? raw.facing : 'north';
  return {
    on: Boolean(raw.on),
    radius: Number.isFinite(rad) ? Math.max(0.5, Math.min(500, Math.round(rad * 100) / 100)) : 10,
    angle: Number.isFinite(ang) ? Math.max(10, Math.min(360, Math.round(ang))) : 360,
    facing
  };
}

export function normalizeFowDoc(raw) {
  const f = raw && typeof raw === 'object' ? raw : {};
  return {
    baseCovered: f.baseCovered !== false,
    resetSeq: Math.max(0, Math.floor(Number(f.resetSeq) || 0)),
    ops: Array.isArray(f.ops) ? f.ops.filter(Boolean) : [],
    walls: Array.isArray(f.walls) ? f.walls.filter((w) => w && Array.isArray(w.points) && w.points.length >= 2) : []
  };
}

export function extractWallSegments(walls, worldW, worldH) {
  const segs = [];
  if (worldW > 0 && worldH > 0) {
    segs.push(
      { ax: 0, ay: 0, bx: worldW, by: 0, minX: 0, maxX: worldW, minY: 0, maxY: 0 },
      { ax: worldW, ay: 0, bx: worldW, by: worldH, minX: worldW, maxX: worldW, minY: 0, maxY: worldH },
      { ax: worldW, ay: worldH, bx: 0, by: worldH, minX: 0, maxX: worldW, minY: worldH, maxY: worldH },
      { ax: 0, ay: worldH, bx: 0, by: 0, minX: 0, maxX: 0, minY: 0, maxY: worldH }
    );
  }
  (Array.isArray(walls) ? walls : []).forEach((wall) => {
    const pts = Array.isArray(wall?.points) ? wall.points : [];
    if (pts.length < 2) return;
    const addSeg = (p1, p2) => {
      const ax = Number(p1[0]), ay = Number(p1[1]);
      const bx = Number(p2[0]), by = Number(p2[1]);
      if (!Number.isFinite(ax) || !Number.isFinite(ay) || !Number.isFinite(bx) || !Number.isFinite(by)) return;
      if (Math.hypot(bx - ax, by - ay) < 0.5) return;
      segs.push({
        ax, ay, bx, by,
        minX: ax < bx ? ax : bx,
        maxX: ax > bx ? ax : bx,
        minY: ay < by ? ay : by,
        maxY: ay > by ? ay : by
      });
    };
    for (let i = 1; i < pts.length; i++) addSeg(pts[i - 1], pts[i]);
    if (wall.closed && pts.length >= 3) addSeg(pts[pts.length - 1], pts[0]);
  });
  return segs;
}

function normAngleRad(a) {
  let r = a % TAU;
  if (r < 0) r += TAU;
  return r;
}

function angleInCone(angle, start, span) {
  if (span >= TAU - 1e-4) return true;
  const rel = normAngleRad(angle - start);
  return rel <= span + 1e-5;
}

function castRay(ox, oy, dx, dy, maxDist, segs) {
  let best = maxDist;
  for (let i = 0; i < segs.length; i++) {
    const s = segs[i];
    const sx = s.bx - s.ax;
    const sy = s.by - s.ay;
    const denom = dx * sy - dy * sx;
    if (Math.abs(denom) < EPS) continue;
    const qx = s.ax - ox;
    const qy = s.ay - oy;
    const t = (qx * sy - qy * sx) / denom;
    if (t < 0 || t >= best) continue;
    const u = (qx * dy - qy * dx) / denom;
    if (u >= -1e-5 && u <= 1 + 1e-5) best = t;
  }
  return best;
}

export function computeVisionPolygon(ox, oy, radiusPx, angleDeg, facing, rotDeg, allSegs) {
  const R = Math.max(8, Number(radiusPx) || 0);
  const coneDeg = Math.max(10, Math.min(360, Number(angleDeg) || 360));
  const fullCircle = coneDeg >= 359.5;
  const baseDeg = FACING_BASE_DEG[facing] ?? -90;
  const centerRad = ((baseDeg + (Number(rotDeg) || 0)) * Math.PI) / 180;
  const spanRad = fullCircle ? TAU : (coneDeg * Math.PI) / 180;
  const startRad = fullCircle ? 0 : normAngleRad(centerRad - spanRad / 2);

  const minX = ox - R - 2;
  const maxX = ox + R + 2;
  const minY = oy - R - 2;
  const maxY = oy + R + 2;
  const nearSegs = [];
  for (let i = 0; i < allSegs.length; i++) {
    const s = allSegs[i];
    if (s.maxX < minX || s.minX > maxX || s.maxY < minY || s.minY > maxY) continue;
    nearSegs.push(s);
  }

  const angles = [];
  const steps = Math.max(16, Math.ceil((fullCircle ? 360 : coneDeg) / 3));
  for (let i = 0; i <= steps; i++) {
    const frac = i / steps;
    if (fullCircle && i === steps) break;
    angles.push(normAngleRad(startRad + frac * spanRad));
  }

  for (let i = 0; i < nearSegs.length; i++) {
    const s = nearSegs[i];
    const pts = [[s.ax, s.ay], [s.bx, s.by]];
    for (let k = 0; k < 2; k++) {
      const dx = pts[k][0] - ox;
      const dy = pts[k][1] - oy;
      if (dx * dx + dy * dy > (R + 4) * (R + 4)) continue;
      const a = normAngleRad(Math.atan2(dy, dx));
      if (angleInCone(a, startRad, spanRad)) {
        angles.push(a);
        const aMinus = normAngleRad(a - 0.00035);
        const aPlus = normAngleRad(a + 0.00035);
        if (angleInCone(aMinus, startRad, spanRad)) angles.push(aMinus);
        if (angleInCone(aPlus, startRad, spanRad)) angles.push(aPlus);
      }
    }
  }

  const relList = angles.map((a) => ({ a, rel: fullCircle ? a : normAngleRad(a - startRad) }));
  relList.sort((p, q) => p.rel - q.rel);

  const unique = [];
  for (let i = 0; i < relList.length; i++) {
    if (!unique.length || Math.abs(relList[i].rel - unique[unique.length - 1].rel) > 1e-5) {
      unique.push(relList[i]);
    }
  }

  const poly = [];
  if (!fullCircle) poly.push([Math.round(ox * 10) / 10, Math.round(oy * 10) / 10]);
  for (let i = 0; i < unique.length; i++) {
    const ang = unique[i].a;
    const dx = Math.cos(ang);
    const dy = Math.sin(ang);
    const dist = castRay(ox, oy, dx, dy, R, nearSegs);
    poly.push([
      Math.round((ox + dx * dist) * 10) / 10,
      Math.round((oy + dy * dist) * 10) / 10
    ]);
  }
  return poly;
}

export function polygonBounds(poly) {
  if (!Array.isArray(poly) || !poly.length) return { minX: 0, minY: 0, maxX: 0, maxY: 0 };
  let minX = poly[0][0], maxX = poly[0][0], minY = poly[0][1], maxY = poly[0][1];
  for (let i = 1; i < poly.length; i++) {
    const x = poly[i][0], y = poly[i][1];
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  }
  return { minX, minY, maxX, maxY };
}

export function pointInPolygon(px, py, poly) {
  if (!Array.isArray(poly) || poly.length < 3) return false;
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i][0], yi = poly[i][1];
    const xj = poly[j][0], yj = poly[j][1];
    const intersect = ((yi > py) !== (yj > py)) && (px < ((xj - xi) * (py - yi)) / ((yj - yi) || 1e-9) + xi);
    if (intersect) inside = !inside;
  }
  return inside;
}

export function isBoxVisibleInPolys(box, visionEntries) {
  if (!box || !Array.isArray(visionEntries) || !visionEntries.length) return false;
  const cx = box.x + box.w / 2;
  const cy = box.y + box.h / 2;
  const ix = Math.min(box.w * 0.28, 18);
  const iy = Math.min(box.h * 0.28, 18);
  const probes = [
    [cx, cy],
    [box.x + ix, box.y + iy],
    [box.x + box.w - ix, box.y + iy],
    [box.x + ix, box.y + box.h - iy],
    [box.x + box.w - ix, box.y + box.h - iy]
  ];
  for (let v = 0; v < visionEntries.length; v++) {
    const entry = visionEntries[v];
    const b = entry.bounds;
    if (box.x + box.w < b.minX || box.x > b.maxX || box.y + box.h < b.minY || box.y > b.maxY) continue;
    for (let p = 0; p < probes.length; p++) {
      const px = probes[p][0], py = probes[p][1];
      if (px < b.minX || px > b.maxX || py < b.minY || py > b.maxY) continue;
      if (pointInPolygon(px, py, entry.poly)) return true;
    }
  }
  return false;
}

function traceFowShape(ctx, op, sc) {
  ctx.beginPath();
  if (op.kind === 'polygon' && Array.isArray(op.points) && op.points.length >= 3) {
    ctx.moveTo(op.points[0][0] * sc, op.points[0][1] * sc);
    for (let i = 1; i < op.points.length; i++) {
      ctx.lineTo(op.points[i][0] * sc, op.points[i][1] * sc);
    }
    ctx.closePath();
    return true;
  }
  if (op.kind === 'circle') {
    const w = Math.max(1, Number(op.w) || 0) * sc;
    const h = Math.max(1, Number(op.h) || 0) * sc;
    const cx = Number(op.x || 0) * sc + w / 2;
    const cy = Number(op.y || 0) * sc + h / 2;
    ctx.ellipse(cx, cy, w / 2, h / 2, 0, 0, TAU);
    return true;
  }
  const w = Math.max(1, Number(op.w) || 0) * sc;
  const h = Math.max(1, Number(op.h) || 0) * sc;
  ctx.rect(Number(op.x || 0) * sc, Number(op.y || 0) * sc, w, h);
  return true;
}

function tracePoly(ctx, poly, sc) {
  if (!Array.isArray(poly) || poly.length < 3) return false;
  ctx.beginPath();
  ctx.moveTo(poly[0][0] * sc, poly[0][1] * sc);
  for (let i = 1; i < poly.length; i++) {
    ctx.lineTo(poly[i][0] * sc, poly[i][1] * sc);
  }
  ctx.closePath();
  return true;
}

function mix32(h, n) {
  return Math.imul(h ^ (n | 0), 0x9e3779b1);
}

function mixPoly(h, poly) {
  if (!Array.isArray(poly)) return mix32(h, 0);
  h = mix32(h, poly.length);
  for (let i = 0; i < poly.length; i++) {
    const p = poly[i];
    h = mix32(h, Math.round(Number(p?.[0]) * 10) || 0);
    h = mix32(h, Math.round(Number(p?.[1]) * 10) || 0);
  }
  return h;
}

function fogStaticKey(cw, ch, doc, stamps) {
  let h = mix32(0x811c9dc5, cw);
  h = mix32(h, ch);
  h = mix32(h, doc.resetSeq);
  h = mix32(h, doc.baseCovered ? 1 : 0);
  const ops = doc.ops;
  h = mix32(h, ops.length);
  for (let i = 0; i < ops.length; i++) {
    const op = ops[i];
    h = mix32(h, op.op === 'hide' ? 1 : 2);
    h = mix32(h, op.kind === 'circle' ? 3 : (op.kind === 'polygon' ? 5 : 7));
    h = mix32(h, Math.round(Number(op.x) * 10) || 0);
    h = mix32(h, Math.round(Number(op.y) * 10) || 0);
    h = mix32(h, Math.round(Number(op.w) * 10) || 0);
    h = mix32(h, Math.round(Number(op.h) * 10) || 0);
    h = mix32(h, Number(op.at) || i);
    if (op.kind === 'polygon') h = mixPoly(h, op.points);
  }
  h = mix32(h, stamps.length);
  for (let i = 0; i < stamps.length; i++) {
    const st = stamps[i];
    h = mix32(h, Number(st?.at) || 0);
    h = mixPoly(h, st?.poly);
  }
  return h + ':' + cw + 'x' + ch;
}

let _maskCanvas = null;
let _staticMask = null;
let _staticKey = '';

function sizedCanvas(slot, cw, ch) {
  let canvas = slot === 'static' ? _staticMask : _maskCanvas;
  if (!canvas) {
    canvas = document.createElement('canvas');
    if (slot === 'static') _staticMask = canvas;
    else _maskCanvas = canvas;
  }
  if (canvas.width !== cw || canvas.height !== ch) {
    canvas.width = cw;
    canvas.height = ch;
    if (slot === 'static') _staticKey = '';
  }
  return canvas;
}

function paintStaticMask(mctx, cw, ch, doc, stamps, sc) {
  mctx.setTransform(1, 0, 0, 1, 0, 0);
  mctx.globalAlpha = 1;
  mctx.globalCompositeOperation = 'source-over';
  mctx.clearRect(0, 0, cw, ch);
  if (doc.baseCovered) {
    mctx.fillStyle = '#000000';
    mctx.fillRect(0, 0, cw, ch);
  }
  const timeline = [];
  for (let i = 0; i < doc.ops.length; i++) {
    const op = doc.ops[i];
    if (op) timeline.push({ kind: 'gm', at: Number(op.at) || i, order: i, op });
  }
  for (let i = 0; i < stamps.length; i++) {
    const st = stamps[i];
    if (st && Array.isArray(st.poly) && st.poly.length >= 3) {
      timeline.push({ kind: 'exp', at: Number(st.at) || 0, order: 100000 + i, poly: st.poly });
    }
  }
  timeline.sort((a, b) => (a.at - b.at) || (a.order - b.order));
  for (let i = 0; i < timeline.length; i++) {
    const ev = timeline[i];
    if (ev.kind === 'gm') {
      mctx.globalCompositeOperation = ev.op.op === 'hide' ? 'source-over' : 'destination-out';
      mctx.fillStyle = '#000000';
      if (traceFowShape(mctx, ev.op, sc)) mctx.fill();
    } else {
      mctx.globalCompositeOperation = 'destination-out';
      mctx.fillStyle = '#000000';
      if (tracePoly(mctx, ev.poly, sc)) mctx.fill();
    }
  }
  mctx.globalCompositeOperation = 'source-over';
  mctx.globalAlpha = 1;
}

function punchVisionLight(ctx, entry, sc) {
  if (!entry || !Array.isArray(entry.poly) || entry.poly.length < 3) return;
  const cx = Number(entry.cx);
  const cy = Number(entry.cy);
  const rPx = Math.max(12, Number(entry.radiusPx) || 0) * sc;
  ctx.save();
  if (!tracePoly(ctx, entry.poly, sc)) {
    ctx.restore();
    return;
  }
  ctx.clip();
  ctx.globalCompositeOperation = 'destination-out';
  if (Number.isFinite(cx) && Number.isFinite(cy) && rPx > 4) {
    const gx = cx * sc;
    const gy = cy * sc;
    const grad = ctx.createRadialGradient(gx, gy, 0, gx, gy, rPx);
    grad.addColorStop(0, 'rgba(0, 0, 0, 1)');
    grad.addColorStop(0.76, 'rgba(0, 0, 0, 1)');
    grad.addColorStop(0.92, 'rgba(0, 0, 0, 0.58)');
    grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(gx - rPx - 2, gy - rPx - 2, rPx * 2 + 4, rPx * 2 + 4);
  } else {
    ctx.fillStyle = '#000000';
    ctx.fill();
  }
  ctx.restore();
}

export function renderFowCanvas(canvas, {
  worldW,
  worldH,
  fowMode,
  fowDoc,
  dimOpacity = 0.62,
  gmAlpha = 0.55,
  isGm = false,
  visionEntries = [],
  exploredStamps = []
}) {
  if (!canvas || !worldW || !worldH) return;
  if (fowMode !== 'static' && fowMode !== 'dynamic') {
    canvas.hidden = true;
    return;
  }
  canvas.hidden = false;

  const maxDim = 2048;
  const sc = Math.min(1, maxDim / Math.max(worldW, worldH, 1));
  const cw = Math.max(1, Math.round(worldW * sc));
  const ch = Math.max(1, Math.round(worldH * sc));
  if (canvas.width !== cw || canvas.height !== ch) {
    canvas.width = cw;
    canvas.height = ch;
  }
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'source-over';
  ctx.clearRect(0, 0, cw, ch);

  const doc = normalizeFowDoc(fowDoc);
  const gmA = Math.max(0.1, Math.min(1, Number(gmAlpha) || 0.55));
  const mask = sizedCanvas('work', cw, ch);
  const mctx = mask.getContext('2d');
  if (!mctx) return;

  if (fowMode === 'static') {
    mctx.setTransform(1, 0, 0, 1, 0, 0);
    mctx.globalAlpha = 1;
    mctx.globalCompositeOperation = 'source-over';
    mctx.clearRect(0, 0, cw, ch);
    if (doc.baseCovered) {
      mctx.fillStyle = '#000000';
      mctx.fillRect(0, 0, cw, ch);
    }
    for (let i = 0; i < doc.ops.length; i++) {
      const op = doc.ops[i];
      if (!op) continue;
      mctx.globalCompositeOperation = op.op === 'hide' ? 'source-over' : 'destination-out';
      mctx.fillStyle = '#000000';
      if (traceFowShape(mctx, op, sc)) mctx.fill();
    }
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = isGm ? gmA : 1;
    ctx.drawImage(mask, 0, 0);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    return;
  }

  const stamps = Array.isArray(exploredStamps) ? exploredStamps : [];
  const key = fogStaticKey(cw, ch, doc, stamps);
  const stat = sizedCanvas('static', cw, ch);
  if (key !== _staticKey) {
    const sctx = stat.getContext('2d');
    if (!sctx) return;
    paintStaticMask(sctx, cw, ch, doc, stamps, sc);
    _staticKey = key;
  }
  mctx.setTransform(1, 0, 0, 1, 0, 0);
  mctx.globalAlpha = 1;
  mctx.globalCompositeOperation = 'source-over';
  mctx.clearRect(0, 0, cw, ch);
  mctx.drawImage(stat, 0, 0);
  for (let i = 0; i < visionEntries.length; i++) punchVisionLight(mctx, visionEntries[i], sc);

  const rawDim = Math.max(0.1, Math.min(0.95, Number(dimOpacity) || 0.62));
  const effDim = isGm
    ? (gmA >= 0.98 ? rawDim : Math.max(0.16, Math.min(rawDim, gmA * 0.62)))
    : rawDim;
  ctx.globalCompositeOperation = 'source-over';
  ctx.fillStyle = `rgba(12, 16, 26, ${effDim})`;
  ctx.fillRect(0, 0, cw, ch);

  for (let i = 0; i < visionEntries.length; i++) punchVisionLight(ctx, visionEntries[i], sc);

  if (isGm && gmA < 0.995) {
    ctx.save();
    ctx.globalCompositeOperation = 'destination-out';
    ctx.drawImage(mask, 0, 0);
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = gmA;
    ctx.drawImage(mask, 0, 0);
    ctx.restore();
  } else {
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    ctx.drawImage(mask, 0, 0);
  }
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'source-over';
}

export function simplifyPolygon(poly, minDist = 6) {
  if (!Array.isArray(poly) || poly.length < 3) return [];
  const out = [poly[0]];
  const minD2 = minDist * minDist;
  for (let i = 1; i < poly.length; i++) {
    const prev = out[out.length - 1];
    const cur = poly[i];
    const dx = cur[0] - prev[0];
    const dy = cur[1] - prev[1];
    if (dx * dx + dy * dy >= minD2) out.push([Math.round(cur[0]), Math.round(cur[1])]);
  }
  return out.length >= 3 ? out : poly.map((p) => [Math.round(p[0]), Math.round(p[1])]);
}
