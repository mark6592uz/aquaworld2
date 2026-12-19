import * as THREE from '../vendor/three.module.js';

// A drifting, warped grid approximates light focused by overlapping surface waves.
export const causticGLSL = `
  float aquariumCaustic(vec2 p, float t) {
    vec2 q = p + 0.55 * sin(p.yx * vec2(0.81, 1.22) + t * vec2(0.69, -0.53));
    float a = sin(q.x + 0.58 * sin(q.y * 0.9 - t * 0.85) + t * 0.37);
    float b = sin(q.y + 0.62 * sin(q.x * 0.82 + t * 0.66) - t * 0.44);
    float filament = 1.0 - smoothstep(0.025, 0.28, abs(a * b));
    float flicker = 0.65 + 0.35 * sin(q.x * 0.61 - q.y * 0.42 + t * 1.4);
    return filament * flicker;
  }
`;

// A small, fixed particle pool: no new geometry or objects during animation.
export class WaterEffects {
  constructor(scene,camera,{lowPower=false,reducedMotion=false}={}){
    this.reducedMotion=reducedMotion;this.elapsed=0;this.mode='natural';
    this.uniforms={time:{value:0},strength:{value:1}};
    this.light=new THREE.Mesh(new THREE.PlaneGeometry(2,2),new THREE.ShaderMaterial({
      uniforms:this.uniforms,transparent:true,depthWrite:false,depthTest:false,
      vertexShader:`varying vec2 waterUV;void main(){waterUV=uv;gl_Position=vec4(position.xy,0.999,1.0);}`,
      fragmentShader:`varying vec2 waterUV;uniform float time;uniform float strength;
        ${causticGLSL}
        void main(){
          vec2 p=waterUV;float rays=0.0;
          for(int i=0;i<5;i++){
            float f=float(i);float origin=0.12+f*0.205+sin(time*0.13+f*2.0)*0.018;
            float centre=origin+(1.0-p.y)*0.18;
            float width=0.018+(1.0-p.y)*0.038;
            float beam=exp(-pow((p.x-centre)/width,2.0));
            rays+=beam*(0.65+0.35*sin(time*0.24+f*1.7));
          }
          rays*=smoothstep(0.02,0.95,p.y)*0.12;
          // Perspective compression puts the small ripples at the far edge
          // of the floor and wider light patches against the front glass.
          float depth = 1.0 / (0.31 + p.y * 2.35);
          vec2 floorPoint = vec2((p.x - 0.5) * depth * 24.0, depth * 8.0);
          float floorMask = 1.0 - smoothstep(0.17, 0.32, p.y);
          float caustic = aquariumCaustic(floorPoint, time) * floorMask * 0.30;
          float edge=pow(abs(p.x-0.5)*2.0,2.0)*0.035;
          float haze=(1.0-p.y)*0.025+edge;
          vec3 lightColour=mix(vec3(0.13,0.48,0.55),vec3(0.72,0.93,0.91),clamp(rays*5.0+caustic*9.0,0.0,1.0));
          gl_FragColor=vec4(lightColour,(rays+caustic+haze)*strength);
        }`
    }));
    this.light.frustumCulled=false;this.light.renderOrder=-20;scene.add(this.light);
    const count=lowPower?48:90,positions=new Float32Array(count*3),sizes=new Float32Array(count),types=new Float32Array(count);
    this.seeds=Array.from({length:count},(_,i)=>{
      const bubble=i<(lowPower?24:42);types[i]=bubble?1:0;sizes[i]=bubble?4+Math.random()*8:1+Math.random()*2;
      return {bubble,x:(Math.random()-.5)*1450,z:Math.random()*700-350,phase:Math.random(),speed:bubble?26+Math.random()*34:3+Math.random()*7,sway:Math.random()*6.28};
    });
    const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.BufferAttribute(positions,3));geometry.setAttribute('size',new THREE.BufferAttribute(sizes,1));geometry.setAttribute('bubble',new THREE.BufferAttribute(types,1));
    this.particleUniforms={pixelRatio:{value:1},strength:{value:1}};
    this.particles=new THREE.Points(geometry,new THREE.ShaderMaterial({uniforms:this.particleUniforms,transparent:true,depthWrite:false,
      vertexShader:`attribute float size;attribute float bubble;varying float isBubble;varying float fade;uniform float pixelRatio;void main(){vec4 p=modelViewMatrix*vec4(position,1.0);gl_Position=projectionMatrix*p;gl_PointSize=size*pixelRatio*1500.0/max(600.0,-p.z);isBubble=bubble;fade=smoothstep(-450.0,-330.0,position.y)*(1.0-smoothstep(330.0,450.0,position.y));}`,
      fragmentShader:`varying float isBubble;varying float fade;uniform float strength;void main(){vec2 p=gl_PointCoord*2.0-1.0;float r=length(p);if(r>1.0)discard;float ring=exp(-pow((r-0.78)/0.12,2.0));float glint=exp(-dot(p-vec2(-0.3,0.32),p-vec2(-0.3,0.32))*38.0);float alpha=mix((1.0-r)*0.16,ring*0.32+glint*0.65,isBubble);gl_FragColor=vec4(mix(vec3(0.57,0.81,0.80),vec3(0.82,0.97,1.0),isBubble),alpha*fade*strength);}`
    }));
    this.particles.frustumCulled=false;scene.add(this.particles);
    const flakes = new Float32Array((lowPower ? 145 : 240) * 3);
    for (let i = 0; i < flakes.length; i++) flakes[i] = Math.random();
    const snowGeometry = new THREE.BufferGeometry();
    snowGeometry.setAttribute('position', new THREE.BufferAttribute(flakes, 3));
    this.snow = new THREE.Points(snowGeometry, new THREE.ShaderMaterial({
      uniforms: { time: this.uniforms.time, pixelRatio: this.particleUniforms.pixelRatio, flakeScale: { value: 1 } },
      depthTest: false, depthWrite: false, transparent: true,
      vertexShader: `
        uniform float time;
        uniform float pixelRatio;
        uniform float flakeScale;
        varying float opacity;
        void main() {
          float seed = position.z;
          float y = fract(position.y - time * mix(0.035, 0.115, seed));
          float x = fract(position.x + 0.016 * sin(time * (0.7 + seed) + position.y * 22.0));
          gl_Position = vec4(vec2(x, y) * 2.0 - 1.0, 0.0, 1.0);
          gl_PointSize = mix(3.5, 10.0, seed) * pixelRatio * flakeScale;
          opacity = mix(0.36, 0.88, seed) * smoothstep(0.0, 0.025, y)
                    * (1.0 - smoothstep(0.975, 1.0, y));
        }`,
      fragmentShader: `
        varying float opacity;
        void main() {
          float radius = length(gl_PointCoord * 2.0 - 1.0);
          gl_FragColor = vec4(0.93, 0.97, 1.0, opacity * (1.0 - smoothstep(0.22, 1.0, radius)));
        }`,
    }));
    this.snow.visible = false;
    this.snow.frustumCulled = false;
    this.snow.renderOrder = 100;
    scene.add(this.snow);
    if (reducedMotion) this.snow.material.uniforms.time = { value: 0 };
    this.update(0,1);
  }
  setSnow(visible, size='large', density='dense'){
    this.snow.visible=visible;
    const sizeScale={small:.58,medium:.79,large:1};
    const densityScale={light:.45,medium:.72,dense:1};
    this.snow.material.uniforms.flakeScale.value=sizeScale[size]??1;
    const count=this.snow.geometry.attributes.position.count;
    this.snow.geometry.setDrawRange(0,Math.round(count*(densityScale[density]??1)));
  }
  setMode(mode){this.mode=['natural','raytraced','subtle','off'].includes(mode)?mode:'natural';const amount=this.mode==='off'?0:this.mode==='subtle'?.45:1;this.uniforms.strength.value=amount;this.particleUniforms.strength.value=amount;this.light.visible=this.particles.visible=amount>0;this.particles.geometry.setDrawRange(0,this.mode==='subtle'?Math.floor(this.seeds.length/2):this.seeds.length);}
  update(dt,pixelRatio){
    this.elapsed+=Math.min(Math.max(dt,0),.05)*(this.reducedMotion?.2:1);this.uniforms.time.value=this.elapsed;this.particleUniforms.pixelRatio.value=pixelRatio;
    if(this.mode==='off')return;
    const positions=this.particles.geometry.attributes.position;
    this.seeds.forEach((s,i)=>{const phase=(s.phase+this.elapsed*s.speed/900)%1;const y=-450+phase*900;positions.setXYZ(i,s.x+Math.sin(this.elapsed*.55+s.sway+phase*5)*(s.bubble?12:22),y,s.z+Math.sin(this.elapsed*.22+s.sway)*8);});
    positions.needsUpdate=true;
  }
}

export class RayTracedWater {
  constructor(renderer) {
    this.renderer = renderer;
    this.target = new THREE.WebGLRenderTarget(1, 1, {
      depthTexture: new THREE.DepthTexture(1, 1, THREE.UnsignedIntType),
    });
    this.uniforms = {
      sceneColor: {value: this.target.texture},
      sceneDepth: {value: this.target.depthTexture},
      projection: {value: new THREE.Matrix4()},
      inverseProjection: {value: new THREE.Matrix4()},
      cameraPositionZ: {value: 1800},
      surfaceHeight: {value: 300},
      elapsed: {value: 0},
      resolution: {value: new THREE.Vector2()},
    };
    this.scene = new THREE.Scene();
    this.camera = new THREE.Camera();
    const screen = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
      uniforms: this.uniforms,
      depthTest: false,
      depthWrite: false,
      vertexShader: `varying vec2 screenUV;
        void main() {
          screenUV = uv;
          gl_Position = vec4(position.xy, 0.0, 1.0);
        }`,
      fragmentShader: `
        varying vec2 screenUV;
        uniform sampler2D sceneColor;
        uniform sampler2D sceneDepth;
        uniform mat4 projection;
        uniform mat4 inverseProjection;
        uniform float surfaceHeight;
        uniform float cameraPositionZ;
        uniform float elapsed;
        uniform vec2 resolution;

        float viewZ(vec2 uv, float depth) {
          vec4 view = inverseProjection * vec4(uv * 2.0 - 1.0, depth * 2.0 - 1.0, 1.0);
          return view.z / view.w;
        }

        bool outside(vec2 uv) {
          return any(lessThan(uv, vec2(0.002))) || any(greaterThan(uv, vec2(0.998)));
        }

        vec2 projectRay(vec3 point) {
          vec4 clip = projection * vec4(point, 1.0);
          return clip.xy / clip.w * 0.5 + 0.5;
        }

        // Trace against the visible scene. Accept a depth crossing only when
        // the ray stays close to the surface to limit hits through silhouettes.
        vec4 trace(vec3 start, vec3 ray, float stride) {
          for (int step = 1; step <= 18; ++step) {
            vec3 point = start + ray * (float(step) * stride);
            if (point.z > -10.0) break;
            vec2 uv = projectRay(point);
            if (outside(uv)) break;
            float depth = texture2D(sceneDepth, uv).r;
            if (depth < 0.99999) {
              float gap = viewZ(uv, depth) - point.z;
              if (gap >= 0.0 && gap <= stride * 1.65) {
                return texture2D(sceneColor, uv);
              }
            }
          }
          return vec4(0.0);
        }

        void main() {
          vec4 base = texture2D(sceneColor, screenUV);
          vec4 view = inverseProjection * vec4(screenUV * 2.0 - 1.0, 0.0, 1.0);
          vec3 incident = normalize(view.xyz / view.w);
          float depth = texture2D(sceneDepth, screenUV).r;
          float frontZ = 350.0 - cameraPositionZ;
          float glassDistance = frontZ / incident.z;
          vec3 glass = incident * glassDistance;

          float sceneZ = viewZ(screenUV, depth);
          if (depth < 0.99999 && sceneZ < frontZ) {
            vec2 wave = vec2(
              sin(glass.x * 0.017 + glass.y * 0.010 + elapsed * 1.3),
              cos(glass.y * 0.020 - glass.x * 0.008 - elapsed * 1.1)
            );
            // Apply the Snell-law deflection relative to a flat pane so the
            // aquarium's editing and picking coordinates remain aligned.
            vec3 flatNormal = vec3(0.0, 0.0, 1.0);
            vec3 rippledNormal = normalize(vec3(wave * 0.045, 1.0));
            vec3 bent = normalize(incident + refract(incident, rippledNormal, 0.75)
                                          - refract(incident, flatNormal, 0.75));
            // Project a single refracted sample at the visible surface depth.
            // Keep the original sample at silhouette and depth discontinuities.
            float distance = (sceneZ - glass.z) / bent.z;
            vec2 offset = projectRay(glass + bent * distance) - screenUV;
            vec2 pixelLimit = 2.0 / resolution;
            vec2 refractedUV = screenUV + clamp(offset, -pixelLimit, pixelLimit);
            if (!outside(refractedUV)) {
              float refractedDepth = texture2D(sceneDepth, refractedUV).r;
              vec4 transmitted = texture2D(sceneColor, refractedUV);
              if (refractedDepth < 0.99999 && abs(viewZ(refractedUV, refractedDepth) - sceneZ) < 15.0
                  && abs(transmitted.a - base.a) < 0.03) {
                base = transmitted;
              }
            }
          }

          if (depth < 0.99999) {
            float waterPath = max(0.0, (frontZ - sceneZ) / -incident.z);
            vec3 transmission = exp(-vec3(0.00048, 0.00023, 0.00011) * waterPath);
            base.rgb = base.rgb * transmission
                     + vec3(0.025, 0.16, 0.21) * (1.0 - transmission) * base.a;
          }

          if (incident.y > 0.001) {
            float surfaceDistance = surfaceHeight / incident.y;
            vec3 surface = incident * surfaceDistance;
            float worldZ = surface.z + cameraPositionZ;
            if (worldZ > -425.0 && worldZ < 350.0 &&
                (depth >= 0.99999 || surface.z > sceneZ)) {
              vec3 normal = normalize(vec3(
                0.055 * sin(surface.x * 0.017 + surface.z * 0.009 + elapsed * 1.5),
                1.0,
                0.085 * cos(surface.z * 0.012 - surface.x * 0.010 - elapsed * 1.2)
              ));
              vec4 reflected = trace(surface, reflect(incident, normal), 55.0);
              float fresnel = 0.02 + 0.98 * pow(1.0 - clamp(dot(incident, normal), 0.0, 1.0), 5.0);
              float edge = smoothstep(-425.0, -340.0, worldZ)
                         * (1.0 - smoothstep(290.0, 350.0, worldZ));
              float weight = fresnel * edge * 0.72;
              base = mix(base, reflected, weight * reflected.a);
              vec3 skyDirection = normalize(vec3(-0.35, 0.65, -0.65));
              float highlight = pow(max(0.0, dot(reflect(incident, normal), -skyDirection)), 28.0);
              float sheen = weight * (0.18 + 0.25 * highlight);
              vec4 tint = vec4(mix(vec3(0.06, 0.32, 0.39), vec3(0.48, 0.72, 0.79), highlight) * sheen, sheen);
              base = tint + base * (1.0 - tint.a);
            }
          }

          // Shafts from the surface remain visible over both solid geometry
          // and image backgrounds behind the transparent canvas.
          float shafts = 0.0;
          for (int beam = 0; beam < 4; ++beam) {
            float lane = float(beam);
            float center = 0.12 + lane * 0.23 + (1.0 - screenUV.y) * 0.15
                           + 0.025 * sin(elapsed * 0.33 + lane * 2.2);
            float width = 0.021 + (1.0 - screenUV.y) * 0.024;
            float spread = (screenUV.x - center) / width;
            shafts += exp(-spread * spread) * (0.73 + 0.27 * sin(elapsed * 0.54 + lane));
          }
          float scatter = min(0.22, shafts * smoothstep(0.04, 0.97, screenUV.y) * 0.22);
          base = vec4(vec3(0.36, 0.75, 0.79) * scatter, scatter) + base * (1.0 - scatter);

          gl_FragColor = vec4(base.rgb / max(base.a, 0.00001), base.a);
          #include <colorspace_fragment>
          gl_FragColor.rgb *= gl_FragColor.a;
        }`,
    }));
    screen.frustumCulled = false;
    this.scene.add(screen);
    this.screen = screen;
    this.size = new THREE.Vector2();
  }

  begin(camera, viewHeight, elapsed) {
    const renderer = this.renderer;
    renderer.getDrawingBufferSize(this.size);
    this.size.set(Math.max(1, this.size.x), Math.max(1, this.size.y));
    this.target.setSize(this.size.x, this.size.y);
    this.uniforms.resolution.value.copy(this.size);
    this.uniforms.projection.value.copy(camera.projectionMatrix);
    this.uniforms.inverseProjection.value.copy(camera.projectionMatrixInverse);
    this.uniforms.cameraPositionZ.value = camera.position.z;
    this.uniforms.surfaceHeight.value = (viewHeight ?? 700) * .37;
    this.uniforms.elapsed.value = elapsed;
    renderer.setRenderTarget(this.target);
  }

  composite() {
    this.renderer.setRenderTarget(null);
    this.renderer.render(this.scene, this.camera);
  }

  dispose() {
    this.target.dispose();
    this.screen.geometry.dispose();
    this.screen.material.dispose();
  }
}
