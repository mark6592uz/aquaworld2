export function composeAquarium(context,width,height,background,fishCanvas){
  context.fillStyle='#075578';context.fillRect(0,0,width,height);
  context.drawImage(background,0,0,width,height);
  context.drawImage(fishCanvas,0,0,width,height);
}
export async function aquariumPicture(stage,backgroundPath){
  const revision=stage.revision,image=new Image();image.src=backgroundPath;
  try{await image.decode();}catch{throw new Error('The background could not load. Reconnect and try saving the picture again.');}
  if(stage.revision!==revision)throw new Error('The aquarium changed while preparing the picture. Please try again.');
  stage.renderer.render(stage.scene,stage.camera);
  const canvas=document.createElement('canvas');canvas.width=stage.canvas.width;canvas.height=stage.canvas.height;
  const context=canvas.getContext('2d',{alpha:false});
  composeAquarium(context,canvas.width,canvas.height,image,stage.canvas);
  return new Promise((resolve,reject)=>canvas.toBlob(blob=>blob?resolve(blob):reject(new Error('The picture could not be saved.')),'image/png'));
}
