import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

// Eight runs of machined ribs share two draw calls. Each run folds into one server layer.
export function createKnot(scene, slabs, width, height, depth, canvas) {
  const perLayer = 32, count = perLayer * slabs.length;
  const path = new THREE.CatmullRomCurve3(Array.from({length: 180}, (_, i) => {
    const t = i * Math.PI / 90;
    return new THREE.Vector3(
      .51 * (Math.sin(t) + 2 * Math.sin(2*t)),
      .51 * (Math.cos(t) - 2 * Math.cos(2*t)) + .12,
      -.55 * Math.sin(3*t)
    );
  }), true);
  const frames = path.computeFrenetFrames(count, true);
  const basis = new THREE.Matrix4();
  const ribs = Array.from({length: count}, (_, i) => ({
    pos: path.getPointAt(i/count),
    rot: new THREE.Quaternion().setFromRotationMatrix(
      basis.makeBasis(frames.normals[i], frames.binormals[i], frames.tangents[i])),
    layer: slabs[Math.floor(i/perLayer)],
    u: (i % perLayer + .5)/perLayer
  }));
  const metal = new THREE.InstancedMesh(new RoundedBoxGeometry(1,1,1,1,.10),
    new THREE.MeshStandardMaterial({metalness:.78, roughness:.24}), count);
  const trim = new THREE.InstancedMesh(new THREE.BoxGeometry(),
    new THREE.MeshBasicMaterial({toneMapped:false}), count);
  const color = new THREE.Color(), mint = new THREE.Color('#72ffda'), blue = new THREE.Color('#5088ff');
  for (let i=0; i<count; i++) {
    metal.setColorAt(i, color.set(i%16 === 0 ? '#edfaff' : '#8098ac'));
    trim.setColorAt(i, color.copy(blue).lerp(mint, .5+.5*Math.cos(i/count*Math.PI*6)));
  }
  for (const mesh of [metal,trim]) {
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.frustumCulled = false;
    scene.add(mesh);
  }
  const dummy = new THREE.Object3D(), axis = new THREE.Vector3(0,0,1);
  const orientation = new THREE.Quaternion(), target = new THREE.Quaternion(), end = new THREE.Vector3();
  const turn = new THREE.Euler(), upright = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0,1,0),Math.PI/2);
  const button = document.getElementById('motion');
  let x=0, y=0, tx=0, ty=0, time=0, paused=false, active=false, inView=false, last=0, pending=0;
  function tick(now) {
    pending=0;
    if (!active || !inView || paused || document.hidden || canvas.hidden) return;
    const dt=Math.min((now-last)/1000,.06);
    if (dt >= .03) {
      time+=dt;
      last=now;
      x+=(tx-x)*.12;
      y+=(ty-y)*.12;
      window.SITE.hero.invalidate();
    }
    schedule();
  }
  function schedule() {
    if (!pending && active && inView && !paused && !document.hidden) pending=requestAnimationFrame(tick);
  }
  document.addEventListener('visibilitychange',schedule);
  canvas.addEventListener('pointermove', e => {
    const box=canvas.getBoundingClientRect();
    tx=(e.clientX-box.left)/box.width-.5;
    ty=(e.clientY-box.top)/box.height-.5;
  });
  canvas.addEventListener('pointerleave',()=>{ tx=ty=0; });
  button.addEventListener('click',()=>{
    paused=!paused;
    window.SITE.motionPaused=paused; // also stops the light strands
    button.textContent=paused ? '▶  Play motion' : 'Ⅱ  Pause motion';
    schedule();
  });
  new IntersectionObserver(([entry])=>{
    inView=entry.isIntersecting;
    schedule();
  }).observe(canvas);

  // p: 0 knot .. 0.29 fully folded. opening: the name is still on stage, so offer the pause button.
  return function pose(p, intro, about, opening) {
    const enabled=!about && !window.SITE.reduced && p<.29;
    metal.visible=trim.visible=enabled;
    if (!about) {
      button.hidden=window.SITE.reduced || !opening;
      active=enabled;
      schedule();
    }
    if (!enabled) return;
    const smooth=v=>{ v=THREE.MathUtils.clamp(v,0,1); return v*v*(3-2*v); };
    const blend=smooth((p-.025)/.245);
    const exit=smooth((p-.245)/.045);
    orientation.setFromEuler(turn.set(-.23+y*.64+Math.sin(time*.42)*.15,
      x*.82+Math.sin(time*.53)*.34, .26+time*.115+blend*1.5));
    const scale=.68+.32*smooth(intro);
    for (let i=0;i<count;i++) {
      const {pos,rot,layer,u}=ribs[i];
      const a=i/count*2*Math.PI;
      const t=smooth(blend*1.22-.22*(.5+.5*Math.cos(a*3)));
      end.set(width*(u-.5),0,0).applyQuaternion(layer.g.quaternion).add(layer.g.position);
      dummy.position.copy(pos).applyQuaternion(orientation).multiplyScalar(scale).lerp(end,t);
      dummy.quaternion.copy(orientation).multiply(rot);
      dummy.rotateOnAxis(axis, a*3+time*.42);
      dummy.quaternion.slerp(target.copy(layer.g.quaternion).multiply(upright),t);
      const size=(.05+.95*smooth(intro*1.6-i/count*.6))*(1-exit);
      dummy.scale.set(.71+(depth-.71)*t,.39+(height-.39)*t,.043+(.99*width/perLayer-.043)*t).multiplyScalar(size);
      dummy.updateMatrix();
      metal.setMatrixAt(i,dummy.matrix);
      dummy.translateX(dummy.scale.x*.495);
      dummy.scale.x*=.024;
      dummy.scale.y*=.83;
      dummy.scale.z*=.95;
      dummy.updateMatrix();
      trim.setMatrixAt(i,dummy.matrix);
    }
    metal.instanceMatrix.needsUpdate=trim.instanceMatrix.needsUpdate=true;
  };
}
