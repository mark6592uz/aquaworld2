import * as THREE from './vendor/three.module.js';
import {createFishRig,bindFishMesh,stepFishRig} from './src/skeletal-animation.js';
const $=id=>document.getElementById(id),canvas=$('fish');
const renderer=new THREE.WebGLRenderer({canvas,antialias:true,alpha:true});renderer.setPixelRatio(Math.min(devicePixelRatio,1.5));renderer.outputColorSpace=THREE.SRGBColorSpace;
const scene=new THREE.Scene(),camera=new THREE.PerspectiveCamera(33,1,.1,2000);camera.position.set(15,12,350);camera.lookAt(-15,0,0);
scene.add(new THREE.HemisphereLight(0xd8f4ff,0x263849,2));
const light=new THREE.DirectionalLight(0xffedce,2.7);light.position.set(50,100,150);scene.add(light);
const fill=new THREE.DirectionalLight(0x8cceff,1.2);fill.position.set(-100,20,-100);scene.add(fill);
let group,rig,paused=false,loadId=0,last=performance.now(),frames=0,dragging=false,previous=0;
const basis=new THREE.Matrix4().makeRotationX(-Math.PI/2);
const json=async p=>{const r=await fetch('assets/'+p,{cache:'no-store'});if(!r.ok)throw Error('Missing '+p);return r.json();};
const items=await json('seasonal-fish/catalog.json');
async function choose(index){const token=++loadId,item=items[index];$('status').textContent='Loading '+item.name+'…';
try{const [meshes,data]=await Promise.all([json(item.parts[0].mesh),json(item.parts[0].rig)]);if(token!==loadId)return;
if(group){scene.remove(group);group.traverse(o=>{o.geometry?.dispose();o.material?.dispose();});rig.skeleton.dispose();}
group=new THREE.Group();rig=createFishRig(data,basis);group.add(rig.container);
for(const m of meshes){const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(m.positions,3));g.setAttribute('color',new THREE.Float32BufferAttribute(m.colors,m.colorSize??3));g.setIndex(m.indices);g.applyMatrix4(basis);g.computeVertexNormals();const mesh=new THREE.SkinnedMesh(g,new THREE.MeshStandardMaterial({vertexColors:true,forceSinglePass:true,transparent:true,alphaTest:.09,metalness:.22,roughness:.42,side:THREE.DoubleSide}));bindFishMesh(mesh,m,rig);group.add(mesh);}
scene.add(group);group.rotation.y=-.22;group.userData.item=item.id;stepFishRig(rig,0);
$('name').textContent=item.name;$('theme').textContent=item.seasonalTheme+' · 7 bones · animated body, tail & fins';$('status').textContent=`Fish ${index+1} of 18 · Ready`;
$('download').href='models/'+item.id.replace('seasonal_','')+'.glb';$('download').download='';
for(const [i,b] of [...$('choices').children].entries())b.setAttribute('aria-pressed',String(i===index));
window.seasonalPreview={index,item:item.id,rig,group,renderer,scene,camera,get frames(){return frames},choose};
}catch(e){$('status').textContent=e.message;console.error(e);}}
items.forEach((item,index)=>{const b=document.createElement('button');b.textContent=item.seasonalTheme;b.addEventListener('click',()=>choose(index));$('choices').append(b);});
$('pause').onclick=()=>{paused=!paused;$('pause').textContent=paused?'Resume swimming':'Pause swimming';};$('turn').onclick=()=>{if(group)group.rotation.y+=Math.PI;};
canvas.onpointerdown=e=>{dragging=true;previous=e.clientX;canvas.setPointerCapture(e.pointerId)};canvas.onpointermove=e=>{if(dragging&&group){group.rotation.y+=(e.clientX-previous)*.012;previous=e.clientX}};canvas.onpointerup=canvas.onpointercancel=()=>dragging=false;
new ResizeObserver(()=>{const r=canvas.getBoundingClientRect();renderer.setSize(r.width,r.height,false);camera.aspect=r.width/r.height;camera.updateProjectionMatrix();}).observe(canvas);
function tick(now){const dt=Math.min(.05,(now-last)/1000);last=now;if(rig&&!paused)stepFishRig(rig,dt);renderer.render(scene,camera);frames++;requestAnimationFrame(tick)}requestAnimationFrame(tick);await choose(0);
