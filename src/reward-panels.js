import {ensureRewards,claimVisit,visitOffer,claimCollection,openChest,activityReward,popBubble,rewardName,collectPetGifts,useStoredItem} from './rewards.js';
import {petPerks} from './biology.js';
const $=id=>document.getElementById(id),esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const title=x=>Array.isArray(x?.name)?x.name[0]:x?.name??'';
export function rewardPanels({achievements,getGame,getTank,catalog,definitions,announcements=[],modal,persist,refresh,level,toast,redeem}){
  let page=0,query='',redeeming=false,bubbleTimer,giftTimer,bubble,attached=false;
  const state=()=>ensureRewards(getGame(),definitions);
  const name=id=>rewardName(definitions,catalog,id);
  const prize=p=>`${Number(p.count??1).toLocaleString('en-US')} × ${name(p.aq_id??p.item)}`;
  const act=fn=>()=>{try{fn();persist();refresh();rewards();}catch(e){toast(e.message);}};
  function updateBadge(){
    const read=new Set(state().announcementsRead),n=announcements.filter(x=>!read.has(x.id)).length;
    document.querySelectorAll('[data-action="updates"]').forEach(b=>{b.classList.toggle('has-news',n>0);b.setAttribute('aria-label',`Developer updates${n?' ('+n+' unread)':''}`);});
    document.querySelectorAll('[data-action="wheel"]').forEach(b=>{b.title='Collections & chests';b.setAttribute('aria-label','Collections & chests');});
  }
  function rewards(){
    const r=state(),offer=visitOffer(getGame(),definitions,Date.now(),level()),tokens=(definitions.item??[]).filter(x=>!['ITEM_CHEST','ITEM_SURPRIZE'].includes(x.type)&&r.items[x.aq_id]>0),chests=(definitions.item??[]).filter(x=>['ITEM_CHEST','ITEM_SURPRIZE'].includes(x.type)&&r.items[x.aq_id]>0),collections=(definitions.collection??[]).filter(c=>title(c).toLowerCase().includes(query.toLowerCase()));
    page=Math.min(page,Math.max(0,Math.ceil(collections.length/8)-1));
    modal('Rewards & collections',`<div class="rewards-nav"><button id="reward-achievements" class="blue-btn">Achievements</button><button id="reward-news" class="blue-btn">Developer updates</button></div><div class="help-grid"><section class="help-card"><h2>Daily visit · day ${offer.streak}</h2><p>${esc(prize(offer.prize))}</p><button id="claim-visit" class="blue-btn" ${offer.available?'':'disabled'}>${offer.available?'Claim daily reward':'Claimed for today'}</button><p class="tip">Visit on consecutive days to progress through the catalog’s reward cycle. Local daily reset: midnight UTC.</p></section><section class="help-card"><h2>Collection bubbles</h2><p>Pop the floating bubbles in your aquarium to earn coins, XP, collection pieces and holiday chests. Open holiday chests for pieces from their themed set. Selling fish at growth level 5 or above and cleaning your tank can also reveal pieces.</p><p class="tip">Drops and timing run locally. Original server odds and scheduling have not been verified. Pet gifts use real time and grant at most one gift per pet after an offline interval.</p></section></div><h2>Chests & gift boxes</h2><div class="shop-grid">${chests.map(x=>`<article class="product">${x.assetPreview?`<img src="assets/${esc(x.assetPreview)}" alt="" loading="lazy">`:''}<h3>${esc(title(x))}</h3><p>${r.items[x.aq_id]} owned</p><button class="blue-btn" data-open-chest="${x.aq_id}">Open chest</button></article>`).join('')||'<p>Chests from daily rewards and completed collections appear here.</p>'}</div><p class="tip">A chest gives one entry selected equally from its imported prize list. Catalog rarity groups are retained as data; the original server’s rarity weighting is unverified.</p><h2>Stored items</h2><div class="shop-grid">${tokens.map(x=>`<article class="product"><h3>${esc(title(x))}</h3><p>${r.items[x.aq_id]} owned</p>${x.type==='ITEM_TURBOFOOD'?`<p>${x.var1} days · double feeding crumbs</p><button class="blue-btn" data-use-item="${x.aq_id}">Activate</button>`:'<p class="tip">This token is retained in your save. Activation is not available in this recreation yet.</p>'}</article>`).join('')||'<p>No stored items.</p>'}</div><h2>Reward inbox (${r.inbox.length})</h2><div class="shop-grid">${r.inbox.slice(0,24).map((id,index)=>{const x=catalog[id];return x?`<article class="product"><img src="assets/${esc(x.preview)}" alt=""><h3>${esc(x.name)}</h3><button class="blue-btn" data-redeem="${index}">${x.kind==='background'?'Apply background':'Add to aquarium'}</button></article>`:'';}).join('')||'<p>Fish, decorations and background prizes stay here until you place them.</p>'}</div><h2>My collections</h2><div class="shop-filters"><label>Search collections<input id="collection-search" value="${esc(query)}" placeholder="Collection name"></label><button id="collection-find" class="blue-btn">Search</button></div><div class="collection-list">${collections.slice(page*8,page*8+8).map(c=>`<section class="help-card"><h3>${esc(title(c))}</h3><div class="collection-items">${c.item.map(id=>{const x=definitions.collectable.find(x=>x.aq_id===id),n=r.collectionCounts[id]??0;return `<div class="${n?'collected':''}">${x?.assetPreview?`<img src="assets/${esc(x.assetPreview)}" alt="">`:''}<strong>${esc(title(x)||'Piece '+id)}</strong><small>${n} collected</small></div>`;}).join('')}</div><p>Reward: ${esc(c.bonus.map(prize).join(' · '))}</p><button class="blue-btn" data-claim-collection="${c.aq_id}" ${c.item.every(id=>r.collectionCounts[id]>0)?'':'disabled'}>Exchange five pieces</button></section>`).join('')}</div><div class="rewards-nav"><button id="collection-prev" class="blue-btn" ${page?'':'disabled'}>Previous</button><span>Page ${page+1} of ${Math.max(1,Math.ceil(collections.length/8))} · ${collections.length} collections</span><button id="collection-next" class="blue-btn" ${(page+1)*8<collections.length?'':'disabled'}>Next</button></div>`);
    $('reward-achievements').onclick=achievements;$('reward-news').onclick=news;
    $('claim-visit').onclick=act(()=>{const o=claimVisit(getGame(),definitions,Date.now(),level());toast('Daily reward: '+prize(o.prize));});
    $('collection-find').onclick=()=>{query=$('collection-search').value;page=0;rewards();};
    $('collection-search').onkeydown=e=>{if(e.key==='Enter')$('collection-find').click();};
    $('collection-prev').onclick=()=>{page--;rewards();};$('collection-next').onclick=()=>{page++;rewards();};
    $('modal-body').querySelectorAll('[data-claim-collection]').forEach(b=>b.onclick=act(()=>{const rewards=claimCollection(getGame(),definitions,b.dataset.claimCollection);toast('Collection exchanged: '+rewards.map(prize).join(' · '));}));
    $('modal-body').querySelectorAll('[data-use-item]').forEach(b=>b.onclick=act(()=>{const x=useStoredItem(getGame(),definitions,b.dataset.useItem);toast(title(x)+' activated.');}));
    $('modal-body').querySelectorAll('[data-open-chest]').forEach(b=>b.onclick=act(()=>{const p=openChest(getGame(),definitions,b.dataset.openChest);toast('Chest prize: '+prize(p));}));
    $('modal-body').querySelectorAll('[data-redeem]').forEach(b=>b.onclick=async()=>{if(redeeming)return;redeeming=true;b.disabled=true;try{await redeem(Number(b.dataset.redeem));}catch(e){toast(e.message);}finally{redeeming=false;if($('modal').open)rewards();}});
  }
  let newsVersion=0;
  async function news(){
    const version=++newsVersion;
    const render=status=>{
      modal('Developer updates',`<div class="rewards-nav"><button id="news-refresh" class="blue-btn">Refresh updates</button></div><p role="status">${esc(status)}</p>${announcements.map(x=>`<article class="help-card"><time>${esc(x.date)}</time><h2>${esc(x.title)}</h2><p>${esc(x.body)}</p></article>`).join('')||'<p>No announcements yet.</p>'}`);
      $('news-refresh').onclick=news;
      state().announcementsRead=announcements.map(x=>x.id);
      persist();
      updateBadge();
    };
    const stillOpen=()=>version===newsVersion&&$('modal').open&&$('news-refresh');
    render('Checking for the latest updates…');
    try{
      // The query also bypasses announcement entries held by older service workers.
      const response=await fetch('assets/announcements.json?refresh='+Date.now(),{cache:'no-store'});
      if(!response.ok)throw new Error('Updates unavailable.');
      const latest=await response.json();
      if(!Array.isArray(latest)||latest.some(x=>!x||['id','date','title','body'].some(key=>typeof x[key]!=='string')))throw new Error('Invalid update feed.');
      if(!stillOpen())return;
      announcements=latest;
      render('Latest updates loaded.');
    }catch{
      if(stillOpen())render('Showing saved updates. Reconnect and tap Refresh updates to try again.');
    }
  }
  const perks=()=>getTank?petPerks(getTank(),catalog,getGame().updatedAt):{};
  function activity(type,speciesId,context={}){try{const p=perks(),ids=activityReward(getGame(),definitions,type,speciesId,{...context,collectionChance:p.collectionChance,collectionFactor:p.collectionFactor});if(ids.length){persist();toast('Collection found: '+ids.map(name).join(', '));}return ids;}catch(e){toast(e.message);return [];}}
  function scheduleBubble(first=false){
    const c=definitions.const??{},min=Number(first?c.BUBBLE_FIRST_DELAY_MIN:c.BUBBLE_NEXT_DELAY_MIN)||20,max=Number(first?c.BUBBLE_FIRST_DELAY_MAX:c.BUBBLE_NEXT_DELAY_MAX)||40;
    bubbleTimer=setTimeout(()=>{if(!document.hidden&&!$('modal')?.open&&$('aquarium'))spawnBubble();else scheduleBubble();},(min+Math.random()*Math.max(0,max-min))*1000/Math.max(1,perks().bubbleAccelerator??1));
  }
  function spawnBubble(){
    bubble?.remove();bubble=document.createElement('button');bubble.type='button';bubble.setAttribute('aria-label','Pop reward bubble');bubble.title='Pop reward bubble';bubble.className='sequel-reward-bubble';bubble.textContent='◌';
    Object.assign(bubble.style,{position:'absolute',zIndex:6,left:(15+Math.random()*65)+'%',bottom:'105px',width:'54px',height:'54px',borderRadius:'50%',border:'2px solid #c4f6ff',background:'radial-gradient(circle at 30% 24%,#e0fbffb3,#3eb2e945 45%,#d9faff66)',boxShadow:'inset -4px -5px 10px #efffff80,0 0 10px #45dbff80',color:'#edffff',fontSize:'35px',cursor:'pointer',transition:'bottom 18s linear'});
    $('game').append(bubble);const current=bubble;requestAnimationFrame(()=>{current.style.bottom='85%';});
    current.onclick=()=>{if(current!==bubble)return;clearTimeout(bubbleTimer);try{const p=popBubble(getGame(),definitions,level());activity('bubble');persist();refresh();toast('Bubble reward: '+prize(p));}catch(e){toast(e.message);}current.remove();bubble=null;scheduleBubble();};
    bubbleTimer=setTimeout(()=>{if(bubble===current){current.remove();bubble=null;scheduleBubble();}},18000);
  }
  function gifts(){try{const game=getGame(),intervals=(game.tanks??[]).flatMap(t=>petPerks(t,catalog,game.updatedAt).giftIntervals??[]),prizes=collectPetGifts(game,definitions,intervals,Date.now());persist();if(prizes.length){refresh();toast('Pet gifts: '+prizes.map(prize).join(' · '));}}catch(e){toast(e.message);}}
  function attach(){if(attached)return;attached=true;scheduleBubble(true);gifts();giftTimer=setInterval(gifts,60000);addEventListener('pagehide',()=>{clearTimeout(bubbleTimer);clearInterval(giftTimer);bubble?.remove();},{once:true});}
  state();
  return {state,updateBadge,rewards,wheel:rewards,news,activity,attach};
}
