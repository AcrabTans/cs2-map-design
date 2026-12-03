import { ROAD_SHAPES, roadCurveGeometry, roadShape } from './road-geometry.js';

export const EDITOR_SHAPES = {
  line: { name: '直线', steps: ['起点', '终点'] },
  ...ROAD_SHAPES,
  rectangle: { name: '矩形', steps: ['第一个角', '对角'] },
  square: { name: '正方形', steps: ['第一个角', '对角方向与边长'] },
  triangle: { name: '正三角形', steps: ['中心', '顶点'] },
  hexagon: { name: '正六边形', steps: ['中心', '顶点'] },
  circle: { name: '圆', steps: ['圆心', '半径端点'] },
  semicircle: { name: '半圆', steps: ['圆心', '直径端点', '弧线朝向'] },
  ellipse: { name: '椭圆', steps: ['中心', '长轴端点', '短轴宽度'] },
};

const edgeSteps = {
  circle: ['圆周起点','直径另一端'],
  semicircle: ['直径起点','直径另一端','弧线朝向'],
  ellipse: ['长轴起点','长轴另一端','短轴宽度'],
  triangle: ['第一个顶点','相邻顶点'],
  hexagon: ['第一个顶点','相邻顶点'],
  'road-arc': ['弧线起点','终点','弯向'],
};
export const editorDrawingSteps = type => edgeSteps[type] ?? EDITOR_SHAPES[type].steps;

export function editorShapeFromEdge(type, controls, closedArea, options = {}) {
  if(type==='road-curve'&&controls.length===3&&options.endTangent){
    const [start,control,end]=controls,[tx,ty]=options.endTangent;
    const length=Math.hypot(tx,ty),ux=tx/length,uy=ty/length;
    const back=Math.max(1,(end[0]-control[0])*ux+(end[1]-control[1])*uy);
    return editorShape(type,[start,[end[0]-ux*back,end[1]-uy*back],end],closedArea,options);
  }
  if (!edgeSteps[type]) return editorShape(type, controls, closedArea, options);
  if (controls.length !== edgeSteps[type].length) return null;
  const [start, end, side] = controls;
  const dx = end[0]-start[0], dy = end[1]-start[1], chord = Math.hypot(dx,dy);
  if (chord < 1) return null;
  const mid = [(start[0]+end[0])/2,(start[1]+end[1])/2];
  const normal = [-dy/chord,dx/chord];
  const shifted = offset => [mid[0]+normal[0]*offset,mid[1]+normal[1]*offset];
  if (type==='road-arc') {
    const h = (side[0]-mid[0])*normal[0]+(side[1]-mid[1])*normal[1];
    const half = chord/2;
    let sweep = options.sweep, rise = h;
    if(sweep==null&&options.radius==null&&options.endTangent){
      const [tx,ty]=options.endTangent,length=Math.hypot(tx,ty);
      const nx=-ty/length,ny=tx/length,offset=chord**2/(-2*(nx*dx+ny*dy));
      if(Number.isFinite(offset)&&Math.abs(offset)<=8*chord){
        const center=[end[0]+nx*offset,end[1]+ny*offset];
        const a=[start[0]-center[0],start[1]-center[1]],b=[end[0]-center[0],end[1]-center[1]];
        sweep=Math.atan2(a[0]*b[1]-a[1]*b[0],a[0]*b[0]+a[1]*b[1]);
        if(Math.abs(h)>half)sweep-=Math.sign(sweep)*2*Math.PI;
        const shape=editorShape(type,[center,start,end],closedArea,{sweep});
        if(shape)return shape;
        sweep=null;
      }
    }
    if (sweep != null) rise = -Math.sign(sweep)*half*Math.tan(Math.abs(sweep)/4);
    else if (options.radius != null) {
      if (options.radius<half-1e-6) return null;
      const fromCenter = Math.sqrt(Math.max(0,options.radius**2-half**2));
      rise = (Math.sign(h)||1)*(Math.abs(h)>half?options.radius+fromCenter:half**2/(options.radius+fromCenter));
    }
    if (Math.abs(rise)<.01) return null;
    sweep ??= -4*Math.atan(rise/half);
    const center=shifted((rise-half**2/rise)/2);
    return editorShape(type,[center,start,end],closedArea,{sweep});
  }
  if (type==='triangle'||type==='hexagon') {
    const count=type==='triangle'?3:6;
    return editorShape(type,[shifted(chord/(2*Math.tan(Math.PI/count))),start],closedArea);
  }
  return editorShape(type,side?[mid,start,side]:[mid,start],closedArea);
}

export function editorShapeDimensions(type, controls) {
  const [a,b,c]=controls;
  const width=Math.abs(b[0]-a[0]),height=Math.abs(b[1]-a[1]),radius=Math.hypot(width,height);
  if (type==='rectangle') return [['横边',width],['纵边',height]];
  if (type==='square') return [['边长',width]];
  if (type==='triangle'||type==='hexagon') return [['边长',radius*(type==='triangle'?Math.sqrt(3):1)]];
  if (type==='ellipse') return [['长轴',2*radius],['短轴',2*Math.hypot(c[0]-a[0],c[1]-a[1])]];
  if (['circle','semicircle','road-arc'].includes(type)) return [['半径',radius]];
  return [];
}

export function resizeEditorDimensions(type, controls, pin, values, closedArea, options) {
  const original=editorShapeDimensions(type,controls).map(([,size])=>size);
  if(!original.length||values.length!==original.length||values.some(n=>!Number.isFinite(n)||n<1))return null;
  if(type==='ellipse'&&values[1]>values[0])return null;
  const sx=values[0]/original[0],sy=values.length>1?values[1]/original[1]:sx;
  // Ellipse axes need not align with the map. Work in that shape's own basis.
  const dx=controls[1][0]-controls[0][0],dy=controls[1][1]-controls[0][1],r=Math.hypot(dx,dy);
  const ux=type==='ellipse'?dx/r:1,uy=type==='ellipse'?dy/r:0;
  const scaled=controls.map(([x,y])=>{
    const a=((x-pin[0])*ux+(y-pin[1])*uy)*sx;
    const b=(-(x-pin[0])*uy+(y-pin[1])*ux)*sy;
    return [pin[0]+ux*a-uy*b,pin[1]+uy*a+ux*b];
  });
  return editorShape(type,scaled,closedArea,options);
}

export function editorShape(type, controls, closedArea, options) {
  if (roadShape(type)) return closedArea ? null : roadCurveGeometry(type, controls, options);
  const definition = Object.hasOwn(EDITOR_SHAPES, type) ? EDITOR_SHAPES[type] : null;
  if (!definition || controls.length !== definition.steps.length) return null;
  const [origin, end, side] = controls;
  const [x, y] = origin;
  let dx = end[0] - x, dy = end[1] - y;
  if (type === 'line') return Math.hypot(dx, dy) >= 1 ? { points: controls, controls, lines: [{ points: [origin, end], label: '长度' }], markers: [] } : null;
  if (type === 'rectangle' || type === 'square') {
    if (type === 'square') {
      const edge = Math.max(Math.abs(dx), Math.abs(dy));
      dx = (dx < 0 ? -1 : 1) * edge;
      dy = (dy < 0 ? -1 : 1) * edge;
    }
    if (Math.abs(dx) < 1 || Math.abs(dy) < 1) return null;
    const corner = [x + dx, y + dy];
    const points = [origin, [x + dx, y], corner, [x, y + dy]];
    if (!closedArea) points.push(origin);
    const lines = [
      { points: [origin, points[1]], label: type === 'square' ? '边长' : '横宽' },
      { points: [points[1], corner], label: '纵高' },
    ];
    if (type === 'square') lines.pop();
    return { points, controls: [origin, corner], lines, markers: [{ point: [x + dx / 2, y + dy / 2], label: '中心' }] };
  }

  const radius = Math.hypot(dx, dy);
  if (radius < 1) return null;
  const ux = dx / radius, uy = dy / radius;
  const along = (a, b = 0) => [x + ux * a - uy * b, y + uy * a + ux * b];
  let width = radius, span = 2 * Math.PI;
  let count = Math.min(240, Math.max(48, Math.ceil(Math.PI * Math.sqrt(radius))));
  const centerLabel = (type === 'circle' || type === 'semicircle') ? '圆心' : '中心';
  const markers = [{ point: origin, label: centerLabel }];
  const lines = [{ points: [origin, end], label: type === 'circle' ? '半径' : '外接半径' }];
  let handles = controls;
  if (type === 'triangle') count = 3;
  if (type === 'hexagon') count = 6;
  if (side) {
    const offset = -uy * (side[0] - x) + ux * (side[1] - y);
    if (Math.abs(offset) < 1) return null;
    const sign = Math.sign(offset);
    const opposite = along(-radius);
    if (type === 'semicircle') {
      span = sign * Math.PI;
      count = Math.ceil(count / 2);
      const arcMiddle = along(0, sign * radius);
      handles = [origin, end, arcMiddle];
      lines[0] = { points: [opposite, end], label: '直径' };
      lines.push({ points: [origin, arcMiddle], label: '半径' });
    } else {
      width = Math.min(radius, Math.abs(offset));
      handles = [origin, end, along(0, sign * width)];
      lines[0] = { points: [opposite, end], label: '长轴' };
      lines.push({ points: [along(0, -width), along(0, width)], label: '短轴' });
      const focus = Math.sqrt(radius * radius - width * width);
      if (focus > 0.01) {
        const f1 = along(-focus), f2 = along(focus);
        markers.push({ point: f1, label: '焦点 F₁' }, { point: f2, label: '焦点 F₂' });
        lines.push({ points: [f1, f2], label: '焦距', secondary: true });
      }
      else markers[0].label = '中心、两焦点';
    }
  }
  const arc = type === 'semicircle';
  const points = Array.from({ length: count + Number(arc) }, (_, i) => {
    const angle = span * i / count;
    return i === 0 ? end : along(radius * Math.cos(angle), width * Math.sin(angle));
  });
  if (type === 'triangle' || type === 'hexagon') lines.push({ points: [points[0], points[1]], label: '边长' });
  if (arc) points[points.length - 1] = along(-radius);
  else if (!closedArea) points.push(points[0]);
  return { points, controls: handles, lines, markers };
}

export function geometryInsideEditorBox(parts, box, padding = 0) {
  const [left, top, right, bottom] = box;
  // A rectangular selection is convex, so containing all vertices contains
  // the intervening straight edges too. Padding includes a drawn stroke.
  return parts.every(points => points.every(([x, y]) =>
    x - padding >= left && x + padding <= right && y - padding >= top && y + padding <= bottom));
}

export function findEditorReference(point, references, { snap, align, radius, exclude }) {
  let closest = null, nearestX = null, nearestY = null;
  let best = radius, bestX = radius, bestY = radius;
  for (const reference of references) {
    if (reference.id === exclude) continue;
    const target = reference.points[0];
    const dx = Math.abs(target[0] - point[0]), dy = Math.abs(target[1] - point[1]);
    if (snap && dx <= best && dy <= best) {
      const distance = Math.hypot(dx, dy);
      if (distance <= best) { closest = target; best = distance; }
    }
    if (align && dx <= bestX) { nearestX = target; bestX = dx; }
    if (align && dy <= bestY) { nearestY = target; bestY = dy; }
  }
  if (closest) return { point: [...closest], marker: closest, guides: [] };
  if (!nearestX && !nearestY) return null;
  const aligned = [nearestX?.[0] ?? point[0], nearestY?.[1] ?? point[1]];
  const guides = [nearestX, nearestY].filter(Boolean).map(target => [target, aligned]);
  return { point: aligned, marker: aligned, guides };
}
