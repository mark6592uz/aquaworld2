import {Vector3,Matrix4,Quaternion} from '../vendor/three.module.js';
import {SOURCE_STEP_SECONDS} from './aq3-clock.js';

// Numeric rope, wave and segment-normalization equations recovered from
// Spine.on_step / wave / normalize in the public Unity WebGL client.
// Navigation supplies the moving head; authored TRS tracks remain separate.
const gameBasis=new Matrix4().set(1,0,0,0,0,0,1,0,0,-1,0,0,0,0,0,1);
const gameInverse=gameBasis.clone().invert();
const exportBasis=new Matrix4().set(0,0,-1,0,1,0,0,0,0,1,0,0,0,0,0,1);
const SOURCE_STEP=SOURCE_STEP_SECONDS;
const v=()=>new Vector3();
const excess=e=>e<.5?2*e*e:e;
const upright=new Vector3(0,0,-1);
export function uprightSpineDirection(tangent,target=new Vector3()) {
  const direction=tangent.clone().normalize();
  target.copy(upright).addScaledVector(direction,-upright.dot(direction));
  if(target.lengthSq()<1e-8)target.set(0,-1,0);
  return target.normalize();
}
export function createOriginalSpine(config,length,head=new Vector3(),direction=new Vector3(0,0,1)) {
  const count=config.horiz_flex?.length??config.vert_flex?.length??0;
  if(count<2)return null;
  const s={config,segment:length/(count-1),rope:Array.from({length:count},v),velocity:Array.from({length:count},v),joints:Array.from({length:count},v),up:new Vector3(0,0,-1),phase:0,amplitude:0,frequency:0,roll:0,ground:Infinity};
  const dir=direction.clone().normalize();
  s.rope.forEach((p,i)=>p.copy(head).addScaledVector(dir,i*s.segment));
  s.joints.forEach((p,i)=>p.copy(s.rope[i]));
  return s;
}

export function originalSpineStep(s) {
  const {config:c,rope:r,velocity:vel,segment:L}=s;
  s.up.normalize();
  const d=v(),old=v(),curve=v(),parallel=v(),perpendicular=v();
  for(let i=1;i<r.length;i++){
    old.copy(r[i]);d.copy(r[i]).sub(r[i-1]).add(vel[i]);if(d.lengthSq())d.setLength(L);
    if(i>=2){
      curve.copy(r[i-1]).sub(r[i-2]).sub(d);
      parallel.copy(s.up).multiplyScalar(curve.dot(s.up));perpendicular.copy(curve).sub(parallel);
      const h=perpendicular.length()/L,he=h-Number(c.horiz_flex?.[i-1]??0);
      if(he>0&&h)d.addScaledVector(perpendicular,excess(he)*Number(c.flex_k??1)/h);
      const z=parallel.length()/L,ze=z-Number(c.vert_flex?.[i-1]??0);
      if(ze>0&&z)d.addScaledVector(parallel,excess(ze)*Number(c.flex_k??1)/z);
    }
    r[i].copy(r[i-1]).add(d);
    if(r[i].z>s.ground)r[i].z=r[i].z*.875+s.ground*.125;
    vel[i].copy(r[i]).sub(old).multiplyScalar(Number(c.inertia??0));vel[i].z+=Number(c.gravity??0);
  }
  // Keep the dorsal direction perpendicular to the first rope segment.
  const first=d.copy(r[1]).sub(r[0]),side=v().crossVectors(first,s.up);
  const corrected=v().crossVectors(side,first);
  if(corrected.lengthSq()){
    corrected.normalize();s.roll=s.roll*.99+Number(c.dorsal_roll??0)*.01;
    const z=-corrected.z;s.up.copy(corrected);s.up.z+=s.dorsalZ??0;
    if(z>0&&side.lengthSq())s.up.addScaledVector(side.normalize(),z*s.roll);
  }
}

export function originalSpineWave(s,phase,amplitude) {
  const {rope:r,joints:j,config:c}=s;let direction=v();
  for(let i=0;i<r.length;i++){
    if(i+1<r.length)direction.copy(r[i+1]).sub(r[i]);
    const lateral=c.muscle_dir?s.up.clone():v().crossVectors(direction,s.up);
    if(lateral.lengthSq())lateral.setLength(Math.sin(phase)*Number(c.wave_amp?.[i]??0)*amplitude);
    j[i].copy(r[i]).add(lateral);phase-=Number(c.wave_step?.[i]??0);
  }
  for(let i=1;i<j.length;i++){
    const d=v().copy(j[i]).sub(j[i-1]);if(d.lengthSq())d.setLength(s.segment);j[i].copy(j[i-1]).add(d);
  }
}

function growWave(current,target,grow,decay,seed){
  if(target>current*grow)return current===0?seed:current*grow;
  return Math.max(target,current*decay);
}

// The wrapper works in the original game's Z-down world, converting through
// the recovered model basis only at its boundary. It does not modify meshes.
export function stepOriginalSpine(rig,dt,{motion,scale=1,config=rig.data.sourceConfig}={}){
  if(!config||!motion||!rig.data.bones.some(b=>b.spineCoordinate>=0))return false;
  const referenceMotion=motion.sourceSteps?.[0]??motion;
  const root=new Matrix4().compose(referenceMotion.position,referenceMotion.quaternion,new Vector3(scale,scale,scale));
  const sourceToGame=gameBasis.clone().multiply(root).multiply(rig.basis);
  let state=rig.originalSpine;
  // Growth and content-editor size changes alter the physical rope as well as
  // the visual mesh. Recreate its rest chain at the new size; retain wave time.
  const previousPhase=state?.sim.phase??0;
  if(state&&Math.abs(state.scale-scale)>Math.max(1e-9,Math.abs(scale)*1e-7))state=null;
  if(!state){
    const entries=rig.data.bones.map((b,index)=>({...b,index})).filter(b=>b.spineCoordinate>=0).sort((a,b)=>a.spineCoordinate-b.spineCoordinate);
    const restMatrices=new Map();
    const restMatrix=index=>{
      if(restMatrices.has(index))return restMatrices.get(index);
      const entry=rig.data.bones[index],m=new Matrix4().fromArray(entry.bindMatrix);
      if(entry.parent>=0)m.premultiply(restMatrix(entry.parent));restMatrices.set(index,m);return m;
    };
    const first=entries.find(entry=>entry.parent<0)??entries[0],last=entries.at(-1),firstPoint=v().setFromMatrixPosition(restMatrix(first.index)),lastPoint=v().setFromMatrixPosition(restMatrix(last.index));
    const sourceStep=lastPoint.clone().sub(firstPoint).divideScalar(last.spineCoordinate-first.spineCoordinate);
    const sourceHead=firstPoint.clone().addScaledVector(sourceStep,-first.spineCoordinate),sourceTail=sourceHead.clone().addScaledVector(sourceStep,(config.horiz_flex?.length??10)-1);
    const head=sourceHead.clone().applyMatrix4(sourceToGame),tail=sourceTail.clone().applyMatrix4(sourceToGame);
    const simScale=head.distanceTo(tail)/Math.max(Number(config.adult_size??175),1);
    const sim=createOriginalSpine({...config,gravity:Number(config.gravity??0)*simScale},head.distanceTo(tail),head,tail.clone().sub(head));if(!sim)return false;
    const restZ=tail.clone().sub(head).normalize(),restX=v().crossVectors(restZ,sim.up).normalize(),restY=v().crossVectors(restX,restZ).normalize();
    const bindCorrections=new Map(entries.map(entry=>{
      const ideal=sourceHead.clone().addScaledVector(sourceStep,entry.spineCoordinate).applyMatrix4(sourceToGame);
      const frame=new Matrix4().makeBasis(restX,restY,restZ).scale(new Vector3(scale,scale,scale)).setPosition(ideal);
      const authored=sourceToGame.clone().multiply(restMatrix(entry.index)).multiply(exportBasis);
      return [entry.index,frame.invert().multiply(authored)];
    }));
    sim.phase=Number.isFinite(motion.tailPhase)?motion.tailPhase:previousPhase;
    state=rig.originalSpine={sim,entries,sourceHead,bindCorrections,scale,accumulator:0,previousMatrices:new Map(),simScale};
  }
  const {sim,entries}=state;
  let sourceSteps=motion.sourceSteps;
  if(!Array.isArray(sourceSteps)){
    sourceSteps=[];state.accumulator=Math.min(state.accumulator+dt,6*SOURCE_STEP);
    while(state.accumulator>SOURCE_STEP){sourceSteps.push(motion);state.accumulator-=SOURCE_STEP;}
  }
  for(const sourceStep of sourceSteps){
    const frame=gameBasis.clone().multiply(new Matrix4().compose(sourceStep.position,sourceStep.quaternion,new Vector3(scale,scale,scale))).multiply(rig.basis);
    const head=state.sourceHead.clone().applyMatrix4(frame);
    sim.rope[0].copy(head);
    originalSpineStep(sim);
    // The aquarium keeps fish upright. Do not accumulate the original
    // player's free-roll dynamics in this renderer's different world basis.
    uprightSpineDirection(sim.rope[1].clone().sub(sim.rope[0]),sim.up);
    const effort=Math.max(0,Math.min(1.5,(sourceStep.speed??0)/Math.max(motion.cruiseSpeed??1,.001)));
    if(Number.isFinite(sourceStep.waveAmplitude)&&Number.isFinite(sourceStep.tailPhase)){
      sim.amplitude=Number(sourceStep.waveRenderAmplitude??sourceStep.waveAmplitude)*state.simScale;
      sim.frequency=Number(sourceStep.waveFrequency??0);sim.phase=sourceStep.tailPhase;
    }else{
      const ratio=Math.max(0,Math.min(1,effort));
      const targetAmp=(Number(config.wave_amp_stady??0)+(Number(config.wave_amp_walk??0)-Number(config.wave_amp_stady??0))*ratio)*state.simScale;
      const targetFrequency=Number(config.wave_speed??0)+(Number(config.wave_speed_acc??0)-Number(config.wave_speed??0))*ratio;
      sim.phase=(sim.phase+sim.frequency)%(Math.PI*2);
      sim.amplitude=growWave(sim.amplitude,targetAmp,1.1,.95,.25*state.simScale);
      sim.frequency=growWave(sim.frequency,targetFrequency,1.15,.98,.0625);
    }
    originalSpineWave(sim,sim.phase,sim.amplitude);
  }
  rig.container.updateMatrixWorld(true);
  const originals=entries.map(entry=>{
    const t=Math.max(0,Math.min(sim.joints.length-1.00001,entry.spineCoordinate)),i=Math.floor(t);
    return sim.joints[i].clone().lerp(sim.joints[Math.min(i+1,sim.joints.length-1)],t-i);
  });
  const targets=new Map();
  for(let n=0;n<entries.length;n++){
    const entry=entries[n],next=entries.findIndex((b,i)=>i>n&&b.parent===entry.index&&b.spineCoordinate>entry.spineCoordinate);
    if(next<0)continue;
    const z=originals[next].clone().sub(originals[n]);if(!z.lengthSq())continue;z.normalize();
    const desired=uprightSpineDirection(z);
    // The exported (-z,x,y) basis includes a reflection. Keep it here as
    // well, so a straight resting spine retains the original bind pose.
    const x=v().crossVectors(z,desired).normalize(),y=v().crossVectors(x,z).normalize();
    const matrix=new Matrix4().makeBasis(x,y,z);matrix.scale(new Vector3(scale,scale,scale));matrix.setPosition(originals[n]);
    const target=gameInverse.clone().multiply(matrix).multiply(state.bindCorrections.get(entry.index)).multiply(exportBasis.clone().invert()).multiply(rig.inverseBasis);
    // SkPose's soft-bind branch composes the authored local rotation with its
    // external spine matrix. Stiff spine bones use the external matrix alone.
    if(entry.sourceFlag){
      const delta=rig.rest[entry.index].quaternion.clone().invert().multiply(rig.bones[entry.index].quaternion);
      target.multiply(new Matrix4().makeRotationFromQuaternion(delta));
    }
    targets.set(entry.index,target);
  }
  // Parent-before-child conversion keeps the original local hierarchy intact.
  const worlds=new Map();
  const world=index=>{
    if(worlds.has(index))return worlds.get(index);
    const entry=rig.data.bones[index],bone=rig.bones[index];
    const matrix=targets.get(index)??(entry.parent>=0?world(entry.parent):rig.container.matrixWorld).clone().multiply(bone.matrix);
    worlds.set(index,matrix);return matrix;
  };
  for(const [index,target] of targets){
    const entry=rig.data.bones[index],parent=entry.parent>=0?world(entry.parent):rig.container.matrixWorld;
    parent.clone().invert().multiply(target).decompose(rig.bones[index].position,rig.bones[index].quaternion,rig.bones[index].scale);
  }
  rig.container.updateMatrixWorld(true);
  rig.skeleton.update();return true;
}
