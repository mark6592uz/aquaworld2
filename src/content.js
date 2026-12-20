import { validateEnvironmentRule } from './environment.js';
export const CONTENT_LIMIT=1800000;
export const assetURL=path=>String(path??'').startsWith('data:image/')?path:'assets/'+path;
const number=(value,min,max,label)=>{const n=Number(value);if(!Number.isFinite(n)||n<min||n>max)throw new Error(`${label} must be between ${min} and ${max}.`);return n;};
function image(value){if(value&&!/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(value))throw new Error('Images must be embedded PNG, JPEG or WebP uploads.');}
export function validateMesh(mesh){
  if(!Array.isArray(mesh)||!mesh.length||mesh.length>30)throw new Error('Mesh JSON must be an array of 1–30 meshes.');
  let vertices=0;
  for(const m of mesh){
    if(!Array.isArray(m.positions)||m.positions.length<9||m.positions.length%3||!m.positions.every(n=>Number.isFinite(n)&&Math.abs(n)<=100000))throw new Error('Invalid mesh positions.');
    const count=m.positions.length/3;vertices+=count;
    if(!Array.isArray(m.indices)||!m.indices.length||m.indices.length%3||!m.indices.every(n=>Number.isSafeInteger(n)&&n>=0&&n<count))throw new Error('Invalid triangle indices.');
    if(m.uv!==undefined&&(!Array.isArray(m.uv)||m.uv.length!==count*2||!m.uv.every(Number.isFinite)))throw new Error('Invalid texture coordinates.');
  }
  if(vertices>30000)throw new Error('Use at most 30,000 vertices for an uploaded model.');
  return mesh;
}
export function newDraft(template){return {name:('My '+template.name).slice(0,70),description:(template.info??'').slice(0,2000),cost:Number(template.diamonds)>0?Number(template.diamonds):Number(template.money??0),currency:Number(template.diamonds)>0?'diamonds':'coins',minLevel:Number(template.need_level??0),volumeLiters:Number(template.volumeLiters??1),growthMinutes:Math.round((template.growthMs??3600000)/60000),feedMinutes:Math.round((template.feedMs??3600000)/60000),sale:Number(template.baseSale??template.sell??100),buyXp:Number(template.buyXp??template.buy_xp??0),waterType:template.environmentRule?.waterType??'unspecified',minC:template.environmentRule?.minC??'',maxC:template.environmentRule?.maxC??'',behavior:template.pet==='true'?'pet':Number(template.predator)>0?'predator':'ordinary',section:'regular'};}
export function validateDraft(draft,kind){
  if(!draft||typeof draft.name!=='string'||!draft.name.trim()||draft.name.length>70)throw new Error('Enter a name of 1–70 characters.');
  if(typeof draft.description!=='string'||draft.description.length>2000)throw new Error('Description is limited to 2,000 characters.');
  if(!['coins','diamonds'].includes(draft.currency)||!['regular','event'].includes(draft.section)||!['ordinary','predator','pet'].includes(draft.behavior))throw new Error('Invalid item settings.');
  number(draft.cost,0,1000000000,'Price');number(draft.minLevel,0,500,'Required level');number(draft.sale,0,1000000000,'Sale value');number(draft.buyXp,0,1000000,'Purchase XP');
  if(kind==='fish'&&draft.waterType!==undefined)validateEnvironmentRule({waterType:draft.waterType,minC:draft.minC===''?null:Number(draft.minC),maxC:draft.maxC===''?null:Number(draft.maxC)});
  if(kind==='fish'){number(draft.volumeLiters??1,1,500,'Required volume in litres');number(draft.growthMinutes,1,525600,'Growth minutes');number(draft.feedMinutes,1,525600,'Food minutes');}
  for(const key of ['preview','texture','background'])image(draft[key]);
  if(draft.mesh)validateMesh(draft.mesh);
  return draft;
}
export function validateRecords(records,base){
  if(!Array.isArray(records)||records.length>100)throw new Error('A content pack can contain up to 100 items.');
  if(JSON.stringify(records).length>CONTENT_LIMIT)throw new Error('Content is too large for local saves. Use smaller images or fewer model vertices (1.8 MB text limit).');
  const ids=new Set();
  for(const r of records){
    if(!r||!/^custom_[a-zA-Z0-9_-]{8,80}$/.test(r.id)||ids.has(r.id))throw new Error('Invalid or duplicate custom item ID.');ids.add(r.id);
    const template=base[r.templateId];if(!template||template.unavailable||!['fish','decor','background'].includes(template.kind))throw new Error('Choose an available original item as the template.');
    if(typeof r.listed!=='boolean')throw new Error('Invalid publication status.');
    validateDraft(r.draft,template.kind);if(r.published)validateDraft(r.published,template.kind);
    if(r.listed&&!r.published)throw new Error('Published content requires a saved item.');
  }
  return records;
}
export function resolveContent(record,base,useDraft=false){
  const template=base[record.templateId],d=useDraft?record.draft:record.published;
  if(!d)return null;validateDraft(d,template.kind);
  const item=structuredClone(template);
  Object.assign(item,{id:record.id,name:d.name.trim(),originalName:d.name.trim(),info:d.description,originalInfo:d.description,need_level:String(d.minLevel),money:d.currency==='coins'?String(d.cost):'0',diamonds:d.currency==='diamonds'?String(d.cost):'0',shop:d.section==='event'?'false':'true',sell:String(d.sale),buy_xp:String(d.buyXp),developerContent:true,developerHidden:!record.listed});
  delete item.vip;delete item.gift;delete item.need_awards;delete item.pet;delete item.predator;
  // Behavior changes must not inherit unrelated original pet abilities.
  if(d.behavior!=='pet'){delete item.petBonuses;delete item.petDurationMs;delete item.pet_func;delete item.needsNoFood;}
  if(d.preview)item.preview=d.preview;
  if(item.kind==='background'&&d.background){item.parts=[];item.skins=[];item.folder='';item.paints=[{image:d.background}];if(!d.preview)item.preview=d.background;}
  if(item.kind==='fish'){
    Object.assign(item,{price:Number(d.cost),currency:d.currency,baseSale:Number(d.sale),buyXp:Number(d.buyXp),volumeLiters:Number(d.volumeLiters??template.volumeLiters??1),growthMs:Number(d.growthMinutes)*60000,feedMs:Number(d.feedMinutes)*60000});
    if(d.waterType!==undefined)item.environmentRule={waterType:d.waterType,minC:d.minC===''?null:Number(d.minC),maxC:d.maxC===''?null:Number(d.maxC)};
    if(d.behavior==='pet')item.pet='true';if(d.behavior==='predator')item.predator='5';
  }
  if(d.texture)item.textureOverride=d.texture;
  if(d.mesh){item.parts=[{role:'body_aq3',meshData:d.mesh}];item.effects=[];item.model={chord_angle:'0',chord_length:'150',chord_flexibility:'.25',scale_min:'.2',scale_max:'1'};}
  return item;
}
export function isContentUsed(game,id){return game.tanks.some(t=>t.background===id||t.fish.some(f=>f.speciesId===id)||t.decor.some(d=>d.itemId===id))||game.chest.some(d=>d.itemId===id)||game.rewards?.inbox.includes(id);}
export function contentPack(records){return {format:'aquaworld2-content',version:1,items:records};}
export function importContentPack(pack,existing,base){
  if(pack?.format!=='aquaworld2-content'||pack.version!==1)throw new Error('This is not an AquaWorld Online content pack.');
  validateRecords(pack.items,base);
  const merged=new Map(existing.map(r=>[r.id,r]));
  for(const item of pack.items){const old=merged.get(item.id);if(old&&old.templateId!==item.templateId)throw new Error('An existing custom item cannot change its template.');merged.set(item.id,item);}
  return validateRecords([...merged.values()],base);
}
