import test from 'node:test';
import assert from 'node:assert/strict';
import {BUILTIN_BUILDING_PACKS} from '../src/building-asset-data.js';
import {validateBuildingPacks,buildingPacksFor,includePlacedAsset,makeBuildingAssetFeature} from '../src/building-assets.js';
import {initialProject,prepareEditor} from '../src/model.js';
import {packProject,unpackProject} from '../src/project-file.js';
test('22 built-in packs preserve 6390 two-dimensional building projections',()=>{
 validateBuildingPacks(BUILTIN_BUILDING_PACKS);
 assert.equal(BUILTIN_BUILDING_PACKS.length,22);
 assert.equal(BUILTIN_BUILDING_PACKS.reduce((n,p)=>n+p.assets.length,0),6390);
 assert.equal(BUILTIN_BUILDING_PACKS.filter(p=>p.builtinGroup==='dlc').length,12);
 assert.equal(BUILTIN_BUILDING_PACKS.filter(p=>p.builtinGroup==='official').length,9);
 assert(BUILTIN_BUILDING_PACKS.every(p=>!p.lods&&p.assets.every(a=>a.rings.length)));
});
test('saving a placed DLC asset keeps only the placed projection',async()=>{
 const p=BUILTIN_BUILDING_PACKS.find(p=>p.id==='citystations'),a=p.assets[0];const project=includePlacedAsset(prepareEditor(initialProject()),p,a);project.features=[makeBuildingAssetFeature(p,a,[7000,7000],0,'dlc-placement')];
 const reopened=await unpackProject(packProject(project));assert.equal(reopened.project.assetPacks.length,1);assert.equal(reopened.project.assetPacks[0].assets.length,1);assert.equal(reopened.project.assetPacks[0].lods,undefined);assert.equal(buildingPacksFor(reopened.project).length,22);
});
test('Park Adventures preserves complex ride footprints and labels surface-only facilities',async()=>{
 const pack=BUILTIN_BUILDING_PACKS.find(p=>p.id==='parkadventures');
 const ride=pack.assets.find(a=>a.code==='LargeRollercoaster01');
 assert.equal(pack.assets.length,109);
 assert.equal(pack.assets.filter(a=>a.projectionSource==='ObjectSubAreas').length,20);
 assert(ride.rings.length>512);
 const project=includePlacedAsset(prepareEditor(initialProject()),pack,ride);
 project.features=[makeBuildingAssetFeature(pack,ride,[7000,7000],0,'park-ride')];
 const saved=await unpackProject(packProject(project));
 assert.equal(saved.project.features[0].additionalParts.length,ride.rings.length-1);
 assert.equal(saved.project.features[0].assetPlacement.assetId,ride.id);
});
