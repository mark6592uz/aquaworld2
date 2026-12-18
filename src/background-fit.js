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
  const width=Math.min(Math.max(size.x,1),Math.max(size.y,1)*aspect)*.94,height=width/aspect;
  camera.left=center.x-width/2;camera.right=center.x+width/2;
  camera.bottom=bounds.min.y+size.y*.03;camera.top=camera.bottom+height;
  camera.updateProjectionMatrix();
  return {width,height,bounds};
}
