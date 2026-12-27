const VERSION='aquaworld2-prismatic-pet-v1';
const SHELL=['assets/imported-fish/catalog.json','assets/halloween-decor/catalog.json','assets/vehicle-decor/catalog.json','assets/claw-decor/catalog.json','assets/offline-assets.json','assets/icons/aquaworld-online-splash.jpg',"sequel-ui.css", "src/volume.js", "assets/sequel-ui/mode1arrow.png", "assets/sequel-ui/mode5feed.png", "assets/sequel-ui/mode3catch.png", "assets/sequel-ui/mode4sponge.png", "assets/sequel-ui/btn_shop.png", "assets/sequel-ui/btn_feed.png", "assets/sequel-ui/btn_catch.png", "assets/sequel-ui/btn_chest.png", "assets/sequel-ui/btn_gift.png", "assets/sequel-ui/camera_icon.png", "assets/sequel-ui/camera_icon_hl.png", "assets/sequel-ui/Icon_GearWheels.png", "assets/sequel-ui/Icon_GearWheels_hl.png", "assets/sequel-ui/fullscreen.png", "assets/sequel-ui/fullscreen_off.png", "assets/sequel-ui/price_coins.png", "assets/sequel-ui/price_diamond.png", "assets/sequel-ui/xpstar_icon.png", "assets/sequel-ui/dice_icon.png", "assets/sequel-ui/dice_icon_hl.png", "assets/sequel-ui/cup1.png", "assets/sequel-ui/btn_pill.png", "assets/sequel-ui/Icon_PictoIcon_Close01.png", "assets/sequel-ui/button_info_blue.png", "assets/sequel-ui/adm.png", "assets/sequel-ui/btn_cw.png", "assets/sequel-ui/btn_ccw.png", "assets/sequel-ui/btn_fishmax.png", "assets/sequel-ui/btn_fishmin.png", "assets/sequel-ui/btn_bring.png", "assets/sequel-ui/btn_clock02.png", "assets/sequel-ui/round_list.png",'./','index.html','style.css','manifest.webmanifest','src/app.js','src/community.js','src/renderer.js','src/background-fit.js','src/water-effects.js','src/swimming.js','src/skeletal-animation.js','src/aq3-spine.js','src/aq3-clock.js','src/fish-meshes.js','src/simulation.js','src/admin.js','src/biology.js','src/environment.js','src/experiments.js','src/environment-panels.js','src/achievements.js','src/platform.js','src/audio.js','src/picture.js','src/original-icons.js','src/store.js','src/decor-edit.js','src/catalog.js','src/content.js','src/content-manager.js','src/rewards.js','src/reward-panels.js','vendor/three.module.js','assets/catalog.json','assets/rules.json','assets/en.json','assets/audio.json','assets/store-status.json','assets/sequel-rules.json','assets/announcements.json','assets/ui/original.css','assets/ui/atlas.png','assets/ui/atlas2_1.png','assets/icons/icon-192.png','assets/icons/icon-512.png'];
self.addEventListener('install',event=>event.waitUntil((async()=>{
  const cache=await caches.open(VERSION);
  // Never store a private host's redirected login response as the game shell.
  for(const path of SHELL){const response=await fetch(new Request(new URL(path,self.registration.scope),{cache:'reload'}));if(!response.ok||response.redirected)throw new Error('Game shell unavailable: '+path);await cache.put(path,response);}
})()));
self.addEventListener('activate',event=>event.waitUntil((async()=>{
  for(const name of await caches.keys())if(name.startsWith('aquaworld2-')&&name!==VERSION)await caches.delete(name);
  await self.clients.claim();
})()));
self.addEventListener('message',event=>{if(event.data?.type==='ACTIVATE')self.skipWaiting();if(event.data?.type==='CACHE_NAME')event.ports[0]?.postMessage(VERSION);});
self.addEventListener('fetch',event=>{
  const request=event.request,url=new URL(request.url),base=new URL(self.registration.scope);
  if(request.method!=='GET'||url.origin!==base.origin)return;
  const path=url.pathname.slice(base.pathname.length),navigation=request.mode==='navigate'&&(path===''||path==='index.html');
  const asset=/^(assets|src|vendor)\//.test(path)||['style.css','sequel-ui.css','manifest.webmanifest'].includes(path);
  if(!navigation&&!asset)return;
  event.respondWith((async()=>{
    const cache=await caches.open(VERSION);
    const dynamicAsset=path.endsWith('/catalog.json')||path==='assets/announcements.json';
    const cacheKey=dynamicAsset?new Request(new URL(path,self.registration.scope)):request;
    // Binary models/textures are cached on first use. Code and navigation stay fresh.
    if(path.startsWith('assets/')&&!dynamicAsset&&!['assets/en.json','assets/rules.json'].includes(path)){
      const hit=await cache.match(cacheKey);if(hit)return hit;
    }
    try{
      const response=await fetch(request);
      if(response.ok&&!response.redirected&&response.type==='basic')event.waitUntil(cache.put(cacheKey,response.clone()).catch(()=>{}));
      return response;
    }catch(error){
      const hit=await cache.match(cacheKey)||(navigation?await cache.match('./'):null);
      if(hit)return hit;
      return new Response('This item has not been downloaded for offline play. Reconnect or download the offline game pack in Settings.',{status:503,headers:{'Content-Type':'text/plain'}});
    }
  })());
});
