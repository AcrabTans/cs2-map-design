export const ROAD_SHAPES = {
  'road-curve': { name: '单点曲线', steps: ['起点', '弯向控制点', '终点'] },
  'road-spline': { name: '多点连续曲线', steps: ['起点', '经过点'], continuous: true },
  'road-arc': { name: '圆心弧线', steps: ['圆心', '弧线起点', '终止方向'] },
};

export const roadShape = type => Object.hasOwn(ROAD_SHAPES, type);
const tau = Math.PI * 2;
const delta = (a, b) => [b[0] - a[0], b[1] - a[1]];
const at = (p, v, k) => [p[0] + v[0] * k, p[1] + v[1] * k];
const norm = v => Math.hypot(...v);
const dot = (u, v) => u[0] * v[0] + u[1] * v[1];
const blend = (a, b, t) => at(a, delta(a, b), t);
const curveLength = points => points.slice(1).reduce((n, p, i) => n + norm(delta(points[i], p)), 0);
const mid = points => points[Math.floor(points.length / 2)];

function sampleBezier(points, a, b, c, d, remaining) {
  // Keep the sampled centerline close enough for hit-testing and 8 m cells.
  // Split bent spans even when their station-to-station distance is short.
  const flatten = (a, b, c, d, depth) => {
    const uv = delta(a, d);
    const length = norm(uv);
    const flat = [b, c].every(p => {
      const v = delta(a, p);
      const along = dot(uv, v);
      return Math.abs(uv[0] * v[1] - uv[1] * v[0]) <= length * .16 &&
        along >= 0 && along <= length ** 2;
    });
    if (depth === 0 || points.length >= remaining || length > 0 && flat) {
      points.push(d);
      return;
    }
    const ab = blend(a, b, .5), bc = blend(b, c, .5), cd = blend(c, d, .5);
    const abc = blend(ab, bc, .5), bcd = blend(bc, cd, .5), center = blend(abc, bcd, .5);
    flatten(a, ab, abc, center, depth - 1);
    flatten(center, bcd, cd, d, depth - 1);
  };
  flatten(a, b, c, d, 8);
}

function automaticTangent(controls, index) {
  const here = controls[index], before = controls[index - 1], after = controls[index + 1];
  if (!before) return delta(here, after);
  if (!after) return delta(before, here);
  const incoming = delta(before, here), outgoing = delta(here, after);
  const a = norm(incoming), b = norm(outgoing);
  const unit = at(incoming.map(n => n / a), outgoing, 1 / b);
  return unit.map(n => n * Math.min(a, b) / 2);
}

export function signedRoadSweep(center, start, toward) {
  const [x, y] = delta(center, start), [u, v] = delta(center, toward);
  return Math.atan2(x * v - y * u, x * u + y * v);
}

export function arcPoint(center, start, sweep) {
  const [x, y] = delta(center, start), c = Math.cos(sweep), s = Math.sin(sweep);
  return [center[0] + x * c - y * s, center[1] + x * s + y * c];
}

export function circleSegmentHits(center, radius, a, b) {
  const axis = delta(a, b), origin = delta(center, a), size = dot(axis, axis);
  if (!size) return [];
  const along = -dot(axis, origin) / size;
  const closest = at(origin, axis, along), remainder = radius ** 2 - dot(closest, closest);
  if (remainder < 0) return [];
  const offset = Math.sqrt(remainder / size);
  const roots = offset ? [along - offset, along + offset] : [along];
  return roots.filter(t => t >= 0 && t <= 1).map(t => ({ t, point: at(a, axis, t) }));
}

export function roadCurveGeometry(type, controls, options = {}) {
  let [a, b, c] = controls;
  const guide = (points, label = null) => ({ points, label, secondary: true });
  const geometry = { controls, lines: [], markers: [], dimensions: [] };
  if (type === 'road-arc') {
    if (controls.length !== 3 || norm(delta(a, c)) < 1) return null;
    const radius = norm(delta(a, b)), sweep = options.sweep ?? signedRoadSweep(a, b, c);
    if (radius < 1 || Math.abs(sweep) * radius < 1 || Math.abs(sweep) > tau) return null;
    const count = Math.max(2, Math.ceil(Math.abs(sweep) / Math.min(.12, Math.sqrt(1.28 / radius))));
    const points = Array.from({ length: count + 1 }, (_, i) => arcPoint(a, b, sweep * i / count));
    c = points.at(-1);
    return { ...geometry, points, controls: [a, b, c], sweep,
      lines: [guide([a, b], '半径'), guide([a, c])],
      markers: [{ point: a, label: '圆心' }],
      dimensions: [
        { point: mid(points), label: '弧长', meters: Math.abs(sweep) * radius },
        { point: a, label: '圆心角', degrees: sweep * 180 / Math.PI },
      ] };
  }
  if (type === 'road-curve') {
    if (controls.length !== 3 || norm(delta(a, c)) < 1 || norm(delta(a, b)) < .05 || norm(delta(b, c)) < .05) return null;
    const points = [a];
    sampleBezier(points, a, blend(a, b, 2 / 3), blend(c, b, 2 / 3), c, 4800);
    return { ...geometry, points, lines: [guide([a, b]), guide([b, c])],
      dimensions: [{ point: mid(points), label: '曲线长度', meters: curveLength(points) }] };
  }
  if (controls.length < 2 || controls.length > 120 ||
      controls.slice(1).some((p, i) => norm(delta(controls[i], p)) < 1)) return null;
  const tangents = controls.map((_, i) => options.tangents?.[i] ?? automaticTangent(controls, i));
  const points = [a];
  for (let i = 0; i < controls.length - 1; i++) {
    const start = controls[i], end = controls[i + 1];
    sampleBezier(points, start, at(start, tangents[i], 1 / 3), at(end, tangents[i + 1], -1 / 3), end,
      4800 - (controls.length - 1 - i) * 9);
  }
  const handles = controls.map((p, i) => at(p, tangents[i], i === controls.length - 1 ? -1 / 3 : 1 / 3));
  return { ...geometry, points, handles,
    lines: handles.map((handle, i) => guide([controls[i], handle])),
    dimensions: [{ point: mid(points), label: '曲线长度', meters: curveLength(points) }] };
}

export function roadDirection(origin, toward, direction, length) {
  const uv = direction || delta(origin, toward);
  const size = norm(uv);
  if (!size) return toward;
  const along = dot(delta(origin, toward), uv) < 0 ? -1 : 1;
  return at(origin, uv, length === undefined ? dot(delta(origin, toward), uv) / size ** 2 : along * length / size);
}

export function roadTangent(hit) {
  if (!hit) return null;
  const parent = hit.partIndex === 0 ? hit.feature.points : hit.feature.additionalParts[hit.partIndex - 1];
  return delta(parent[hit.index], parent[hit.index + 1]);
}
