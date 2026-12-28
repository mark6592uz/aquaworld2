export function inSection(item,section){
  if(section==='holiday')return item.seasonalHoliday===true;
  if(section==='seasonal')return item.seasonalFish===true;
  if(section==='custom')return item.developerContent===true;
  if(section==='predators')return Number(item.predator)>0;
  if(section==='pets')return item.pet==='true';
  if(section==='events')return item.shop==='false';
  if(section==='special')return Number(item.vip)>0||Number(item.need_awards)>0||['always','true','vip'].includes(item.gift);
  return true;
}
export function filterCatalog(items,{kind,section='all',search='',currency='all',minLevel='',maxLevel='',minPrice='',maxPrice='',sort='default',available=()=>true}={}){
  const query=search.trim().toLowerCase();
  const amount=i=>Number(Number(i.diamonds)>0?i.diamonds:i.money??0);
  const bounded=(value,min,max)=>(min===''||value>=Number(min))&&(max===''||value<=Number(max));
  const list=items.filter(i=>!i.developerHidden&&i.kind===kind&&inSection(i,section)&&[i.name,i.originalName,i.latinName,i.seasonalTheme].join(' ').toLowerCase().includes(query)&&available(i)&&
    (currency==='all'||(currency==='coins'?Number(i.money??0)>0:Number(i.diamonds??0)>0))&&bounded(Number(i.need_level??0),minLevel,maxLevel)&&bounded(amount(i),minPrice,maxPrice));
  if(sort==='level-up'||sort==='level-down')list.sort((a,b)=>(Number(a.need_level??0)-Number(b.need_level??0))*(sort==='level-up'?1:-1));
  // Keep currencies separate: a coin is not equal in value to a diamond.
  if(sort==='price-up'||sort==='price-down')list.sort((a,b)=>(Number(Number(a.diamonds)>0)-Number(Number(b.diamonds)>0))||(amount(a)-amount(b))*(sort==='price-up'?1:-1));
  if(sort==='name')list.sort((a,b)=>a.name.localeCompare(b.name));
  return list;
}
