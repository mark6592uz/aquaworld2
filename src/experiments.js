import { spendCurrency } from './admin.js';
export const EXPERIMENT_KEYS=['temperature','waterType','growthBoosters'];
export const GROWTH_BOOSTERS=[{id:'boost_2',multiplier:2,diamonds:5},{id:'boost_3',multiplier:3,diamonds:10},{id:'boost_4',multiplier:4,diamonds:15}];
export const experimentEnabled=(game,key)=>game.experiments?.[key]===true;
export function validateExperiments(game){
  if(game.experiments!==undefined&&(!game.experiments||typeof game.experiments!=='object'||Array.isArray(game.experiments)||EXPERIMENT_KEYS.some(k=>game.experiments[k]!==undefined&&typeof game.experiments[k]!=='boolean')))throw new Error('Invalid experimental feature settings.');
}
export function buyGrowthBooster(game,id){
  if(!experimentEnabled(game,'growthBoosters'))throw new Error('Enable experimental growth boosters first.');
  const product=GROWTH_BOOSTERS.find(p=>p.id===id);if(!product)throw new Error('Unknown growth booster.');
  if((game.inventory?.[id]??0)>=1000000)throw new Error('You already have the maximum number of these pills.');
  spendCurrency(game,'diamonds',product.diamonds);game.inventory??={};game.inventory[id]=(game.inventory[id]??0)+1;
}
export function useGrowthBooster(game,fish,id){
  if(!experimentEnabled(game,'growthBoosters'))throw new Error('Enable experimental growth boosters first.');
  const product=GROWTH_BOOSTERS.find(p=>p.id===id);if(!product||!(game.inventory?.[id]>0))throw new Error('Buy this booster first.');
  if(fish.health!=='healthy'||fish.level>=500)throw new Error('Choose a healthy fish below growth level 500.');
  if(fish.growthBoost?.remainingMs>0)throw new Error('This fish already has a growth booster. Boosters do not stack.');
  game.inventory[id]--;fish.growthBoost={multiplier:product.multiplier,remainingMs:3600000};
}
export function boostedGrowthTime(game,fish,fedMs,maximumGrowthMs=Infinity){
  const boost=fish.growthBoost;if(!experimentEnabled(game,'growthBoosters')||!boost||boost.remainingMs<=0)return Math.min(fedMs,maximumGrowthMs);
  const used=Math.min(fedMs,boost.remainingMs,maximumGrowthMs/boost.multiplier);boost.remainingMs-=used;
  const accelerated=used*boost.multiplier;
  return accelerated+Math.min(fedMs-used,Math.max(0,maximumGrowthMs-accelerated));
}
export function validateFishBoost(fish){if(fish.growthBoost!==undefined&&(!fish.growthBoost||![2,3,4].includes(fish.growthBoost.multiplier)||!Number.isFinite(fish.growthBoost.remainingMs)||fish.growthBoost.remainingMs<0||fish.growthBoost.remainingMs>3600000))throw new Error('Invalid fish growth booster.');}
