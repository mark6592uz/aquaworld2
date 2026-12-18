export const ACHIEVEMENTS=[
  {id:'feeds',title:'Dinner time',description:'Feed your fish 5 times',target:5,stat:'feeds',coins:100},
  {id:'bought',title:'Growing collection',description:'Buy 5 fish',target:5,stat:'bought',coins:250},
  {id:'sold',title:'Aquarium trader',description:'Sell 3 grown fish',target:3,stat:'sold',coins:500},
  {id:'decor',title:'Make it home',description:'Place 3 decorations',target:3,stat:'decor',coins:200},
  {id:'care_25',title:'Dedicated keeper',description:'Feed your fish 25 times',target:25,stat:'feeds',coins:1000,xp:250},
  {id:'care_100',title:'Master keeper',description:'Feed your fish 100 times',target:100,stat:'feeds',coins:5000,diamonds:3},
  {id:'clean_10',title:'Crystal clear',description:'Clean aquarium glass 10 times',target:10,stat:'cleans',coins:750,xp:200},
  {id:'buy_25',title:'Fish enthusiast',description:'Buy 25 fish',target:25,stat:'bought',coins:2500,diamonds:2},
  {id:'sell_15',title:'Experienced trader',description:'Sell 15 grown fish',target:15,stat:'sold',coins:3000,xp:500},
  {id:'decor_10',title:'Aquascaper',description:'Place 10 decorations',target:10,stat:'decor',coins:1500,xp:300},
  {id:'variety_5',title:'Species explorer',description:'Keep 5 different fish species',target:5,metric:'species',diamonds:2,xp:250},
  {id:'variety_12',title:'Living encyclopedia',description:'Keep 12 different fish species',target:12,metric:'species',diamonds:5,xp:1000},
  {id:'grown_3',title:'Raised with care',description:'Have 3 healthy fish at growth level 5 or higher',target:3,metric:'grown',coins:2000,diamonds:2},
  {id:'tanks_3',title:'Aquarium builder',description:'Own 3 aquariums',target:3,metric:'tanks',coins:5000,diamonds:3},
  {id:'collection_1',title:'Fortune collector',description:'Complete and claim a wheel collection',target:1,metric:'collections',diamonds:5,xp:1000}
];
export function achievementProgress(game,a){const fish=game.tanks.flatMap(t=>t.fish);const value=a.stat?game.stats[a.stat]??0:a.metric==='species'?new Set(fish.map(f=>f.speciesId)).size:a.metric==='grown'?fish.filter(f=>f.level>=5&&f.health==='healthy').length:a.metric==='tanks'?game.tanks.length:game.rewards?.claimedCollections.length??0;return Math.min(a.target,value);}
export function claimAchievement(game,id){const a=ACHIEVEMENTS.find(a=>a.id===id);if(!a)throw new Error('Unknown achievement.');if(game.claimed.includes(id))throw new Error('Reward already claimed.');if(achievementProgress(game,a)<a.target)throw new Error('Complete this achievement first.');game.claimed.push(id);game.coins+=a.coins??0;game.diamonds+=a.diamonds??0;game.xp+=a.xp??0;return a;}
