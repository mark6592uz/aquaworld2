import { Vector3, Quaternion, Euler, Matrix4, MathUtils } from '../vendor/three.module.js';
import { SOURCE_STEP_SECONDS, SOURCE_STEP_HZ } from './aq3-clock.js';

const X=new Vector3(1,0,0);
const defaultBounds={x:525,y:240,zMin:-180,zMax:270};
const clamp=MathUtils.clamp;
const delta=new Vector3(),heading=new Vector3(),separation=new Vector3();
const schoolHeading=new Vector3(),neighborHeading=new Vector3();
const desiredQuaternion=new Quaternion(),rotation=new Euler(0,0,0,'YZX'),schoolCenter=new Vector3();

function catalogSchoolId(model) {
  // The sequel uses -1 for solitary species; zero is a real school ID.
  const raw=model.school_id??((model.school===true||model.school==='true')?model.school_key:null);
  if(raw===null||raw===undefined||typeof raw==='boolean'||String(raw).trim()==='')return null;
  const id=Number(raw);
  return Number.isInteger(id)&&id>=0?id:null;
}

export function sourceMovementProfile(model={}) {
  const source=model.motion;
  if(!source||!Number.isFinite(source.walk_speed))return null;
  const scale=Number.isFinite(model.sourceScale)&&model.sourceScale>0?model.sourceScale:1;
  return {source,scale,cruiseSpeed:source.walk_speed*scale*SOURCE_STEP_HZ};
}

function sourceRun(s,chill) {
  const m=s.model.motion,r=s.random,prefix=chill?'chill':'trip';
  const steps=Math.max(1,m[prefix+'_move_t']+m[prefix+'_move_t_rnd']*r());
  s.state='cruise';s.stateTime=steps*SOURCE_STEP_SECONDS;
  s.sourceTargetSpeed=(chill?m.chill_speed:m.walk_speed)+(chill?m.chill_speed_rnd:m.walk_speed_rnd)*r();
  s.sourceAcceleration=chill?m.chill_acc:m.walk_accel*(r()+.5);
  s.sourceNoseFrames=Math.max(0,Math.floor(steps*(m[prefix+'_nose_p']+m[prefix+'_nose_p_rnd']*r())));
}

function sourcePulse(s) {
  const m=s.model.motion,r=s.random;
  if(!s.sourceMood){
    s.sourceMood=r()*(m.chill_n_max+m.walk_n_max)<m.chill_n_max?'chill':'walk';
    s.sourceRepeats=0;
  }
  if(s.sourceRepeats<=0){
    if(s.sourceStarted)s.sourceMood=s.sourceMood==='walk'?'chill':'walk';
    const prefix=s.sourceMood==='walk'?'walk':'chill';
    s.sourceRepeats=Math.max(1,Math.round(m[prefix+'_n_min']+(m[prefix+'_n_max']-m[prefix+'_n_min'])*r()));
    s.sourceStarted=true;
  }
  s.sourceRepeats--;
  s.sourceDrift+=s.sourceNoseSpeed;s.sourceNoseSpeed=0;
  const chill=s.sourceMood==='chill';
  // This browser retains reconstructed target steering. Original pulse speeds,
  // force envelopes, durations and chill/rest weights drive that steering.
  const otherChill=(m.pref_chill_bkw??0)+(m.pref_chill_qturn??0)+(m.pref_chill_dive??0)+(m.pref_chill_turret??0);
  const rest=chill&&r()*((m.pref_chill_rest??0)+otherChill)<(m.pref_chill_rest??0);
  if(rest){
    s.state='hover';s.stateTime=Math.max(1,Math.round(m.ch_rest_t_min+(m.ch_rest_t_max-m.ch_rest_t_min)*r()))*SOURCE_STEP_SECONDS;
    s.sourceNoseFrames=0;
  }else if(!chill&&s.model.waterPushAvailable&&m.wpush_prepare_t>0){
    // AqFish.t0_Walk_Mood starts water-push preparation whenever slot 9
    // exists; this is independent of ground-walking preference.
    s.waterMode='prepare';s.sourcePrepareRemaining=m.wpush_prepare_t;
    s.waterAnimation={slot:'9',phase:0};s.sourceNoseFrames=0;
    s.state='coast';s.stateTime=m.wpush_prepare_t*SOURCE_STEP_SECONDS;
  }else sourceRun(s,chill);
}

function sourceAdvance(s) {
  const profile=sourceMovementProfile(s.model),m=profile.source;
  s.cruiseSpeed=profile.cruiseSpeed;
  s.tailPhase+=s.waveFrequency;
  if(s.tailPhase>Math.PI*2)s.tailPhase-=Math.PI*2;
  s.waveRenderAmplitude=s.waveAmplitude;
  if(s.stateTime<=0&&s.feedingTime===0)sourcePulse(s);
  const preparing=s.waterMode==='prepare';
  if(preparing){
    s.sourcePrepareRemaining=Math.max(0,s.sourcePrepareRemaining-1);
    s.stateTime=s.sourcePrepareRemaining*SOURCE_STEP_SECONDS;
    if(s.sourcePrepareRemaining===0){
      sourceRun(s,false);s.waterMode='push';s.sourceWaterPushSpeed=0;
      s.waterAnimation={slot:'9',phase:.5};
    }else s.waterAnimation={slot:'9',phase:(1-s.sourcePrepareRemaining/m.wpush_prepare_t)*.5};
  }else s.stateTime-=SOURCE_STEP_SECONDS;
  s.sourceDrift*=m.move_fade;
  if(s.feedingTime>0){
    s.sourceTargetSpeed=m.food_speed;
    s.sourceNoseFrames=Math.max(1,s.sourceNoseFrames);
    s.sourceAcceleration=m.walk_accel;
    s.state='cruise';
  }
  let moving=!preparing&&s.sourceNoseFrames>0;
  if(moving){
    s.sourceNoseSpeed=Math.min(s.sourceTargetSpeed,s.sourceNoseSpeed+s.sourceAcceleration);
    if(s.waterMode==='push')s.sourceWaterPushSpeed+=s.sourceAcceleration*.5;
  }
  const stepSpeed=s.sourceDrift+s.sourceNoseSpeed;
  if(moving&&--s.sourceNoseFrames===0){s.sourceDrift+=s.sourceNoseSpeed;s.sourceNoseSpeed=0;moving=false;}
  if(s.waterMode==='push'&&!preparing){
    if(s.sourceWaterPushSpeed>=s.sourceTargetSpeed||s.sourceNoseFrames<=0){
      s.waterMode='walk';s.waterAnimation={slot:'10'};
    }else s.waterAnimation={slot:'9',phase:(s.sourceWaterPushSpeed/s.sourceTargetSpeed+1)*.5};
  }
  if(s.state!=='hover')s.state=moving?'cruise':'coast';
  s.speed=stepSpeed*profile.scale*SOURCE_STEP_HZ;
  s.effort=moving&&m.walk_speed>0?Math.min(1,s.sourceNoseSpeed/m.walk_speed):0;
  const amp=m.wave_amp_stady+s.effort*(m.wave_amp_walk-m.wave_amp_stady);
  s.waveAmplitude=s.waveAmplitude*1.1<amp?(s.waveAmplitude===0?.25:s.waveAmplitude*1.1):Math.max(amp,s.waveAmplitude*.95);
  const frequency=m.wave_speed+s.effort*(m.wave_speed_acc-m.wave_speed);
  s.waveFrequency=frequency>s.waveFrequency*1.15?(s.waveFrequency===0?.0625:s.waveFrequency*1.15):Math.max(frequency,s.waveFrequency*.98);
}

function steerSourceFromGlass(s,forward,baseRate) {
  const bounds=s.model.tankBounds??defaultBounds;
  // Navigation adaptation for the smaller browser tank: the source speed is
  // unchanged, so turning radius and lookahead must follow body size/speed.
  const profile=sourceMovementProfile(s.model);
  const length=Math.max(20,(profile.source.adult_size??175)*profile.scale);
  const radius=Math.max(30,length*.55);
  let rate=Math.max(baseRate,s.speed/radius);
  const lookahead=Math.min(240,length*.6+s.speed*.3);
  let wallDistance=Infinity;
  for(const [axis,low,high,maxMargin] of [['x',-bounds.x,bounds.x,240],['y',-bounds.y,bounds.y,110],['z',bounds.zMin,bounds.zMax,110]]){
    const margin=clamp(length*.5+radius,60,maxMargin);
    const predicted=s.position[axis]+forward[axis]*lookahead;
    if(predicted>high-margin)heading[axis]-=3*clamp((predicted-high+margin)/margin,0,2);
    if(predicted<low+margin)heading[axis]+=3*clamp((low+margin-predicted)/margin,0,2);
    if(Math.abs(forward[axis])>1e-5){
      const distance=((forward[axis]>0?high:low)-s.position[axis])/forward[axis];
      wallDistance=Math.min(wallDistance,Math.max(0,distance));
    }
  }
  // Starting close to the glass requires a tighter gradual turn than a fish
  // already cruising in the interior; never change its authored linear speed.
  rate=Math.max(rate,s.speed*1.8/Math.max(8,wallDistance-length*.25));
  return Math.min(50,rate);
}

// Convert the exported mesh basis to the swimmer's +X forward axis.
export function fishModelTransform(model={}) {
  return new Matrix4().makeRotationY(MathUtils.degToRad(Number(model.chord_angle??180)))
    .multiply(new Matrix4().makeRotationX(-Math.PI/2));
}

export function createSwimmer(position, quaternion, model={}, random=Math.random) {
  const source=sourceMovementProfile(model);
  const swimmer={position,quaternion,model,random,schoolId:catalogSchoolId(model),target:new Vector3(),velocity:new Vector3(),
    phase:random()*Math.PI*2,tailPhase:random()*Math.PI*2,speed:0,bank:0,
    cruiseSpeed:clamp(14+Number(model.walk_speed??.2)*70,22,85),
    state:'cruise',stateTime:2+random()*5,feedingTime:0,age:0,
    speedVariation:.85+random()*.3};
  quaternion.setFromEuler(new Euler(0,random()<.5?0:Math.PI,0));
  if(source){
    Object.assign(swimmer,{cruiseSpeed:source.cruiseSpeed,sourceAccumulator:0,sourceNoseSpeed:0,sourceDrift:0,sourceNoseFrames:0,
      waveAmplitude:0,waveFrequency:0,waveRenderAmplitude:0,sourceSpeed:0,smoothedSourceSpeed:0,steadyPhase:0,stepStart:new Vector3(),
      sourceMotion:true,sourceSteps:[],navigationFidelity:'reconstructed steering with recovered source motion settings'});
    sourcePulse(swimmer);
  }
  chooseTarget(swimmer);
  return swimmer;
}

export function chooseTarget(s) {
  const bounds=s.model.tankBounds??defaultBounds;
  const r=s.random;
  const motion=s.sourceMotion?s.model.motion:null;
  const floor=motion?Math.max(0,motion.pref_walk_ground)+Math.max(0,motion.pref_walk_gnd_explore):Number(s.model.prefer_walk_floor??0);
  const walk=motion?Math.max(0,motion.pref_walk_std)+Math.max(0,motion.pref_walk_glass):Number(s.model.prefer_walk??1);
  const y=floor>0&&r()<floor/(floor+walk)?-205+r()*55:clamp(s.position.y+(r()-.5)*240,-210,220);
  // Cross the tank toward an outer lane, then pick a new depth on the return.
  // A propulsion pulse can end several times before a fish reaches this waypoint.
  const side=Math.abs(s.position.x)>bounds.x*.21?-Math.sign(s.position.x):r()<.5?-1:1;
  const outerLane=s.model.tankBounds ? .78 : .66;
  s.target.set(side*bounds.x*(outerLane+r()*.13),y,-130+r()*350);
  s.targetExpiresAt=s.age+clamp(20+3*s.position.distanceTo(s.target)/Math.max(7,s.cruiseSpeed),35,180);
}

export function pursueFood(s,point) {
  const edge=(s.model.tankBounds??defaultBounds).x-25;
  s.target.set(clamp(point.x,-edge,edge),clamp(point.y-15,-220,230),220);
  s.feedingTime=7;s.state='cruise';s.stateTime=8;
  if(s.sourceMotion&&s.waterMode==='prepare'){s.waterMode=null;s.waterAnimation=null;}
}

// Motion follows the fish's heading. It cannot slide sideways while turning.
export function stepSwimmer(s,dt,neighbours=[],leader=null) {
  if(s.sourceMotion){
    s.sourceSteps.length=0;
    s.sourceAccumulator+=clamp(dt,0,.05);
    while(s.sourceAccumulator>SOURCE_STEP_SECONDS){
      s.stepStart.copy(s.position);
      sourceAdvance(s);stepSwimmerFrame(s,SOURCE_STEP_SECONDS,neighbours,leader);s.sourceAccumulator-=SOURCE_STEP_SECONDS;
      s.sourceSpeed=s.position.distanceTo(s.stepStart)/sourceMovementProfile(s.model).scale;
      const weight=Math.min(.0625,1/Math.max(1,s.model.speedFrameCount??1));
      s.smoothedSourceSpeed=s.sourceSpeed*weight+s.smoothedSourceSpeed*(1-weight);
      s.steadyPhase=clamp(s.steadyPhase+.005-s.sourceSpeed*.008,0,1);
      s.sourceSteps.push({position:s.position.clone(),quaternion:s.quaternion.clone(),tailPhase:s.tailPhase,
        waveAmplitude:s.waveAmplitude,waveRenderAmplitude:s.waveRenderAmplitude,waveFrequency:s.waveFrequency,
        speed:s.speed,sourceSpeed:s.sourceSpeed,smoothedSourceSpeed:s.smoothedSourceSpeed,steadyPhase:s.steadyPhase,effort:s.effort,
        waterAnimation:s.waterAnimation?{...s.waterAnimation}:null});
    }
    return s;
  }
  return stepSwimmerFrame(s,dt,neighbours,leader);
}

function stepSwimmerFrame(s,dt,neighbours,leader) {
  const bounds=s.model.tankBounds??defaultBounds;
  dt=clamp(dt,0,.05);
  s.age+=dt;
  if(!s.sourceMotion)s.stateTime-=dt;
  const wasFeeding=s.feedingTime>0;
  s.feedingTime=Math.max(0,s.feedingTime-dt);
  const cruisingWithSchool=!s.feedingTime&&leader&&leader!==s&&!leader.feedingTime;
  if(!s.feedingTime&&!cruisingWithSchool){
    delta.copy(s.target).sub(s.position);
    const reachedLane=Math.abs(s.target.x)>bounds.x*.6&&Math.abs(delta.x)<(s.model.tankBounds?94:48);
    if(wasFeeding||reachedLane||delta.lengthSq()<55*55||s.age>=s.targetExpiresAt)chooseTarget(s);
  }
  if(!s.sourceMotion&&s.stateTime<=0 && s.feedingTime===0){
    const restPreference=Number(s.model.prefer_rest??.1),walkPreference=Number(s.model.prefer_walk??1);
    const rests=clamp(Number(s.model.walk_pauses??.2)+restPreference/(walkPreference+restPreference+1),0,.85);
    s.state=s.state==='cruise'&&s.random()<rests?'hover':s.state==='cruise'?'coast':'cruise';
    const pauseMin=Number(s.model.walk_pause_min??400)/1000,pauseMax=Number(s.model.walk_pause_max??1100)/1000;
    s.stateTime=s.state==='hover'?Math.max(.05,pauseMin+s.random()*Math.max(0,pauseMax-pauseMin)):s.state==='coast'?1+s.random()*1.5:3+s.random()*5;
  }
  heading.copy(cruisingWithSchool?leader.target:s.target);
  if(cruisingWithSchool){
    heading.y+=Math.sin(s.phase)*42;
    heading.z+=Math.cos(s.phase)*68;
  }
  heading.sub(s.position).normalize();
  // A shallow pitch preserves the upright posture used by real aquarium fish.
  heading.y=clamp(heading.y,-.35,.35);
  separation.set(0,0,0);
  let schoolCount=0;schoolCenter.set(0,0,0);schoolHeading.set(0,0,0);
  for(const n of neighbours){
    if(n===s)continue;
    delta.copy(s.position).sub(n.position);
    const distance=delta.length();
    const spacing=Math.max(55,Math.min(130,(Number(s.model.chord_length??155)+Number(n.model.chord_length??155))*.18));
    if(distance>0&&distance<spacing)separation.addScaledVector(delta,(spacing-distance)/(spacing*distance));
    if(s.feedingTime===0&&s.schoolId!==null&&n.schoolId===s.schoolId&&distance<230){
      schoolHeading.add(neighborHeading.copy(n.velocity).normalize());schoolCount++;
      schoolCenter.add(n.position);
    }
  }
  if(schoolCount){
    heading.addScaledVector(schoolHeading,.23/schoolCount);
    schoolCenter.multiplyScalar(1/schoolCount).sub(s.position);
    if(schoolCenter.lengthSq()>100*100)heading.addScaledVector(schoolCenter.normalize(),.14);
  }
  heading.addScaledVector(separation,1.8);
  // Turn before the glass rather than snapping or bouncing at its surface.
  const forward=X.clone().applyQuaternion(s.quaternion);
  let turnRate=s.feedingTime?1.8:1.05;
  if(s.sourceMotion)turnRate=steerSourceFromGlass(s,forward,turnRate);
  else{
  const margin=105;
  if(s.position.x>bounds.x-margin)heading.x-=2*(s.position.x-bounds.x+margin)/margin;
  if(s.position.x<-bounds.x+margin)heading.x+=2*(-bounds.x+margin-s.position.x)/margin;
  if(s.position.y>bounds.y-60)heading.y-=1.5*(s.position.y-bounds.y+60)/60;
  if(s.position.y<-bounds.y+60)heading.y+=1.5*(-bounds.y+60-s.position.y)/60;
  if(s.position.z>bounds.zMax-65)heading.z-=2*(s.position.z-bounds.zMax+65)/65;
  if(s.position.z<bounds.zMin+65)heading.z+=2*(bounds.zMin+65-s.position.z)/65;
  }
  heading.normalize();
  const yaw=Math.atan2(-heading.z,heading.x);
  // Limit the angle itself: a normalized target almost directly above/below
  // can otherwise become vertical even when heading.y was clamped earlier.
  const pitch=clamp(Math.atan2(heading.y,Math.hypot(heading.x,heading.z)),-.3,.3);
  const turning=clamp(forward.x*heading.z-forward.z*heading.x,-1,1);
  s.bank=MathUtils.damp(s.bank,-turning*.13,3,dt);
  rotation.set(s.bank,yaw,pitch,'YZX');desiredQuaternion.setFromEuler(rotation);
  s.quaternion.rotateTowards(desiredQuaternion,dt*turnRate);
  if(!s.sourceMotion){
  const feedingBoost=clamp(Number(s.model.feed_speed??1)/Math.max(.1,Number(s.model.walk_speed??.2)),1.2,2.8);
  const breathingPace=1+Math.sin(s.age*.55+s.phase)*.09+Math.sin(s.age*.19+s.phase*2)*.05;
  const targetSpeed=s.cruiseSpeed*s.speedVariation*breathingPace*(s.feedingTime?feedingBoost:s.state==='coast'?.55:s.state==='hover'?.08:1);
  s.speed=MathUtils.damp(s.speed,targetSpeed,1.8,dt);
  }
  s.velocity.copy(X).applyQuaternion(s.quaternion).multiplyScalar(s.speed);
  s.position.addScaledVector(s.velocity,dt);
  s.position.x=clamp(s.position.x,-bounds.x,bounds.x);
  s.position.y=clamp(s.position.y,-bounds.y,bounds.y);
  s.position.z=clamp(s.position.z,bounds.zMin,bounds.zMax);
  if(!s.sourceMotion){s.tailPhase+=dt*clamp(Number(s.model.muscle_frequency??.006)*1000,3,13)*
    (s.state==='hover'?.42:.6+s.speed/s.cruiseSpeed*.5);
  s.effort=MathUtils.damp(s.effort??0,s.state==='coast'?.35:s.state==='hover'?.16:clamp(s.speed/s.cruiseSpeed,.2,1.5),4,dt);
  }
  return s;
}

export function animationSample(sequence,time) {
  const total=sequence.reduce((sum,k)=>sum+k.duration,0);
  if(!sequence.length||!total)return {a:0,b:0,mix:0};
  let t=((time%total)+total)%total;
  for(let i=0;i<sequence.length;i++){
    const key=sequence[i];
    if(t<key.duration)return {a:key.frame,b:sequence[(i+1)%sequence.length].frame,mix:t/key.duration};
    t-=key.duration;
  }
  return {a:sequence[0].frame,b:sequence[0].frame,mix:0};
}
