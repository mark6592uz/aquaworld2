import * as THREE from '../vendor/three.module.js';
import { createSwimmer, stepSwimmer, pursueFood, animationSample, fishModelTransform } from './swimming.js';
import { SIZE_STEPS } from './biology.js';
import { WaterEffects, RayTracedWater, causticGLSL } from './water-effects.js';
import { assetURL } from './content.js';
import { createFishRig, bindFishMesh, stepFishRig } from './skeletal-animation.js';
import { stepOriginalSpine } from './aq3-spine.js';
import { batchFishMeshes } from './fish-meshes.js';
import { fitBackground, panBackground, extendBackgroundPixels } from './background-fit.js';

const PANORAMA_WIDTH=1.5, FISH_DISPLAY_SCALE=1.22;
const jsonCache = new Map(), textureCache = new Map();
async function readJson(path) {
  if (!jsonCache.has(path)) jsonCache.set(path, fetch('assets/'+path).then(async r=>{
    if (!r.ok) throw new Error('Missing model '+path);
    const bytes=new Uint8Array(await r.arrayBuffer());
    if(bytes[0]===31&&bytes[1]===139)return new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).json();
    return JSON.parse(new TextDecoder().decode(bytes));
  }));
  return jsonCache.get(path);
}
async function texture(path) {
  if (!textureCache.has(path)) textureCache.set(path, new Promise((resolve,reject)=>{
    const img = new Image();
    img.onload = ()=>{
      // Original .jpeg files store colour above a grayscale alpha mask.
      if (path.endsWith('.jpeg')) {
        const c = document.createElement('canvas'); c.width=img.width;c.height=img.height/2;
        const ctx=c.getContext('2d',{willReadFrequently:true});
        ctx.drawImage(img,0,0);
        const rgba=ctx.getImageData(0,0,c.width,c.height);
        ctx.clearRect(0,0,c.width,c.height);ctx.drawImage(img,0,-c.height);
        const alpha=ctx.getImageData(0,0,c.width,c.height);
        for(let i=3;i<rgba.data.length;i+=4) rgba.data[i]=alpha.data[i-3];
        ctx.putImageData(rgba,0,0);
        const tex=new THREE.CanvasTexture(c);tex.colorSpace=THREE.SRGBColorSpace;resolve(tex);
      } else {
        const tex=new THREE.Texture(img);tex.colorSpace=THREE.SRGBColorSpace;tex.needsUpdate=true;resolve(tex);
      }
    };img.onerror=()=>reject(new Error('Missing texture '+path));img.src=assetURL(path);
  }));
  return textureCache.get(path);
}

async function makeModel(item, fry=false) {
  const root=new THREE.Group();
  if (item.flatDecor) {
    const map = await texture(item.flatDecor);
    const height = 520;
    const width = height * map.image.width / map.image.height;
    const geometry = new THREE.PlaneGeometry(width, height);
    geometry.translate(0, height / 2, 0);
    const material = new THREE.MeshBasicMaterial({
      map, side: THREE.DoubleSide, transparent: true, alphaTest: .09,
    });
    root.add(new THREE.Mesh(geometry, material));
    root.userData.size = new THREE.Vector3(width, height, 0);
    return root;
  }
  const rigs=new Map();root.userData.rigs=[];
  const skinId=fry&&item.model?.baby!=='false'?item.baby_skin:item.skin;
  const skin=item.skins?.find(s=>(s.id??'0')===(skinId??'0'))??item.skins?.[0]??{};
  const parts=item.parts.filter(p=>!p.role.startsWith('_')&&(item.kind!=='background'||!item.sourceSha256||p.role.startsWith('part0_')));
  const anatomy={minX:0,maxX:1};
  const modelTransform=item.kind==='fish'?fishModelTransform(item.model):new THREE.Matrix4().makeRotationX(-Math.PI/2);
  for(const part of parts) {
    let rig;
    if(item.kind==='fish'&&part.rig){
      if(!rigs.has(part.rig)){
        const recovered=createFishRig(await readJson(part.rig),modelTransform);
        rigs.set(part.rig,recovered);root.add(recovered.container);root.userData.rigs.push(recovered);
      }
      rig=rigs.get(part.rig);
    }
    let key=part.role.replace('_aq3','');
    if(key==='flippers') key='body';
    let file=skin[key]??(item.kind==='fish'?skin.body:null);
    const meshes=part.meshData??await readJson(part.mesh);
    const frames=part.frames?await Promise.all(part.frames.map(readJson)):null;
    const tex=item.textureOverride?await texture(item.textureOverride):file?await texture(item.folder+file):null;
    for(const m of meshes) {
      const geometry=new THREE.BufferGeometry();
      geometry.setAttribute('position',new THREE.Float32BufferAttribute(m.positions,3));
      geometry.setIndex(m.indices);
      if(m.normals)geometry.setAttribute('normal',new THREE.Float32BufferAttribute(m.normals,3));
      if(m.uv) geometry.setAttribute('uv',new THREE.Float32BufferAttribute(m.uv,2));
      if(m.colors) geometry.setAttribute('color',new THREE.Float32BufferAttribute(m.colors,m.colorSize??3));
      geometry.applyMatrix4(modelTransform);
      if(!m.normals)geometry.computeVertexNormals();
      if(frames){
        const positions=frames.map(frame=>frame.find(f=>f.name===m.name)?.positions);
        if(positions.every(p=>p?.length===m.positions.length)){
          geometry.morphAttributes.position=positions.map(p=>new THREE.Float32BufferAttribute(p,3).applyMatrix4(modelTransform));
        }
      }
      const opacity=m.opacity??(tex||m.colors?1:.24);
      const materialOptions={map:tex,color:tex||m.colors?0xffffff:0x9be6e8,vertexColors:!!m.colors,
        side:THREE.DoubleSide,transparent:true,alphaTest:.09,depthWrite:opacity>=1,
        opacity};
      const mat=item.seasonalFish?new THREE.MeshStandardMaterial({...materialOptions,metalness:.22,roughness:.42}):item.kind==='background'?new THREE.MeshBasicMaterial(materialOptions):item.kind==='fish'
        ?new THREE.MeshPhongMaterial({...materialOptions,specular:0x294954,shininess:55})
        :new THREE.MeshLambertMaterial(materialOptions);
      // A travelling wave stays small at the head and grows toward the tail.
      if(item.seasonalFish)mat.forceSinglePass=true;
      // Length-normalised deformation works for both tiny neons and large angels.
      mat.onBeforeCompile=shader=>{
        shader.uniforms.swimTime={value:0};shader.uniforms.waveAmount={value:0};
        shader.uniforms.bodyMinX={value:anatomy.minX};shader.uniforms.bodyLength={value:Math.max(1,anatomy.maxX-anatomy.minX)};
        shader.uniforms.turnBend={value:0};
        shader.vertexShader='uniform float swimTime; uniform float waveAmount; uniform float bodyMinX; uniform float bodyLength; uniform float turnBend;\n'+shader.vertexShader;
        if(!rig)shader.vertexShader=shader.vertexShader.replace('#include <morphtarget_vertex>',
          `#include <morphtarget_vertex>
          float bodyT = clamp((position.x-bodyMinX)/bodyLength,0.0,1.0);
          float tailWeight = pow(1.0-bodyT,1.8);
          transformed.z += (sin(bodyT*5.6+swimTime)*waveAmount + turnBend*bodyLength*0.05)*tailWeight;`);
        {
          shader.uniforms.waterTime={value:0};
          shader.uniforms.waterStrength={value:1};
          shader.vertexShader='varying vec3 fishWorldPosition;\n'+shader.vertexShader;
          shader.vertexShader=shader.vertexShader.replace('#include <project_vertex>','#include <project_vertex>\nfishWorldPosition=(modelMatrix*vec4(transformed,1.0)).xyz;');
          shader.fragmentShader='uniform float waterTime; uniform float waterStrength; varying vec3 fishWorldPosition;\n'+causticGLSL+shader.fragmentShader;
          if(item.kind!=='background'){
            shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
              vec2 litPoint = fishWorldPosition.xz * 0.032
                + fishWorldPosition.y * vec2(0.015, 0.023);
              float lightRipple = aquariumCaustic(litPoint, waterTime) * waterStrength;
              outgoingLight += (vec3(0.075, 0.105, 0.12) + outgoingLight * 0.5) * lightRipple;
              #include <opaque_fragment>
            `);
          }
        }
        mat.userData.shader=shader;
      };
      const mesh=rig?new THREE.SkinnedMesh(geometry,mat):new THREE.Mesh(geometry,mat);
      if(rig&&!bindFishMesh(mesh,m,rig))throw new Error('Original fish rig is missing vertex weights: '+part.mesh);
      if(geometry.morphAttributes.position)mesh.userData.animation=part.sequence;
      root.add(mesh);
    }
  }
  if(item.kind==='fish')batchFishMeshes(root);
  if(item.kind==='decor'&&item.sourceSha256){
    const bounds=new THREE.Box3().setFromObject(root),size=bounds.getSize(new THREE.Vector3()),factor=180/Math.max(size.y,1),offset=new THREE.Vector3(-(bounds.min.x+bounds.max.x)/2,-bounds.min.y,-(bounds.min.z+bounds.max.z)/2);
    root.traverse(mesh=>{if(mesh.geometry){mesh.geometry.translate(offset.x,offset.y,offset.z);mesh.geometry.scale(factor,factor,factor);}});
  }
  const box=new THREE.Box3().setFromObject(root),size=box.getSize(new THREE.Vector3());
  root.userData.size=box.isEmpty()?new THREE.Vector3(80,80,80):size;
  anatomy.minX=box.isEmpty()?0:box.min.x;anatomy.maxX=box.isEmpty()?1:box.max.x;
  root.userData.particles=[];
  for(const effect of item.effects??[]){
    const count=Math.min(64,Math.max(12,Number(effect.density??2)*8));
    const positions=new Float32Array(Math.ceil(count)*3),seeds=[];
    const height=Math.min(1400,Number(effect.dist_to_die??700));
    for(let i=0;i<positions.length/3;i++)seeds.push({
      x:Number(effect.emiter_pos_x??0)+(Math.random()-.5)*Number(effect.emiter_vol_x??40),
      z:-Number(effect.emiter_pos_y??0)+(Math.random()-.5)*Number(effect.emiter_vol_y??40),
      phase:Math.random(),speed:Number(effect.speed??30)+Math.random()*Number(effect.speed_rnd??60)});
    const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.BufferAttribute(positions,3));
    const map=await texture(effect.imagePath);
    const baseSize=THREE.MathUtils.clamp(Number(effect.size??10)+Number(effect.size_rnd??10)*.4,4,100);
    const material=new THREE.PointsMaterial({map,size:baseSize,transparent:true,depthWrite:false,alphaTest:.02,color:0xffffff});
    const points=new THREE.Points(geometry,material);points.frustumCulled=false;
    root.add(points);root.userData.particles.push({points,seeds,height,baseSize,baseY:Number(effect.emiter_pos_z??0),deviation:Number(effect.deviation??6)});
  }
  if(!root.children.length)throw new Error('This item has no renderable geometry or particle effect.');
  if(!parts.length&&root.userData.particles.length){
    const hit=new THREE.Mesh(new THREE.SphereGeometry(35,8,6),new THREE.MeshBasicMaterial({transparent:true,opacity:0,depthWrite:false}));root.add(hit);
  }
  return root;
}

export async function previewContent(canvas,item){
  const renderer=new THREE.WebGLRenderer({canvas,alpha:true,antialias:true});renderer.setPixelRatio(Math.min(devicePixelRatio,1.5));renderer.outputColorSpace=THREE.SRGBColorSpace;
  const scene=new THREE.Scene(),camera=new THREE.PerspectiveCamera(35,1,.01,100);camera.position.z=3.4;
  scene.add(new THREE.HemisphereLight(0xd2f5ff,0x164c48,1.4));const light=new THREE.DirectionalLight(0xfff3d7,1.6);light.position.set(-2,3,4);scene.add(light);
  let root;
  try{root=await makeModel(item,false);}catch(error){renderer.dispose();throw error;}
  const box=new THREE.Box3().setFromObject(root),size=box.getSize(new THREE.Vector3()),centre=box.getCenter(new THREE.Vector3()),scale=1.7/Math.max(size.x,size.y,size.z,1);
  const pivot=new THREE.Group();root.position.copy(centre).multiplyScalar(-scale);root.scale.setScalar(scale);pivot.add(root);scene.add(pivot);pivot.rotation.y=.25;
  const render=()=>{const width=canvas.clientWidth,height=canvas.clientHeight;if(width<1||height<1)return;renderer.setSize(width,height,false);camera.aspect=width/height;camera.updateProjectionMatrix();renderer.render(scene,camera);};
  let last=null;canvas.onpointerdown=e=>{last=[e.clientX,e.clientY];canvas.setPointerCapture(e.pointerId);};canvas.onpointermove=e=>{if(!last)return;pivot.rotation.y+=(e.clientX-last[0])*.012;pivot.rotation.x+=(e.clientY-last[1])*.008;last=[e.clientX,e.clientY];render();};canvas.onpointerup=canvas.onpointercancel=()=>last=null;
  let active=true,lastTime=performance.now(),animationFrame;
  const animate=time=>{if(!active)return;const dt=Math.min(.05,(time-lastTime)/1000);lastTime=time;for(const rig of root.userData.rigs??[])stepFishRig(rig,dt);render();animationFrame=requestAnimationFrame(animate);};
  const observer=new ResizeObserver(render);observer.observe(canvas);render();if(root.userData.rigs.length)animationFrame=requestAnimationFrame(animate);
  return ()=>{active=false;cancelAnimationFrame(animationFrame);observer.disconnect();for(const rig of root.userData.rigs??[])rig.skeleton.dispose();root.traverse(o=>{o.geometry?.dispose();o.material?.dispose();});renderer.dispose();canvas.onpointerdown=canvas.onpointermove=canvas.onpointerup=canvas.onpointercancel=null;};
}

export class AquariumRenderer {
  constructor(canvas, catalog, onSelect, onPoint, onTransform=()=>{}) {
    this.canvas=canvas;this.catalog=catalog;this.onSelect=onSelect;this.onPoint=onPoint;this.onTransform=onTransform;
    this.scene=new THREE.Scene();
    this.scene.fog=new THREE.Fog(0x16586b,1950,3300);
    this.camera=new THREE.PerspectiveCamera(24,1,10,4000);
    this.camera.position.z=1800;
    this.scene.add(new THREE.HemisphereLight(0xd2f5ff,0x164c48,1.4));
    const key=new THREE.DirectionalLight(0xfff3d7,1.6);key.position.set(-350,700,450);this.scene.add(key);
    const fill=new THREE.DirectionalLight(0x58bad4,.55);fill.position.set(600,50,-500);this.scene.add(fill);
    this.renderer=new THREE.WebGLRenderer({canvas,alpha:true,antialias:true,preserveDrawingBuffer:true});
    this.renderer.setPixelRatio(Math.min(devicePixelRatio,1.25));
    this.renderer.outputColorSpace=THREE.SRGBColorSpace;
    this.waterEffects=new WaterEffects(this.scene,this.camera,{lowPower:matchMedia('(pointer:coarse)').matches,reducedMotion:matchMedia('(prefers-reduced-motion:reduce)').matches});
    this.entities=new Map();this.food=[];this.revision=0;this.selected=null;
    this.panX=0;this.tankBounds={x:870,y:240,zMin:-180,zMax:270};
    this.watchFrame=new THREE.Vector3(0,0,1);this.watchProjection=new THREE.Vector3();
    this.ray=new THREE.Raycaster();this.pointer=new THREE.Vector2();
    this.resizeObserver=new ResizeObserver(()=>this.resize());this.resizeObserver.observe(canvas.parentElement);
    const projectPointer=e=>{
      const rect=canvas.getBoundingClientRect();
      this.pointer.set((e.clientX-rect.left)/rect.width*2-1,-(e.clientY-rect.top)/rect.height*2+1);
      this.ray.setFromCamera(this.pointer,this.camera);
    };
    canvas.addEventListener('pointerdown',e=>{
      if(!e.isPrimary||e.button!==0)return;
      projectPointer(e);
      if(this.mode!=='select'&&this.mode!=='watch'){
        const point=this.ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0,0,1),-180),new THREE.Vector3());
        if(point)this.onPoint(point);
        return;
      }
      const candidates=[...this.entities.values()].filter(entity=>this.mode!=='watch'||(entity.kind==='fish'&&entity.data.health!=='dead'));
      const hit=this.ray.intersectObjects(candidates.map(entity=>entity.group),true).find(h=>h.object.visible);
      let object=hit?.object;
      while(object&&!object.userData.entity)object=object.parent;
      const entity=object?.userData.entity??null;
      const drag={entity,pointerId:e.pointerId,x:e.clientX,y:e.clientY,moved:false,pan:this.panX};
      if(entity?.kind==='decor'){
        const plane=new THREE.Plane(new THREE.Vector3(0,0,1),-entity.group.position.z);
        const grab=this.ray.ray.intersectPlane(plane,new THREE.Vector3());
        if(grab){drag.plane=plane;drag.offset=entity.group.position.clone().sub(grab);}
        this.onSelect(entity);
      }
      this.dragging=drag;
      canvas.setPointerCapture(e.pointerId);
    });
    canvas.addEventListener('pointermove',e=>{
      const drag=this.dragging;
      if(!drag||drag.pointerId!==e.pointerId)return;
      const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
      if(!drag.moved&&(drag.plane?Math.hypot(dx,dy):Math.abs(dx))<6)return;
      drag.moved=true;
      if(!drag.plane){
        this.followFish(null);
        this.panTo(drag.pan-dx*this.viewWidth/canvas.getBoundingClientRect().width);
        return;
      }
      projectPointer(e);
      const point=this.ray.ray.intersectPlane(drag.plane,new THREE.Vector3());
      if(!point)return;
      point.add(drag.offset);
      const data=drag.entity.data;
      const edge=this.tankBounds.x+35;
      data.x=THREE.MathUtils.clamp(point.x,-edge,edge);
      data.y=THREE.MathUtils.clamp(point.y,-310,-150);
      drag.entity.group.position.set(data.x,(this.decorFloorY??this.floorY??-300)+data.y+300,data.z??40);
      this.onTransform(drag.entity,false);
    });
    const finishDrag=e=>{
      const drag=this.dragging;
      if(!drag||drag.pointerId!==e.pointerId)return;
      this.dragging=null;
      if(canvas.hasPointerCapture(e.pointerId))canvas.releasePointerCapture(e.pointerId);
      if(drag.plane&&drag.moved)this.onTransform(drag.entity,true);
      if(!drag.moved&&e.type==='pointerup'&&drag.entity?.kind!=='decor')this.onSelect(drag.entity);
    };
    canvas.addEventListener('pointerup',finishDrag);
    canvas.addEventListener('pointercancel',finishDrag);
    canvas.addEventListener('lostpointercapture',finishDrag);
    canvas.addEventListener('wheel',e=>{
      if(this.mode!=='select'&&this.mode!=='watch')return;
      if(e.ctrlKey)return;
      e.preventDefault();
      this.followFish(null);
      const unit=e.deltaMode===1?16:e.deltaMode===2?canvas.clientWidth:1;
      this.panTo(this.panX+(e.deltaX||e.deltaY)*unit*this.viewWidth/canvas.clientWidth);
    },{passive:false});
    this.resize();
    this.last=performance.now();this.tick=this.tick.bind(this);requestAnimationFrame(this.tick);
  }
  resize(){
    const r={width:this.canvas.parentElement.clientWidth,height:this.canvas.parentElement.clientHeight};
    if(!r.width||!r.height)return;
    this.renderer.setSize(r.width,r.height,false);
    this.camera.aspect=r.width/r.height;
    const viewHeight=Math.max(700,1200/this.camera.aspect);
    this.viewHeight=viewHeight;this.viewWidth=viewHeight*this.camera.aspect;
    this.tankBounds.x=this.viewWidth*PANORAMA_WIDTH/2-35;
    this.floorY=-viewHeight/2+35;
    if(this.backgroundRoot){this.backgroundFrame=fitBackground(this.backgroundRoot,this.backgroundCamera,this.camera.aspect,this.backgroundCoverage);this.decorFloorY=this.floorY;}
    for(const e of this.entities?.values()??[])if(e.kind==='decor')e.group.position.y=(this.decorFloorY??this.floorY)+(e.data.y??-300)+300;
    if(this.floorMesh)this.floorMesh.position.y=this.floorY;
    this.camera.fov=THREE.MathUtils.radToDeg(2*Math.atan(viewHeight/(2*1800)));
    this.camera.setViewOffset(r.width,r.height,0,-r.height*.12,r.width,r.height);
    this.camera.updateProjectionMatrix();
    this.panTo(this.panX);
  }
  panTo(x){
    if(!this.viewWidth)return;
    const limit=this.viewWidth*(PANORAMA_WIDTH-1)/2;
    this.panX=THREE.MathUtils.clamp(x,-limit,limit);
    this.camera.position.x=this.panX;
    this.camera.updateMatrixWorld();
    const aquarium=this.canvas.parentElement;
    const background=aquarium.querySelector('#background');
    this.backgroundPosition=(1+this.panX/limit)/2;
    if(background)background.style.backgroundPosition=(this.backgroundPosition*100)+'% bottom';
    if(this.backgroundFrame){
      panBackground(this.backgroundCamera,this.backgroundFrame,this.panX/limit);
      const uniforms=this.backgroundFill?.material.uniforms;
      if(uniforms){
        const {bounds}=this.backgroundFrame,camera=this.backgroundCamera;
        const width=bounds.max.x-bounds.min.x,height=bounds.max.y-bounds.min.y;
        uniforms.origin.value.set((camera.left-bounds.min.x)/width,(camera.bottom-bounds.min.y)/height);
        uniforms.span.value.set((camera.right-camera.left)/width,(camera.top-camera.bottom)/height);
      }
    }
  }
  async showTank(tank) {
    const revision=++this.revision;this.clear();
    if(this.tank!==tank)this.panX=0;
    this.tank=tank;this.panTo(this.panX);
    this.setSnowfall(this.snowfall);
    const background=this.catalog[tank.background];if(background?.parts?.length){const group=await makeModel(background);if(this.revision!==revision){this.dispose(group);return;}
      group.scale.z=-1;this.backgroundRoot=group;this.backgroundScene=new THREE.Scene();this.backgroundScene.add(group);
      this.backgroundCamera=new THREE.OrthographicCamera(-1,1,1,-1,1,100000);
      this.backgroundCamera.position.set(0,6000,30000);this.backgroundCamera.lookAt(0,0,0);
      const fit=fitBackground(group,this.backgroundCamera,this.camera.aspect);
      this.backgroundCoverage=fit?this.measureBackground(fit.bounds):null;
      if(this.backgroundCoverage)this.attachBackgroundFill();
      this.backgroundFrame=fitBackground(group,this.backgroundCamera,this.camera.aspect,this.backgroundCoverage);
      this.decorFloorY=this.floorY??-300;
      this.panTo(this.panX);

    }
    await Promise.all([...tank.decor.map(d=>this.add(d,'decor',revision)),...tank.fish.map(f=>this.add(f,'fish',revision))]);
  }
  measureBackground(bounds){
    const columns=384,rows=256;
    const pixels=new Uint8Array(columns*rows*4);
    const renderer=this.renderer,camera=this.backgroundCamera;
    const probe=new THREE.WebGLRenderTarget(columns,rows);
    const previous=renderer.getRenderTarget(),alpha=renderer.getClearAlpha();
    camera.clearViewOffset();
    camera.left=bounds.min.x;camera.right=bounds.max.x;
    camera.bottom=bounds.min.y;camera.top=bounds.max.y;
    camera.updateProjectionMatrix();
    try{
      renderer.setClearAlpha(0);
      renderer.setRenderTarget(probe);
      renderer.clear();
      renderer.render(this.backgroundScene,camera);
      renderer.readRenderTargetPixels(probe,0,0,columns,rows,pixels);
    }finally{
      renderer.setRenderTarget(previous);
      renderer.setClearAlpha(alpha);
      probe.dispose();
    }
    return {pixels,columns,rows};
  }
  attachBackgroundFill(){
    const coverage=this.backgroundCoverage;
    const pixels=extendBackgroundPixels(coverage);
    if(!pixels)return;
    const texture=new THREE.DataTexture(pixels,coverage.columns,coverage.rows,THREE.RGBAFormat);
    texture.minFilter=texture.magFilter=THREE.LinearFilter;
    texture.needsUpdate=true;
    const fill=new THREE.Mesh(new THREE.PlaneGeometry(2,2),new THREE.ShaderMaterial({
      uniforms:{backdrop:{value:texture},origin:{value:new THREE.Vector2()},span:{value:new THREE.Vector2(1,1)}},
      depthTest:false,depthWrite:false,
      vertexShader:'varying vec2 backdropUV;void main(){backdropUV=uv;gl_Position=vec4(position.xy,0.99,1.0);}',
      fragmentShader: `uniform sampler2D backdrop;uniform vec2 origin;uniform vec2 span;varying vec2 backdropUV;
        void main(){
          gl_FragColor=texture2D(backdrop,clamp(origin+backdropUV*span,0.0,1.0));
          #include <colorspace_fragment>
        }`,
    }));
    fill.frustumCulled=false;
    fill.renderOrder=-100;
    this.backgroundFill=fill;
    this.backgroundScene.add(fill);
  }
  // Growth must not clear the scene or reset the currently active tool.
  async refreshFish(){
    const revision=this.revision;
    for(const [key,entity] of this.entities){
      if(entity.kind!=='fish')continue;
      if(!this.tank.fish.includes(entity.data)){this.dispose(entity.group);this.entities.delete(key);continue;}
      const fry=entity.data.level===1;
      if(entity.fry!==fry&&!entity.refreshing){
        entity.refreshing=true;
        try{
          const model=await makeModel(entity.item,fry);
          if(this.revision!==revision||this.entities.get(key)!==entity){this.dispose(model);continue;}
          for(const rig of entity.group.userData.rigs??[])rig.skeleton.dispose();
          for(const child of [...entity.group.children]){entity.group.remove(child);this.dispose(child);}
          entity.group.add(...[...model.children]);
          Object.assign(entity.group.userData,model.userData);entity.group.userData.entity=entity;entity.fry=fry;
        }finally{entity.refreshing=false;}
      }
      this.sizeFish(entity);
    }
  }
  sizeFish(entity){
    const adultLength=THREE.MathUtils.clamp(Number(entity.item.model?.chord_length??155)*.8,50,300);
    const length=adultLength*(entity.data.level===1?.42:Math.min(1,.62+entity.data.level*.075));
    entity.group.scale.setScalar(FISH_DISPLAY_SCALE*length/Math.max(entity.group.userData.size.x,1)*(SIZE_STEPS[4+(entity.data.sizeStep??0)]??1));
    if(entity.motion)entity.motion.model.sourceScale=entity.group.scale.x*entity.group.userData.size.x/FISH_DISPLAY_SCALE/Math.max(1,Number(entity.item.originalMotion?.adult_size??entity.group.userData.size.x));
  }
  clear(){
    if(this.backgroundFill){
      this.backgroundFill.material.uniforms.backdrop.value.dispose();
      this.dispose(this.backgroundFill);
      this.backgroundFill=null;
    }
    if(this.floorMesh){this.floorMesh.material.map?.dispose();this.dispose(this.floorMesh);this.floorMesh=null;}if(this.backgroundRoot){this.dispose(this.backgroundRoot);this.backgroundRoot=null;this.backgroundScene=null;this.backgroundCamera=null;this.backgroundFrame=null;this.backgroundCoverage=null;}for(const e of this.entities.values())this.dispose(e.group);this.entities.clear();for(const p of this.food)this.dispose(p.mesh);this.food=[];}
  dispose(group){this.scene.remove(group);for(const rig of group.userData.rigs??[])rig.skeleton.dispose();group.traverse(o=>{o.geometry?.dispose();if(o.material)o.material.dispose();});}
  async add(data,kind,revision=this.revision) {
    const baseItem=this.catalog[data.speciesId??data.itemId];if(!baseItem)return;const item=data.skin!==undefined?{...baseItem,skin:String(data.skin)}:baseItem;
    const group=await makeModel(item,kind==='fish'&&data.level===1);
    if(revision!==this.revision){this.dispose(group);return;}
    const entity={data,kind,group,item,fry:kind==='fish'&&data.level===1,animationTime:Math.random()*8};group.userData.entity=entity;
    for(const rig of group.userData.rigs??[])rig.elapsed=entity.animationTime;
    const size=group.userData.size;
    if(kind==='fish') {
      const adultLength=THREE.MathUtils.clamp(Number(item.model?.chord_length??155)*.8,50,300);
      const length=adultLength*(data.level===1?.42:Math.min(1,.62+data.level*.075));
      this.sizeFish(entity);
      group.position.set(data.x??(Math.random()-.5)*900,data.y??(Math.random()-.5)*400,Math.random()*320-100);
      const authoredClips=group.userData.rigs?.flatMap(r=>r.data.clips)??[];
      const speedFrameCount=authoredClips.find(clip=>clip.id==='6')?.tracks[0]?.times.length;
      entity.motion=createSwimmer(group.position,group.quaternion,{...item.model,motion:item.originalMotion,tankBounds:this.tankBounds,sourceScale:group.scale.x*size.x/FISH_DISPLAY_SCALE/Math.max(1,Number(item.originalMotion?.adult_size??size.x)),school_id:item.school_id,speedFrameCount,waterPushAvailable:authoredClips.some(clip=>clip.id==='9')});
      entity.phase=Math.random()*6.28;
    } else {
      group.scale.setScalar(data.scale??.3);
      group.position.set(data.x??0,(this.decorFloorY??this.floorY??-300)+(data.y??-300)+300,data.z??40);group.rotation.y=data.rotation??0;
    }
    this.entities.set(kind+':'+data.id,entity);this.scene.add(group);
    return entity;
  }
  select(entity){this.selected=entity?entity.kind+':'+entity.data.id:null;}
  setSnowfall(mode, size=this.snowSize, density=this.snowDensity){
    this.snowfall=mode??'auto';
    this.snowSize=size;
    this.snowDensity=density;
    const theme=this.catalog[this.tank?.background]?.seasonalTheme;
    const winter=theme==='Winter'||theme==='Christmas';
    this.waterEffects.setSnow(this.snowfall==='on'||(this.snowfall==='auto'&&winter),size,density);
  }
  setEffects(mode){
    this.waterEffects.setMode(mode);
    if(mode==='raytraced'){
      this.rayTracedWater??=new RayTracedWater(this.renderer);
    }else if(this.rayTracedWater){
      this.rayTracedWater.dispose();
      this.rayTracedWater=null;
    }
  }
  setMode(mode){
    if(this.dragging&&this.canvas.hasPointerCapture?.(this.dragging.pointerId))this.canvas.releasePointerCapture(this.dragging.pointerId);
    this.dragging=null;this.mode=mode;this.canvas.className=mode==='select'?'':mode;
    if(mode!=='watch'){
      this.watchFishId=null;
      this.watchFrame.set(0,0,1);
      this.canvas.parentElement.style.transform='';
    }
  }
  followFish(id){this.watchFishId=id;}
  updateWatchFrame(dt){
    const entity=this.entities.get('fish:'+this.watchFishId);
    const target=entity&&entity.data.health!=='dead'?entity:null;
    const frame=this.watchFrame, aquarium=this.canvas.parentElement;
    const zoom=target?1.55:1;
    if(!target&&frame.z===1)return;
    if(target&&this.viewWidth)this.panTo(THREE.MathUtils.damp(this.panX,target.group.position.x,3,dt));
    const point=target?this.watchProjection.copy(target.group.position).project(this.camera):null;
    const x=point?THREE.MathUtils.clamp(-point.x*zoom,1-zoom,zoom-1)*aquarium.clientWidth/2:0;
    const y=point?THREE.MathUtils.clamp(point.y*zoom,1-zoom,zoom-1)*aquarium.clientHeight/2:0;
    const t=1-Math.exp(-dt*4);
    frame.x=THREE.MathUtils.lerp(frame.x,x,t);
    frame.y=THREE.MathUtils.lerp(frame.y,y,t);
    frame.z=THREE.MathUtils.lerp(frame.z,zoom,t);
    if(!target&&Math.abs(frame.z-1)<.001){
      frame.set(0,0,1);
      aquarium.style.transform='';
    }else{
      aquarium.style.transform='translate('+frame.x+'px,'+frame.y+'px) scale('+frame.z+')';
    }
  }
  dropFood(point){
    for(let i=0;i<12;i++){
      const mesh=new THREE.Mesh(new THREE.SphereGeometry(2,5,4),new THREE.MeshBasicMaterial({color:0xc7973a}));
      mesh.position.set(point.x+(Math.random()-.5)*70,point.y+Math.random()*30,250);this.scene.add(mesh);this.food.push({mesh,age:0});
    }
    for(const e of this.entities.values())if(e.kind==='fish'&&e.data.health==='healthy')pursueFood(e.motion,point);
  }
  tick(now){
    const frameStarted=performance.now();
    const dt=Math.min((now-this.last)/1000,.05);this.last=now;
    const swimmers=[...this.entities.values()].filter(e=>e.kind==='fish'&&e.data.health!=='dead').map(e=>e.motion);
    const schoolLeaders=new Map();
    for(const swimmer of swimmers){
      if(swimmer.schoolId!==null&&!schoolLeaders.has(swimmer.schoolId))schoolLeaders.set(swimmer.schoolId,swimmer);
    }
    for(const [key,e] of this.entities){
      if(e.kind==='fish'){
        if(e.data.health==='dead'){e.group.rotation.z=Math.PI;e.group.position.y=Math.min(275,e.group.position.y+dt*8);continue;}
        stepSwimmer(e.motion,dt,swimmers,schoolLeaders.get(e.motion.schoolId));
        e.animationTime+=dt*THREE.MathUtils.clamp(.4+e.motion.speed/Math.max(.001,e.motion.cruiseSpeed)*.6,.35,1.8);
        for(const rig of e.group.userData.rigs??[]){
          stepFishRig(rig,dt,{motion:e.motion,config:e.item.originalMotion});
          e.group.updateMatrixWorld(true);
          stepOriginalSpine(rig,dt,{motion:e.motion,scale:e.group.scale.x,config:e.item.originalMotion});
        }
      }
      for(const effect of e.group.userData.particles??[]){
        const positions=effect.points.geometry.attributes.position;
        for(let i=0;i<effect.seeds.length;i++){
          const seed=effect.seeds[i],phase=(seed.phase+now*.001*seed.speed/effect.height)%1;
          positions.setXYZ(i,seed.x+Math.sin(phase*7+seed.phase*6)*effect.deviation,effect.baseY+phase*effect.height,seed.z);
        }
        positions.needsUpdate=true;effect.points.material.size=effect.baseSize*e.group.scale.x;
      }
      e.group.traverse(mesh=>{
        const shader=mesh.material?.userData.shader;
        if(shader){
          const size=e.group.userData.size;
          shader.uniforms.swimTime.value=e.kind==='fish'?e.motion.tailPhase:now*.0015;
          const flexibility=THREE.MathUtils.clamp(Number(e.item.model?.chord_flexibility??.25)*.085,.006,.045);
          shader.uniforms.waveAmount.value=e.kind==='fish'?size.x*flexibility*(e.motion.effort??.4):Math.min(7,size.y*.005);
          shader.uniforms.turnBend.value=e.kind==='fish'?e.motion.bank*4:0;
          if(shader.uniforms.waterTime){shader.uniforms.waterTime.value=this.waterEffects.elapsed;shader.uniforms.waterStrength.value=this.waterEffects.uniforms.strength.value;}
        }
        if(mesh.userData.animation&&mesh.morphTargetInfluences){
          const sample=animationSample(mesh.userData.animation,e.kind==='fish'?e.animationTime:now*.001);
          mesh.morphTargetInfluences.fill(0);
          mesh.morphTargetInfluences[sample.a]+=1-sample.mix;
          mesh.morphTargetInfluences[sample.b]+=sample.mix;
        }
        if(mesh.material)mesh.material.color.set(key===this.selected?0xffffb4:e.data.health==='sick'?0xb4bca6:0xffffff);
      });
    }
    for(let i=this.food.length-1;i>=0;i--){const p=this.food[i];p.age+=dt;p.mesh.position.y-=dt*17;if(p.age>12){this.dispose(p.mesh);this.food.splice(i,1);}}
    if(this.mode==='watch')this.updateWatchFrame(dt);
    this.waterEffects.update(dt,this.renderer.getPixelRatio());
    this.renderer.autoClear=false;
    this.rayTracedWater?.begin(this.camera,this.viewHeight,this.waterEffects.elapsed);
    this.renderer.clear();
    if(this.backgroundScene)this.renderer.render(this.backgroundScene,this.backgroundCamera);
    this.renderer.clearDepth();
    this.renderer.render(this.scene,this.camera);
    this.rayTracedWater?.composite();
    this.frameReport??={start:now,frames:0};this.frameReport.frames++;
    if(now-this.frameReport.start>=1000){
      this.canvas.dataset.gameFps=String(Math.round(this.frameReport.frames*1000/(now-this.frameReport.start)));
      this.canvas.dataset.drawCalls=String(this.renderer.info.render.calls);
      this.canvas.dataset.renderMs=(performance.now()-frameStarted).toFixed(1);
      this.frameReport={start:now,frames:0};
    }
    requestAnimationFrame(this.tick);
  }
}
