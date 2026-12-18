export function transformDecoration(data,model,action){
  const min=Number(model?.scale_min??.2),max=Number(model?.scale_max??1.3);
  if(action==='rotate_l'||action==='rotate_r')data.rotation=(data.rotation??0)+(action==='rotate_l'?-1:1)*Math.PI/12;
  else if(action==='scale_up'||action==='scale_dn')data.scale=Math.max(min,Math.min(max,Math.round(((data.scale??min)+(action==='scale_up'?.05:-.05))*100)/100));
  else throw new Error('Unknown decoration action.');
  return data;
}
