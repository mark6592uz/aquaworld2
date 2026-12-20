let installPrompt,registration;
export const installed=()=>matchMedia('(display-mode: standalone)').matches||navigator.standalone===true;
export async function setupPlatform(onMessage){
  addEventListener('beforeinstallprompt',event=>{event.preventDefault();installPrompt=event;});
  addEventListener('appinstalled',()=>{installPrompt=null;onMessage('AquaWorld Online installed.');});
  addEventListener('offline',()=>onMessage('Offline play: previously downloaded fish and decorations remain available.'));
  if('serviceWorker' in navigator&&isSecureContext){
    try{registration=await navigator.serviceWorker.register('sw.js');
      registration.addEventListener('updatefound',()=>{const worker=registration.installing;worker?.addEventListener('statechange',()=>{if(worker.state==='installed'&&navigator.serviceWorker.controller)onMessage('An update is ready. Apply it from Settings when you finish playing.');});});
    }catch{onMessage('Offline installation is unavailable in this browser. Online play still works.');}
  }
}
export async function installGame(){
  if(!installPrompt)return false;
  const prompt=installPrompt;installPrompt=null;await prompt.prompt();return (await prompt.userChoice).outcome==='accepted';
}
export function updateReady(){return !!registration?.waiting;}
export function applyUpdate(){
  if(!registration?.waiting)return false;
  // This is an explicit player action, so an update never interrupts a purchase.
  navigator.serviceWorker.addEventListener('controllerchange',()=>location.reload(),{once:true});
  registration.waiting.postMessage({type:'ACTIVATE'});return true;
}
export function offlineAssetPaths(items,extras=[]){
  const paths=new Set(['assets/catalog-coverage.json','assets/ui/original.css','assets/ui/atlas.png','assets/ui/atlas2_1.png',...extras]);
  for(const item of items){
    if(item.developerContent)continue;
    paths.add('assets/'+item.preview);
    for(const part of item.parts??[]){if(item.kind==='background'&&item.sourceSha256&&!part.role.startsWith('part0_'))continue;paths.add('assets/'+part.mesh);if(part.rig)paths.add('assets/'+part.rig);for(const frame of part.frames??[])paths.add('assets/'+frame);}
    for(const skin of item.skins??[])for(const [key,file] of Object.entries(skin))if(key!=='parsys'&&!key.startsWith('_')&&!key.startsWith('chrome')&&/\.(jpg|jpeg|png|webp)$/i.test(file))paths.add('assets/'+item.folder+file);
    for(const paint of item.paints??[])if(paint.image)paths.add('assets/'+item.folder+paint.image);
    for(const effect of item.effects??[])if(effect.imagePath)paths.add('assets/'+effect.imagePath);
  }
  return [...paths];
}
export async function downloadOffline(items,onProgress,signal,extras=[]){
  if(!('serviceWorker' in navigator)||!navigator.serviceWorker.controller)throw new Error('Offline support is still starting. Reload once, then try again.');
  const name=await new Promise((resolve,reject)=>{const channel=new MessageChannel(),timer=setTimeout(()=>reject(new Error('Offline support did not respond. Reload and try again.')),5000);channel.port1.onmessage=event=>{clearTimeout(timer);resolve(event.data);};navigator.serviceWorker.controller.postMessage({type:'CACHE_NAME'},[channel.port2]);});
  const cache=await caches.open(name);
  const manifestResponse=await fetch('assets/offline-assets.json',{signal});if(!manifestResponse.ok||manifestResponse.redirected)throw new Error('Offline manifest unavailable. Reconnect and reload.');const manifest=await manifestResponse.json();if(!Array.isArray(manifest)||manifest.some(p=>typeof p!=='string'||!p.startsWith('assets/')||p.includes('..')))throw new Error('Invalid offline asset manifest.');const paths=[...new Set([...offlineAssetPaths(items,extras),...manifest])];let index=0,done=0,failed=0;
  const worker=async()=>{while(index<paths.length){if(signal?.aborted)throw new DOMException('Download paused','AbortError');const path=paths[index++];try{const r=await fetch(path,{signal});if(!r.ok||r.redirected)throw new Error('Asset unavailable');await cache.put(path,r);}catch(error){if(signal?.aborted)throw error;failed++;}onProgress(++done,paths.length,failed);}};
  await Promise.all(Array.from({length:4},worker));
  if(failed)throw new Error(`${failed} files could not be downloaded. Reconnect and retry; completed files are kept.`);
  return paths.length;
}
