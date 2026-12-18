// Gameplay presets for a few familiar species; unconfigured species remain unrestricted.
export const ENVIRONMENT_PRESETS={
  '1':{waterType:'fresh',minC:24,maxC:28},'2':{waterType:'fresh',minC:20,maxC:26},'3':{waterType:'fresh',minC:20,maxC:26},
  ...Object.fromEntries(['20','28','72','92','133','183'].map(id=>[id,{waterType:'fresh',minC:18,maxC:24}])),
  ...Object.fromEntries(['21','22','23','24','25','26'].map(id=>[id,{waterType:'fresh',minC:22,maxC:28}])),
  ...Object.fromEntries(['6','7','31','32','33','36','40','62','149','151','194','202'].map(id=>[id,{waterType:'salt',minC:24,maxC:28}]))
};
export const waterName=type=>type==='salt'?'Saltwater':type==='fresh'?'Freshwater':'Not specified';
export function validateEnvironmentRule(rule){
  if(!rule||!['fresh','salt','unspecified'].includes(rule.waterType))throw new Error('Choose freshwater, saltwater or unspecified.');
  if(rule.minC===null&&rule.maxC===null)return rule;
  if(!Number.isFinite(rule.minC)||!Number.isFinite(rule.maxC)||rule.minC<0||rule.maxC>40||rule.minC>rule.maxC)throw new Error('Temperature range must be between 0 and 40°C, with minimum no higher than maximum.');
  return rule;
}
export function ruleText(rule){if(!rule)return 'Requirements not set';return [rule.waterType==='unspecified'?'Water type not specified':waterName(rule.waterType),rule.minC===null?'No temperature requirement':`${rule.minC}–${rule.maxC}°C`].join(' · ');}
export function tankEnvironment(tank){return {temperatureC:tank.temperatureC??24,waterType:tank.waterType??'fresh'};}
export function environmentStatus(species,tank,enabled={temperature:true,waterType:true}){
  const rule=species.environmentRule,actual=tankEnvironment(tank),issues=[];
  if(rule){if(enabled.waterType&&rule.waterType!=='unspecified'&&rule.waterType!==actual.waterType)issues.push(`Needs ${waterName(rule.waterType).toLowerCase()}`);
    if(enabled.temperature&&rule.minC!==null&&(actual.temperatureC<rule.minC||actual.temperatureC>rule.maxC))issues.push(`Needs ${rule.minC}–${rule.maxC}°C`);}
  return {compatible:issues.length===0,issues,actual,rule};
}
export function validateTankEnvironment(tank){if(tank.temperatureC!==undefined&&(!Number.isFinite(tank.temperatureC)||tank.temperatureC<0||tank.temperatureC>40))throw new Error('Tank temperature must be between 0 and 40°C.');if(tank.waterType!==undefined&&!['fresh','salt'].includes(tank.waterType))throw new Error('Invalid aquarium water type.');}
