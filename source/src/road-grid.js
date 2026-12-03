export const ROAD_CELL = 8;
export const ROAD_GRID_DEPTH = 6;
const half = ROAD_CELL / 2;
const zoned = new Set(['arterial', 'secondary', 'local-wide', 'local', 'alley']);
export const ROAD_GRID_SIDES = [['both', '两侧'], ['left', '左侧'], ['right', '右侧'], ['none', '关闭']];

export function roadGridSides(road) {
  if (!road || road.kind !== 'road' || road.geometryType === 'polygon' ||
      road.structure && road.structure !== 'ground' || road.stackLevel ||
      /跑道|滑行道|runway|taxiway/i.test(road.attributes?.Asset || '')) return 'none';
  const eligible = zoned.has(road.type) ||
    road.type === 'path' && /步行街|行人街道|pedestrian street/i.test(road.attributes?.Asset || '');
  return eligible ? road.zoningSide || 'both' : 'none';
}

const add = (a, b, d) => [a[0] + b[0] * d, a[1] + b[1] * d];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1];
const diff = (a, b) => [b[0] - a[0], b[1] - a[1]];
function unit(a, b) {
  const d = diff(a, b), n = Math.hypot(...d);
  return n > 1e-8 ? d.map(value => value / n) : null;
}

function offsetPath(points, offset) {
  const clean = points.filter((p, i) => !i || unit(points[i - 1], p));
  if (clean.length < 2) return [];
  const normals = clean.slice(1).map((b, i) => {
    const [x, y] = unit(clean[i], b);
    return [y, -x];
  });
  return clean.map((p, i) => {
    const before = normals[i - 1], after = normals[i];
    if (!before || !after) return add(p, before || after, offset);
    const tangent = add(before, after, 1);
    return add(p, tangent, offset / Math.max(.66, dot(tangent, before)));
  });
}

function measurablePath(points) {
  if (points.length < 2) return null;
  const segments = [];
  let length = 0;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1], b = points[i], n = Math.hypot(...diff(a, b));
    if (n > 1e-8) { segments.push({ a, b, start: length, end: length + n }); length += n; }
  }
  if (!segments.length) return null;
  return { length, sample(station) {
    let lo = 0, hi = segments.length - 1;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (segments[mid].end < station) lo = mid + 1;
      else hi = mid;
    }
    const { a, b, start, end } = segments[lo];
    return add(a, diff(a, b), Math.max(0, Math.min(1, (station - start) / (end - start))));
  } };
}

function square(center, axes, roadId, side) {
  const [along, outward] = axes;
  const a = add(center, along, -half), b = add(center, along, half);
  return { center, axes, roadId, side,
    corners: [add(a, outward, -half), add(b, outward, -half), add(b, outward, half), add(a, outward, half)] };
}

export function roadGridCells(road, bounds, claim) {
  const sides = roadGridSides(road), cells = [];
  if (sides === 'none') return cells;
  for (const [side, sign] of [['left', 1], ['right', -1]]) {
    if (sides !== 'both' && sides !== side) continue;
    for (const points of [road.points, ...(road.additionalParts || [])]) {
      const edge = measurablePath(offsetPath(points, road.width * sign / 2));
      if (!edge) continue;
      const columns = Math.floor((edge.length + 1e-7) / ROAD_CELL);
      for (let start = 0; start < columns;) {
        // Keep consecutive lots square and aligned on bends. Where the verge
        // turns away from a common line, start a new group of columns.
        let count = Math.min(6, columns - start), along, outward, anchor, clearance;
        for (; count >= 1; count--) {
          const a = edge.sample(start * ROAD_CELL), b = edge.sample((start + count) * ROAD_CELL);
          along = unit(a, b);
          if (!along) continue;
          outward = [along[1] * sign, -along[0] * sign];
          anchor = add(a, diff(a, b), .5);
          const deviations = [.25, .5, .75].map(t =>
            dot(diff(anchor, edge.sample((start + count * t) * ROAD_CELL)), outward));
          clearance = Math.max(0, ...deviations);
          if (count === 1 || Math.max(...deviations.map(Math.abs)) <= .8) break;
        }
        if (!count) { start++; continue; }
        for (let col = 0; col < count; col++) {
          const verge = add(anchor, along, (col + .5 - count / 2) * ROAD_CELL);
          const pad = ROAD_CELL * ROAD_GRID_DEPTH + half + clearance;
          if (verge[0] < bounds[0] - pad || verge[0] > bounds[2] + pad ||
              verge[1] < bounds[1] - pad || verge[1] > bounds[3] + pad) continue;
          for (let row = 0; row < ROAD_GRID_DEPTH; row++) {
            const center = add(verge, outward, clearance + half + ROAD_CELL * row);
            const cell = square(center, [along, outward], road.id, side);
            if (claim && !claim(cell)) break;
            cells.push(cell);
          }
        }
        start += count;
      }
    }
  }
  return cells;
}

function cellsOverlap(a, b) {
  const separation = diff(a.center, b.center);
  return [...a.axes, ...b.axes].every(axis => {
    const extent = [...a.axes, ...b.axes].reduce((sum, v) => sum + half * Math.abs(dot(axis, v)), 0);
    return Math.abs(dot(axis, separation)) < extent - .12;
  });
}

export function createRoadGridOccupancy() {
  const cells = new Map(), bucket = p => Math.floor(p / ROAD_CELL);
  const key = (x, y) => x + ':' + y;
  return {
    overlaps(cell, ignoredRoad = null) {
      const [x, y] = cell.center.map(bucket);
      for (let i = x - 2; i <= x + 2; i++) for (let j = y - 2; j <= y + 2; j++) {
        if (cells.get(key(i, j))?.some(other => other.roadId !== ignoredRoad && cellsOverlap(cell, other))) return true;
      }
      return false;
    },
    add(cell) {
      const at = key(...cell.center.map(bucket));
      if (!cells.has(at)) cells.set(at, []);
      cells.get(at).push(cell);
    },
  };
}

// Clip a road segment to the cell's coordinates, padded by the road half width.
export function roadCoversCell(cell, { a, b, feature }) {
  const start = diff(cell.center, a), step = diff(a, b);
  const radius = half + feature.width / 2 - .12;
  let lo = 0, hi = 1;
  for (const axis of cell.axes) {
    const from = dot(start, axis), dist = dot(step, axis);
    if (Math.abs(dist) < 1e-8) {
      if (Math.abs(from) >= radius) return false;
      continue;
    }
    const t0 = (-radius - from) / dist, t1 = (radius - from) / dist;
    lo = Math.max(lo, Math.min(t0, t1));
    hi = Math.min(hi, Math.max(t0, t1));
    if (lo > hi) return false;
  }
  return true;
}
