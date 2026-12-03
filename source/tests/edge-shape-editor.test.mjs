import test from 'node:test';
import assert from 'node:assert/strict';
import {editorShapeFromEdge,editorShapeDimensions,resizeEditorDimensions} from '../src/editor-geometry.js';

const near=(a,b)=>assert(Math.abs(a-b)<1e-8);
const equalPoint=(a,b)=>a.forEach((v,i)=>near(v,b[i]));
const distance=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);

test('diameter and adjacent vertices remain at clicked positions on new shapes',()=>{
 const circle=editorShapeFromEdge('circle',[[50,70],[130,70]],true);
 assert.deepEqual(circle.controls,[[90,70],[50,70]]);
 const semi=editorShapeFromEdge('semicircle',[[50,70],[130,70],[90,100]],true);
 equalPoint(semi.points[0],[50,70]);
 equalPoint(semi.points.at(-1),[130,70]);
 assert(semi.points.some(p=>p[1]>100));
 const ellipse=editorShapeFromEdge('ellipse',[[50,70],[130,70],[90,88]],true);
 assert.deepEqual(editorShapeDimensions('ellipse',ellipse.controls),[['长轴',80],['短轴',36]]);
 for(const type of ['triangle','hexagon']){
  const shape=editorShapeFromEdge(type,[[50,70],[130,70]],true);
  equalPoint(shape.points[0],[50,70]);
  equalPoint(shape.points[1],[130,70]);
 }
});

test('changing dimensions keeps the fixed vertex or circle rim in place',()=>{
 const circle=editorShapeFromEdge('circle',[[50,70],[130,70]],true);
 const changed=resizeEditorDimensions('circle',circle.controls,[50,70],[60],true);
 assert.deepEqual(changed.controls,[[110,70],[50,70]]);
 const triangle=editorShapeFromEdge('triangle',[[50,70],[130,70]],true);
 const anchor=triangle.points[2];
 const tri=resizeEditorDimensions('triangle',triangle.controls,anchor,[120],true);
 equalPoint(tri.points[2],anchor);
 near(distance(tri.points[0],tri.points[1]),120);
});

test('road arc infers a center after both ends and supports signed sweeps',()=>{
 for(const angle of [Math.PI/2,-Math.PI/2,Math.PI*1.5]){
  const arc=editorShapeFromEdge('road-arc',[[50,70],[130,70],[90,95]],false,{sweep:angle});
  equalPoint(arc.points[0],[50,70]);
  equalPoint(arc.points.at(-1),[130,70]);
  near(arc.sweep,angle);
 }
});

test('endpoint tangent aligns a bend and an unlocked arc without moving the endpoint',()=>{
 const start=[40,80],end=[120,120],axis=[70,0];
 const curve=editorShapeFromEdge('road-curve',[start,[65,96],end],false,{endTangent:axis});
 equalPoint(curve.points.at(-1),end);
 near(curve.controls[1][1],end[1]);
 const arc=editorShapeFromEdge('road-arc',[start,end,[80,85]],false,{endTangent:axis});
 equalPoint(arc.points.at(-1),end);
 near(arc.controls[0][0],end[0]);
});
