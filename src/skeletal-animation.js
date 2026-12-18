import * as THREE from '../vendor/three.module.js';
import {SOURCE_STEP_HZ} from './aq3-clock.js';

// Rig files contain recovered local bind transforms and inverse bind matrices.
// Keep one skeleton per fish instance, shared by all of that fish's mesh parts.
export function createFishRig(data, basis=new THREE.Matrix4()) {
  const inverseBasis=basis.clone().invert();
  const convert=values=>new THREE.Matrix4().fromArray(values).premultiply(basis).multiply(inverseBasis);
  const bones=data.bones.map((entry,index)=>{
    const bone=new THREE.Bone();bone.name=`aq_bone_${index}`;
    convert(entry.bindMatrix).decompose(bone.position,bone.quaternion,bone.scale);
    return bone;
  });
  const container=new THREE.Group();container.name='original_fish_rig';
  data.bones.forEach((entry,index)=>{
    if(entry.parent>=0)bones[entry.parent].add(bones[index]);else container.add(bones[index]);
  });
  container.updateMatrixWorld(true);
  const skeleton=new THREE.Skeleton(bones,data.bones.map(entry=>convert(entry.inverseBindMatrix)));
  const rest=bones.map(bone=>({position:bone.position.clone(),quaternion:bone.quaternion.clone(),scale:bone.scale.clone()}));
  const basisQuaternion=new THREE.Quaternion().setFromRotationMatrix(basis);
  return {data,bones,container,skeleton,rest,basis,inverseBasis,basisQuaternion,inverseBasisQuaternion:basisQuaternion.clone().conjugate(),elapsed:0};
}

export function bindFishMesh(mesh,model,rig) {
  if(!model.skinIndices||!model.skinWeights)return false;
  const count=mesh.geometry.attributes.position.count*4;
  if(model.skinIndices.length!==count||model.skinWeights.length!==count)throw new Error('Fish skin data does not match its vertices.');
  mesh.geometry.setAttribute('skinIndex',new THREE.Uint16BufferAttribute(model.skinIndices,4));
  mesh.geometry.setAttribute('skinWeight',new THREE.Float32BufferAttribute(model.skinWeights,4));
  // AQ3 includes authored signed weights on some species. Three's absolute-
  // weight normalizer would alter those; retain the original affine weights.
  mesh.bind(rig.skeleton,new THREE.Matrix4());
  // Animated fins can move outside the static mesh bounds.
  mesh.frustumCulled=false;
  return true;
}

function interval(times,time) {
  if(time<=times[0])return [0,0,0];
  const last=times.length-1;if(time>=times[last])return [last,last,0];
  let low=0,high=last;while(high-low>1){const middle=(low+high)>>1;if(times[middle]<=time)low=middle;else high=middle;}
  return [low,high,(time-times[low])/(times[high]-times[low])];
}

const qa=new THREE.Quaternion(),qb=new THREE.Quaternion(),sample=new THREE.Vector3(),sampleB=new THREE.Vector3();
export function sourceClipTime(clip,phase,{cyclic=false}={}) {
  const times=clip.tracks[0]?.times??[0],last=times.length-1;
  phase=cyclic?phase-Math.floor(phase):THREE.MathUtils.clamp(phase,0,1);
  const frameTimes=clip.sourceFrameTimes;
  let frame=phase*(cyclic?times.length:last);
  if(frameTimes?.length>1){
    const end=frameTimes.at(cyclic?-1:-2),target=phase*end;
    let low=-1,high=frameTimes.length;
    while(high-low>1){const middle=(low+high)>>1;if(target<=frameTimes[middle])high=middle;else low=middle;}
    if(high>=frameTimes.length)high=frameTimes.length-1;
    const left=low<0?0:frameTimes[low],right=frameTimes[high];
    frame=high+(right===left?0:(target-left)/(right-left));
    if(frame>=frameTimes.length)frame=0;
  }
  return times[0]+frame*(times.length>1?(times[last]-times[0])/last:0);
}
export function originalQuaternionSample(a,b,mix,target=new THREE.Quaternion()){
  const signedMix=(a.w-b.w)**2>2?-mix:mix,keep=1-mix;
  // Mat43f.let_quat consumes the component-linear result without normalization.
  return target.set(a.x*keep+b.x*signedMix,a.y*keep+b.y*signedMix,a.z*keep+b.z*signedMix,a.w*keep+b.w*signedMix);
}
export function originalLayerPhases(rig,dt,{motion,config=rig.data.sourceConfig,random=Math.random}={}) {
  const state=rig.layerState??={fins:rig.elapsed%1,breath:rig.elapsed%1,loop:rig.elapsed%1,eyes:0,eyeWait:0,steady:0};
  const stepHz=Number(motion?.model?.sourceStepHz??rig.data.sourceStepHz??SOURCE_STEP_HZ);
  const sourceSpeed=Math.max(0,motion?.sourceSpeed??((motion?.speed??0)/Math.max(.000001,(motion?.model?.sourceScale??1)*stepHz)));
  const feeding=(motion?.feedingTime??0)>0;
  const frac=value=>value-Math.floor(value);
  // Scene3d.render_Fish_Shadow advances fins in milliseconds, while Sk3d.parse
  // converts serialized fpms into cycles/second by multiplying it by 1000.
  const fins=rig.data.clips.find(clip=>clip.id==='1');
  const finRate=(feeding?config.fins_acc_speed:config.fins_speed)??0;
  state.fins=frac(state.fins+dt*1000*Number(finRate));
  const breath=rig.data.clips.find(clip=>clip.id==='2');
  if(breath)state.breath=frac(state.breath+dt*Math.abs(Number(breath.sourceFpms??0))*1000);
  const loop=rig.data.clips.find(clip=>clip.id==='0');
  if(loop)state.loop=frac(state.loop+dt*Math.abs(Number(loop.sourceFpms))*1000);
  const eye=rig.data.clips.find(clip=>clip.id==='5');
  if(eye?.sourceFpms){
    state.eyeWait-=dt*1000;
    if(state.eyeWait<0){const count=eye.tracks[0]?.times.length??1;state.eyes=Math.floor(random()*count)/count;state.eyeWait=300/(Math.abs(eye.sourceFpms)*1000)*(random()+1);}
  }
  state.steady=motion?.steadyPhase??THREE.MathUtils.clamp(state.steady+dt*stepHz*(.005-sourceSpeed*.008),0,1);
  const phases={'0':state.loop,'1':state.fins,'2':state.breath,'4':state.steady,'5':state.eyes,'6':THREE.MathUtils.clamp((motion?.smoothedSourceSpeed??sourceSpeed)/Math.max(.000001,Number(config.walk_speed??0)+Number(config.walk_speed_rnd??0)),0,1)};
  // The original bite layer follows distance to food. Local feeding supplies
  // the target because the original server's meal/AI state is not connected.
  if(feeding&&motion.target&&motion.position)phases['3']=THREE.MathUtils.clamp(1-motion.position.distanceTo(motion.target)/Math.max(.001,Number(config.anim_eat_d??4)*(motion.model.sourceScale??1)),0,1);
  const water=motion?.waterAnimation,waterSlot=water&&rig.data.clips.some(clip=>clip.id===String(water.slot))?String(water.slot):null;
  if(waterSlot!==state.waterSlot)state.waterLoop=0;
  state.waterSlot=waterSlot;
  if(waterSlot==='9')phases['9']=THREE.MathUtils.clamp(water.phase??0,0,1);
  if(waterSlot==='10'){
    const clip=rig.data.clips.find(clip=>clip.id==='10');
    state.waterLoop=frac((state.waterLoop??0)+dt*Math.abs(clip.sourceFpms??0)*1000);
    phases['10']=water.phase??state.waterLoop;
  }
  const clips=rig.data.clips.filter(clip=>Number(clip.id)<=6&&(clip.id!=='3'||feeding)).map(clip=>clip.id);
  if(waterSlot)clips.push(waterSlot);
  return {phases,waterSlot,cyclicSlots:['0','1','2','5','8','10'],clips};
}

export function stepFishRig(rig,dt,{clips,rate=1,phases={},cyclicSlots=[],motion,config=rig.data.sourceConfig}={}) {
  rig.elapsed+=dt*rate;
  if(config){
    const original=originalLayerPhases(rig,dt,{motion,config});phases=original.phases;clips=original.clips;cyclicSlots=original.cyclicSlots;
    if(original.waterSlot!==rig.appliedWaterSlot){
      const affected=new Set(rig.data.clips.filter(clip=>clip.id===original.waterSlot||clip.id===rig.appliedWaterSlot).flatMap(clip=>clip.tracks.map(track=>track.bone)));
      rig.waterTransition=affected.size?{remaining:.5,previous:new Map([...affected].map(index=>{const bone=rig.authoredPose?.[index]??rig.bones[index];return[index,{position:bone.position.clone(),quaternion:bone.quaternion.clone(),scale:bone.scale.clone()}];}))}:null;
      rig.appliedWaterSlot=original.waterSlot;
    }
  }
  rig.bones.forEach((bone,index)=>{const rest=rig.rest[index];bone.position.copy(rest.position);bone.quaternion.copy(rest.quaternion);bone.scale.copy(rest.scale);});
  const active=clips??rig.data.defaultClips??rig.data.clips?.map(clip=>clip.id)??[];
  for(const clip of rig.data.clips??[]){
    if(!active.includes(clip.id)||!clip.duration)continue;
    const cyclic=cyclicSlots.includes(clip.id);
    const time=phases[clip.id]===undefined?rig.elapsed%clip.duration:sourceClipTime(clip,phases[clip.id],{cyclic});
    for(const track of clip.tracks){
      const bone=rig.bones[track.bone];if(!bone||!track.times.length)continue;
      const last=track.times.length-1,step=last>0?(track.times[last]-track.times[0])/last:0;
      const [a,b,mix]=cyclic&&time>track.times[last]&&step>0?[last,0,(time-track.times[last])/step]:interval(track.times,time);
      if(track.quaternions){
        qa.fromArray(track.quaternions,a*4);qb.fromArray(track.quaternions,b*4);originalQuaternionSample(qa,qb,mix,qa);
        bone.quaternion.copy(qa).premultiply(rig.basisQuaternion).multiply(rig.inverseBasisQuaternion);
      }
      if(track.positions){sample.fromArray(track.positions,a*3).lerp(sampleB.fromArray(track.positions,b*3),mix).applyMatrix4(rig.basis);bone.position.copy(sample);}
      if(track.scales)bone.scale.fromArray(track.scales,a*3).lerp(sampleB.fromArray(track.scales,b*3),mix);
    }
  }
  if(rig.waterTransition?.remaining>0){
    const transition=rig.waterTransition,next=Math.max(0,transition.remaining-dt),keep=next/transition.remaining;
    for(const [index,previous] of transition.previous){
      const bone=rig.bones[index],q=bone.quaternion,p=previous.quaternion;
      bone.position.lerp(previous.position,keep);bone.scale.lerp(previous.scale,keep);
      q.set(q.x*(1-keep)+p.x*keep,q.y*(1-keep)+p.y*keep,q.z*(1-keep)+p.z*keep,q.w*(1-keep)+p.w*keep);
      previous.position.copy(bone.position);previous.quaternion.copy(q);previous.scale.copy(bone.scale);
    }
    transition.remaining=next;
  }
  rig.authoredPose??=rig.bones.map(bone=>({position:bone.position.clone(),quaternion:bone.quaternion.clone(),scale:bone.scale.clone()}));
  rig.bones.forEach((bone,index)=>{const pose=rig.authoredPose[index];pose.position.copy(bone.position);pose.quaternion.copy(bone.quaternion);pose.scale.copy(bone.scale);});
  rig.container.updateMatrixWorld(true);
  rig.skeleton.update();
}
