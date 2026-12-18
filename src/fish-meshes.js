import * as THREE from '../vendor/three.module.js';

// AQ3 divides a fish into many bone-palette parts. Three.js can skin their
// combined geometry in one draw when they share a texture and skeleton.
export function batchFishMeshes(root) {
  const buckets=new Map();
  for(const mesh of [...root.children]){
    if(!mesh.isSkinnedMesh||Object.keys(mesh.geometry.morphAttributes).length)continue;
    const key=[mesh.skeleton.uuid,mesh.material.map?.uuid??'',mesh.material.type,...Object.keys(mesh.geometry.attributes).sort()].join(':');
    if(!buckets.has(key))buckets.set(key,[]);buckets.get(key).push(mesh);
  }
  for(const meshes of buckets.values()){
    if(meshes.length<2)continue;
    const first=meshes[0],geometry=new THREE.BufferGeometry();
    const vertices=meshes.reduce((sum,m)=>sum+m.geometry.attributes.position.count,0);
    for(const name of Object.keys(first.geometry.attributes)){
      const original=first.geometry.attributes[name],values=new original.array.constructor(vertices*original.itemSize);let offset=0;
      for(const mesh of meshes){const a=mesh.geometry.attributes[name];values.set(a.array,offset);offset+=a.array.length;}
      geometry.setAttribute(name,new THREE.BufferAttribute(values,original.itemSize,original.normalized));
    }
    const indices=[];let offset=0;
    for(const mesh of meshes){for(const index of mesh.geometry.index.array)indices.push(index+offset);offset+=mesh.geometry.attributes.position.count;}
    geometry.setIndex(indices);
    first.geometry.dispose();first.geometry=geometry;
    for(const mesh of meshes.slice(1)){root.remove(mesh);mesh.geometry.dispose();mesh.material.dispose();}
  }
  return root;
}
