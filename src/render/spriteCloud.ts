import { forceAt, type Force } from "../game/forces";
import * as THREE from "three";
import { PARTICLE_DEFAULTS } from "../game/particleTuning";
import type { LightGridUniforms } from "./lightGrid";
import type { PetalEmitter } from "./motes";
import type { SmokePhysics, SmokeWorld } from "./smoke";
import { litParticleMaterial, tintParticle } from "./particleMaterial";
export type SpriteEmitter = PetalEmitter & { sprite?: string; ground?: boolean; ceiling?: number; height?: number; speed?: number; blink?: number; brightness?: number; flyHeight?: number; rest?: number };
// how near a robot a petal is brushed aside (as the smoke is, see smoke.ts)
const BODY_REACH = 0.22;
// how fast a petal falls (world units per second), and at most how many an emitter has
const FALL = 0.16, MAX_PETALS = 240;
const FLAT = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2);
// a petal starts somewhere over its emitter's area, at the given height
function spawn(e: SpriteEmitter, at: Float32Array, i: number, y: number) {
  at[i*3]=e.x+(Math.random()-0.5)*e.spread; at[i*3+1]=y; at[i*3+2]=e.z+(Math.random()-0.5)*e.spread;
}
export function softTexture() {
  const data = new Uint8Array(32 * 32 * 4);
  for (let y=0;y<32;y++) for(let x=0;x<32;x++) {
    const i=(y*32+x)*4; data[i]=data[i+1]=data[i+2]=255;
    data[i+3]=255*Math.pow(Math.max(0,1-Math.hypot(x-15.5,y-15.5)/16),2);
  }
  const texture=new THREE.DataTexture(data,32,32); texture.needsUpdate=true; return texture;
}
// One instanced draw per sprite family, with no per-frame object allocation.
export function spriteCloud(emitters: SpriteEmitter[], quality: number, kind: "petals"|"fireflies"|"mist", texture?: THREE.Texture, light?: LightGridUniforms, forces: readonly Force[] = [], world?: SmokeWorld) {
  const pushed: [number, number, number] = [0, 0, 0];
  const mesh=new THREE.Group();
  const batches=emitters.map(e=>{
    // (those lying on the floor come on top of those in the air)
    const fallTime=Math.max(0.1,e.y-e.floor)/FALL;
    const lying=kind==="petals"?1+(e.rest??PARTICLE_DEFAULTS.petalRest)/fallTime:1;
    const n=Math.min(kind==="petals"?MAX_PETALS:120,Math.max(0,Math.round((kind==="mist"?(e.ground?3:12):kind==="fireflies"?10:32)*e.density*quality*lying)));
    const geo=new THREE.PlaneGeometry(1,1);
    const map=texture ?? (kind==="petals" ? new THREE.TextureLoader().load(`${import.meta.env.BASE_URL}particles/${e.sprite ?? "petal1.png"}`) : softTexture());
    const look={map,transparent:true,opacity:kind==="mist"?0.15:0.9,depthWrite:false,side:THREE.DoubleSide,fog:true,blending:kind==="fireflies"?THREE.AdditiveBlending:THREE.NormalBlending};
    const mat=light && (e.ownLight??1)<1 ? litParticleMaterial(light,look) : new THREE.MeshBasicMaterial({...look,color:e.color});
    const inst=new THREE.InstancedMesh(geo,mat,n);inst.frustumCulled=false;mesh.add(inst);
    const phases=Array.from({length:n},()=>Math.random()*Math.PI*2);
    // how far the force fields have carried each off its way
    const off=new Float32Array(n*3);
    // petals: where each is, and how much longer it lies where it fell (0: still falling)
    const at=new Float32Array(kind==="petals"?n*3:0), rest=new Float32Array(kind==="petals"?n:0);
    for(let i=0;i<at.length/3;i++) spawn(e,at,i,e.floor+Math.random()*Math.max(0.1,e.y-e.floor));
    return {e,n,geo,mat,map,inst,phases,off,at,rest};
  });
  const dummy=new THREE.Object3D(); const tint=new THREE.Color(); let elapsed=0;
  return {mesh, update(dt:number,time:number,camera?:THREE.Camera,physics?:SmokePhysics){
    // petals bump into what the smoke does: walls, props and robots (each can be off)
    const walls=!!(world&&physics?.walls), boxes=world&&physics?.props?world.boxes:undefined, bodies=physics?.actors;
    elapsed+=dt;
    for(const {e,n,inst,phases,off,at,rest} of batches) if(kind==="petals") for(let i=0;i<n;i++) {
      const p=phases[i]; const t=elapsed*(e.speed??1); const o=i*3;
      const blown=forces.length>0&&forceAt(forces,at[o],at[o+1],at[o+2],time,pushed);
      const felt=forces.length>0&&(pushed[0]!==0||pushed[1]!==0||pushed[2]!==0);
      // (a force field picks a lying one up again; so does a robot walking through)
      if(felt) rest[i]=0;
      if(bodies) for(const b of bodies) {
        const dx=at[o]-b.x, dz=at[o+2]-b.z, d=Math.hypot(dx,dz);
        if(d>=BODY_REACH||at[o+1]<b.bottom-0.05||at[o+1]>b.top) continue;
        const nx=b.x+(d>0.001?dx/d:Math.cos(p))*BODY_REACH, nz=b.z+(d>0.001?dz/d:Math.sin(p))*BODY_REACH;
        if(walls&&world!.wall(nx,nz)) continue;
        at[o]=nx; at[o+2]=nz;
        if(rest[i]>0) { rest[i]=0; at[o+1]+=0.04+p*0.025; }
      }
      let gone=blown;
      if(rest[i]>0) { rest[i]-=dt; gone||=rest[i]<=0; }
      else {
        let x=at[o]+(e.wind[0]+Math.sin(t*1.3+p*13)*0.07)*dt, z=at[o+2]+(e.wind[1]+Math.cos(t*1.1+p*7)*0.07)*dt;
        let y=at[o+1]-FALL*(0.75+p/12)*dt;
        if(felt) { x+=pushed[0]*dt; y+=pushed[1]*dt; z+=pushed[2]*dt; }
        if(walls&&world!.wall(x,z)) { x=at[o]; z=at[o+2]; }
        let floor=world?world.floor(x,z):e.floor;
        // a prop: one coming down on it stays on its top, one meeting its side does not get in
        if(boxes) for(const b of boxes) {
          if(x<=b.minX||x>=b.maxX||z<=b.minZ||z>=b.maxZ||y>=b.maxY) continue;
          if(at[o+1]>=b.maxY-0.01) floor=Math.max(floor,b.maxY);
          else if(y>b.minY) { x=at[o]; z=at[o+2]; }
        }
        floor+=0.008+p*0.0006;
        if(y<=floor) { y=floor; rest[i]=(e.rest??PARTICLE_DEFAULTS.petalRest)*(0.7+Math.random()*0.6); gone||=rest[i]<=0; }
        at[o]=x; at[o+1]=y; at[o+2]=z;
      }
      if(gone) { spawn(e,at,i,e.y); rest[i]=0; }
      dummy.position.set(at[o],at[o+1],at[o+2]);
      let size=e.size*0.05, wide=1;
      if(rest[i]>0) { dummy.quaternion.copy(FLAT); dummy.rotateZ(p); size*=Math.min(1,rest[i]/1.5); }
      else { if(camera) dummy.quaternion.copy(camera.quaternion); dummy.rotateZ(t*0.6+p); wide=0.4+0.6*Math.abs(Math.sin(t+p)); }
      dummy.scale.set(size*wide,size,1);
      dummy.updateMatrix();inst.setMatrixAt(i,dummy.matrix);
    } else for(let i=0;i<n;i++) {
      const p=phases[i]; const t=elapsed*(e.speed??1); const height=Math.max(0.1,e.flyHeight??e.y-e.floor);
      const x=e.x+Math.sin(p*13+t*(kind==="fireflies"?0.6:0.08))*e.spread*0.5;
      const z=e.z+Math.cos(p*7+t*(kind==="fireflies"?0.47:0.06))*e.spread*0.5;
      let y=e.y;
      if(kind==="fireflies") y=e.floor+height*(0.5+0.42*Math.sin(t*0.7+p*3));
      if(kind==="mist") y=e.ground?e.floor+0.05+i*0.035:e.y+Math.sin(p*9+t*0.05)*0.08;
      const wrap=(v:number)=>((v+e.spread/2)%e.spread+e.spread)%e.spread-e.spread/2;
      dummy.position.set(e.x+wrap(x-e.x+t*e.wind[0]),y,e.z+wrap(z-e.z+t*e.wind[1]));
      const o=i*3; dummy.position.x+=off[o];dummy.position.y+=off[o+1];dummy.position.z+=off[o+2];
      if(forces.length&&forceAt(forces,dummy.position.x,dummy.position.y,dummy.position.z,time,pushed)) off.fill(0,o,o+3);
      else {
        // (out of every field it finds its way back)
        const felt=forces.length>0&&(pushed[0]!==0||pushed[1]!==0||pushed[2]!==0);
        for(let a=0;a<3;a++) off[o+a]=felt?off[o+a]+pushed[a]*dt:off[o+a]*Math.exp(-dt*0.8);
      }
      if(camera) dummy.quaternion.copy(camera.quaternion);
      const size=e.size*(kind==="mist"?1.6:0.065);
      dummy.scale.set(size,size*(kind==="mist"?0.35:1),1);
      dummy.updateMatrix();inst.setMatrixAt(i,dummy.matrix);
      if(kind==="fireflies") {const blink=e.blink??1;tint.setScalar(blink>0?Math.pow(Math.max(0,Math.sin(time*blink*(0.8+p*0.12)+p)),3):0.8);inst.setColorAt(i,tint);}
    }
    for(const b of batches){if(b.mat instanceof THREE.MeshStandardMaterial)tintParticle(b.mat,b.e.color,b.e.ownLight??1);else b.mat.color.copy(b.e.color).multiplyScalar(b.e.brightness??1);b.inst.instanceMatrix.needsUpdate=true;if(b.inst.instanceColor)b.inst.instanceColor.needsUpdate=true;}
  },dispose(){for(const b of batches){b.geo.dispose();b.mat.dispose();if(!texture)b.map.dispose();}}};
}
