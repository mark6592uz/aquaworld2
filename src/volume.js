// Sequel rules: an initial 50 L aquarium can be upgraded to 500 L.
// A missing species volume uses a one-litre local fallback until normalized.
import {petPerks} from './biology.js';
export const DEFAULT_CAPACITY_LITERS=50;
export const MAX_CAPACITY_LITERS=500;
export function speciesVolume(species){
  const value=Number(species?.volumeLiters??1);
  if(!Number.isFinite(value)||value<=0||value>MAX_CAPACITY_LITERS)throw new Error('Invalid fish volume.');
  return value;
}
export function tankCapacity(tank,catalog=null,now=Date.now()){
  const value=Number(tank.capacityLiters??DEFAULT_CAPACITY_LITERS);
  if(!Number.isFinite(value)||value<=0||value>MAX_CAPACITY_LITERS)throw new Error('Aquarium volume must be between 1 and 500 litres.');
  return value+(catalog?petPerks(tank,catalog,now).addLiters:0);
}
export function usedVolume(tank,catalog){
  return tank.fish.reduce((total,fish)=>{
    const species=catalog?.[fish.speciesId];
    if(!species)throw new Error('Unknown fish species.');
    return total+speciesVolume(species);
  },0);
}
export function canAddFish(tank,catalog,speciesOrId,now=Date.now()){
  const species=typeof speciesOrId==='object'?speciesOrId:catalog?.[speciesOrId];
  if(!species)throw new Error('Unknown fish species.');
  return usedVolume(tank,catalog)+speciesVolume(species)<=tankCapacity(tank,catalog,now)+1e-9;
}
