import {unpackProject} from './src/project-file.js';
import {terrainFingerprint} from './src/terrain.js';
import {deflateSync} from 'node:zlib';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {validateProject} from './src/model.js';
const root=path.dirname(fileURLToPath(import.meta.url));
const args=process.argv.slice(2),options={};
for(let i=0;i<args.length;i+=2){if(!['--project','--output','--storage-key','--satellite'].includes(args[i])||!args[i+1])throw Error('Unsupported or incomplete build option');options[args[i]]=args[i+1];}
const storageKey=options['--storage-key']||'map-design-program-v1';
if(!/^[a-z0-9-]{1,80}$/.test(storageKey))throw Error('Invalid storage key');
const seedDocument=options['--project']?await unpackProject(new Uint8Array(await readFile(path.resolve(root,options['--project'])))):null;
const seed=seedDocument?validateProject(seedDocument.project):null;if(seed&&seedDocument.savedAt)seed.editorSavedAt=Date.parse(seedDocument.savedAt)||seed.editorSavedAt;
const read=f=>readFile(path.join(root,f),'utf8');
const images={...seedDocument?.baseImages};if(options['--satellite'])images.satellite='data:image/png;base64,'+(await readFile(path.resolve(root,options['--satellite']))).toString('base64');
const tauriBridge=await read('src/tauri-bridge.js');
const desktopRuntime=(await read('src/desktop-runtime.js')).replace(/^export /gm,'');
const archiveSource=(await read('src/archive.js')).replace(/^export /gm,'');
const projectFileSource=(await read('src/project-file.js')).replace(/^import .*?;\r?\n/gm,'').replace(/^export /gm,'');
const cartoExportSource=(await read('src/carto-export.js')).replace(/^import .*?;\r?\n/gm,'').replace(/^export /gm,'');
const cartoRoadChainsSource=(await read('src/carto-road-chains.js')).replace(/^export /gm,'');
const mapDataExportSource=(await read('src/map-data-export.js')).replace(/^import .*?;\r?\n/gm,'').replace(/^export /gm,'');
const seedTerrainFiles={};if(seed)for(const r of seed.rasters||[]){try{const raw=seedDocument.terrainFiles.get(r.id);if(!raw)continue;seedTerrainFiles[r.id]={sha256:r.source?.sha256,previewFingerprint:terrainFingerprint(r.data),deflated:deflateSync(raw).toString('base64')};}catch{}}
const projectSeedExtras=seed?'const SEED_FILE_NAME='+JSON.stringify(path.basename(options['--project']).replace(/\.json$/i,'.cs2map'))+';const SEED_TERRAIN_FILES='+JSON.stringify(seedTerrainFiles)+';\n':'';
const projectFolderSource=(await read('src/project-folder.js')).replace(/^import .*?;\r?\n/gm,'').replace(/^export /gm,'');
const parkAssetData=(await read('src/park-adventures-asset-data.js')).replace(/^export /gm,'');
const buildingAssetData=(await read('src/building-asset-data.js')).replace(/^import .*?;\r?\n/gm,'').replace(/^export /gm,'');
const buildingAssetSource=(await read('src/building-assets.js')).replace(/^import .*?;\r?\n/gm,'').replace(/^export /gm,'');
const model=(await read('src/model.js')).replace(/^import .*?;\r?\n/gm,'').replace(/^export /gm,'');
const editorGeometrySource=(await read('src/editor-geometry.js')).replace(/^import .*?;\r?\n/gm,'').replace(/^export /gm,'');
async function roadModule(file, names){
 const source=(await read('src/'+file+'.js')).replace(/^export /gm,'');
 return 'const { '+names+' }=(()=>{\n'+source+'\nreturn { '+names+' };\n})();';
}
const roadGeometrySource=await roadModule('road-geometry','ROAD_SHAPES, roadCurveGeometry, roadShape, arcPoint, circleSegmentHits, roadDirection, roadTangent, signedRoadSweep');
const roadGridSource=await roadModule('road-grid','ROAD_CELL, ROAD_GRID_DEPTH, ROAD_GRID_SIDES, createRoadGridOccupancy, roadCoversCell, roadGridCells, roadGridSides');
const roadPresetsSource=await roadModule('road-presets','ROAD_CATEGORIES, ROAD_DIRECTIONS, ROAD_STRUCTURES, BUILTIN_ROAD_PRESETS, roadCategory, roadCategoryKey, roadCategoryLayers, roadPresetCatalog, validateRoadPreset, presetRoadAttributes');
const municipalFacilitiesSource=(await read('src/municipal-facilities.js')).replace(/^export /gm,'');
const planningSource=(await read('src/planning.js')).replace(/^import .*?;\r?\n/gm,'').replace(/^export /gm,'');
const masterPlanSource=(await read('src/master-plan.js')).replace(/^import .*?;\r?\n/gm,'').replace(/^export /gm,'');
const localBuildingRules=(await read('src/local-building-rules.js')).replace(/^export /gm,'');
const localPlanSource=(await read('src/local-plan.js')).replace(/^import .*?;\r?\n/gm,'').replace(/^export /gm,'');
const networkDisplaySource=(await read('src/network-display.js')).replace(/^import .*?;\r?\n/gm,'').replace(/^export /gm,'');
const networkCrossingsSource=(await read('src/network-crossings.js')).replace(/^export /gm,'');
const editPerformanceSource=(await read('src/edit-performance.js')).replace(/^import .*?;\r?\n/gm,'').replace(/^export /gm,'');
const terrain=(await read('src/terrain.js')).replace(/^export /gm,'');
const terrainContourSource=(await read('src/terrain-contours.js')).replace(/^export /gm,'');
const carto=(await read('src/carto.js')).replace(/^import .*?;\r?\n/gm,'').replace(/^export /gm,'');
let fileStore=(await read('src/file-store.js')).replace(/^export /gm,'');
const meshoptSource=(await read('../tools/资产提取器/依赖/vendor/meshopt_decoder.mjs')).replace(/^export .*?;\r?\n/gm,'');
const cokSource=(await read('src/cok-format.js')).replace(/^import .*?;\r?\n/gm,'').replace(/^export /gm,'');
const extractorSource=(await read('src/asset-extractor.js')).replace(/^import .*?;\r?\n/gm,'').replace(/^export /gm,'');
const cokLodSource=(await read('src/cok-lod.js')).replace(/^import .*?;\r?\n/gm,'').replace(/^export /gm,'');
const modCatalogSource=(await read('src/mod-catalog.js')).replace(/^import .*?;\r?\n/gm,'').replace(/^export /gm,'');
const extractorPanelSource=(await read('src/asset-extractor-panel.js')).replace(/^import .*?;\r?\n/gm,'').replace(/^export /gm,'');
const lodGlbSource=(await read('src/lod-glb.js')).replace(/^export /gm,'');
const view3dSource=(await read('src/view-3d.js')).replace(/^import .*?;\r?\n/gm,'').replace(/^export /gm,'');
const threeSource=JSON.stringify(await read('src/vendor/three.module.min.js')).replaceAll('<','\\u003c');
const namingSource=(await read('src/name-generator.js')).replace(/^export /gm,'');
let app=(await read('src/app.js')).replace(/^import .*?;\r?\n/gm,'');
app=app.replace("KEY='island-planner-v1'",`KEY='${storageKey}'`);
if(seed){
 app=app.replace('let project=initialProject(),','let project=validateProject(SEED_PROJECT),');
 fileStore=fileStore.replace("'island-planner-files'",`'island-planner-files-${storageKey}'`);
}
let html=await read('src/index.html');
let terrainCorrection=null;try{terrainCorrection=JSON.parse(await read('config/terrain-source-correction.json'));}catch(error){if(error.code!=='ENOENT')throw error;}
const terrainCorrectionScript=seed&&terrainCorrection?'const TERRAIN_CORRECTION='+JSON.stringify(terrainCorrection)+';\n':'';
const seedScript=seed?`const SEED_PROJECT=${JSON.stringify(seed).replaceAll('<','\\u003c')};\n`:'';
html=html.replace('<link rel="stylesheet" href="style.css">',`<style>${await read('src/style.css')}</style>`).replace('<script type="module" src="app.js"></script>',()=>`<script type="module">const BASEMAPS=${JSON.stringify(images)};\nconst THREE_SOURCE=${threeSource};\n${seedScript}${projectSeedExtras}${terrainCorrectionScript}${parkAssetData}
${buildingAssetData}
${tauriBridge}\n${desktopRuntime}\n${buildingAssetSource}
${roadGeometrySource}
${roadGridSource}
${roadPresetsSource}
${editorGeometrySource}\n${municipalFacilitiesSource}\n${model}\n${archiveSource}\n${projectFileSource}\n${projectFolderSource}\n${planningSource}\n${masterPlanSource}\n${localBuildingRules}\n${localPlanSource}\n${cartoRoadChainsSource}\n${cartoExportSource}\n${networkDisplaySource}\n${networkCrossingsSource}\n${editPerformanceSource}\n${terrain}\n${terrainContourSource}\n${mapDataExportSource}\n${carto}\n${fileStore}\n${namingSource}\n${meshoptSource}\n${cokSource}\n${cokLodSource}\n${extractorSource}\n${modCatalogSource}\n${extractorPanelSource}\n${lodGlbSource}\n${view3dSource}\n${app}</script>`);
const output=path.resolve(root,options['--output']||'../index.html');
await mkdir(path.dirname(output),{recursive:true});
await writeFile(output,html);
console.log('Offline HTML generated: '+output);
