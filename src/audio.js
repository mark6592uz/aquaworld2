export const AUDIO_DEFAULTS={musicEnabled:false,effectsEnabled:true,musicVolume:.35,effectsVolume:.55,track:0};
export function audioPreferences(value={}){
  const s={...AUDIO_DEFAULTS,...value};
  for(const k of ['musicVolume','effectsVolume'])if(!Number.isFinite(s[k])||s[k]<0||s[k]>1)throw new Error('Invalid audio volume.');
  for(const k of ['musicEnabled','effectsEnabled'])if(typeof s[k]!=='boolean')throw new Error('Invalid audio setting.');
  if(!Number.isInteger(s.track)||s.track<0||s.track>100)throw new Error('Invalid music track.');
  return s;
}
export function originalAudioPaths(config){return [...new Set([...config.music.map(t=>'assets/'+t.src),...Object.values(config.effects).map(p=>'assets/'+p)])];}
export class AquariumAudio{
  constructor(config,preferences,onMessage=()=>{}){
    this.config=config;this.settings=audioPreferences(preferences);this.onMessage=onMessage;
    this.settings.track%=config.music.length;this.music=new Audio();this.music.id='aquaworld-music';this.music.preload='metadata';this.music.hidden=true;document.body.append(this.music);
    this.music.volume=this.settings.musicVolume;this.music.src='assets/'+config.music[this.settings.track].src;
    this.music.addEventListener('ended',()=>this.next());
    this.music.addEventListener('error',()=>{this.onMessage('The music could not load. Reconnect or download the offline pack.');});
    this.buffers=new Map();this.lastEffect=new Map();this.context=null;this.unlocked=false;this.backgroundPaused=false;
    document.addEventListener('pointerdown',()=>this.unlock(),{passive:true,capture:true});
    document.addEventListener('keydown',()=>this.unlock());
    document.addEventListener('visibilitychange',()=>{
      if(document.hidden){this.backgroundPaused=!this.music.paused;this.music.pause();this.context?.suspend();}
      else{this.context?.resume().catch(()=>{});if(this.backgroundPaused&&this.settings.musicEnabled)this.play().catch(()=>{});this.backgroundPaused=false;}
    });
  }
  unlock(){
    if(!this.context&&this.settings.effectsEnabled){const Context=window.AudioContext??window.webkitAudioContext;if(Context)this.context=new Context();}
    this.context?.resume().catch(()=>{});
    if(!this.unlocked){this.unlocked=true;if(this.settings.musicEnabled)this.play().catch(()=>{});}
  }
  async play(){this.settings.musicEnabled=true;this.music.volume=this.settings.musicVolume;try{await this.music.play();}catch(error){this.onMessage('Tap Play music to start the original soundtrack.');throw error;}}
  pause(){this.settings.musicEnabled=false;this.music.pause();}
  async selectTrack(index){
    if(!Number.isInteger(index)||index<0||index>=this.config.music.length)throw new Error('Unknown music track.');
    this.settings.track=index;this.music.src='assets/'+this.config.music[index].src;
    if(this.settings.musicEnabled)await this.play();
  }
  async next(){try{await this.selectTrack((this.settings.track+1)%this.config.music.length);}catch{}}
  setVolume(kind,value){if(!['music','effects'].includes(kind)||!Number.isFinite(value)||value<0||value>1)throw new Error('Invalid volume.');this.settings[kind+'Volume']=value;if(kind==='music')this.music.volume=value;}
  async effect(key){
    if(!this.settings.effectsEnabled||!this.unlocked||!this.context||document.hidden)return;
    const path=this.config.effects[key];if(!path)return;
    const now=performance.now();if(now-(this.lastEffect.get(key)??-10000)<100)return;this.lastEffect.set(key,now);
    try{
      if(!this.buffers.has(path))this.buffers.set(path,fetch('assets/'+path).then(r=>{if(!r.ok)throw new Error('Missing sound');return r.arrayBuffer();}).then(bytes=>this.context.decodeAudioData(bytes)).catch(error=>{this.buffers.delete(path);throw error;}));
      const buffer=await this.buffers.get(path),source=this.context.createBufferSource(),gain=this.context.createGain();
      source.buffer=buffer;gain.gain.value=this.settings.effectsVolume;source.connect(gain).connect(this.context.destination);source.start();
    }catch{/* A missing/offline effect must never interrupt an aquarium action. */}
  }
}
