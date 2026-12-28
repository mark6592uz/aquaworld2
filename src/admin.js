export const ADMIN_DEFAULTS=Object.freeze({godMode:false,freePurchases:false,unlockCatalog:false,immortal:false,autoClean:false,growthMultiplier:1});
export function validateAdmin(value){
  if(value===undefined)return;
  if(!value||typeof value!=='object'||Array.isArray(value))throw new Error('Invalid admin settings');
  for(const key of ['godMode','freePurchases','unlockCatalog','immortal','autoClean'])
    if(value[key]!==undefined&&typeof value[key]!=='boolean')throw new Error('Invalid admin toggle');
  if(value.growthMultiplier!==undefined&&(!Number.isFinite(value.growthMultiplier)||value.growthMultiplier<1||value.growthMultiplier>10000))throw new Error('Invalid growth multiplier');
}
export function ensureAdmin(game){validateAdmin(game.admin);game.admin={...ADMIN_DEFAULTS,...game.admin};return game.admin;}
export function adminFlag(game,key){return game.admin?.godMode===true||game.admin?.[key]===true;}
export function addCurrency(game,currency,amount){
  if(!['coins','diamonds'].includes(currency)||!Number.isSafeInteger(amount)||amount<=0||amount>1000000000)throw new Error('Enter a whole amount from 1 to 1,000,000,000.');
  if(!Number.isSafeInteger(game[currency]+amount))throw new Error('Balance is too large.');
  game[currency]+=amount;
}
export function spendCurrency(game,currency,amount){
  if(!['coins','diamonds'].includes(currency)||!Number.isFinite(amount)||amount<0)throw new Error('Invalid purchase cost');
  if(adminFlag(game,'freePurchases'))return;
  if(game[currency]<amount)throw new Error(`You need ${amount.toLocaleString('en-US')} ${currency}.`);
  game[currency]-=amount;
}
export function careForAll(game,catalog){
  for(const tank of game.tanks){
    tank.dirt=0;
    for(const fish of tank.fish){fish.health='healthy';fish.unfedMs=0;fish.fedUntil=game.updatedAt+(catalog[fish.speciesId].feedMs??86400000);}
  }
}
export function growAll(game,catalog,tankId,levels){
  if(!Number.isInteger(levels)||levels<1||levels>500)throw new Error('Invalid growth amount');
  for(const tank of game.tanks)if(tankId===null||tank.id===tankId)for(const fish of tank.fish){
    fish.level=Math.min(catalog[fish.speciesId].maxLevel??500,fish.level+levels);fish.growth=0;
  }
}
export function setExperience(game,amount){
  if(!Number.isSafeInteger(amount)||amount<0||amount>1000000000000)throw new Error('XP must be a whole number from 0 to 1,000,000,000,000.');
  game.xp=amount;
}
export function setPlayerLevel(game,thresholds,level){
  if(!Number.isInteger(level)||level<1||level>500)throw new Error('Choose a level from 1 to 500.');
  setExperience(game,playerXpFloor(thresholds,level));
}
export function playerXpFloor(thresholds,level){
  if(level<=1)return 0;
  return thresholds[level-2]??(thresholds.at(-1)??0)+(level-thresholds.length-1)*1000000;
}
export function playerLevel(xp,thresholds){
  const last=thresholds.at(-1)??0;
  return Math.min(500,xp>=last?thresholds.length+1+Math.floor((xp-last)/1000000):1+thresholds.filter(n=>xp>=n).length);
}
export function setFishLevel(game,catalog,fishId,target){
  if(!Number.isInteger(target)||target<1||target>500)throw new Error('Fish growth level must be from 1 to 500.');
  const fish=game.tanks.flatMap(t=>t.fish).find(f=>f.id===fishId);
  if(!fish)throw new Error('Fish not found');
  fish.level=Math.min(target,catalog[fish.speciesId].maxLevel??500);fish.growth=0;
}

export function itemCosts(item){
  const explicit=item.money!==undefined||item.coins!==undefined||item.diamonds!==undefined;
  const costs=explicit?{coins:Number(item.money??item.coins??0),diamonds:Number(item.diamonds??0)}:
    {coins:item.currency==='diamonds'?0:Number(item.price??0),diamonds:item.currency==='diamonds'?Number(item.price??0):0};
  for(const amount of Object.values(costs))if(!Number.isFinite(amount)||amount<0)throw new Error('Invalid purchase cost');
  return costs;
}
export function chargeItem(game,item){
  const costs=itemCosts(item);
  if(adminFlag(game,'freePurchases'))return;
  for(const [currency,amount] of Object.entries(costs))
    if(!Number.isFinite(game[currency])||game[currency]<amount)throw new Error('You need '+amount.toLocaleString('en-US')+' '+currency+'.');
  for(const [currency,amount] of Object.entries(costs))spendCurrency(game,currency,amount);
}
