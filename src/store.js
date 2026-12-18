export const STORE_PRODUCTS=Object.freeze([
  {id:'game-pass',name:'Full game access',category:'access',description:'One-time game access pass.',reward:{access:true}},
  {id:'coins-10k',name:'10,000 coins',category:'coins',description:'Build and decorate your aquarium.',reward:{coins:10000}},
  {id:'coins-100k',name:'100,000 coins',category:'coins',description:'A larger coin pack.',reward:{coins:100000}},
  {id:'diamonds-50',name:'50 diamonds',category:'diamonds',description:'Premium aquarium currency.',reward:{diamonds:50}},
  {id:'diamonds-300',name:'300 diamonds',category:'diamonds',description:'A larger diamond pack.',reward:{diamonds:300}},
  {id:'xp-10k',name:'10,000 XP',category:'progress',description:'Add experience to your player profile.',reward:{xp:10000}},
  {id:'level-1',name:'One player level',category:'progress',description:'A redeemable level boost. Maximum player level 500.',reward:{levelVouchers:1}},
  {id:'level-5',name:'Five player levels',category:'progress',description:'Five redeemable level boosts.',reward:{levelVouchers:5}},
  {id:'aquarium-30',name:'30-fish aquarium',category:'aquariums',description:'A voucher for a new 30-fish aquarium, or expansion of an existing one.',reward:{aquariumVouchers:1}},
  {id:'vip-30',name:'30 days of VIP',category:'vip',description:'VIP feeding, clean glass, daily diamonds and VIP catalog access.',reward:{vipDays:30}}
]);
export function applyStoreReceipt(game,receipt){
  if(!receipt||typeof receipt.id!=='string'||!receipt.id||receipt.id.length>200)throw new Error('Invalid purchase receipt.');
  const product=STORE_PRODUCTS.find(p=>p.id===receipt.productId);if(!product)throw new Error('Unknown purchase.');
  game.purchaseReceipts??=[];if(game.purchaseReceipts.includes(receipt.id))return false;
  const r=product.reward;
  for(const key of ['coins','diamonds','xp'])if(r[key]!==undefined&&!Number.isSafeInteger(game[key]+r[key]))throw new Error('Balance limit reached.');
  for(const key of ['coins','diamonds','xp'])if(r[key])game[key]+=r[key];
  game.vouchers??={levels:0,aquariums:0};game.vouchers.levels+=r.levelVouchers??0;game.vouchers.aquariums+=r.aquariumVouchers??0;
  if(r.vipDays)game.vipUntil=Math.max(Date.now(),game.vipUntil??0)+r.vipDays*86400000;
  if(r.access)game.fullGameAccess=true;
  game.purchaseReceipts.push(receipt.id);return true;
}
export async function checkoutProduct(productId,requestId){
  const response=await fetch('/api/checkout',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({productId,requestId})});
  const result=await response.json();if(!response.ok)throw new Error(result.error??'Checkout unavailable.');
  const url=new URL(result.url);if(url.protocol!=='https:'||url.hostname!=='checkout.stripe.com')throw new Error('Invalid checkout destination.');
  return url.href;
}
export async function restoreStorePurchases(game){
  const response=await fetch('/api/purchases',{cache:'no-store'});if(!response.ok)throw new Error('Purchases could not be restored. Sign in and try again.');
  const result=await response.json();if(!Array.isArray(result.receipts))throw new Error('Invalid purchase response.');
  let added=0;for(const receipt of result.receipts)if(applyStoreReceipt(game,receipt))added++;return added;
}
