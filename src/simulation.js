// Local simulation foundation. Species prices and timings must come from
// reference evidence; this module deliberately supplies no invented catalog.
import { adminFlag, spendCurrency } from './admin.js';
import { petPerks, saleBonuses, isPet, petFunctionRunning } from './biology.js';
import { canAddFish } from './volume.js';
import { environmentStatus } from './environment.js';
import { experimentEnabled,boostedGrowthTime } from './experiments.js';
export function createGame(now = Date.now()) {
  return { version: 1, updatedAt: now, coins: 0, diamonds: 0, xp: 0,
    nextId: 1, tanks: [{ id: 1, capacity: 30, capacityLiters:50, fish: [], decor: [] }] };
}

function nonnegative(value, label) {
  if (!Number.isFinite(value) || value < 0) throw new Error(`Invalid ${label}`);
  return value;
}

function tankById(game, id) {
  const tank = game.tanks.find(t => t.id === id);
  if (!tank) throw new Error('Aquarium not found');
  return tank;
}

function fishById(game, tankId, fishId) {
  const fish = tankById(game, tankId).fish.find(f => f.id === fishId);
  if (!fish) throw new Error('Fish not found');
  return fish;
}

function speciesById(catalog, id) {
  const species = catalog[id];
  if (!species) throw new Error('Unknown species');
  if (!Number.isFinite(species.growthMs) || species.growthMs <= 0)
    throw new Error('Invalid growth duration');
  nonnegative(species.price, 'price');
  nonnegative(species.baseSale, 'sale value');
  return species;
}

export function buyFish(game, catalog, tankId, speciesId) {
  const tank = tankById(game, tankId);
  const species = speciesById(catalog, speciesId);
  const currency = species.currency ?? 'coins';
  if (!['coins', 'diamonds'].includes(currency)) throw new Error('Invalid currency');
  if (!canAddFish(tank,catalog,species,game.updatedAt)) throw new Error('Not enough aquarium volume for this fish.');
  if (!adminFlag(game,'freePurchases') && game[currency] < species.price) throw new Error('Insufficient funds');
  const purchaseXp = nonnegative(species.buyXp ?? 0, 'purchase experience');
  const petDuration=isPet(species)?species.petDurationMs??species.growthMs*10:null;
  if(petDuration!==null&&(!Number.isFinite(petDuration)||petDuration<=0))throw new Error('Invalid pet duration.');
  const fish = { id: game.nextId++, speciesId, name: '', level: 1,
    growth: 0, fedUntil: game.updatedAt, unfedMs: 0, health: 'healthy' };
  const choices=(species.skin_id??[]).filter(s=>Number(s.weight)>0);if(choices.length){let roll=Math.random()*choices.reduce((n,s)=>n+Number(s.weight),0);fish.skin=String(choices.find(s=>(roll-=Number(s.weight))<0)?.id??choices[0].id);}
  if(currency==='diamonds'&&!isPet(species))fish.level=Math.min(species.maxLevel??500,1+Math.floor(petPerks(tank,catalog,game.updatedAt).diamondFishLevels));
  if(isPet(species)){
    // Exact durations must come from the sequel catalog. Ten normal growth
    // intervals is an explicit local fallback, independent of growth boosts.
    fish.petExpiresAt=game.updatedAt+petDuration;
  }
  spendCurrency(game,currency,species.price);
  game.xp += Math.floor(purchaseXp*petPerks(tank,catalog,game.updatedAt).buyXp+.5);
  tank.fish.push(fish);
  return fish;
}

// Hunger/illness timings are explicit inputs: the FAQ gives minimum survival
// windows, not enough information to reconstruct the original server timers.
export function advance(game, catalog, now, rules) {
  if (!Number.isFinite(now) || now < game.updatedAt) throw new Error('Invalid clock');
  const { sickAfterMs, deadAfterMs } = rules;
  nonnegative(sickAfterMs, 'illness duration');
  if (!Number.isFinite(deadAfterMs) || deadAfterMs <= sickAfterMs)
    throw new Error('Invalid death duration');
  const changes = [];
  for (const tank of game.tanks) for (const fish of tank.fish) {
    const species = speciesById(catalog, fish.speciesId);
    const illnessAt = species.sickAfterMs ?? sickAfterMs;
    const deathAt = species.deadAfterMs ?? deadAfterMs;
    const protectedFish=adminFlag(game,'immortal')||species.needsNoFood===true;
    if(protectedFish){fish.health='healthy';fish.unfedMs=0;fish.fedUntil=Math.max(fish.fedUntil,now+(species.feedMs??86400000));}
    if (fish.health === 'dead') continue;
    const fedMs = fish.health === 'healthy' && (game.admin?.godMode||environmentStatus(species,tank,{temperature:experimentEnabled(game,'temperature'),waterType:experimentEnabled(game,'waterType')}).compatible)
      ? Math.max(0, Math.min(now, fish.fedUntil) - game.updatedAt) : 0;
    const maxLevel = species.maxLevel ?? 11;
    const speed=game.admin?.growthMultiplier??1,remainingGrowthMs=Math.max(0,(maxLevel-fish.level-fish.growth)*species.growthMs/speed);
    fish.growth += boostedGrowthTime(game,fish,fedMs,remainingGrowthMs) / species.growthMs * speed;
    const levels = Math.min(maxLevel - fish.level, Math.floor(fish.growth));
    if (levels > 0) {
      fish.level += levels;
      fish.growth -= levels;
      changes.push({ type: 'growth', fishId: fish.id, level: fish.level });
    }
    if (fish.level >= maxLevel) fish.growth = 0;
    fish.unfedMs = Math.min(deathAt,
      fish.unfedMs + Math.max(0, now - Math.max(game.updatedAt, fish.fedUntil)));
    const health = fish.unfedMs >= deathAt ? 'dead'
      : fish.unfedMs >= illnessAt ? 'sick' : 'healthy';
    if (health !== fish.health) changes.push({ type: health, fishId: fish.id });
    fish.health = health;
  }
  game.updatedAt = now;
  return changes;
}

export function feedFish(game, tankId, fishId, durationMs) {
  if (!Number.isFinite(durationMs) || durationMs <= 0) throw new Error('Invalid feeding duration');
  const fish = fishById(game, tankId, fishId);
  if (fish.health !== 'healthy') throw new Error('Treat the fish before feeding');
  fish.fedUntil = game.updatedAt + durationMs;
  fish.unfedMs = 0;
}

export function saleValue(fish, catalog, tank=null, now=0) {
  if (fish.level === 1 || fish.health === 'dead') return 0;
  const species = speciesById(catalog, fish.speciesId);
  // The reference only establishes the level-five multiplier and cap.
  // Intermediate multipliers must be supplied from observed catalog values.
  const multiplier = fish.level >= 5 ? 4 : species.saleMultipliers?.[fish.level];
  if (!Number.isFinite(multiplier)) throw new Error('Unverified sale multiplier');
  const bonus=tank?saleBonuses(tank,catalog,now,fish.speciesId).coins:1;
  return Math.floor(species.baseSale * nonnegative(multiplier, 'sale multiplier') * bonus * (fish.health==='sick'?.2:1)+.5);
}

export function sellFish(game, catalog, tankId, fishId) {
  const tank = tankById(game, tankId);
  const fish = fishById(game, tankId, fishId);
  if (fish.level === 1) throw new Error('Fry cannot be sold');
  if (fish.health === 'dead') throw new Error('Dead fish cannot be sold');
  const value = saleValue(fish, catalog, tank, game.updatedAt);
  game.coins += value;
  tank.fish.splice(tank.fish.indexOf(fish), 1);
  return value;
}

export function moveFish(game, fromId, toId, fishId, catalog=null) {
  if (fromId === toId) return;
  const from = tankById(game, fromId), to = tankById(game, toId);
  const fish = fishById(game, fromId, fishId);
  if(!catalog)throw new Error('Fish catalog is required to check aquarium volume.');
  if(isPet(catalog[fish.speciesId])&&petFunctionRunning(fish,catalog[fish.speciesId],game.updatedAt))throw new Error('Pets can move after their ability duration expires.');
  if(petPerks(from,catalog,game.updatedAt).noTransfer||petPerks(to,catalog,game.updatedAt).noTransfer)throw new Error('An active pet prevents fish transfers into or out of this aquarium.');
  if(!canAddFish(to,catalog,catalog[fish.speciesId],game.updatedAt))throw new Error('Not enough destination aquarium volume for this fish.');
  from.fish.splice(from.fish.indexOf(fish), 1);
  to.fish.push(fish);
}
