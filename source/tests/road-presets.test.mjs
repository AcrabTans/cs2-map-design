import test from 'node:test';
import assert from 'node:assert/strict';
import {ROAD_CATEGORIES,BUILTIN_ROAD_PRESETS,roadCategoryKey,roadCategoryLayers,roadPresetCatalog,validateRoadPreset,presetRoadAttributes} from '../src/road-presets.js';
import {groupForLayer,layerKey} from '../src/model.js';

test('road categories keep their existing feature types and share the network edit group',()=>{
 assert.equal(ROAD_CATEGORIES.length,7);
 assert.deepEqual(roadCategoryLayers('road:small'),['road:alley','road:local','road:local-wide','road:path']);
 for (const [key,,types] of ROAD_CATEGORIES) for (const type of types) {
  const layer=layerKey({kind:'road',type});
  assert.equal(roadCategoryKey(layer),key);
  assert.equal(groupForLayer(layer),'network');
  assert(BUILTIN_ROAD_PRESETS.some(p=>p.type===type));
 }
});

test('user presets overlay built-ins and keep independent road attributes',()=>{
 const standard=BUILTIN_ROAD_PRESETS.find(p=>p.key==='local-2');
 const override={...standard,name:'我的双车道',width:18};
 const custom={...standard,key:'custom-one-way',direction:'one-way'};
 const catalog=roadPresetCatalog([override,custom]);
 assert.equal(catalog.length,BUILTIN_ROAD_PRESETS.length+1);
 assert.equal(catalog.find(p=>p.key===standard.key).width,18);
 assert.equal(standard.width,16);
 assert.deepEqual(presetRoadAttributes(custom),{Asset:standard.name,Lane:2,Direction:'Forward',RoadDirection:'one-way'});
 assert.throws(()=>validateRoadPreset({...custom,corridor:2}),/走廊/);
});
