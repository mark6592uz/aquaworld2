// Catalog rewards with a local UTC calendar and explicitly reconstructed rolls.
export const rewardDay=now=>Math.floor(now/86400000);
const MAX=1000000,MAX_INBOX=1000;
const integer=(n,label,max=MAX)=>{if(!Number.isSafeInteger(n)||n<0||n>max)throw new Error('Invalid '+label);return n;};
const find=(rows,id)=>rows?.find(x=>String(x.aq_id)===String(id));
export function ensureRewards(game,definitions){
  game.rewards??={inbox:[],ownedBackgrounds:[],collectionCounts:{},items:{},dailyVisit:{lastDay:-1,streak:0},announcementsRead:[]};
  const r=game.rewards;
  r.inbox??=[];r.ownedBackgrounds??=[];r.collectionCounts??={};r.items??={};r.dailyVisit??={lastDay:-1,streak:0};r.announcementsRead??=[];r.petGiftTimes??={};
  validateRewards(r,definitions);return r;
}
export function validateRewards(r,definitions){
  if(!r||typeof r!=='object'||Array.isArray(r))throw new Error('Invalid reward save');
  const ids=new Set([...(definitions.fish??[]),...(definitions.decor??[]),...(definitions.background??[])].map(x=>String(x.aq_id)));
  if(!Array.isArray(r.inbox)||r.inbox.length>MAX_INBOX||r.inbox.some(id=>!ids.has(String(id))))throw new Error('Invalid reward inbox');
  const backgrounds=new Set((definitions.background??[]).map(x=>String(x.aq_id)));
  if(!Array.isArray(r.ownedBackgrounds)||r.ownedBackgrounds.length>backgrounds.size||r.ownedBackgrounds.some(id=>!backgrounds.has(String(id))))throw new Error('Invalid owned backgrounds');
  for(const [key,rows] of [['collectionCounts',definitions.collectable],['items',definitions.item]]){
    const valid=new Set((rows??[]).map(x=>String(x.aq_id))),map=r[key];
    if(!map||typeof map!=='object'||Array.isArray(map)||Object.keys(map).length>valid.size)throw new Error('Invalid reward inventory');
    for(const [id,n] of Object.entries(map)){if(!valid.has(id))throw new Error('Unknown reward item');integer(n,'reward count');}
  }
  const d=r.dailyVisit;if(!d||!Number.isSafeInteger(d.lastDay)||d.lastDay< -1||!Number.isSafeInteger(d.streak)||d.streak<0||d.streak>MAX||d.lastDay>=0&&d.streak<1)throw new Error('Invalid daily reward save');
  if(!Array.isArray(r.announcementsRead)||r.announcementsRead.length>1000||r.announcementsRead.some(x=>typeof x!=='string'||x.length>200))throw new Error('Invalid announcement save');
  if(r.petGiftTimes!==undefined){if(!r.petGiftTimes||typeof r.petGiftTimes!=='object'||Array.isArray(r.petGiftTimes)||Object.keys(r.petGiftTimes).length>2000)throw new Error('Invalid pet gift save');for(const [key,time] of Object.entries(r.petGiftTimes))if(!/^\d+:(mermaid|snake)$/.test(key)||!Number.isSafeInteger(time)||time<0)throw new Error('Invalid pet gift save');}
  return r;
}
function atomic(game,definitions,fn){
  const candidate={...game,rewards:game.rewards?structuredClone(game.rewards):undefined,inventory:game.inventory?structuredClone(game.inventory):undefined};
  ensureRewards(candidate,definitions);const result=fn(candidate);validateRewards(candidate.rewards,definitions);
  for(const k of ['coins','diamonds','xp'])integer(candidate[k]??0,k,Number.MAX_SAFE_INTEGER);
  // Renderer entities retain tank/fish references. Reward transactions commit only
  // their own state, never replace unrelated live simulation objects.
  for(const k of ['vipUntil','turboFoodUntil'])if(candidate[k]!==undefined)integer(candidate[k],k,Number.MAX_SAFE_INTEGER);
  for(const k of ['rewards','coins','diamonds','xp','inventory','vipUntil','turboFoodUntil'])if(candidate[k]!==undefined)game[k]=candidate[k];
  return result;
}
function grant(game,definitions,id,count){
  integer(count,'prize count');if(!count)return;
  const item=find(definitions.item,id),r=game.rewards,key=String(id);
  if(item&&['ITEM_EXP','ITEM_COINS','ITEM_DIAMONDS'].includes(item.type)){
    const field={ITEM_EXP:'xp',ITEM_COINS:'coins',ITEM_DIAMONDS:'diamonds'}[item.type];game[field]=(game[field]??0)+count;return;
  }
  if(find(definitions.collectable,id)){r.collectionCounts[key]=(r.collectionCounts[key]??0)+count;return;}
  if(item?.type==='ITEM_PILLS'){game.inventory??={};game.inventory[key]=(game.inventory[key]??0)+count;integer(game.inventory[key],'pill count');return;}
  if(item){r.items[key]=(r.items[key]??0)+count;return;}
  if(find(definitions.background,id)){if(!r.ownedBackgrounds.includes(key))r.ownedBackgrounds.push(key);r.inbox.push(key);return;}
  if(find(definitions.fish,id)||find(definitions.decor,id)){if(r.inbox.length+count>MAX_INBOX)throw new Error('Reward inbox is full');r.inbox.push(...Array(count).fill(key));return;}
  throw new Error('Unknown prize '+id);
}
export function grantReward(game,definitions,id,count=1){return atomic(game,definitions,g=>grant(g,definitions,id,count));}
export function visitOffer(game,definitions,now,level){
  const r=ensureRewards(game,definitions),table=(definitions.daily_bonus??[]).find(x=>level>=x.level_min&&level<=x.level_max)??definitions.daily_bonus?.at(-1);
  if(!table?.day?.length)throw new Error('Daily rewards unavailable');
  const day=rewardDay(now),streak=r.dailyVisit.lastDay===day-1?r.dailyVisit.streak+1:r.dailyVisit.lastDay===day?r.dailyVisit.streak:1;
  return {available:day>r.dailyVisit.lastDay,streak,index:(streak-1)%table.day.length,prize:table.day[(streak-1)%table.day.length]};
}
export function claimVisit(game,definitions,now,level){return atomic(game,definitions,g=>{const offer=visitOffer(g,definitions,now,level);if(!offer.available)throw new Error('Today’s visit reward is already claimed');grant(g,definitions,offer.prize.item,offer.prize.count);g.rewards.dailyVisit={lastDay:rewardDay(now),streak:offer.streak};return offer;});}
export function claimCollection(game,definitions,id){return atomic(game,definitions,g=>{
  const c=find(definitions.collection,id);if(!c||c.item?.length!==5)throw new Error('Unknown collection');
  if(c.item.some(id=>(g.rewards.collectionCounts[id]??0)<1))throw new Error('Collect all five pieces first');
  for(const id of c.item)g.rewards.collectionCounts[id]--;
  for(const p of c.bonus??[])grant(g,definitions,p.aq_id,p.count);
  return c.bonus;
});}
const pick=(rows,random)=>{if(!Number.isFinite(random)||random<0||random>=1)throw new Error('Invalid reward roll');if(!rows.length)throw new Error('No prizes available');return rows[Math.floor(random*rows.length)];};
export function openChest(game,definitions,id,random=Math.random()) {return atomic(game,definitions,g=>{
  const chest=find(definitions.item,id);if(!chest||!['ITEM_CHEST','ITEM_SURPRIZE'].includes(chest.type))throw new Error('Choose a chest');
  if(!(g.rewards.items[id]>0))throw new Error('No chest available');
  // probability=0/1/2 in this catalog describes unresolved rarity groups.
  // Local recreation chooses one declared entry uniformly, including repeated entries.
  const prize=pick(chest.item.filter(p=>p.aq_id>0&&p.count>0),random);g.rewards.items[id]--;grant(g,definitions,prize.aq_id,prize.count);return prize;
});}
export function activityReward(game,definitions,type,speciesId,context={},random=Math.random){
  if(type==='sell'&&!(context.growthLevel>=5))return [];
  const source=type==='clean'?'clear':type,species=find(definitions.fish,speciesId),tags=new Set(species?.tag??[]),eligible=(definitions.collectable??[]).filter(c=>c.spawn===source&&!(c.need_pet?.length));
  const prizes=[],chanceMultiplier=1+Math.max(0,Number(context.collectionChance)||0),quantity=Math.max(1,Math.floor(Number(context.collectionFactor)||1));
  integer(quantity,'collection multiplier',1000);
  for(const c of eligible){
    let chance=Number(c.probability??0);
    for(const row of c.item??[])if(String(row.aq_id)===String(speciesId)||tags.has(row.aq_id))chance=Math.max(chance,Number(row.probability??0));
    // Percentage interpretation is local; server drop scheduling is unavailable.
    if(chance>0&&random()<Math.min(1,chance/100*chanceMultiplier))prizes.push(c.aq_id);
  }
  return atomic(game,definitions,g=>{for(const id of prizes)grant(g,definitions,id,quantity);return prizes;});
}
export function popBubble(game,definitions,level,random=Math.random){return atomic(game,definitions,g=>{
  if (definitions.holidayChests?.length && random() < .2) {
    const aq_id = pick(definitions.holidayChests, random());
    grant(g, definitions, aq_id, 1);
    return {aq_id, count: 1};
  }
  const table=(definitions.bubble??[]).find(x=>level>=x.level_min&&level<=x.level_max)??definitions.bubble?.at(-1);
  const p=pick(table?.bonus??[],random()),count=p.min+Math.floor(random()*(p.max-p.min+1));grant(g,definitions,p.aq_id,count);
  return {aq_id:p.aq_id,count};
});}
export function collectPetGifts(game,definitions,intervals,now=Date.now(),random=Math.random){return atomic(game,definitions,g=>{
  integer(now,'gift time',Number.MAX_SAFE_INTEGER);const prizes=[],active=new Set();
  for(const pet of intervals){
    if(!Number.isSafeInteger(pet.fishId)||pet.fishId<1||!['mermaid','snake'].includes(pet.type)||!Number.isFinite(pet.intervalMs)||pet.intervalMs<=0)throw new Error('Invalid pet gift interval');
    const key=pet.fishId+':'+pet.type;active.add(key);const previous=g.rewards.petGiftTimes[key];
    if(previous===undefined){g.rewards.petGiftTimes[key]=now;continue;}
    if(now-previous<pet.intervalMs)continue;
    const functionName=pet.type==='mermaid'?'MERMAID_GIFT':'SNAKE_PET_FUNC',table=definitions.pet_function?.find(x=>x.name===functionName),rows=(table?.item??[]).filter(x=>Number(x.probability)>0&&x.aq_id>0&&x.count>0),total=rows.reduce((s,x)=>s+Number(x.probability),0);
    if(!rows.length)continue;let roll=random();if(!Number.isFinite(roll)||roll<0||roll>=1)throw new Error('Invalid pet gift roll');roll*=total;
    let selected=rows.at(-1);for(const row of rows){roll-=Number(row.probability);if(roll<0){selected=row;break;}}
    grant(g,definitions,selected.aq_id,selected.count);g.rewards.petGiftTimes[key]=now;prizes.push({...selected,fishId:pet.fishId});
  }
  // Expired/sold pets cannot leave unbounded timer records. Re-activated pets
  // start a fresh interval. Offline returns yield at most one gift per pet.
  for(const key of Object.keys(g.rewards.petGiftTimes))if(!active.has(key))delete g.rewards.petGiftTimes[key];
  return prizes;
});}
export function useStoredItem(game,definitions,id,now=Date.now()){return atomic(game,definitions,g=>{
  const item=find(definitions.item,id);if(!item||item.type!=='ITEM_TURBOFOOD')throw new Error('This stored item cannot be activated here');
  if(!(g.rewards.items[id]>0))throw new Error('No item available');
  const days=Number(item.var1);integer(days,'turbo food days',3650);if(!days)throw new Error('Missing turbo food duration');integer(now,'activation time',Number.MAX_SAFE_INTEGER);
  g.turboFoodUntil=Math.max(now,g.turboFoodUntil??0)+days*86400000;g.rewards.items[id]--;return item;
});}
export function rewardName(definitions,catalog,id){const x=catalog[id]??find(definitions.collectable,id)??find(definitions.item,id);return Array.isArray(x?.name)?x.name[0]:x?.name??'Item '+id;}
