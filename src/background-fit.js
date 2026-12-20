import {Box3,Vector3} from '../vendor/three.module.js';

// Backgrounds are rendered separately from the interactive aquarium. Fit their
// camera-space bounds like CSS cover, keeping the foreground at the bottom.
export function fitBackground(group,camera,aspect) {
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
  camera.clearViewOffset();
  camera.bottom=bounds.min.y+size.y*.03;camera.top=camera.bottom+height;
  panBackground(camera,frame,0);
  return frame;
}

// Move only through artwork outside the fitted frame. Keep the original scale
// and the floor line fixed while the player pans the interactive aquarium.
export function panBackground(camera,frame,pan) {
  const center=frame.centerX+Math.max(-1,Math.min(1,pan))*frame.panLimit;
  camera.left=center-frame.width/2;
  camera.right=center+frame.width/2;
  camera.updateProjectionMatrix();
}
