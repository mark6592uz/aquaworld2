export function composeAquarium(context,width,height,background,fishCanvas,position=.5){
  context.fillStyle='#075578';context.fillRect(0,0,width,height);
  const sourceWidth=background.naturalWidth??background.width;
  const sourceHeight=background.naturalHeight??background.height;
  if(sourceWidth>0&&sourceHeight>0){
    const scale=Math.max(width/sourceWidth,height/sourceHeight);
    const visibleWidth=width/scale,visibleHeight=height/scale;
    context.drawImage(background,(sourceWidth-visibleWidth)*position,sourceHeight-visibleHeight,visibleWidth,visibleHeight,0,0,width,height);
  }else context.drawImage(background,0,0,width,height);
  context.drawImage(fishCanvas,0,0,width,height);
}
export async function aquariumPicture(stage,backgroundPath){
  const revision=stage.revision,image=new Image();image.src=backgroundPath;
  try{await image.decode();}catch{throw new Error('The background could not load. Reconnect and try saving the picture again.');}
  if(stage.revision!==revision)throw new Error('The aquarium changed while preparing the picture. Please try again.');
  const canvas=document.createElement('canvas');canvas.width=stage.canvas.width;canvas.height=stage.canvas.height;
  const context=canvas.getContext('2d',{alpha:false});
  composeAquarium(context,canvas.width,canvas.height,image,stage.canvas,stage.backgroundPosition);
  return new Promise((resolve,reject)=>canvas.toBlob(blob=>blob?resolve(blob):reject(new Error('The picture could not be saved.')),'image/png'));
}
