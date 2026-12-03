export const ROAD_CATEGORIES = [
  ['road:small','小型道路',['alley','local','local-wide','path']],
  ['road:secondary','中型道路',['secondary']],
  ['road:arterial','大型道路',['arterial']],
  ['road:highway','高速',['highway']],
  ['road:rail','铁路',['rail']],
  ['road:waterway','水路',['waterway']],
  ['road:metro','地铁',['metro']],
];

export const ROAD_DIRECTIONS = [['two-way','双向'],['one-way','单向'],['asymmetric','不对称双向']];
export const ROAD_STRUCTURES = [['ground','地面'],['elevated','高架'],['bridge','桥梁'],['tunnel','隧道']];
export const roadCategory = key => ROAD_CATEGORIES.find(([id,,types])=>id===key||types.some(type=>'road:'+type===key));
export const roadCategoryKey = key => roadCategory(key)?.[0]??key;
export const roadCategoryLayers = key => key==='road:small'?roadCategory(key)[2].map(type=>'road:'+type):[key];

// Widths and corridors are planning defaults, in map metres.
export const BUILTIN_ROAD_PRESETS = [
  ['alley-2','双向窄巷','alley',8,12,2],
  ['alley-1','单向窄巷','alley',8,12,1,'one-way'],
  ['local-2','双向两车道街道','local',16,24,2],
  ['local-widewalk','宽人行道双向两车道','local',24,32,2],
  ['local-1','单向两车道街道','local',16,24,2,'one-way'],
  ['local-4','双向四车道支路','local-wide',24,34,4],
  ['walking-path','人行步道','path',8,12,0,'two-way','ground','none'],
  ['pedestrian-street','步行街','path',16,24,0],
  ['medium-4','双向四车道道路','secondary',28,44,4],
  ['medium-divided','四车道分道行驶道路','secondary',32,48,4],
  ['medium-3','三车道不对称道路','secondary',24,40,3,'asymmetric'],
  ['medium-tram','四车道有轨电车道路','secondary',32,48,4],
  ['large-6','双向六车道道路','arterial',40,64,6],
  ['large-8','八车道分离式道路','arterial',48,72,8],
  ['large-5','五车道不对称道路','arterial',32,52,5,'asymmetric'],
  ['large-bus','六车道公交专用道主路','arterial',40,64,6],
  ['highway-ramp','单车道高速匝道','highway',8,16,1,'one-way'],
  ['highway-2','单向两车道高速','highway',16,30,2,'one-way'],
  ['highway-3','单向三车道高速','highway',24,38,3,'one-way'],
  ['highway-4','双向四车道高速','highway',32,56,4],
  ['rail-single','单线铁路','rail',8,20,1],
  ['rail-double','双线铁路','rail',16,40,2],
  ['rail-elevated','高架双线铁路','rail',16,40,2,'two-way','elevated'],
  ['water-local','窄航道','waterway',32,56,0],
  ['water-main','宽航道','waterway',80,120,0],
  ['metro-double','双线地下地铁','metro',16,28,2,'two-way','tunnel'],
  ['metro-ground','地面双线地铁','metro',16,28,2],
  ['metro-elevated','高架双线地铁','metro',16,28,2,'two-way','elevated'],
].map(([key,name,type,width,corridor,lanes,direction='two-way',structure='ground',side])=>({
  key,name,type,width,corridor,lanes,direction,structure,
  side:side??(['highway','rail','waterway','metro'].includes(type)||structure!=='ground'?'none':'both'),
}));

export function validateRoadPreset(preset){
  if(!preset||typeof preset.key!=='string'||typeof preset.name!=='string'||!preset.name.trim()||
      preset.name.length>100||!ROAD_CATEGORIES.some(([, ,types])=>types.includes(preset.type))||
      !Number.isFinite(preset.width)||preset.width<1||preset.width>1000||
      !Number.isFinite(preset.corridor)||preset.corridor<preset.width||preset.corridor>2000||
      !Number.isInteger(preset.lanes)||preset.lanes<0||preset.lanes>24||
      !ROAD_DIRECTIONS.some(([id])=>id===preset.direction)||!ROAD_STRUCTURES.some(([id])=>id===preset.structure)||
      !['both','left','right','none'].includes(preset.side))throw Error('请填写道路名称、有效宽度和车道数。走廊宽度需大于或等于路宽。');
  return {...preset,name:preset.name.trim()};
}

export function roadPresetCatalog(overrides){
  const presets=new Map(BUILTIN_ROAD_PRESETS.map(preset=>[preset.key,preset]));
  for(const preset of overrides)presets.set(preset.key,validateRoadPreset(preset));
  return [...presets.values()];
}

export function presetRoadAttributes(preset){
  return preset.attributes??{
    Asset:preset.name,
    Lane:preset.lanes,
    Direction:preset.direction==='one-way'?'Forward':'Both',
    RoadDirection:preset.direction,
  };
}
