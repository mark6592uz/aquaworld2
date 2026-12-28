import {validateRewards,grantReward} from './rewards.js';
import { usedVolume,tankCapacity } from './volume.js';
import { ENVIRONMENT_PRESETS,waterName,tankEnvironment,environmentStatus,ruleText,validateEnvironmentRule,validateTankEnvironment } from './environment.js';
import { experimentEnabled,validateExperiments,validateFishBoost } from './experiments.js';
import { environmentPanels } from './environment-panels.js';
import { ACHIEVEMENTS,achievementProgress,claimAchievement } from './achievements.js';
import { assetURL,validateRecords,resolveContent } from './content.js';
import { developerContentManager } from './content-manager.js';
import { rewardPanels } from './reward-panels.js';
import { STORE_PRODUCTS,applyStoreReceipt,checkoutProduct,restoreStorePurchases } from './store.js';
import { transformDecoration } from './decor-edit.js';
import { filterCatalog } from './catalog.js';
import { ORIGINAL_ICONS,originalIcon } from './original-icons.js';
import { AquariumAudio,audioPreferences,originalAudioPaths } from './audio.js';
import { aquariumPicture } from './picture.js';
import { setupPlatform,installed,installGame,updateReady,applyUpdate,downloadOffline } from './platform.js';
import { createGame, buyFish, advance, feedFish, sellFish, moveFish, saleValue } from './simulation.js';
import { ensureAdmin,validateAdmin,adminFlag,addCurrency,spendCurrency,careForAll,setExperience,setPlayerLevel,setFishLevel,playerLevel,playerXpFloor } from './admin.js';
import { FEEDERS,PET_ABILITIES,petActive,fishHunger,catalogTimings,petPerks,saleBonuses,feedPortion,feedPredator,huntFry,eligiblePrey,buyPill,usePill,treatmentQuote,treatFish,refillFeeder,decorationSaleValue,vipActive,buyVip,claimVipDaily } from './biology.js';
import { AquariumRenderer } from './renderer.js';
import { communityPanel } from './community.js';

const $=id=>document.getElementById(id);
let rewardDefinitions,announcements,rewardUI,environmentUI,contentManager,baseItems,baseCatalog;
let shopSection='all',shopOptions={currency:'all',minLevel:'',maxLevel:'',minPrice:'',maxPrice:'',sort:'default'};
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fmt=n=>Math.floor(n).toLocaleString('en-US');
const paths={wheel:'M22 12a10 10 0 1 1-20 0a10 10 0 0 1 20 0 M12 2v20 M2 12h20 M5 5l14 14 M5 19L19 5',updates:'M5 3h14v18H5Z M8 7h8 M8 11h8 M8 15h5',pointer:'M4 3l5 18 4-7 7-4Z M13 14l5 6',food:'M9 3h6l4 5-4 10H9L5 8Z M8 8h8 M9 12h6 M5 19v2 M12 20v2 M19 19v2',net:'M4 3l9 10 M10 4c4-3 11 1 10 6s-6 7-10 3S7 6 10 4Z M11 5l7 9 M9 8l9-1',shop:'M3 4h3l3 12h10l3-9H7 M10 21h.01 M18 21h.01',chest:'M3 8h18v12H3Z M3 8c0-7 18-7 18 0 M3 12h18 M10 10h4v6h-4Z',gift:'M3 9h18v4H3Z M5 13v8h14v-8 M12 9v12 M12 8C2 8 5 0 9 4L12 8C22 8 19 0 15 4Z',fullscreen:'M3 9V3h6 M15 3h6v6 M21 15v6h-6 M9 21H3v-6',sound:'M3 9h4l5-5v16l-5-5H3Z M16 8q5 4 0 8 M19 5q8 7 0 14',camera:'M3 7h5l2-3h5l2 3h4v14H3Z M16 13a4 4 0 1 1-8 0a4 4 0 0 1 8 0',trophy:'M7 3h10v6c0 7-10 7-10 0Z M7 5H3v4q0 4 5 4 M17 5h4v4q0 4-5 4 M12 15v5 M7 21h10',clean:'M4 11l7-7 10 10-7 7Z M8 7l9 9 M3 3h.01 M19 4h.01 M3 19h.01',help:'M9 8a3 3 0 1 1 5 2c-2 1-2 2-2 4 M12 18h.01 M22 12a10 10 0 1 1-20 0a10 10 0 0 1 20 0',settings:'M9 3h6l1 4 4 1v7l-4 1-1 5H9l-1-5-5-1V8l5-1Z M16 12a4 4 0 1 1-8 0a4 4 0 0 1 8 0'};
const icon=name=>ORIGINAL_ICONS.has(name)?originalIcon(name):`<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${paths[name]??paths.help}"/></svg>`;
paths.community='M4 19v-3a4 4 0 0 1 4-4h2a4 4 0 0 1 4 4v3 M9 10a3 3 0 1 0 0-6 3 3 0 0 0 0 6 M16 12h1a4 4 0 0 1 4 4v3 M15 4a3 3 0 0 1 0 6';
paths.install='M12 3v11 M7 9l5 5 5-5 M4 16v5h16v-5';
paths.admin='M12 2l9 4v6c0 5-9 10-9 10S3 17 3 12V6Z M8 11h8 M12 7v8';
const button=(name,label,klass='round')=>`<button class="${klass} ${ORIGINAL_ICONS.has(name)?'og-button':''}" data-action="${name}" aria-label="${label}" title="${label}">${icon(name)}<span class="tool-label">${label}</span></button>`;
const STORE='aquaworld2-local-v1';
let storeStatus,audioConfig,english,game,catalog,items,rules,stage,currentTankId=1,selected=null,mode='select',pending=null,shopKind='fish',shopSearch='',shopPage=0,availableOnly=false,toastTimer,sound;
const defaultRules={sickAfterMs:86400000,deadAfterMs:259200000};
const tank=()=>game.tanks.find(t=>t.id===currentTankId)??game.tanks[0];
const catalogUnlocked=()=>game.sandbox||adminFlag(game,'unlockCatalog');
const level=()=>playerLevel(game.xp,rules.xpLevels);
const duration=ms=>ms>=86400000?`${Math.round(ms/86400000*10)/10} days`:ms>=3600000?`${Math.round(ms/3600000*10)/10} hours`:`${Math.max(1,Math.round(ms/60000))} min`;
function toast(text){clearTimeout(toastTimer);$('toast').textContent=text;$('toast').classList.remove('hidden');toastTimer=setTimeout(()=>$('toast').classList.add('hidden'),3500);}
function persist(){applyLevelRewards();rewardUI?.state();game.savedAt=Date.now();try{localStorage.setItem(STORE,JSON.stringify(game));}catch{toast('Browser storage is unavailable. Export a save from Settings.');}}
function applyLevelRewards(){
 const current=level(),previous=game.rewardedPlayerLevel??current;
 if(current>previous){for(let lv=previous;lv<Math.min(current,101);lv++){const reward=rewardDefinitions.xp_level[lv-1];if(reward?.bonus&&reward.count>0)grantReward(game,rewardDefinitions,reward.bonus,reward.count);}}
 game.rewardedPlayerLevel=Math.max(previous,current);
}
function syncContentCatalog(records){
  validateRecords(records,baseCatalog);
  for(const item of baseItems)item.environmentRule=game.environmentRules?.[item.id]??baseCatalog[item.id]?.environmentRule??null;
  for(const id of Object.keys(catalog))if(catalog[id].developerContent)delete catalog[id];
  const custom=records.map(r=>resolveContent(r,baseCatalog)).filter(Boolean);
  for(const item of custom){if(game.environmentRules?.[item.id])item.environmentRule=game.environmentRules[item.id];catalog[item.id]=item;}
  items.splice(0,items.length,...baseItems,...custom);
}
async function commitContent(records){
  validateRecords(records,baseCatalog);
  const candidate={...game,developerContent:structuredClone(records),savedAt:Date.now()};
  validateSave(candidate);
  try{localStorage.setItem(STORE,JSON.stringify(candidate));}catch{throw new Error('Not enough device storage. Export a content pack, then use smaller images or fewer items. No changes were saved.');}
  game.developerContent=candidate.developerContent;syncContentCatalog(game.developerContent);
  if(stage)await showTank(currentTankId);
}
function modal(title,html){contentManager?.closePreview();sound?.effect('button_click3');$('modal-title').textContent=title;$('modal-body').innerHTML=html;if(!$('modal').open)$('modal').showModal();}
function clearSelection(){selected=null;stage?.select(null);$('selection').classList.add('hidden');}
function setMode(next,item=null){mode=next;pending=item;stage.setMode(next);clearSelection();
  const text=next==='feed'?'Click in the water to sprinkle food. Escape to finish.':next==='clean'?'Click the glass to clean your aquarium.':next==='place'?`Click in your aquarium to buy ${item.name}. Escape to finish.`:next==='move'?'Click a new position for the decoration.':next==='net'?'Select a fish to view its sale and transfer options.':'';
  $('mode-hint').textContent=text;$('mode-hint').classList.toggle('hidden',!text);
  if(next==='net')stage.setMode('select');
  rewardUI.updateBadge();
  document.querySelectorAll('[data-action]').forEach(b=>b.classList.toggle('active',(next==='select'&&b.dataset.action==='pointer')||(next==='feed'&&b.dataset.action==='food')||(next==='net'&&b.dataset.action==='net')||(next==='clean'&&b.dataset.action==='clean')));
}
function updateHud(){
  $('coins').textContent=fmt(game.coins);$('diamonds').textContent=fmt(game.diamonds);$('level').textContent=level();
  const lv=level(),start=playerXpFloor(rules.xpLevels,lv),end=playerXpFloor(rules.xpLevels,lv+1);
  $('xp-label').textContent=`${fmt(game.xp)} / ${fmt(end)}`;$('xp-fill').style.width=Math.min(100,(game.xp-start)/(end-start)*100)+'%';
  $('tank-name').textContent=tank().name;$('population').textContent=`${usedVolume(tank(),catalog)} / ${tankCapacity(tank(),catalog,game.updatedAt)} L · ${tank().fish.length} fish`;
  const actual=tankEnvironment(tank()),mismatches=tank().fish.filter(f=>f.health!=='dead'&&!environmentStatus(catalog[f.speciesId],tank(),{temperature:experimentEnabled(game,'temperature'),waterType:experimentEnabled(game,'waterType')}).compatible).length;
  $('tank-conditions').innerHTML=`${actual.temperatureC}°C · ${waterName(actual.waterType)}<small>${mismatches?mismatches+' fish need different conditions':'Aquarium conditions'}</small>`;
  $('tank-conditions').classList.toggle('conditions-warning',mismatches>0);
  $('dirt').style.opacity=Math.min(.65,(tank().dirt??0));
}
function renderTanks(){
  $('tanks').innerHTML=game.tanks.map(t=>{
    const bg=catalog[t.background]??catalog['4018'];
    return `<button class="tank-card ${t.id===currentTankId?'current':''}" data-tank="${t.id}" title="${esc(t.name)}"><img src="${esc(assetURL(bg.preview))}" alt=""><span class="count">${t.fish.length}</span><span class="caption">${esc(t.name)}</span></button>`;
  }).join('')+(game.tanks.length<10?'<button class="tank-card add" id="add-tank" aria-label="Buy an aquarium" title="Buy an aquarium">+</button>':'');
  $('tanks').querySelectorAll('[data-tank]').forEach(b=>b.onclick=()=>showTank(Number(b.dataset.tank)));
  if($('add-tank'))$('add-tank').onclick=()=>aquariumDialog();
}
async function showTank(id){if(watching){visitedTank=null;watchTank(false);}currentTankId=id;clearSelection();setMode('select');
  const bg=catalog[tank().background]??catalog['4018'];$('background').style.backgroundImage=`url("${assetURL(bg.folder+bg.paints[0].image)}")`;
  renderTanks();updateHud();await stage.showTank(tank());
}
function charge(item){if(item.kind==='background'&&game.rewards?.ownedBackgrounds?.includes(item.id))return;const currency=Number(item.diamonds)>0?'diamonds':'coins',cost=Number(item.diamonds)>0?Number(item.diamonds):Number(item.money??0);spendCurrency(game,currency,cost);}
function requireLevel(item){if(!catalogUnlocked()&&level()+petPerks(tank(),catalog,game.updatedAt).early<Number(item.need_level??0))throw new Error(`Available at player level ${item.need_level}.`);}
function awardXp(amount,bonus=true){const before=level();game.xp+=Math.floor(amount*(bonus?petPerks(tank(),catalog,game.updatedAt).xp:1)+.5);if(level()>before){applyLevelRewards();toast(`Level ${level()}! New items are available in the shop.`);}}
async function redeemReward(index){
  const inbox=game.rewards.inbox,id=inbox[index],item=catalog[id];
  if(!item||item.unavailable)throw new Error('This reward cannot be placed yet.');
  if(item.kind==='fish'){
    const rewardCatalog={...catalog,[id]:{...item,price:0,buyXp:0}};
    const fish=buyFish(game,rewardCatalog,currentTankId,id);fish.x=0;fish.y=20;fish.fedUntil=game.updatedAt+item.feedMs;
  }else if(item.kind==='background'){
    tank().background=id;if(!game.rewards.ownedBackgrounds.includes(id))game.rewards.ownedBackgrounds.push(id);
  }else if(item.kind==='decor'){
    if(tank().decor.length>=1200)throw new Error('This aquarium is full of decorations. Your prize stays in the inbox.');
    tank().decor.push({id:game.nextId++,itemId:id,x:0,y:-280,z:50,scale:(Number(item.model?.scale_min??.3)+Number(item.model?.scale_max??1))/2,rotation:0});
  }else throw new Error('Unsupported reward item.');
  inbox.splice(index,1);persist();await showTank(currentTankId);toast(item.name+' added from rewards.');
}
function feedFromFeeder(t,until){
  for(const f of t.fish)if(f.health==='healthy'){
    f.fedUntil=Math.max(f.fedUntil,until+catalog[f.speciesId].feedMs);
    f.unfedMs=0;
  }
}
async function pointAction(point){try{
  if(mode==='feed'){
    stage.dropFood(point);sound?.effect('bubble_pop');let count=0;
    for(const f of tank().fish)if(f.health==='healthy'&&!(Number(catalog[f.speciesId].predator)>0&&f.level>1)){
      feedPortion(game,tank(),f,catalog);if(game.turboFoodUntil>Date.now())feedPortion(game,tank(),f,catalog);count++;
    }
    game.stats.fishFed=(game.stats.fishFed??0)+count;game.stats.feeds++;toast(count?`${count} fish received food. Feed until the hunger meter is full.`:'Adult predators need fry or an automatic feeder; sick fish need treatment.');
  } else if(mode==='clean'){
    sound?.effect('glass_hit');const dirty=tank().dirt>.01;tank().dirt=Math.max(0,(tank().dirt??0)-.25);game.stats.cleans++;if(dirty&&tank().dirt<=.01){game.stats.tanksCleaned=(game.stats.tanksCleaned??0)+1;awardXp(20,false);rewardUI.activity('clear');}toast(tank().dirt<.01?'Your aquarium is sparkling clean.':'Keep cleaning to clear the glass.');
  } else if(mode==='place'&&pending){
    const item=pending;requireLevel(item);
    if(item.kind==='fish'){
      const beforeLevel=level();const f=buyFish(game,catalog,tank().id,item.id);
      if(level()>beforeLevel)applyLevelRewards();
      f.x=point.x;f.y=point.y;game.stats.bought++;await stage.add(f,'fish');toast(`${item.name} added. Feed your new fry to help it grow.`);
    } else if(item.kind==='decor'){
      if(tank().decor.length>=1200)throw new Error('This aquarium has room for 1,200 decorations.');
      if(FEEDERS[item.id]&&tank().decor.some(d=>FEEDERS[d.itemId]))throw new Error('Only one automatic feeder per aquarium.');
      const minimum=Number(item.model?.scale_min??.3),maximum=Number(item.model?.scale_max??1);
      charge(item);const d={id:game.nextId++,itemId:item.id,x:point.x,y:Math.min(-150,Math.max(-310,point.y)),z:50,scale:(minimum+maximum)/2,rotation:Number(item.model?.angle_z??0)*Math.PI/180};if(FEEDERS[item.id]){d.expiresAt=game.updatedAt+FEEDERS[item.id].days*86400000;}tank().decor.push(d);awardXp(Number(item.buy_xp??0));game.stats.decor++;await stage.add(d,'decor');setMode('select');toast('Decoration placed. Select it to move, rotate, or resize it.');
    }
  } else if(mode==='move'&&pending){pending.x=point.x;pending.y=Math.min(-150,Math.max(-310,point.y));await showTank(currentTankId);}
  persist();updateHud();renderTanks();
}catch(error){toast(error.message);}}

let watching=false, watchTimer, visitedTank=null, community;
const watchFish=()=>visitedTank?.fish??tank().fish;

function publishableTank(){
  const current=tank();
  const included=(id,kind)=>Object.hasOwn(baseCatalog,id)&&baseCatalog[id].kind===kind&&!baseCatalog[id].unavailable;
  const fish=current.fish.filter(f=>f.health!=='dead'&&included(f.speciesId,'fish')).map(f=>({
    speciesId:String(f.speciesId), level:f.level, sizeStep:f.sizeStep??0, x:f.x??0, y:f.y??0,
  }));
  const decor=current.decor.filter(d=>included(d.itemId,'decor')).map(d=>({
    itemId:String(d.itemId),x:d.x??0,y:d.y??-300,z:d.z??40,scale:d.scale??.3,rotation:d.rotation??0,
  }));
  if(!included(current.background,'background'))throw Error('Choose a built-in background before sharing this tank.');
  return {name:current.name,background:String(current.background),fish,decor};
}

async function visitCommunityTank({tank:shared,player}){
  const included=(id,kind)=>Object.hasOwn(baseCatalog,id)&&baseCatalog[id].kind===kind&&!baseCatalog[id].unavailable;
  const view={
    background:included(shared.background,'background')?shared.background:'4018',player:player||'Community player',
    fish:shared.fish.filter(f=>included(f.speciesId,'fish')).map((f,index)=>({...f,id:index+1,health:'healthy'})),
    decor:shared.decor.filter(d=>included(d.itemId,'decor')).map((d,index)=>({...d,id:index+1})),
  };
  const bg=catalog[view.background];
  $('modal').close();
  visitedTank=view;
  watchTank(true);
  $('background').style.backgroundImage='url("'+assetURL(bg.folder+bg.paints[0].image)+'")';
  try{await stage.showTank(view);}
  catch(error){exitWatch();throw error;}
}

function exitWatch(){
  const visiting=visitedTank!==null;
  visitedTank=null;
  watchTank(false);
  if(visiting)showTank(currentTankId).catch(error=>toast(error.message));
}
function revealWatchControls(){
  const controls=$('watch-controls');
  controls.hidden=false;
  clearTimeout(watchTimer);
  watchTimer=setTimeout(()=>{
    if(watching&&!controls.querySelector(':focus-visible'))controls.hidden=true;
  },4200);
}
function syncWatchControls(){
  const fish=watchFish().find(f=>f.id===stage.watchFishId&&f.health!=='dead');
  const label=fish?'Following '+(catalog[fish.speciesId]?.name??'fish'):visitedTank?'Visiting '+visitedTank.player+' · Tap a fish to follow':'Tap a fish to follow';
  if($('watch-status').textContent!==label)$('watch-status').textContent=label;
  $('watch-wide').disabled=!fish;
  $('watch-next').disabled=!watchFish().some(f=>f.health!=='dead');
}
function watchTank(active){
  watching=active;
  setMode(active?'watch':'select');
  $('game').classList.toggle('watching',active);
  stage.followFish(null);
  stage.resize();
  if(active){
    syncWatchControls();
    revealWatchControls();
    $('watch-exit').focus({preventScroll:true});
  }else{
    clearTimeout(watchTimer);
    $('watch-controls').hidden=true;
    $('watch-entry').focus({preventScroll:true});
  }
}
function selectEntity(entity){
  if(watching){
    if(entity?.kind==='fish'&&entity.data.health!=='dead')stage.followFish(entity.data.id);
    syncWatchControls();
    revealWatchControls();
    return;
  }
  if(!entity){clearSelection();return;}selected=entity;stage.select(entity);$('selection').classList.remove('hidden');
  const d=entity.data,item=entity.item;
  if(entity.kind==='fish'){
    $('selection').innerHTML=`<button class="close-selection" aria-label="Close fish details">×</button><h2>${esc(item.name)}</h2><label for="fish-name">Name</label><input id="fish-name" value="${esc(d.name)}" maxlength="28" placeholder="Give your fish a name"><div class="fish-levels"><p>Growth level<br><strong id="fish-level">${d.level}</strong> / ${item.maxLevel??500}</p><p>Hunger<br><strong id="fish-hunger">0%</strong></p></div><div class="meter"><i id="fish-growth" style="width:${d.growth*100}%"></i></div><div class="hunger-indicator"><progress id="fish-hunger-bar" max="100" value="0" aria-label="Fish hunger"></progress><span id="fish-hunger-label"></span></div><p id="fish-status"></p><p id="fish-environment"></p><div class="mini-actions"><button id="fish-conditions">Water requirements</button><button id="fish-boosters">Growth pills</button></div><p id="fish-boost-status" class="tip"></p><p>Sale value: <strong>${fmt(saleValue(d,catalog,tank(),game.updatedAt))} coins</strong></p><div class="mini-actions"><button id="feed-one">Feed</button><button id="sell-one" ${d.level===1||d.health==='dead'?'disabled':''}>Sell</button>${d.health!=='healthy'?'<button id="treat-one">'+(d.health==='dead'?'Revive':'Treat')+'</button>':''}</div>${game.tanks.length>1?`<label for="move-target">Move to aquarium</label><select id="move-target"><option value="">Choose aquarium</option>${game.tanks.filter(t=>t.id!==tank().id).map(t=>`<option value="${t.id}">${esc(t.name)} (${usedVolume(t,catalog)}/${tankCapacity(t)} L)</option>`).join('')}</select>`:''}<p class="tip">${d.level===1?'Fry cannot be sold. Feed it to begin growing. Hungry adult predators may eat fry in this tank.':'Sale value reaches its maximum at growth level 5.'}</p>`;
    fishTools(entity);$('fish-conditions').onclick=()=>environmentUI.conditions(item.id);$('fish-boosters').onclick=()=>environmentUI.boosters(d.id);
    $('fish-name').onchange=()=>{d.name=$('fish-name').value.trim();persist();};
    $('feed-one').onclick=()=>{try{feedPortion(game,tank(),d,catalog);stage.dropFood({x:entity.group.position.x,y:entity.group.position.y+40});game.stats.fishFed=(game.stats.fishFed??0)+1;game.stats.feeds++;persist();updateFishStatus();toast('Fish fed.');}catch(e){toast(e.message);}};
    $('sell-one').onclick=()=>{try{const xp=Number(item.sell_xp??item.buy_xp??0)*Math.min(4,d.level-1)*(d.health==='sick'?.2:1)*saleBonuses(tank(),catalog,game.updatedAt,item.id).xp;const value=sellFish(game,catalog,tank().id,d.id);awardXp(xp,false);game.stats.sold++;rewardUI.activity('sell',item.id,{growthLevel:d.level});persist();clearSelection();stage.refreshFish();renderTanks();updateHud();toast(`Fish sold for ${fmt(value)} coins.`);}catch(e){toast(e.message);}};
    if($('treat-one'))$('treat-one').onclick=()=>{try{const wasDead=d.health==='dead';treatFish(game,catalog,tank(),d);awardXp(wasDead?100:5,false);persist();updateHud();selectEntity(entity);toast('Fish restored and fed.');}catch(e){toast(e.message);}};
    if($('move-target'))$('move-target').onchange=()=>{try{if(!$('move-target').value)return;moveFish(game,tank().id,Number($('move-target').value),d.id,catalog);persist();showTank(currentTankId);toast('Fish moved to the other aquarium.');}catch(e){toast(e.message);}};
    updateFishStatus();
  }else{
    $('selection').innerHTML=`<button class="close-selection" aria-label="Close decoration details">×</button><h2>${esc(item.name)}</h2><p>${esc(item.info)}</p>${FEEDERS[item.id]?`<p>${d.expiresAt>game.updatedAt?'Food remaining: '+duration(d.expiresAt-game.updatedAt):'Feeder is empty.'}</p><button id="refill-feeder" class="blue-btn" ${d.expiresAt-game.updatedAt>2*86400000?'disabled':''}>Refill · ${FEEDERS[item.id]?.refill} diamonds</button>`:''}<p class="tip">Drag this decoration directly with your mouse or finger.</p><div class="object-controls" role="toolbar" aria-label="Decoration controls">${[['move','Move decoration'],['rotate_l','Rotate left'],['rotate_r','Rotate right'],['scale_up','Increase size'],['scale_dn','Decrease size'],['chest','Store decoration'],['net','Sell decoration']].map(([key,label])=>`<button class="square og-button" data-decor-action="${key}" aria-label="${label}" title="${label}">${originalIcon(key)}</button>`).join('')}</div><label for="decor-depth">Depth</label><input id="decor-depth" type="range" min="-180" max="250" step="5" value="${d.z??40}"><label for="decor-scale">Size</label><input id="decor-scale" type="range" min="${item.model?.scale_min??.2}" max="${item.model?.scale_max??1.3}" step=".05" value="${d.scale}"><label for="decor-rotation">Rotation</label><input id="decor-rotation" type="range" min="-3.14" max="3.14" step=".05" value="${d.rotation??0}"><div class="mini-actions"><button id="move-decor">Move</button><button id="store-decor">Store in chest</button><button id="sell-decor">Sell · ${fmt(decorationSaleValue(game,catalog,tank(),d))} coins</button></div>`;
    if($('refill-feeder'))$('refill-feeder').onclick=()=>{try{refillFeeder(game,d);persist();updateHud();selectEntity(entity);toast('Feeder refilled.');}catch(e){toast(e.message);}};
    $('selection').querySelectorAll('[data-decor-action]').forEach(b=>b.onclick=()=>{const action=b.dataset.decorAction;if(action==='move')return $('move-decor').click();if(action==='chest')return $('store-decor').click();if(action==='net')return $('sell-decor').click();transformDecoration(d,item.model,action);entity.group.rotation.y=d.rotation??0;entity.group.scale.setScalar(d.scale);$('decor-scale').value=d.scale;$('decor-rotation').value=d.rotation??0;persist();});
    $('decor-depth').oninput=()=>{d.z=Number($('decor-depth').value);entity.group.position.z=d.z;persist();};
    $('decor-scale').oninput=()=>{d.scale=Number($('decor-scale').value);entity.group.scale.setScalar(d.scale);persist();};
    $('decor-rotation').oninput=()=>{d.rotation=Number($('decor-rotation').value);entity.group.rotation.y=d.rotation;persist();};
    $('move-decor').onclick=()=>setMode('move',d);
    $('sell-decor').onclick=()=>{game.coins+=decorationSaleValue(game,catalog,tank(),d);tank().decor.splice(tank().decor.indexOf(d),1);stage.dispose(entity.group);stage.entities.delete('decor:'+d.id);clearSelection();persist();updateHud();toast('Decoration sold.');};
    $('store-decor').onclick=()=>{if(game.chest.length>=(game.chestCapacity??10))return toast('Your chest is full. Expand it in Shop > Services.');tank().decor.splice(tank().decor.indexOf(d),1);game.chest.push(d);persist();showTank(currentTankId);toast('Decoration stored in your chest.');};
  }
  $('selection').querySelector('.close-selection').onclick=clearSelection;
}
function fishTools(entity){
  const f=entity.data,s=entity.item,p=petPerks(tank(),catalog,game.updatedAt),q=treatmentQuote(game,catalog,tank(),f);
  const block=document.createElement('div');block.className='fish-extras';
  block.innerHTML=`${s.pet==='true'?`<p class="pet-perk"><strong>Pet ability</strong><br>${esc(s.petAbilityText??'')}<br><small>${petActive(f,s,game.updatedAt)?'Active':'Active while fed, healthy, and within its work period.'}</small></p>`:''}${Number(s.predator)>0?`<p class="predator-note">${f.level===1?'Predator fry eat ordinary food.':'Adult predator: eats coin-bought fry or sick coin-bought adults.'}</p><button id="predator-feed" class="blue-btn" ${f.level<2?'disabled':''}>Feed predator</button>`:''}<div class="pill-tools">${[['5125','Grow 24h'],['5122','Enlarge'],['5123','Shrink'],['5124','Renew pet 7d']].filter(([id])=>catalog[id]).map(([id,label])=>`<button class="blue-btn" data-pill="${id}">${label} · ${game.inventory?.[id]??0}</button>`).join('')}</div><button id="open-consumables" class="blue-btn">Buy consumables</button>`;
  $('selection').append(block);
  if($('treat-one'))$('treat-one').textContent=`${f.health==='dead'?'Revive':'Treat'} · ${q.cost===0?'Free':fmt(q.cost)+' '+q.currency}`;
  block.querySelectorAll('[data-pill]').forEach(b=>b.onclick=async()=>{try{usePill(game,catalog,f,b.dataset.pill);persist();await stage.refreshFish();selectEntity(entity);sound?.effect('gift_magic');toast('Pill used.');}catch(e){toast(e.message);}});
  $('open-consumables').onclick=()=>shop('consumable');
  if($('predator-feed'))$('predator-feed').onclick=()=>{
    const prey=tank().fish.filter(p=>eligiblePrey(p,catalog,f));
    modal('Feed predator',`<p>Choose a coin-bought fry or sick adult for ${esc(f.name||s.name)} to eat. The selected fish will be consumed.</p>${prey.length?`<div class="prey-list">${prey.map(p=>`<button class="blue-btn" data-prey="${p.id}">${esc(p.name||catalog[p.speciesId].name)} · #${p.id}</button>`).join('')}</div>`:'<p>No eligible prey. Buy coin fry or use an automatic feeder.</p>'}`);
    $('modal-body').querySelectorAll('[data-prey]').forEach(b=>b.onclick=async()=>{try{feedPredator(game,catalog,tank(),f,Number(b.dataset.prey));persist();await stage.refreshFish();renderTanks();$('modal').close();selectEntity(entity);toast('Predator fed.');}catch(e){toast(e.message);}});
  };
}
function renderServices(){
  const next=rules.bagUpgrades.find(x=>x.size>(game.chestCapacity??10));
  const sick=tank().fish.filter(f=>f.health==='sick'),dead=tank().fish.filter(f=>f.health==='dead');
  const cost=fish=>{const total={coins:0,diamonds:0};for(const f of fish){const q=treatmentQuote(game,catalog,tank(),f);total[q.currency]+=q.cost;}return total;};
  const label=fish=>{const q=cost(fish);return `${fmt(q.coins)} coins + ${fmt(q.diamonds)} diamonds`;};
  $('catalog-summary').textContent='Care and storage services · Current aquarium';$('catalog-pages').innerHTML='';
  $('products').innerHTML=`<article class="product service"><h2>Local VIP · 30 days</h2><p>${vipActive(game)?duration(game.vipUntil-Date.now())+' remaining':'100 diamonds (local setting) · clean glass, full feeding and VIP catalog items'}</p><button id="service-vip" class="blue-btn" ${vipActive(game)?'disabled':''}>Activate VIP</button></article><article class="product service"><h2>Sell grown fish</h2><p>Sell non-pet fish at level 5 or above. Requires VIP.</p><button id="service-sell" class="blue-btn" ${vipActive(game)?'':'disabled'}>Sell grown fish</button></article><article class="product service"><h2>Treat sick fish</h2><p>${sick.length} sick fish · ${label(sick)}</p><button class="blue-btn" id="service-heal" ${sick.length?'':'disabled'}>Treat all</button></article><article class="product service"><h2>Revive fish</h2><p>${dead.length} dead fish · ${label(dead)}</p><button class="blue-btn" id="service-revive" ${dead.length?'':'disabled'}>Revive all</button></article><article class="product service"><h2>Clean glass</h2><p>Clear the current aquarium</p><button class="blue-btn" id="service-clean">Clean · Free</button></article><article class="product service"><h2>Expand storage chest</h2><p>${game.chest.length} / ${game.chestCapacity??10} spaces${next?` · Upgrade to ${next.size} for ${next.diamonds} diamonds`:' · Maximum size'}</p><button class="blue-btn" id="service-chest" ${next?'':'disabled'}>Expand chest</button></article>${tank().decor.filter(d=>FEEDERS[d.itemId]).map(d=>`<article class="product service"><h2>${esc(catalog[d.itemId].name)}</h2><p>${d.expiresAt>game.updatedAt?duration(d.expiresAt-game.updatedAt)+' remaining':'Empty'} · ${FEEDERS[d.itemId].refill} diamonds</p><button class="blue-btn" data-refill="${d.id}">Refill ${FEEDERS[d.itemId].days} days</button></article>`).join('')}`;
  const run=fn=>()=>{try{fn();persist();updateHud();renderServices();updateFishStatus();toast('Service completed.');}catch(e){toast(e.message);}};
  const bulk=fish=>{const q=cost(fish);for(const k of ['coins','diamonds'])if(!adminFlag(game,'freePurchases')&&game[k]<q[k])throw new Error(`You need ${fmt(q[k])} ${k}.`);for(const f of fish){const wasDead=f.health==='dead';treatFish(game,catalog,tank(),f);awardXp(wasDead?100:5,false);}};
  $('service-vip').onclick=run(()=>buyVip(game));
  $('service-sell').onclick=run(()=>{if(!vipActive(game))throw new Error('VIP required.');for(const f of [...tank().fish])if(f.level>=5&&f.health!=='dead'&&catalog[f.speciesId].pet!=='true'){const i=catalog[f.speciesId],xp=Number(i.sell_xp??i.buy_xp??0)*4*(f.health==='sick'?.2:1)*saleBonuses(tank(),catalog,game.updatedAt,i.id).xp;sellFish(game,catalog,tank().id,f.id);awardXp(xp,false);game.stats.sold++;rewardUI.activity('sell',i.id,{growthLevel:f.level});}stage.refreshFish();clearSelection();renderTanks();});
  $('service-heal').onclick=run(()=>bulk(sick));$('service-revive').onclick=run(()=>bulk(dead));
  $('service-clean').onclick=run(()=>{if(tank().dirt>.01){awardXp(20,false);rewardUI.activity('clear');}tank().dirt=0;game.stats.cleans++;});
  $('service-chest').onclick=run(()=>{if(!next)return;requireLevel(next);spendCurrency(game,'diamonds',next.diamonds);game.chestCapacity=next.size;});
  $('products').querySelectorAll('[data-refill]').forEach(b=>b.onclick=run(()=>refillFeeder(game,tank().decor.find(d=>d.id===Number(b.dataset.refill)))));
}
function updateFishStatus(){if(!selected||selected.kind!=='fish'||!$('fish-status'))return;const f=selected.data;
  $('fish-status').textContent=f.health==='dead'?'This fish needs reviving.':f.health==='sick'?'Sick — treatment needed.':f.fedUntil<=game.updatedAt?'Hungry — growth is paused.':`Fed · next meal in ${duration(f.fedUntil-game.updatedAt)}`;
  const fit=environmentStatus(catalog[f.speciesId],tank(),{temperature:experimentEnabled(game,'temperature'),waterType:experimentEnabled(game,'waterType')});
  $('fish-environment').textContent=ruleText(catalog[f.speciesId].environmentRule)+(fit.compatible?'':' · '+fit.issues.join(' · '));
  if(f.health==='healthy'&&!fit.compatible&&!game.admin?.godMode)$('fish-status').textContent='Growth paused — aquarium conditions do not match.';
  $('fish-boost-status').textContent=f.growthBoost?.remainingMs>0?`${f.growthBoost.multiplier}× growth pill · ${Math.ceil(f.growthBoost.remainingMs/60000)} active minutes left${experimentEnabled(game,'growthBoosters')?'':' · paused (experiment off)'}`:'';
  if($('fish-level'))$('fish-level').textContent=f.level;
  const hunger=fishHunger(f,catalog[f.speciesId],game.updatedAt),dead=f.health==='dead';
  $('fish-hunger').textContent=dead?'N/A':hunger.percent+'%';$('fish-hunger-bar').value=dead?0:hunger.percent;
  $('fish-hunger-bar').setAttribute('aria-valuetext',dead?'Revival needed':`${hunger.percent}% hungry — ${hunger.label}`);
  $('fish-hunger-bar').dataset.urgency=hunger.percent>=75?'high':'normal';
  $('fish-hunger-label').textContent=dead?'Revive this fish first':f.health==='sick'?'Treat before feeding':`${hunger.label} · 0% = full, 100% = hungry`;
  $('fish-growth').style.width=(f.level>=500?100:f.growth*100)+'%';
}
function shop(kind=shopKind){if(kind==='bank'){bankPanel();return;}if(shopKind!==kind)shopSection='all';shopKind=kind;shopPage=0;setMode('select');
  modal('Shop',`<div class="shop-tabs">${[['fish','Fish'],['decor','Decorations'],['background','Backgrounds'],['consumable','Consumables'],['services','Services'],['bank','Bank'],['tank','Aquariums']].map(([k,t])=>`<button data-category="${k}" class="${kind===k?'selected':''}">${t}</button>`).join('')}</div>${kind==='consumable'?'<p><button id="shop-growth-boosters" class="blue-btn">Experimental 2× / 3× / 4× growth pills</button></p>':''}<div class="shop-filters"><input id="shop-search" aria-label="Search items" placeholder="Search by name" value="${esc(shopSearch)}"><label><input id="available" type="checkbox" ${availableOnly?'checked':''}> Available now</label></div><div class="catalog-tools" ${['services','tank'].includes(kind)?'hidden':''}><div class="catalog-sections" role="group" aria-label="Catalog section">${[['all','All items'],['custom','My custom items'],...(kind==='fish'?[['seasonal','Seasonal fish'],['predators','Predators'],['pets','Pets']]:[]),...(['decor','background'].includes(kind)?[['holiday','Holiday collection']]:[]),['events','Events & gifts'],['special','Special / VIP']].map(([value,label])=>`<button class="blue-btn ${shopSection===value?'selected':''}" data-section="${value}" aria-pressed="${shopSection===value}">${label}</button>`).join('')}</div><div class="catalog-refine"><label>Currency<select id="catalog-currency"><option value="all">All currencies</option><option value="coins">Coins</option><option value="diamonds">Diamonds</option></select></label><label>Level from<input id="catalog-minLevel" type="number" min="0" max="500" placeholder="Any"></label><label>Level to<input id="catalog-maxLevel" type="number" min="0" max="500" placeholder="Any"></label><label>Price from<input id="catalog-minPrice" type="number" min="0" placeholder="Any"></label><label>Price to<input id="catalog-maxPrice" type="number" min="0" placeholder="Any"></label><label>Sort by<select id="catalog-sort"><option value="default">Original order</option><option value="name">Name</option><option value="level-up">Level: low to high</option><option value="level-down">Level: high to low</option><option value="price-up">Price: low to high</option><option value="price-down">Price: high to low</option></select></label><button id="catalog-reset" class="blue-btn">Reset filters</button></div><p class="catalog-note">Events & gifts: items outside the regular shop. Special: VIP, gift and achievement items. Price sorting groups coins and diamonds separately.</p></div><nav id="catalog-pages-top" class="catalog-pages" aria-label="Top catalog pages"></nav><div id="catalog-summary" class="catalog-summary"></div><div id="products" class="shop-grid"></div><nav id="catalog-pages" class="catalog-pages" aria-label="Catalog pages"></nav><p class="tip">Buy fish as fry, then feed them to grow. Select a purchase and click in the aquarium to place it. Event and gift items can be purchased with Sandbox catalog access in Settings.</p>`);
  $('modal-body').querySelectorAll('[data-category]').forEach(b=>b.onclick=()=>{shopSearch='';shop(b.dataset.category);});
  if($('shop-growth-boosters'))$('shop-growth-boosters').onclick=()=>environmentUI.boosters();
  $('shop-search').oninput=()=>{shopSearch=$('shop-search').value;shopPage=0;products();};
  $('available').onchange=()=>{availableOnly=$('available').checked;shopPage=0;products();};
  $('modal-body').querySelectorAll('[data-section]').forEach(b=>b.onclick=()=>{shopSection=b.dataset.section;shopPage=0;$('modal-body').querySelectorAll('[data-section]').forEach(x=>{x.classList.toggle('selected',x===b);x.setAttribute('aria-pressed',String(x===b));});products();});
  for(const key of Object.keys(shopOptions)){const input=$('catalog-'+key);input.value=shopOptions[key];input.onchange=()=>{shopOptions[key]=input.value;shopPage=0;products();};}
  $('catalog-reset').onclick=()=>{shopSection='all';shopSearch='';availableOnly=false;shopOptions={currency:'all',minLevel:'',maxLevel:'',minPrice:'',maxPrice:'',sort:'default'};shop();};products();
}
function products(){
  if(shopKind==='services'){renderServices();return;}
  if(shopKind==='tank'){$('products').innerHTML=rules.tankUpgrades.map(u=>`<article class="product"><h2>${u.fish_limit} L aquarium</h2><p>Requires player level ${u.need_level}</p><p class="price">${u.diamonds?u.diamonds+' diamonds':fmt(u.money)+' coins'}</p><button class="blue-btn" data-upgrade="${u.id}">Choose</button></article>`).join('');$('products').querySelectorAll('[data-upgrade]').forEach(b=>b.onclick=()=>aquariumDialog(b.dataset.upgrade));return;}
  const list=filterCatalog(items.filter(i=>game.eventContentEnabled!==false||i.shop!=='false'),{kind:shopKind,section:shopSection,search:shopSearch,...shopOptions,available:i=>!availableOnly||catalogUnlocked()||Number(i.need_level??0)<=level()+petPerks(tank(),catalog,game.updatedAt).early&&i.shop!=='false'});
  const pageSize=24,pages=Math.max(1,Math.ceil(list.length/pageSize));shopPage=Math.min(shopPage,pages-1);
  $('catalog-summary').textContent=`${list.length} ${shopKind==='fish'?'fish':shopKind==='decor'?'decorations':shopKind==='consumable'?'consumables':'backgrounds'} · Page ${shopPage+1} of ${pages}`;
  $('products').innerHTML=list.length?list.slice(shopPage*pageSize,(shopPage+1)*pageSize).map(i=>{
    const special=i.shop==='false',locked=!(i.kind==='background'&&game.rewards?.ownedBackgrounds?.includes(i.id))&&!catalogUnlocked()&&(Number(i.need_level??0)>level()+petPerks(tank(),catalog,game.updatedAt).early||special&&!(Number(i.vip)>0&&vipActive(game)));
    const badge=i.unavailable?'Asset unavailable':locked?`Level ${i.need_level}`:i.pet==='true'?'Pet':Number(i.predator)>0?'Predator':special?'Event / gift':'';
    return `<article class="product">${badge?`<span class="locked-badge">${badge}</span>`:''}<img src="${esc(assetURL(i.preview))}" alt="${esc(i.name)}" loading="lazy" decoding="async"><h2>${esc(i.name)}</h2><p>Required level: ${i.need_level??0}</p>${i.kind==='fish'?`<p>${esc(ruleText(i.environmentRule))}</p>`:''}<p>${i.kind==='fish'?`Growth: ${duration(i.growthMs)} per level`:i.kind==='consumable'?`Owned: ${game.inventory?.[i.id]??0}`:'&nbsp;'}</p><div class="price">${Number(i.diamonds)>0?fmt(i.diamonds)+' ◆':fmt(i.money??0)+' ●'}</div><button class="blue-btn" data-buy="${i.id}" ${locked||i.unavailable?'disabled':''}>${i.kind==='background'&&tank().background===i.id?'Current background':i.kind==='background'&&game.rewards?.ownedBackgrounds?.includes(i.id)?'Apply owned background':i.kind==='consumable'?'Buy pill':'Buy'}</button><button class="blue-btn" data-info="${i.id}">Details</button></article>`;
  }).join(''):'<p class="empty">No matching items.</p>';
  $('products').querySelectorAll('[data-buy]').forEach(b=>b.onclick=()=>choosePurchase(catalog[b.dataset.buy]));
  $('products').querySelectorAll('[data-info]').forEach(b=>b.onclick=()=>itemDialog(catalog[b.dataset.info]));
  const pager=`<button data-page="0" class="blue-btn" ${shopPage===0?'disabled':''}>First</button><button data-page="${shopPage-1}" class="blue-btn" ${shopPage===0?'disabled':''}>Previous</button><label>Go to page <select aria-label="Go to catalog page" data-page-select>${Array.from({length:pages},(_,n)=>`<option value="${n}" ${n===shopPage?'selected':''}>${n+1}</option>`).join('')}</select> of ${pages}</label><button data-page="${shopPage+1}" class="blue-btn" ${shopPage===pages-1?'disabled':''}>Next</button><button data-page="${pages-1}" class="blue-btn" ${shopPage===pages-1?'disabled':''}>Last</button>`;
  for(const id of ['catalog-pages-top','catalog-pages']){
    $(id).innerHTML=list.length?pager:'';
    const go=n=>{shopPage=Math.max(0,Math.min(pages-1,Number(n)||0));products();$('modal-body').scrollTop=0;};
    $(id).querySelectorAll('[data-page]').forEach(b=>b.onclick=()=>go(b.dataset.page));
    $(id).querySelectorAll('[data-page-select]').forEach(select=>select.onchange=()=>go(select.value));
  }
}
function choosePurchase(i){try{const owned=i.kind==='background'&&game.rewards?.ownedBackgrounds?.includes(i.id);if(i.unavailable)throw new Error('The original asset for this item could not be loaded.');if(!owned&&i.shop==='false'&&!catalogUnlocked()&&!(Number(i.vip)>0&&vipActive(game)))throw new Error('Enable Sandbox catalog access in Settings to buy event and gift items.');if(!owned)requireLevel(i);if(i.kind==='consumable'){if(i.type==='ITEM_TURBOFOOD'){charge(i);game.turboFoodUntil=Math.max(Date.now(),game.turboFoodUntil??0)+Number(i.var1)*86400000;awardXp(Number(i.buy_xp??0),false);persist();updateHud();toast('Turbo food active: two portions per feeding.');return;}const before=level();buyPill(game,catalog,i.id,tank());if(level()>before)applyLevelRewards();persist();updateHud();if($('products'))products();else shop('consumable');toast('Pill added to inventory. Select a fish to use it.');return;}if(i.kind==='background'){if(tank().background===i.id)return toast('This background is already in use.');charge(i);tank().background=i.id;persist();$('modal').close();showTank(currentTankId);toast('Background changed.');}else{$('modal').close();setMode('place',i);}}catch(e){toast(e.message);}}
function itemDialog(i){modal(i.name,`<div class="help-grid"><div class="help-card"><img src="${esc(assetURL(i.preview))}" alt="" style="width:100%;max-height:180px;object-fit:contain"><p>${esc(i.info)}</p>${i.latinName?`<p><em>${esc(i.latinName)}</em></p>`:''}</div><div class="help-card"><p>Price: <strong>${Number(i.diamonds)>0?fmt(i.diamonds)+' diamonds':fmt(i.money??0)+' coins'}</strong></p><p>Required level: ${i.need_level??0}</p>${i.kind==='fish'?`<p>${esc(ruleText(i.environmentRule))}</p>`:''}${i.kind==='fish'?`<p>${esc(ruleText(i.environmentRule))}</p><p>${i.pet==='true'?'Pet · bonuses can stack':Number(i.predator)>0?'Predator · adults eat fry':'Ordinary fish'}</p><p>${esc(i.petAbilityText??'')}</p><p>Space: ${i.volumeLiters} L</p><p>Growth per level: ${duration(i.growthMs)}</p><p>Food lasts: ${duration(i.feedMs)}</p><p>Maximum sale: ${fmt(i.baseSale*4)} coins</p><p>Purchase experience: ${fmt(i.buyXp)}</p>`:''}${i.unavailable?`<p class="tip">${esc(i.assetError)}</p>`:''}<button id="detail-buy" class="blue-btn" ${i.unavailable?'disabled':''}>Buy</button> <button id="back-shop" class="blue-btn">Back to shop</button></div></div>`);$('detail-buy').onclick=()=>choosePurchase(i);$('back-shop').onclick=()=>shop();}
function aquariumDialog(){
 const current=tank(),spec=rewardDefinitions.tank.find(t=>t.aq_id===(current.tankCatalogId??5000))??rewardDefinitions.tank[0],next=rewardDefinitions.tank[Math.min(game.tanks.length,9)];
 const tiers=spec.volume.filter(v=>v.liters>tankCapacity(current));
 modal('Aquariums',`<p>${esc(current.name)} · ${usedVolume(current,catalog)} / ${tankCapacity(current)} L</p><label>Name<input id="new-tank-name" maxlength="24" value="Aquarium ${game.tanks.length+1}"></label><h2>Expand this aquarium</h2><div class="mini-actions">${tiers.map((v,i)=>`<button class="blue-btn" data-tier="${i}">${v.liters} L · ${v.diamonds?v.diamonds+' diamonds':fmt(v.coins)+' coins'} · Level ${v.buy_level}</button>`).join('')||'Maximum 500 liters reached.'}</div><h2>Another aquarium</h2><p>${game.tanks.length}/10 aquariums · ${next.volume[0].liters} L · ${next.volume[0].diamonds?next.volume[0].diamonds+' diamonds':fmt(next.volume[0].coins)+' coins'} · Level ${next.volume[0].buy_level}</p><button class="blue-btn" id="purchase-tank" ${game.tanks.length>=10?'disabled':''}>Buy aquarium</button>`);
 const purchase=v=>{if(!catalogUnlocked()&&level()<v.buy_level)throw new Error('Requires level '+v.buy_level);spendCurrency(game,v.diamonds?'diamonds':'coins',v.diamonds||v.coins);awardXp(v.buy_xp??0,false);};
 $('modal-body').querySelectorAll('[data-tier]').forEach(b=>b.onclick=()=>{try{const v=tiers[Number(b.dataset.tier)];if(v.liters<=tankCapacity(current))throw new Error('Already expanded.');purchase(v);current.capacityLiters=v.liters;persist();updateHud();aquariumDialog();}catch(e){toast(e.message);}});
 $('purchase-tank').onclick=async()=>{try{if(game.tanks.length>=10)throw new Error('Maximum 10 aquariums.');const name=$('new-tank-name').value.trim(),v=next.volume[0];purchase(v);const id=Math.max(...game.tanks.map(t=>t.id))+1;game.tanks.push({id,name:name||`Aquarium ${id}`,capacity:500,capacityLiters:v.liters,tankCatalogId:next.aq_id,fish:[],decor:[],background:String(next.def_bg_id),dirt:0});persist();$('modal').close();await showTank(id);}catch(e){toast(e.message);}};
}
function chest(){modal('Storage chest',game.chest.length?`<div class="shop-grid">${game.chest.map(d=>`<article class="product"><img src="${esc(assetURL(catalog[d.itemId].preview))}" alt=""><h2>${esc(catalog[d.itemId].name)}</h2><button class="blue-btn" data-restore="${d.id}">Place in aquarium</button></article>`).join('')}</div>`:'<p class="empty">Your chest is empty.<br>Select a decoration in the aquarium to store it here.</p>');$('modal-body').querySelectorAll('[data-restore]').forEach(b=>b.onclick=()=>{const index=game.chest.findIndex(d=>d.id===Number(b.dataset.restore)),d=game.chest[index];if(tank().decor.length>=1200)return toast('This aquarium is full of decorations.');game.chest.splice(index,1);tank().decor.push(d);persist();$('modal').close();showTank(currentTankId);});}
function achievements(){
  modal('Achievements',`<p>${ACHIEVEMENTS.filter(a=>game.claimed.includes(a.id)).length} / ${ACHIEVEMENTS.length} achievements claimed</p><p><button id="achievements-rewards" class="blue-btn">Daily rewards & collections</button></p><div class="achievement-list">${ACHIEVEMENTS.map(a=>{const progress=achievementProgress(game,a),claimed=game.claimed.includes(a.id);return `<section class="help-card"><h2>${a.title}</h2><p>${a.description}</p><progress max="${a.target}" value="${progress}" aria-label="${a.title} progress"></progress><p>${progress} / ${a.target} · ${[a.coins?fmt(a.coins)+' coins':'',a.diamonds?a.diamonds+' diamonds':'',a.xp?fmt(a.xp)+' XP':''].filter(Boolean).join(' · ')}</p><button class="blue-btn" data-achievement="${a.id}" ${claimed||progress<a.target?'disabled':''}>${claimed?'Claimed':'Claim reward'}</button></section>`;}).join('')}</div>`);
  $('achievements-rewards').onclick=rewardUI.rewards;
  $('modal-body').querySelectorAll('[data-achievement]').forEach(b=>b.onclick=()=>{try{const before=level();claimAchievement(game,b.dataset.achievement);game.diamonds+=Math.max(0,level()-before);persist();updateHud();achievements();}catch(e){toast(e.message);}});
}

const tutorialSteps=[
  {tool:'pointer',title:'Meet your fish',body:'Tap a fish to see its growth and hunger. Your starter aquarium already has fish to look after. Drag left or right across the glass to explore both ends.'},
  {tool:'food',title:'Feed your fish',body:'Choose Feed fish on the bottom toolbar, then tap the water to drop food. Fed fish grow over time. Choose Select to put the food away.'},
  {tool:'shop',title:'Build your aquarium',body:'Open Shop to buy fish, decorations, and backgrounds. For fish or decorations, choose an item and tap the tank to place it. Check the available space before buying more fish.'},
  {tool:'clean',title:'Keep the glass clear',body:'Choose Clean aquarium on the side toolbar and tap the glass. Use Manage fish to see options for selling or moving a fish.'},
  {tool:'gift',title:'Collect rewards',body:'Pop floating reward bubbles and open Rewards & gifts to claim daily rewards, open chests, and see your collections. Tap Watch Mode any time you want to sit back and enjoy the tank.'},
];
let tutorialStep=null;
function dismissTutorial(){
  if(tutorialStep===null)return;
  tutorialStep=null;
  if(game.tutorialPending){
    delete game.tutorialPending;
    persist();
  }
  $('side-tools').querySelector('[data-action="help"]')?.focus({preventScroll:true});
}
function closeTutorial(){
  $('modal').close();
  dismissTutorial();
}
function showTutorial(step=0){
  tutorialStep=step;
  const {tool,title,body}=tutorialSteps[step];
  const last=step===tutorialSteps.length-1;
  modal('How to play',`<section class="tutorial-card" aria-labelledby="tutorial-title">
    <div class="tutorial-progress">Step ${step+1} of ${tutorialSteps.length}</div>
    <div class="tutorial-intro">
      <span class="tutorial-icon ${ORIGINAL_ICONS.has(tool)?'tutorial-original-icon':''}" aria-hidden="true">${icon(tool)}</span>
      <h2 id="tutorial-title" tabindex="-1">${title}</h2>
    </div>
    <p>${body}</p>
    <div class="tutorial-actions">
      <button type="button" id="tutorial-skip" class="blue-btn">Skip tutorial</button>
      <button type="button" id="tutorial-back" class="blue-btn" ${step===0?'hidden':''}>Back</button>
      <button type="button" id="tutorial-next" class="blue-btn">${last?'Start playing':'Next'}</button>
    </div>
  </section>`);
  $('tutorial-title').focus({preventScroll:true});
  $('tutorial-skip').onclick=closeTutorial;
  $('tutorial-back').onclick=()=>showTutorial(step-1);
  $('tutorial-next').onclick=()=>last?closeTutorial():showTutorial(step+1);
}
function help(){modal('AquaWorld Online',`<p><button type="button" id="help-tutorial" class="blue-btn">Play tutorial</button></p><div class="help-grid"><section class="help-card"><h2>Raise fish</h2><p>Buy fry, feed them, and sell adults. Hungry fish stop growing and may become sick. Sale value reaches its maximum at level 5.</p><p>Every species uses its catalog volume. Start with 50 liters, expand to 500, and own up to ten aquariums.</p></section><section class="help-card"><h2>Build your aquarium</h2><p>Open Shop for fish, pets, decorations and backgrounds. Select decorations to drag, rotate, resize or store them. Use the sponge to clean glass.</p><p>Pets work while fed and healthy during their work period. Some abilities stack; active pets can restrict transfers.</p></section><section class="help-card"><h2>Collect rewards</h2><p>Pop reward bubbles, collect daily visit gifts, open chests and complete five-piece collections. Rewards stay in the inbox until you place them.</p></section><section class="help-card"><h2>Your independent game</h2><p>Uses recovered sequel catalog and artwork with a local simulation. Swimming, reward rolls and scheduling are reconstructed. OK friends, competitions, gifts between accounts and real payments are not connected.</p><p>Settings includes save backups, Developer Content Manager, Admin / God Mode and offline installation.</p></section></div>`);$('help-tutorial').onclick=()=>showTutorial();}

function bankPanel(){
 modal('Bank',`<p>${fmt(game.coins)} coins · ${fmt(game.diamonds)} diamonds</p><p>Real payments are not connected. Use Admin / God Mode to test currency packs in your independent aquarium.</p><button class="blue-btn" id="bank-admin">Admin / God Mode</button><button class="blue-btn" id="bank-catalog">Return to shop</button>`);
 $('bank-admin').onclick=adminPanel;$('bank-catalog').onclick=()=>shop('fish');
}
function picturePanel(blob){
  const url=URL.createObjectURL(blob);
  modal('Aquarium picture',`<img id="aquarium-picture-preview" src="${url}" alt="Your aquarium picture, including its selected background" style="display:block;width:100%;height:auto;border-radius:6px"><p><button id="save-picture-file" class="blue-btn">Save PNG</button></p><p class="tip">On iPhone or iPad, you can also touch and hold the picture to save it to Photos.</p>`);
  $('save-picture-file').onclick=()=>download(blob,'aquaworld2-aquarium.png');
  $('modal').addEventListener('close',()=>URL.revokeObjectURL(url),{once:true});
}
function audioPanel(){
  modal('Original music & sounds',`<p>The original Aquaworld soundtrack and sound effects. Music pauses when you leave the game.</p><div class="settings-row"><label for="music-enabled">Music</label><input id="music-enabled" type="checkbox" ${sound.settings.musicEnabled?'checked':''}></div><div class="settings-row"><label for="music-track">Track</label><select id="music-track">${audioConfig.music.map((track,index)=>`<option value="${index}" ${index===sound.settings.track?'selected':''}>${esc(track.label)}</option>`).join('')}</select></div><p><button id="music-play" class="blue-btn">${sound.music.paused?'Play original music':'Pause music'}</button> <button id="music-next" class="blue-btn">Next track</button></p><label for="music-volume">Music volume</label><input class="wide-slider" id="music-volume" type="range" min="0" max="1" step=".05" value="${sound.settings.musicVolume}"><div class="settings-row"><label for="effects-enabled">Sound effects</label><input id="effects-enabled" type="checkbox" ${sound.settings.effectsEnabled?'checked':''}></div><label for="effects-volume">Effects volume</label><input class="wide-slider" id="effects-volume" type="range" min="0" max="1" step=".05" value="${sound.settings.effectsVolume}"><p><button id="test-effect" class="blue-btn">Play original sound effect</button></p><p id="audio-status" role="status">${sound.music.paused?'Music paused.':'Playing '+esc(audioConfig.music[sound.settings.track].label)}</p><p class="tip">Audio settings save on this device. Download the full offline pack to keep the soundtrack available without a connection.</p>`);
  const refresh=()=>{if(!$('music-play'))return;$('music-play').textContent=sound.music.paused?'Play original music':'Pause music';$('music-enabled').checked=sound.settings.musicEnabled;$('music-track').value=sound.settings.track;$('audio-status').textContent=sound.music.paused?'Music paused.':'Playing '+audioConfig.music[sound.settings.track].label;persist();};
  const play=async()=>{sound.unlock();try{await sound.play();}catch{}refresh();};
  $('music-play').onclick=()=>sound.music.paused?play():(sound.pause(),refresh());
  $('music-enabled').onchange=()=>$('music-enabled').checked?play():(sound.pause(),refresh());
  $('music-track').onchange=async()=>{try{await sound.selectTrack(Number($('music-track').value));}catch{}refresh();};
  $('music-next').onclick=async()=>{await sound.next();refresh();};
  $('music-volume').oninput=()=>{sound.setVolume('music',Number($('music-volume').value));persist();};
  $('effects-volume').oninput=()=>{sound.setVolume('effects',Number($('effects-volume').value));persist();};
  $('effects-enabled').onchange=()=>{sound.settings.effectsEnabled=$('effects-enabled').checked;sound.unlock();persist();};
  $('test-effect').onclick=()=>{sound.unlock();sound.effect('glass_hit');};
}
let offlineDownload;
function platformPanel(){
  modal('Play on your devices',`<div class="platform-intro"><img src="assets/icons/icon-192.png" alt="AquaWorld Online app icon"><div><h2>AquaWorld Online</h2><p>${installed()?'Installed app':navigator.onLine?'Online · browser game':'Offline · downloaded content only'}</p><button class="blue-btn" id="install-game" ${installed()?'disabled':''}>${installed()?'Installed':'Install game'}</button></div></div><div class="help-grid"><section class="help-card"><h2>iPhone & iPad</h2><p>Open this game in Safari. Tap Share, then Add to Home Screen. If shown, turn on Open as Web App.</p></section><section class="help-card"><h2>Android</h2><p>Open in Chrome. Use Install game above, or choose Install app / Add to Home screen in the browser menu.</p></section><section class="help-card"><h2>PC & Mac</h2><p>Chrome and Edge can install this game from the address bar or browser app menu. Safari on Mac offers Add to Dock. You can also keep playing in your browser.</p></section><section class="help-card"><h2>Offline play</h2><p>Visited content is saved for offline use. Download the full pack to use every fish, decoration and background offline. Keep the game open during the download.</p><button id="offline-download" class="blue-btn" ${offlineDownload?'disabled':''}>Download full offline pack</button><button id="offline-cancel" class="blue-btn" ${offlineDownload?'':'disabled'}>Pause download</button><progress id="offline-progress" max="100" value="0" aria-label="Offline download progress"></progress><p id="offline-status" role="status">${offlineDownload?'A download is already running.':'No download running.'}</p></section></div><p class="tip">Saves stay on each device. Use Settings > Export save and Import save to move your aquarium. Back up before changing browsers or installing on another device.</p><button id="apply-update" class="blue-btn" ${updateReady()?'':'disabled'}>${updateReady()?'Save and apply update':'Game is up to date'}</button>`);
  $('install-game').onclick=async()=>{if(!await installGame())toast('Use the installation instructions for your device below.');};
  $('apply-update').onclick=()=>{persist();if(!applyUpdate())toast('No update is waiting.');};
  $('offline-cancel').onclick=()=>offlineDownload?.abort();
  $('offline-download').onclick=async()=>{
    const start=$('offline-download'),pause=$('offline-cancel'),progress=$('offline-progress'),status=$('offline-status');
    offlineDownload=new AbortController();start.disabled=true;pause.disabled=false;
    try{status.textContent='Downloading game assets…';const count=await downloadOffline(items,(done,total,failed)=>{progress.value=done/total*100;status.textContent=`${done.toLocaleString()} / ${total.toLocaleString()} files${failed?` · ${failed} failed`:''}`;},offlineDownload.signal,originalAudioPaths(audioConfig));status.textContent=`Ready for offline play · ${count.toLocaleString()} asset files saved.`;}
    catch(error){status.textContent=error.name==='AbortError'?'Download paused. Completed files are kept; resume with Download full offline pack.':error.message;}
    finally{offlineDownload=null;start.disabled=false;pause.disabled=true;}
  };
}
function settings(){modal('Settings',`<p><button id="open-experiments" class="blue-btn">Experimental features & events</button></p><p><button id="open-conditions" class="blue-btn">Aquarium water & temperature</button></p><p><button id="open-content" class="blue-btn">Developer Content Manager</button></p><p><button id="open-updates" class="blue-btn">Developer updates & announcements</button></p><p><button id="open-rewards" class="blue-btn">Rewards & collections</button></p><p><button id="open-audio" class="blue-btn">Music & sounds</button></p><p><button id="open-platform" class="blue-btn">Install / Offline play</button></p><p><button id="open-admin" class="blue-btn">Admin / God Mode</button></p><div class="settings-row"><label for="tank-rename">Aquarium name</label><input id="tank-rename" maxlength="24" value="${esc(tank().name)}"></div><div class="settings-row"><label for="water-effects">Water & lighting effects</label><select id="water-effects"><option value="natural">Natural</option><option value="raytraced">Ray-traced water</option><option value="subtle">Subtle / battery saving</option><option value="off">Off</option></select></div><div class="settings-row"><label for="snowfall">Snowfall</label><select id="snowfall"><option value="auto">Winter and Christmas backgrounds</option><option value="on">On</option><option value="off">Off</option></select></div><div class="settings-row"><label for="snow-size">Flake size</label><select id="snow-size"><option value="small">Small</option><option value="medium">Medium</option><option value="large">Large</option></select></div><div class="settings-row"><label for="snow-density">Snow density</label><select id="snow-density"><option value="light">Light</option><option value="medium">Medium</option><option value="dense">Dense</option></select></div><div class="settings-row"><label for="speed">Time speed</label><select id="speed"><option value="1">Real time</option><option value="60">60×</option><option value="600">600×</option></select></div><div class="settings-row"><label for="sandbox">Sandbox catalog access<br><small>Unlock level requirements; purchases still cost currency.</small></label><input id="sandbox" type="checkbox" ${game.sandbox?'checked':''}></div><div class="settings-row"><label>Save backup</label><button id="export-save" class="blue-btn">Export save</button></div><div class="settings-row"><label for="import-save">Restore backup</label><input id="import-save" type="file" accept="application/json,.json"></div><p class="tip">Time speed affects growth and hunger, including time away. Use Admin growth speed to accelerate growth on its own.</p>`);
  $('open-experiments').onclick=environmentUI.experiments;$('open-conditions').onclick=()=>environmentUI.conditions();
  $('open-content').onclick=contentManager.open;
  $('open-updates').onclick=rewardUI.news;$('open-rewards').onclick=rewardUI.rewards;
  $('open-audio').onclick=audioPanel;$('open-platform').onclick=platformPanel;$('open-admin').onclick=adminPanel;
  for(const [id,key,initial] of [['snowfall','snowfall','auto'],['snow-size','snowSize','large'],['snow-density','snowDensity','dense']]){
    $(id).value=game[key]??initial;
    $(id).onchange=()=>{
      game[key]=$(id).value;
      stage.setSnowfall(game.snowfall,game.snowSize??'large',game.snowDensity??'dense');
      persist();
    };
  }
  $('water-effects').value=game.visualEffects??'natural';$('water-effects').onchange=()=>{game.visualEffects=$('water-effects').value;stage.setEffects(game.visualEffects);persist();};
  $('speed').value=String(game.speed);$('speed').onchange=()=>{game.speed=Number($('speed').value);persist();};$('sandbox').onchange=()=>{game.sandbox=$('sandbox').checked;persist();};$('tank-rename').onchange=()=>{tank().name=$('tank-rename').value.trim()||'My aquarium';persist();renderTanks();updateHud();};
  $('export-save').onclick=()=>{persist();download(new Blob([JSON.stringify(game,null,2)],{type:'application/json'}),'aquaworld2-save.json');};
  $('import-save').onchange=async()=>{try{const file=$('import-save').files[0];if(!file)return;const saved=JSON.parse(await file.text());validateSave(saved);game=saved;syncContentCatalog(game.developerContent??[]);stage.setEffects(game.visualEffects??'natural');stage.setSnowfall(game.snowfall,game.snowSize??'large',game.snowDensity??'dense');game.savedAt=Date.now();currentTankId=game.tanks[0].id;ensureAdmin(game);persist();rewardUI.updateBadge();$('modal').close();await showTank(currentTankId);toast('Save restored.');}catch(e){toast('Could not restore save: '+e.message);}};
}
function adminPanel(){
  const a=ensureAdmin(game);
  modal('Admin / God Mode',`<p><button id="admin-content" class="blue-btn">Developer Content Manager</button></p><p class="tip">Control your saved aquarium on this device. Changes are saved automatically.</p><div id="admin-summary" class="admin-summary"></div>
    <div class="settings-row god-switch"><label for="admin-god"><strong>God Mode</strong><small>Free purchases, all catalog items, protected fish, and clean aquariums.</small></label><input id="admin-god" type="checkbox" ${a.godMode?'checked':''}></div>
    <div class="help-grid">
      <section class="help-card"><h2>Coins & diamonds</h2><label for="admin-coins">Coins to add</label><div class="admin-input-row"><input id="admin-coins" type="number" min="1" max="1000000000" step="1" value="10000"><button id="admin-add-coins" class="blue-btn">Add coins</button></div><label for="admin-diamonds">Diamonds to add</label><div class="admin-input-row"><input id="admin-diamonds" type="number" min="1" max="1000000000" step="1" value="100"><button id="admin-add-diamonds" class="blue-btn">Add diamonds</button></div><div class="mini-actions"><button id="admin-million">+1,000,000 coins</button><button id="admin-thousand">+1,000 diamonds</button></div></section>
      <section class="help-card"><h2>Player level & XP</h2><label for="admin-level">Player level (1–500)</label><div class="admin-input-row"><input id="admin-level" type="number" min="1" max="500" step="1" value="${level()}"><button id="admin-set-level" class="blue-btn">Set level</button></div><label for="admin-xp">Experience points</label><input id="admin-xp" type="number" min="0" max="1000000000000" step="1" value="${game.xp}"><div class="mini-actions"><button id="admin-set-xp">Set XP</button><button id="admin-add-xp">Add XP</button><button id="admin-max-level">Max player level</button></div></section>
      <section class="help-card"><h2>Fish growth</h2><label for="admin-growth">Growth speed</label><select id="admin-growth">${[1,2,10,60,100,600,1000,10000].map(n=>`<option value="${n}" ${a.growthMultiplier===n?'selected':''}>${n===1?'Normal':n+'× faster'}</option>`).join('')}</select><p class="tip">Only growth speeds up; hunger and illness timers keep their normal pace.</p><label for="admin-scope">Fish to change</label><select id="admin-scope"><option value="current">Current aquarium</option><option value="all">All aquariums</option>${game.tanks.map(t=>t.fish.map(f=>`<option value="fish:${f.id}">${esc(t.name)} · ${esc(f.name||catalog[f.speciesId].name)} · Lv ${f.level}</option>`).join('')).join('')}</select><label for="admin-fish-level">Fish growth level</label><input id="admin-fish-level" type="number" min="1" max="500" step="1" value="5"><div class="mini-actions"><button id="admin-grow-one">Grow +1 level</button><button id="admin-mature">Mature fish</button><button id="admin-set-fish">Set growth level</button><button id="admin-max-fish">Max growth</button></div></section>
      <section class="help-card"><h2>Care & aquarium</h2><div class="mini-actions"><button id="admin-care">Feed, heal & revive all</button><button id="admin-clean">Clean all aquariums</button><button id="admin-expand">Expand current tank to 500 L</button><button id="admin-feeders">Refill all feeders</button></div><p class="tip">Care actions apply to every aquarium. Expansion preserves its fish and decorations.</p></section>
    </div>
    ${[['freePurchases','Free purchases','Fish, decorations, backgrounds, aquariums, and care costs.'],['unlockCatalog','Unlock catalog','Ignore level and event/gift restrictions.'],['immortal','Protect fish','Keep fish fed and healthy; revive them automatically.'],['autoClean','Always clean','Keep the glass clean in every aquarium.']].map(([key,label,info])=>`<div class="settings-row"><label for="admin-${key}">${label}<small>${info}</small></label><input id="admin-${key}" type="checkbox" ${adminFlag(game,key)?'checked':''} ${a.godMode?'disabled':''}></div>`).join('')}`);
  $('admin-content').onclick=contentManager.open;
  const commit=(message,scene=false)=>{persist();updateHud();renderTanks();for(const option of $('admin-scope').options){if(option.value.startsWith('fish:')){for(const t of game.tanks){const f=t.fish.find(f=>f.id===Number(option.value.slice(5)));if(f)option.textContent=`${t.name} · ${f.name||catalog[f.speciesId].name} · Lv ${f.level}`;}}}if(scene)stage.refreshFish().catch(e=>toast(e.message));$('admin-summary').textContent=`${fmt(game.coins)} coins · ${fmt(game.diamonds)} diamonds · Level ${level()} · ${fmt(game.xp)} XP`;$('admin-level').value=level();toast(message);};
  const run=fn=>()=>{try{fn();}catch(e){toast(e.message);}};
  const targets=()=>{const scope=$('admin-scope').value;return game.tanks.filter(t=>scope!=='current'||t.id===tank().id).flatMap(t=>t.fish).filter(f=>!scope.startsWith('fish:')||f.id===Number(scope.slice(5)));};
  const growth=fn=>{const chosen=targets();if(!chosen.length)throw new Error('No fish in the selected aquarium.');for(const f of chosen)setFishLevel(game,catalog,f.id,fn(f));commit(`Updated ${chosen.length} fish.`,true);};
  $('admin-summary').textContent=`${fmt(game.coins)} coins · ${fmt(game.diamonds)} diamonds · Level ${level()} · ${fmt(game.xp)} XP`;
  $('admin-god').onchange=()=>{a.godMode=$('admin-god').checked;if(a.godMode)careForAll(game,catalog);persist();updateHud();stage.refreshFish();adminPanel();toast(a.godMode?'God Mode enabled.':'God Mode disabled.');};
  for(const key of ['freePurchases','unlockCatalog','immortal','autoClean'])$('admin-'+key).onchange=()=>{a[key]=$('admin-'+key).checked;if(key==='immortal'&&a[key])careForAll(game,catalog);if(key==='autoClean'&&a[key])for(const t of game.tanks)t.dirt=0;commit('Admin setting saved.',key==='immortal');};
  $('admin-add-coins').onclick=run(()=>{addCurrency(game,'coins',Number($('admin-coins').value));commit('Coins added.');});
  $('admin-add-diamonds').onclick=run(()=>{addCurrency(game,'diamonds',Number($('admin-diamonds').value));commit('Diamonds added.');});
  $('admin-million').onclick=run(()=>{addCurrency(game,'coins',1000000);commit('1,000,000 coins added.');});
  $('admin-thousand').onclick=run(()=>{addCurrency(game,'diamonds',1000);commit('1,000 diamonds added.');});
  $('admin-set-level').onclick=run(()=>{setPlayerLevel(game,rules.xpLevels,Number($('admin-level').value));$('admin-xp').value=game.xp;commit('Player level updated.');});
  $('admin-set-xp').onclick=run(()=>{setExperience(game,Number($('admin-xp').value));commit('Experience updated.');});
  $('admin-add-xp').onclick=run(()=>{const amount=Number($('admin-xp').value);if(!Number.isSafeInteger(amount)||amount<0)throw new Error('Enter a nonnegative whole XP amount.');setExperience(game,game.xp+amount);commit('Experience added.');});
  $('admin-max-level').onclick=run(()=>{setPlayerLevel(game,rules.xpLevels,500);$('admin-xp').value=game.xp;commit('Maximum player level set.');});
  $('admin-growth').onchange=()=>{a.growthMultiplier=Number($('admin-growth').value);commit('Growth speed updated.');};
  $('admin-grow-one').onclick=run(()=>growth(f=>Math.min(500,f.level+1)));
  $('admin-mature').onclick=run(()=>growth(f=>Math.max(5,f.level)));
  $('admin-set-fish').onclick=run(()=>{const n=Number($('admin-fish-level').value);if(!Number.isInteger(n)||n<1||n>500)throw new Error('Choose a growth level from 1 to 500.');growth(()=>n);});
  $('admin-max-fish').onclick=run(()=>growth(()=>500));
  $('admin-care').onclick=()=>{careForAll(game,catalog);commit('All fish fed, healed, and revived.',true);};
  $('admin-clean').onclick=()=>{for(const t of game.tanks)t.dirt=0;commit('All aquariums cleaned.');};
  $('admin-expand').onclick=()=>{tank().capacity=500;tank().capacityLiters=500;commit('Current aquarium expanded to 500 liters.');};
  $('admin-feeders').onclick=()=>{let count=0;for(const t of game.tanks)for(const d of t.decor)if(FEEDERS[d.itemId]){d.expiresAt=game.updatedAt+(FEEDERS[d.itemId].days)*86400000;count++;}commit(`${count} feeders refilled.`);};
}
function download(blob,name){const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
function validateSave(s){
  for(const [key,choices] of [['snowfall',['auto','on','off']],['snowSize',['small','medium','large']],['snowDensity',['light','medium','dense']]]){
    if(s[key]!==undefined&&!choices.includes(s[key]))throw new Error('Invalid snowfall settings.');
  }
  validateRewards(s.rewards,rewardDefinitions);if(s.gameId!=='aquaworld2')throw new Error('Choose an AquaWorld Online save.');validateExperiments(s);if(s.eventContentEnabled!==undefined&&typeof s.eventContentEnabled!=='boolean')throw new Error('Invalid event setting.');validateRecords(s.developerContent??[],baseCatalog);const catalog={...baseCatalog};for(const r of s.developerContent??[]){const item=resolveContent(r,baseCatalog);if(item)catalog[item.id]=item;}if(s.environmentRules!==undefined){if(!s.environmentRules||typeof s.environmentRules!=='object'||Array.isArray(s.environmentRules))throw new Error('Invalid species requirements.');for(const [id,rule] of Object.entries(s.environmentRules)){if(catalog[id]?.kind!=='fish')throw new Error('Unknown fish species requirement.');validateEnvironmentRule(rule);}}validateAdmin(s.admin);if(s.audio!==undefined)audioPreferences(s.audio);if(s.vouchers!==undefined&&(!s.vouchers||!Number.isSafeInteger(s.vouchers.levels)||!Number.isSafeInteger(s.vouchers.aquariums)||s.vouchers.levels<0||s.vouchers.aquariums<0))throw new Error('Invalid purchase vouchers.');if(s.purchaseReceipts!==undefined&&(!Array.isArray(s.purchaseReceipts)||s.purchaseReceipts.some(id=>typeof id!=='string'||id.length>200)))throw new Error('Invalid purchase receipts.');for(const key of ['vipUntil','vipClaimDay','vipStreak','turboFoodUntil','rewardedPlayerLevel'])if(s[key]!==undefined&&(!Number.isSafeInteger(s[key])||s[key]<0))throw new Error('Invalid VIP data.');if(s.inventory!==undefined&&(!s.inventory||typeof s.inventory!=='object'||Array.isArray(s.inventory)||Object.entries(s.inventory).some(([id,n])=>!['5122','5123','5124','5125','boost_2','boost_3','boost_4'].includes(id)||!Number.isSafeInteger(n)||n<0||n>1000000)))throw new Error('Invalid consumable inventory.');if(s.chestCapacity!==undefined&&![10,15,20,25,30,35,40,45,50].includes(s.chestCapacity))throw new Error('Invalid chest capacity.');if(s.version!==2||!Array.isArray(s.tanks)||!s.tanks.length||s.tanks.length>10||!Number.isFinite(s.updatedAt)||![1,60,600].includes(s.speed)||!Array.isArray(s.chest)||!s.stats||!Array.isArray(s.claimed))throw new Error('Invalid save format.');for(const key of ['coins','diamonds','xp','nextId'])if(!Number.isFinite(s[key])||s[key]<0)throw new Error('Invalid balance.');for(const t of s.tanks){validateTankEnvironment(t);for(const f of t.fish??[])validateFishBoost(f);if(!Array.isArray(t.fish)||!Array.isArray(t.decor)||!Number.isFinite(t.capacityLiters)||t.capacityLiters<50||t.capacityLiters>500||t.fish.length>500||catalog[t.background]?.kind!=='background')throw new Error('Invalid aquarium.');for(const f of t.fish)if(catalog[f.speciesId]?.kind!=='fish'||!Number.isFinite(f.fedUntil)||!Number.isFinite(f.growth)||!Number.isFinite(f.unfedMs)||f.level<1||f.level>500||!['healthy','sick','dead'].includes(f.health)||f.sizeStep!==undefined&&(!Number.isInteger(f.sizeStep)||Math.abs(f.sizeStep)>4))throw new Error('Invalid fish.');for(const d of t.decor)if(catalog[d.itemId]?.kind!=='decor')throw new Error('Invalid decoration.');}for(const d of s.chest)if(catalog[d.itemId]?.kind!=='decor')throw new Error('Invalid chest item.');}
function newGame(){
  const g=createGame(Date.now());Object.assign(g,{gameId:'aquaworld2',version:2,coins:1000,diamonds:3,rewardedPlayerLevel:1,speed:1,sandbox:false,savedAt:Date.now(),chest:[],claimed:[],stats:{feeds:0,bought:0,sold:0,decor:0,cleans:0}});
  const t=g.tanks[0];Object.assign(t,{name:'My aquarium',background:'4018',dirt:.08,capacity:500,capacityLiters:50,tankCatalogId:5000});
  for(const [index,speciesId] of ['2','2','2','2','12'].entries()){
    const species=catalog[speciesId];if(!species||species.unavailable||usedVolume(t,catalog)+species.volumeLiters>50)continue;
    t.fish.push({id:g.nextId++,speciesId,skin:String(species.skin_id?.[index%(species.skin_id?.length||1)]?.id??0),name:'',level:index<2?5:2,growth:0,fedUntil:g.updatedAt+species.feedMs*.8,unfedMs:0,health:'healthy',x:-350+index*160,y:70-index%3*70});
  }
  for(const [i,itemId] of ['2000','2001'].entries())if(catalog[itemId]&&!catalog[itemId].unavailable)t.decor.push({id:g.nextId++,itemId,x:-160+i*350,y:-300,z:20,rotation:0,scale:.55});
  return g;
}
async function init(){
  [items,rules,english,audioConfig,storeStatus,rewardDefinitions,announcements]=await Promise.all([fetch('assets/catalog.json').then(r=>r.json()),fetch('assets/rules.json').then(r=>r.json()),fetch('assets/en.json').then(r=>r.json()),fetch('assets/audio.json').then(r=>r.json()),fetch('assets/store-status.json').then(r=>r.json()),fetch('assets/sequel-rules.json').then(r=>r.json()),fetch('assets/announcements.json').then(r=>r.json())]);
  const seasonal=await fetch('assets/seasonal-fish/catalog.json').then(r=>{if(!r.ok)throw new Error('The seasonal fish catalog is missing. Rebuild or upload the complete game.');return r.json();});
  const holiday = await fetch('assets/holiday/catalog.json').then(response => {
    if (!response.ok) throw new Error('The holiday catalog is missing.');
    return response.json();
  });
  const latestDecorCatalog = async path => {
    let response = await fetch(path + '?refresh=' + Date.now(), {cache: 'no-store'}).catch(() => null);
    if (!response?.ok) response = await fetch(path);
    if (!response.ok) throw new Error('The decoration catalog is missing: ' + path);
    return response.json();
  };
  const clawDecor = await latestDecorCatalog('assets/claw-decor/catalog.json');
  const importedDecor = await Promise.all(['halloween-decor', 'vehicle-decor'].map(folder => latestDecorCatalog('assets/' + folder + '/catalog.json')));
  let importedFishResponse = await fetch('assets/imported-fish/catalog.json?refresh=' + Date.now(), {cache: 'no-store'}).catch(() => null);
  if (!importedFishResponse?.ok) importedFishResponse = await fetch('assets/imported-fish/catalog.json');
  if (!importedFishResponse.ok) throw new Error('The imported fish catalog is missing.');
  const importedFish = await importedFishResponse.json();
  items.push(...seasonal, ...importedFish, ...holiday.catalog, ...clawDecor, ...importedDecor.flat());
  for (const kind of ['background', 'decor', 'item', 'collectable', 'collection']) {
    rewardDefinitions[kind].push(...holiday[kind]);
  }
  rewardDefinitions.holidayChests = holiday.item.map(chest => chest.aq_id);
  for(const i of items){i.originalName=i.originalName??i.name;i.originalInfo=i.info;i.name=english[i.id]?.name??i.name;i.info=english[i.id]?.info??(i.seasonalFish?i.info:'');i.latinName=english[i.id]?.latinName??'';}
  catalog=Object.fromEntries(items.map(i=>{if(i.kind==='fish'){
    i.price=Number(i.diamonds)>0?Number(i.diamonds):Number(i.money??0);i.currency=Number(i.diamonds)>0?'diamonds':'coins';i.baseSale=Number(i.sell??Math.max(1,Math.floor(Number(i.money??0)/4)));Object.assign(i,catalogTimings(i));i.buyXp=Number(i.buy_xp??0);i.saleMultipliers={2:1,3:2,4:3};i.maxLevel=500;

  }return [i.id,i];}));
  baseItems=items.slice();baseCatalog={...catalog};
  let raw;try{raw=localStorage.getItem(STORE);if(raw){const s=JSON.parse(raw);validateSave(s);game=s;}}catch{toast('A previous save could not be loaded. Starting a new aquarium.');}
  if(!game){game=newGame();game.tutorialPending=true;}syncContentCatalog(game.developerContent??[]);ensureAdmin(game);sound=new AquariumAudio(audioConfig,game.audio,toast);game.audio=sound.settings;if(raw&&game){const away=Math.max(0,Date.now()-(game.savedAt??Date.now()))*game.speed;const until=game.updatedAt+away;for(const t of game.tanks){const feeder=t.decor.find(d=>FEEDERS[d.itemId]&&d.expiresAt>game.updatedAt);if(feeder)feedFromFeeder(t,Math.min(until,feeder.expiresAt));}advance(game,catalog,until,defaultRules);}
  environmentUI=environmentPanels({getGame:()=>game,getTank:tank,catalog,modal,persist,toast,refresh:()=>{syncContentCatalog(game.developerContent??[]);updateHud();updateFishStatus();}});
  $('tank-conditions').onclick=()=>environmentUI.conditions();
  contentManager=developerContentManager({base:baseCatalog,getGame:()=>game,modal,commit:commitContent,download,toast,shop});
  $('modal').addEventListener('close',()=>{
    contentManager.closePreview();
    dismissTutorial();
  });
  rewardUI=rewardPanels({achievements,getGame:()=>game,getTank:tank,catalog,definitions:rewardDefinitions,announcements,modal,persist,refresh:()=>{updateHud();renderTanks();},level,toast,redeem:redeemReward});rewardUI.state();
  community=communityPanel({modal,snapshot:publishableTank,visit:visitCommunityTank,toast});
  $('level').classList.add('og-star');$('close-modal').classList.add('og-close');$('close-modal').innerHTML=originalIcon('close');
  $('side-tools').innerHTML=[['fullscreen','Fullscreen'],['sound','Music & sounds'],['camera','Save aquarium picture'],['trophy','Achievements'],['community','Community: rankings and tank visits'],['wheel','Collections & chests'],['updates','Developer updates'],['clean','Clean aquarium'],['settings','Settings'],['bank','Bank / Purchases'],['admin','Admin / God Mode'],['install','Install / Offline play'],['help','How to play']].map(([k,t])=>button(k,t)).join('');
  for(const id of ['coins','diamonds']){$(id).parentElement.style.pointerEvents='auto';$(id).parentElement.style.cursor='pointer';$(id).parentElement.onclick=bankPanel;$(id).parentElement.setAttribute('title','Open Bank');}
  $('actions').innerHTML=[['pointer','Select'],['food','Feed fish'],['net','Manage fish'],['shop','Shop'],['chest','Storage chest'],['gift','Rewards & gifts']].map(([k,t])=>button(k,t,'square')).join('');
  stage=new AquariumRenderer($('water'),catalog,selectEntity,pointAction,(_entity,finished)=>{if(finished)persist();});stage.setEffects(game.visualEffects??'natural');stage.setSnowfall(game.snowfall,game.snowSize??'large',game.snowDensity??'dense');await showTank(1);rewardUI.attach?.();
  rewardUI.updateBadge();
  $('watch-entry').onclick=()=>watchTank(true);
  $('watch-exit').onclick=exitWatch;
  $('watch-wide').onclick=()=>{stage.followFish(null);syncWatchControls();revealWatchControls();};
  $('watch-next').onclick=()=>{
    const fish=watchFish().filter(f=>f.health!=='dead');
    if(!fish.length)return;
    const index=fish.findIndex(f=>f.id===stage.watchFishId);
    stage.followFish(fish[(index+1)%fish.length].id);
    syncWatchControls();
    revealWatchControls();
  };
  $('watch-controls').addEventListener('pointerenter',revealWatchControls);
  $('watch-controls').addEventListener('pointerleave',revealWatchControls);
  document.querySelectorAll('[data-action]').forEach(b=>b.onclick=()=>action(b.dataset.action));$('achievements').onclick=achievements;$('close-modal').onclick=()=>$('modal').close();
  $('modal').addEventListener('click',e=>{if(e.target===$('modal')){const r=$('modal').getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)$('modal').close();}});
  document.addEventListener('keydown',e=>{
    if(watching){
      if(e.key==='Escape')exitWatch();
      if(e.key==='Tab')revealWatchControls();
      return;
    }
    if(['INPUT','SELECT','TEXTAREA'].includes(e.target.tagName))return;if(e.key==='Escape'){setMode('select');return;}if($('modal').open)return;if(e.key.toLowerCase()==='f')setMode('feed');if(e.key.toLowerCase()==='s')shop();if(e.key.toLowerCase()==='c')setMode('clean');});
  let last=Date.now();setInterval(()=>{const now=Date.now(),dt=Math.max(0,now-last)*game.speed;last=now;
    const until=game.updatedAt+dt;for(const t of game.tanks){const feeder=t.decor.find(d=>FEEDERS[d.itemId]&&d.expiresAt>game.updatedAt);if(feeder)feedFromFeeder(t,Math.min(until,feeder.expiresAt));}const events=advance(game,catalog,until,defaultRules);for(const t of game.tanks)t.dirt=adminFlag(game,'autoClean')||vipActive(game)?0:Math.min(.8,(t.dirt??0)+dt/86400000*.2);
    let eaten=0,totalEaten=0;for(const t of game.tanks){const n=huntFry(game,catalog,t).length;totalEaten+=n;if(t.id===currentTankId)eaten+=n;}if(totalEaten)renderTanks();if(selected?.kind==='fish'&&!tank().fish.includes(selected.data))clearSelection();if(eaten){toast(`${eaten} fry eaten by hungry predators.`);renderTanks();}
    if(events.some(e=>e.type==='growth'))sound?.effect('bubble_pop2');if(!visitedTank&&(eaten||events.some(e=>e.type==='growth')))stage.refreshFish().catch(console.error);if(watching&&!$('watch-controls').hidden)syncWatchControls();updateHud();updateFishStatus();persist();
  },1000);
  document.addEventListener('click',e=>{if(e.target.closest('button'))sound.effect('button_click1');if(e.target.closest('input[type=checkbox],select'))sound.effect('button_click2');});
  addEventListener('pagehide',persist);
  $('loading').remove();
  if(game.tutorialPending===true)showTutorial();
  persist();
  setupPlatform(toast);
}
async function action(name){switch(name){case'pointer':setMode('select');break;case'food':setMode('feed');break;case'net':setMode('net');break;case'shop':shop();break;case'chest':chest();break;case'trophy':achievements();break;case'community':community.open();break;case'clean':setMode('clean');break;case'help':help();break;case'settings':settings();break;case'admin':adminPanel();break;case'install':platformPanel();break;case'bank':bankPanel();break;case'gift':rewardUI.rewards();break;case'wheel':rewardUI.wheel();break;case'updates':rewardUI.news();break;case'fullscreen':try{if(document.fullscreenElement)await document.exitFullscreen();else await $('game').requestFullscreen();}catch{toast('Fullscreen is unavailable in this browser.');}break;case'camera':try{const bg=catalog[tank().background]??catalog['4018'];picturePanel(await aquariumPicture(stage,assetURL(bg.folder+bg.paints[0].image)));}catch(e){toast(e.message);}break;case'sound':audioPanel();break;}}
init().catch(error=>{console.error(error);if($('loading'))$('loading').remove();const box=document.createElement('div');box.id='fatal';box.innerHTML='<h1 class="error-title">The aquarium could not open</h1><p>'+esc(error.message)+'</p><p>This game needs WebGL and must be opened through its local server or hosted URL.</p>';$('game').append(box);});
