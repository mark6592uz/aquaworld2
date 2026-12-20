import {Box3,Vector3} from '../vendor/three.module.js';

// Backgrounds are rendered separately from the interactive aquarium. Fit their
// camera-space bounds like CSS cover, keeping the foreground at the bottom.
export function fitBackground(group,camera,aspect,coverage=null) {
  group.updateMatrixWorld(true);camera.updateMatrixWorld(true);
  const bounds=new Box3(),point=new Vector3();
  group.traverse(mesh=>{
    if(!mesh.isMesh||!mesh.visible)return;
    mesh.geometry.computeBoundingBox();const box=mesh.geometry.boundingBox;
    for(const x of [box.min.x,box.max.x])for(const y of [box.min.y,box.max.y])for(const z of [box.min.z,box.max.z]){
      point.set(x,y,z).applyMatrix4(mesh.matrixWorld).applyMatrix4(camera.matrixWorldInverse);bounds.expandByPoint(point);
    }
  });
  if(bounds.isEmpty())return false;
  const size=bounds.getSize(new Vector3()),center=bounds.getCenter(new Vector3());
  aspect=Math.max(.01,aspect);
  // Trim the transparent outer border of the original scene textures.
  const safeWidth=Math.max(size.x,1)*.94;
  const width=Math.min(safeWidth,Math.max(size.y,1)*aspect*.94),height=width/aspect;
  const frame={width,height,bounds,centerX:center.x,panLimit:Math.min(width*.25,(safeWidth-width)/2)};
  const fitted=coverage?fitVisibleFloor(frame,aspect,coverage):frame;
  camera.clearViewOffset();
  camera.bottom=fitted.bottom??bounds.min.y+size.y*.03;
  camera.top=camera.bottom+fitted.height;
  panBackground(camera,fitted,0);
  return fitted;
}

// Move only through artwork outside the fitted frame. Keep the original scale
// and the floor line fixed while the player pans the interactive aquarium.
export function panBackground(camera,frame,pan) {
  const center=frame.centerX+Math.max(-1,Math.min(1,pan))*frame.panLimit;
  camera.left=center-frame.width/2;
  camera.right=center+frame.width/2;
  camera.updateProjectionMatrix();
}

// The meshes' union can include tall rocks and the rear water plane outside the
// actual gravel. Find a continuous opaque foreground strip in the rendered art.
function fitVisibleFloor(frame,aspect,{pixels,columns,rows}) {
  const {bounds}=frame;
  const dx=(bounds.max.x-bounds.min.x)/columns;
  const dy=(bounds.max.y-bounds.min.y)/rows;
  if(!(dx>0&&dy>0))return frame;
  let best=null, bestScore=0;
  const band=4, margin=2;
  for(let y=1;y<rows*.48;y++){
    let start=-1;
    for(let x=0;x<=columns;x++){
      let opaque=0;
      if(x<columns){
        for(let j=0;j<band;j++)if(pixels[((y+j)*columns+x)*4+3]>=224)opaque++;
      }
      if(opaque===band){
        if(start<0)start=x;
        continue;
      }
      if(start<0)continue;
      const span=x-start-margin*2;
      if(span>columns*.22){
        const bottom=bounds.min.y+(y+1)*dy;
        const width=Math.min(span*dx,frame.width,(bounds.max.y-bottom-dy)*aspect);
        const centerX=bounds.min.x+(start+x)*dx/2;
        const score=width*(1-.18*y/rows)-.08*Math.abs(centerX-frame.centerX);
        if(score>bestScore){
          bestScore=score;
          best={...frame,bottom,width,height:width/aspect,centerX,panLimit:Math.min(width*.25,(span*dx-width)/2)};
        }
      }
      start=-1;
    }
  }
  return best??frame;
}

// Fill transparent seams with reflected samples from the same rasterized scene.
// Each nonempty row gets an opaque edge extension before missing rows are filled.
export function extendBackgroundPixels({pixels,columns,rows}) {
  const out=new Uint8Array(pixels.length), validRows=[];
  const mirror=(value,start,end)=>{
    const length=end-start;
    if(!length)return start;
    const span=length*2;
    const offset=((value-start)%span+span)%span;
    return start+Math.min(offset,span-offset);
  };
  for(let y=0;y<rows;y++){
    const samples=[];
    for(let x=0;x<columns;x++)if(pixels[(y*columns+x)*4+3]>=224)samples.push(x);
    if(!samples.length)continue;
    validRows.push(y);
    const first=samples[0],last=samples.at(-1);
    for(let x=0;x<columns;x++){
      const desired=mirror(x,first,last);
      let lo=0,hi=samples.length-1;
      while(lo<hi){
        const mid=(lo+hi)>>1;
        if(samples[mid]<desired)lo=mid+1;else hi=mid;
      }
      const sample=lo>0&&desired-samples[lo-1]<samples[lo]-desired?samples[lo-1]:samples[lo];
      const from=(y*columns+sample)*4,to=(y*columns+x)*4;
      const alpha=pixels[from+3];
      for(let c=0;c<3;c++)out[to+c]=Math.min(255,Math.round(pixels[from+c]*255/alpha));
      out[to+3]=255;
    }
  }
  if(!validRows.length)return null;
  const first=validRows[0],last=validRows.at(-1);
  for(let y=0;y<rows;y++){
    if(out[y*columns*4+3]===255)continue;
    // Keep bottom patches within the substrate instead of reflecting open water.
    const preferred=y<first?mirror(y,first,Math.min(last,first+Math.ceil(rows*.16))):mirror(y,first,last);
    let sample=first;
    for(const candidate of validRows)if(Math.abs(candidate-preferred)<Math.abs(sample-preferred))sample=candidate;
    out.copyWithin(y*columns*4,sample*columns*4,(sample+1)*columns*4);
  }
  return out;
}
