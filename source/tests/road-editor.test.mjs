import test from 'node:test';
import assert from 'node:assert/strict';
import {editorShape} from '../src/editor-geometry.js';
import {circleSegmentHits} from '../src/road-geometry.js';
import {createRoadSegmentIndex} from '../src/edit-performance.js';
import {createRoadGridOccupancy,roadCoversCell,roadGridCells} from '../src/road-grid.js';
import {initialProject,prepareEditor} from '../src/model.js';
import {packProject,unpackProject} from '../src/project-file.js';

const close=(a,b)=>assert(Math.abs(a-b)<1e-7);
const bounds=[0,0,1000,1000];
const straight={id:'one',kind:'road',name:'街道',type:'secondary',structure:'ground',width:28,corridor:44,
 points:[[100,200],[180,200]],notes:''};

test('road curves preserve their anchors, exact sweep and edited tangent through a save',async()=>{
 const quadratic=editorShape('road-curve',[[100,200],[150,110],[220,200]],false);
 assert.deepEqual(quadratic.points[0],[100,200]);
 assert.deepEqual(quadratic.points.at(-1),[220,200]);
 assert(quadratic.points.some(([,y])=>y<170));
 const controls=[[100,200],[180,180],[250,225]],tangents=[null,[75,0],null];
 const spline=editorShape('road-spline',controls,false,{tangents});
 assert.deepEqual(spline.handles[1],[205,180]);
 assert(spline.points.some(p=>p===controls[1]));
 const sweep=-Math.PI*1.5;
 const arc=editorShape('road-arc',[[300,300],[350,300],[300,350]],false,{sweep});
 close(arc.points.at(-1)[0],300);
 close(arc.points.at(-1)[1],350);
 for(const [x,y] of arc.points)close(Math.hypot(x-300,y-300),50);
 assert.equal(editorShape('road-arc',arc.controls,true,{sweep}),null);
 const p=prepareEditor(initialProject());
 p.settings.editor.roadGrid=false;
 p.features=[{...straight,points:spline.points,shape:{type:'road-spline',controls,tangents},zoningSide:'right'},
  {...straight,id:'two',points:arc.points,shape:{type:'road-arc',controls:arc.controls,sweep}}];
 const saved=(await unpackProject(await packProject(p))).project;
 assert.equal(saved.settings.editor.roadGrid,false);
 assert.deepEqual(saved.features[0].shape,p.features[0].shape);
 assert.equal(saved.features[0].zoningSide,'right');
 assert.deepEqual(saved.features[1].shape,p.features[1].shape);
});

test('roadside rows start at the actual road edge and keep constant 8 m squares',()=>{
 const cells=roadGridCells(straight,bounds);
 assert.equal(cells.length,10*6*2);
 assert.deepEqual(cells.filter(c=>c.side==='left').slice(0,6).map(c=>c.center[1]),[182,174,166,158,150,142]);
 const right=roadGridCells({...straight,zoningSide:'right'},bounds);
 assert.deepEqual(right[0].corners,[[100,214],[108,214],[108,222],[100,222]]);
 assert.equal(right.length,60);
 assert.equal(roadGridCells({...straight,structure:'elevated'},bounds).length,0);
 assert.equal(roadGridCells({...straight,type:'highway'},bounds).length,0);
 assert.equal(roadGridCells({...straight,attributes:{Asset:'机场滑行道'}},bounds).length,0);
});

test('arc snap finds real segment connections without altering its radius',()=>{
 const hits=circleSegmentHits([0,0],5,[-5,3],[6,3]);
 assert.equal(hits.length,2);
 close(hits[0].point[0],-4);
 close(hits[1].point[0],4);
 assert.deepEqual(circleSegmentHits([0,0],5,[-5,5],[5,5]),[{t:.5,point:[0,5]}]);
 assert.deepEqual(circleSegmentHits([0,0],5,[1,3],[2,3]),[]);
});

test('parallel streets 124 m apart fit two full grids, while a crossing takes away obstructed cells',()=>{
 const other={...straight,id:'two',points:[[100,324],[180,324]]};
 const crossing={...straight,id:'three',points:[[140,100],[140,400]]};
 const cellCount=roads=>{
  const index=createRoadSegmentIndex(roads,64),occupancy=createRoadGridOccupancy();
  return roads.slice(0,2).map(road=>roadGridCells(road,bounds,cell=>{
   if(occupancy.overlaps(cell)||[...index.nearby(cell.center,24)].some(s=>s.feature.id!==road.id&&roadCoversCell(cell,s)))return false;
   occupancy.add(cell);
   return true;
  }).length);
 };
 assert.deepEqual(cellCount([straight,other]),[120,120]);
 assert.deepEqual(cellCount([straight,other,crossing]),[72,72]);
});
