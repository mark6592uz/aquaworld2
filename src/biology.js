import { adminFlag, spendCurrency } from './admin.js';

// Catalog decor.func_id 5110/5111 resolves to ITEM_AUTOFEEDER var2 rules.
export const FEEDERS={2109:{days:7,refill:15,vipRefill:5,daysBeforeRefill:2,ownerXp:100},2110:{days:30,refill:45,vipRefill:15,daysBeforeRefill:2,ownerXp:100}};
export const SIZE_STEPS=[.5,.625,.75,.875,1,1.25,1.5,1.75,2];
export const LEGACY_PET_ABILITIES={81:'+10% purchase and sale XP',82:'+10% sale coins',102:'Waives friend requirements',107:'Waives friend requirements',117:'Shop access 5 levels early',139:'Waives achievement requirements',146:'+10% XP and sale coins',178:'Free treatment',179:'Free revival',201:'+10% sale coins',203:'Double ray sale coins and XP',206:'Shop access 7 levels early'};
// Sequel IDs are independent. Normalize verified ability descriptions separately.
export const PET_ABILITIES={};
export function catalogPetSettings(species){
  const functions=Object.assign({},...(species.pet_func??[]));
  const value=name=>Number(functions[name]??0);
  return {petDurationMs:Number(functions.WORK_TIME??720)*3600000,needsNoFood:value('MERMAID_GIFT')>0,
    petBonuses:{buyXp:value('FISH_BUY_ADD_XP')/100,saleXp:value('FISH_SELL_ADD_XP')/100,
      coins:value('FISH_SELL_ADD_COINS')/100,seaCoins:value('SEAFISH_SELL_ADD_COINS')/100,
      early:value('IGNORE_LVL_REQ'),friends:value('IGNORE_FRIENDS_REQ')>0,
      awards:value('IGNORE_ACHIEVES_REQ')>0,freeCure:value('FREE_CURE')>0,
      freeRevive:value('FREE_REVIVE')>0,noTransfer:value('FISH_NO_CHANGE_TANK')>0,
      addLiters:value('ADD_TANK_LITERS'),diamondFishLevels:value('DIAMOND_FISH_ADD_LEVEL'),
      collectionChance:value('COLLECTION_CHANCE')/100,collectionFactor:Math.max(1,value('COLLECTION_FACTOR')),
      bubbleAccelerator:Math.max(1,value('BUBBLE_ACCELERATOR')),
      mermaidGiftIntervalMs:value('MERMAID_GIFT')*60000,snakeGiftIntervalMs:value('SNAKE_PET_FUNC')*60000,
      diamondCashback:value('DIAMOND_CASHBACK')>0,randomAbility:value('RANDOM_PET_FUNC')>0}};
}
export function fishHunger(fish,species,now){
  if(species.needsNoFood)return {percent:0,remainingMs:Math.max(1,species.feedMs??1),label:'Self-sufficient'};
  const remainingMs=Math.max(0,fish.fedUntil-now),full=Math.max(1,species.feedMs);
  const percent=remainingMs===0?100:Math.min(99,Math.max(0,Math.floor((1-Math.min(1,remainingMs/full))*100+1e-8)));
  return {percent,remainingMs,label:percent===100?'Feed now':percent>=75?'Feed soon':percent===0?'Full':'Fed'};
}
export function decodeCatalogTime(value){
  const n=Number(value);if(!Number.isFinite(n)||n<=0)throw new Error('Invalid catalog time.');
  return n*1000;
}
export function catalogTimings(s){
  const growthMs=decodeCatalogTime(s.grow),feedMs=decodeCatalogTime(s.feed_time??s.grow),sickAfterMs=decodeCatalogTime(s.disease_time??s.feed_time??s.grow);
  return {growthMs,feedMs,sickAfterMs,deadAfterMs:s.dead_time?decodeCatalogTime(s.dead_time):sickAfterMs*3};
}
export function petPerks(tank,catalog,now){
  const result={id:'',ids:[],xp:1,buyXp:1,saleXp:1,coins:1,seaCoins:0,early:0,freeCure:false,freeRevive:false,friends:false,awards:false,ray:false,noTransfer:false,
    addLiters:0,diamondFishLevels:0,collectionChance:0,collectionFactor:1,bubbleAccelerator:1,giftIntervals:[],diamondCashback:false,randomAbility:false};
  for(const fish of tank.fish){
    const species=catalog[fish.speciesId];
    if(!petActive(fish,species,now))continue;
    const id=String(fish.speciesId),legacy=species.legacyMechanics===true;
    const bonus=species.petBonuses??(legacy?legacyPetBonuses(id):{});
    result.ids.push(id);if(!result.id)result.id=id;
    // xp and coins are additive bonus fractions: .1 means +10 percent.
    for(const key of ['xp','coins','buyXp','saleXp','seaCoins']){const n=Number(bonus[key]??0);if(Number.isFinite(n)&&n>=0)result[key]+=n;}
    // Generic XP remains supported for explicitly local/legacy templates only.
    const general=Number(bonus.xp??0);if(Number.isFinite(general)&&general>=0){result.buyXp+=general;result.saleXp+=general;}
    const early=Number(bonus.early??0);if(Number.isFinite(early)&&early>=0)result.early=Math.max(result.early,early);
    for(const key of ['addLiters','diamondFishLevels','collectionChance']){const n=Number(bonus[key]??0);if(Number.isFinite(n)&&n>=0)result[key]+=n;}
    // Catalog confirms these factors but not stacking; retain the strongest.
    for(const key of ['collectionFactor','bubbleAccelerator']){const n=Number(bonus[key]??1);if(Number.isFinite(n)&&n>=1)result[key]=Math.max(result[key],n);}
    for(const [type,key] of [['mermaid','mermaidGiftIntervalMs'],['snake','snakeGiftIntervalMs']]){const intervalMs=Number(bonus[key]??0);if(Number.isFinite(intervalMs)&&intervalMs>0)result.giftIntervals.push({fishId:fish.id,speciesId:id,type,intervalMs});}
    for(const key of ['freeCure','freeRevive','friends','awards','noTransfer','diamondCashback','randomAbility'])result[key]||=bonus[key]===true;
    // Ray IDs belong to the first game and are never inferred for sequel IDs.
    if(legacy&&bonus.ray===true)result.ray=true;
  }
  return result;
}
export const isPet=species=>species?.pet===true||species?.pet==='true';
export function petFunctionRunning(fish,species,now){
  if(!isPet(species))return false;
  if(Number.isFinite(fish.petExpiresAt))return now<fish.petExpiresAt;
  // Compatibility for imported local starter fish without a purchase timestamp.
  // This is a local fallback, not a verified sequel duration.
  return fish.level<=10;
}
export function petActive(fish,species,now){return petFunctionRunning(fish,species,now)&&fish.health==='healthy'&&(species.needsNoFood||fish.fedUntil>now);}
function legacyPetBonuses(id){return {xp:['81','146'].includes(id)?.1:0,coins:['82','146','201'].includes(id)?.1:0,early:id==='117'?5:id==='206'?7:0,freeCure:id==='178',freeRevive:id==='179',friends:['102','107'].includes(id),awards:id==='139',ray:id==='203'};}
export function saleBonuses(tank,catalog,now,speciesId){
  const p=petPerks(tank,catalog,now),ray=catalog[speciesId]?.legacyMechanics===true&&p.ray&&['63','203','204','205'].includes(String(speciesId));
  const species=catalog[speciesId],marine=species?.habitats==='sea'||species?.waterType==='salt';
  return {coins:ray?2:p.coins+(marine?p.seaCoins:0),xp:ray?2:p.saleXp};
}
export function feedPortion(game,tank,fish,catalog){
  if(fish.health!=='healthy')throw new Error('Treat the fish before feeding.');
  const s=catalog[fish.speciesId],predator=Number(s.predator??0)>0&&fish.level>1;
  if(predator)throw new Error('Adult predators eat fry. Use Feed predator in its details, or an automatic feeder.');
  const full=s.feedMs,portion=vipActive(game)?full:full/Math.max(1,Number(s.appetite??5));
  fish.fedUntil=Math.min(game.updatedAt+full,Math.max(game.updatedAt,fish.fedUntil)+portion);fish.unfedMs=0;
}
export function feedPredator(game,catalog,tank,predator,preyId){
  const s=catalog[predator.speciesId],prey=tank.fish.find(f=>f.id===preyId);
  if(!Number(s.predator)||predator.level<2||predator.health!=='healthy')throw new Error('Choose a healthy adult predator.');
  if(!eligiblePrey(prey,catalog,predator))throw new Error('Choose a coin-bought non-pet fry or sick adult fish; diamond fish and predators are protected.');
  if(predator.fedUntil>=game.updatedAt+s.feedMs)throw new Error('This predator is already full.');
  tank.fish.splice(tank.fish.indexOf(prey),1);
  predator.fedUntil=Math.min(game.updatedAt+s.feedMs,Math.max(game.updatedAt,predator.fedUntil)+s.feedMs/Math.max(1,Number(s.appetite??5)));predator.unfedMs=0;
}
export function eligiblePrey(prey,catalog,predator=null){
  if(!prey||prey===predator||prey.health==='dead')return false;
  const species=catalog[prey.speciesId];
  if(!species||isPet(species)||Number(species.predator??0)>0)return false;
  if(species.currency==='diamonds'||Number(species.diamonds??0)>0)return false;
  return prey.level===1||(prey.level>1&&prey.health==='sick');
}
export function huntFry(game,catalog,tank){
  if(adminFlag(game,'immortal'))return [];
  const eaten=[];
  for(const f of [...tank.fish])if(Number(catalog[f.speciesId]?.predator)>0&&f.level>1&&f.health==='healthy'&&f.fedUntil<=game.updatedAt){
    const prey=tank.fish.find(p=>eligiblePrey(p,catalog,f));
    if(prey){feedPredator(game,catalog,tank,f,prey.id);eaten.push({predatorId:f.id,preyId:prey.id});}
  }
  return eaten;
}
export function buyPill(game,catalog,id,tank){
  const s=catalog[id];if(!pillType(s,id))throw new Error('Unknown consumable.');
  const count=game.inventory?.[id]??0,quantity=Number(s.var1??1);if(!Number.isSafeInteger(count)||!Number.isSafeInteger(quantity)||quantity<1||count+quantity>1000000)throw new Error('Inventory is full.');
  const diamonds=Number(s.diamonds??0);spendCurrency(game,diamonds>0?'diamonds':'coins',diamonds>0?diamonds:Number(s.money??s.coins??s.price??0));
  game.inventory??={};game.inventory[id]=count+quantity;
  game.xp+=Math.floor(Number(s.buy_xp??0)+.5);
}
export function pillType(item,id){
  if(!item)return null;
  let type=item.pillType;
  if(!type&&typeof item.var2==='string'){try{type=JSON.parse('{'+item.var2+'}').type;}catch{}}
  type??=({'5122':'size_plus','5123':'size_minus','5124':'pet_restart','5125':'grow'})[String(id)];
  return ['size_plus','size_minus','pet_restart','grow'].includes(type)?type:null;
}
export function usePill(game,catalog,fish,id){
  const type=pillType(catalog[id],id);if(!type)throw new Error('Unknown consumable.');
  if(!(game.inventory?.[id]>0))throw new Error('Buy this pill from Consumables first.');
  if(fish.health!=='healthy')throw new Error('Treat or revive this fish first.');
  const s=catalog[fish.speciesId],step=fish.sizeStep??0;
  if(type==='grow'){
    const max=s.maxLevel??500;if(fish.level>=max)throw new Error('This fish has reached maximum growth.');
    if(!Number.isFinite(s.growthMs)||s.growthMs<=0)throw new Error('Invalid growth duration.');
    const growth=(fish.growth??0)+86400000/s.growthMs,levels=Math.min(max-fish.level,Math.floor(growth));
    fish.level+=levels;fish.growth=fish.level>=max?0:growth-levels;
  }else if(type==='pet_restart'){
    if(!isPet(s))throw new Error('Renewal pills work only on pets.');
    fish.petExpiresAt=Math.max(game.updatedAt,fish.petExpiresAt??game.updatedAt)+7*86400000;
  }else{
    if(fish.level===1)throw new Error('Size pills cannot be used on fry.');
    const next=step+(type==='size_plus'?1:-1);if(next<-4||next>4)throw new Error('Size limit reached (half to double).');
    fish.sizeStep=next;
  }
  game.inventory[id]--;
}
export function treatmentQuote(game,catalog,tank,fish){
  const s=catalog[fish.speciesId],dead=fish.health==='dead',p=petPerks(tank,catalog,game.updatedAt);
  return {currency:dead&&Number(s.diamonds??0)===0?'diamonds':'coins',cost:(dead?p.freeRevive:p.freeCure)?0:Number(dead?s.resurrect??(Number(s.diamonds)>0?1000:1):s.cure??500)};
}
export function treatFish(game,catalog,tank,fish){
  if(fish.health==='healthy')throw new Error('This fish is already healthy.');
  const q=treatmentQuote(game,catalog,tank,fish);spendCurrency(game,q.currency,q.cost);
  fish.health='healthy';fish.unfedMs=0;fish.fedUntil=game.updatedAt+catalog[fish.speciesId].feedMs;
}
export function refillFeeder(game,decor){
  const rule=FEEDERS[decor.itemId];if(!rule)throw new Error('Not an automatic feeder.');
  if((decor.expiresAt??0)>game.updatedAt+rule.daysBeforeRefill*86400000)throw new Error('This feeder can be refilled during its last two days.');
  spendCurrency(game,'diamonds',vipActive(game)?rule.vipRefill:rule.refill);decor.expiresAt=Math.max(game.updatedAt,decor.expiresAt??0)+rule.days*86400000;
  game.xp+=rule.ownerXp;
}
export function decorationSaleValue(game,catalog,tank,decor){
  const s=catalog[decor.itemId],base=Number(s.sell??Math.max(1,Number(s.money)>0?Math.floor(Number(s.money)/4):500*Number(s.diamonds??0)));
  return Math.floor(base+.5);
}
export function vipActive(game,now=Date.now()){return (game.vipUntil??0)>now;}
export function buyVip(game,now=Date.now()){
  if(vipActive(game,now))throw new Error('VIP is already active.');
  spendCurrency(game,'diamonds',100);game.vipUntil=now+30*86400000;
}
export function claimVipDaily(game,now=Date.now()){
  if(!vipActive(game,now))throw new Error('VIP is not active.');
  const day=Math.floor(now/86400000);if(game.vipClaimDay===day)throw new Error('Today’s VIP reward is already claimed.');
  game.vipStreak=game.vipClaimDay===day-1?(game.vipStreak??0)+1:1;
  const reward=1+(game.vipStreak%5===0?3:0);game.vipClaimDay=day;game.diamonds+=reward;return reward;
}
