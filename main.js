import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/GLTFLoader.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { MOBILE, SZ, roadZ, makeGround, makeGrass, makeEnv } from './scenery.js';
import { HEROES, ERA, ENEMIES, CREDITS, ZONES } from './data.js';

const $ = id => document.getElementById(id);
const Q = new URLSearchParams(location.search);
const SAVE_KEY = 'riftbound.v1';
let save = { embers: 30, unlocked: ['w_medieval', 'm_king', 'w_soldier', 'w_witch', 'm_farmer', 'w_punk'], party: [], best: 0 };
try { Object.assign(save, JSON.parse(localStorage.getItem(SAVE_KEY) || '{}')); } catch (e) {}
save.boons = save.boons || {};
if (![1, 2, 4].includes(save.speed)) save.speed = 1;
if (save.autoRetry == null) save.autoRetry = true;
if (Q.get('unlock')) save.unlocked = HEROES.map(h => h.id);
const persist = () => { try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch (e) {} };

// ---------- renderer ----------
const canvas = $('c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, MOBILE ? 1.5 : 2));
const LOWQ = Q.get('q') === 'low';
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = .92;
renderer.shadowMap.enabled = !LOWQ; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
var composer = null;
renderer.outputColorSpace = THREE.SRGBColorSpace;
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x0a1020);
scene.fog = new THREE.FogExp2(0x1a2c4e, 0.024);
const camera = new THREE.PerspectiveCamera(46, 1, 0.1, 400);
const camOff = new THREE.Vector3(), camTarget = new THREE.Vector3();
let PORT = false; const PORT_RANGED = 4;
function resize() {
  renderer.setSize(innerWidth, innerHeight, false);
  camera.aspect = innerWidth / innerHeight;
  const portrait = camera.aspect < 0.8;
  camOff.set(0, portrait ? 17 : 4.8, portrait ? 12 : 10.5); camera.fov = portrait ? 58 : 42; PORT = portrait;
  camera.position.copy(camTarget).add(camOff); camera.lookAt(camTarget.x, .5, camTarget.z + 1);
  camera.updateProjectionMatrix();
  if (composer) composer.setSize(innerWidth, innerHeight);
}
addEventListener('resize', resize); resize();
const hemi = new THREE.HemisphereLight(0x6a8cf0, 0x262c52, 1.9); scene.add(hemi);
const moon = new THREE.DirectionalLight(0x86a4ff, 2.6); moon.position.set(-10, 20, 8); scene.add(moon);
const rim = new THREE.DirectionalLight(0x6c8cff, 1.3); rim.position.set(12, 9, -16); scene.add(rim);
const ARENA = 19;
function skyTexture(top, bot) {
  const c = document.createElement('canvas'); c.width = 16; c.height = 512; const g = c.getContext('2d');
  const gr = g.createLinearGradient(0, 0, 0, 512); gr.addColorStop(0, top); gr.addColorStop(1, bot); g.fillStyle = gr; g.fillRect(0, 0, 16, 512);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function groundTexture() {
  const S = 1024, c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d');
  g.fillStyle = '#6a7390'; g.fillRect(0, 0, S, S);
  let seed = 3; const r = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 900; i++) { const x = r() * S, y = r() * S, w = 14 + r() * 40; g.fillStyle = `rgba(${40 + r() * 50},${45 + r() * 50},${70 + r() * 50},${.25 + r() * .3})`; g.fillRect(x, y, w, w * (.5 + r())); }
  g.strokeStyle = 'rgba(15,18,30,.55)'; g.lineWidth = 2;
  for (let i = 0; i <= 16; i++) { g.beginPath(); g.moveTo(i * 64, 0); g.lineTo(i * 64, S); g.stroke(); g.beginPath(); g.moveTo(0, i * 64); g.lineTo(S, i * 64); g.stroke(); }
  g.strokeStyle = 'rgba(255,190,110,.9)'; g.lineWidth = 5; g.beginPath(); g.arc(S / 2, S / 2, S * .17, 0, 7); g.stroke();
  g.lineWidth = 3; g.beginPath(); g.arc(S / 2, S / 2, S * .26, 0, 7); g.stroke();
  for (let i = 0; i < 12; i++) { const a = i / 12 * 6.283; g.beginPath(); g.moveTo(S / 2 + Math.cos(a) * S * .17, S / 2 + Math.sin(a) * S * .17); g.lineTo(S / 2 + Math.cos(a) * S * .26, S / 2 + Math.sin(a) * S * .26); g.stroke(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
const groundMat = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0, envMapIntensity: 1.5 });
{
  const g = new THREE.Mesh(new THREE.PlaneGeometry(SZ * 2, SZ * 2), groundMat);
  g.rotation.x = -Math.PI / 2; g.receiveShadow = true; scene.add(g);
  { const far = new THREE.Mesh(new THREE.PlaneGeometry(900, 900), new THREE.MeshBasicMaterial({ color: 0x1a2438 })); far.rotation.x = -Math.PI / 2; far.position.y = -.04; scene.add(far); }
  // stars + moon
  const sp = []; for (let i = 0; i < 400; i++) { const a = Math.random() * 6.283, e = Math.random() * 1.2 + .1, R = 150; sp.push(Math.cos(a) * Math.cos(e) * R, Math.sin(e) * R * .7 + 10, Math.sin(a) * Math.cos(e) * R - 20); }
  const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3));
  scene.add(new THREE.Points(sg, new THREE.PointsMaterial({ color: 0xdfe8ff, size: 1.1, sizeAttenuation: false, fog: false })));
  const mo = new THREE.Mesh(new THREE.SphereGeometry(7, 24, 16), new THREE.MeshBasicMaterial({ color: 0xdde6ff, fog: false })); mo.position.set(-60, 55, -110); scene.add(mo);
}
// zone-themed debris of the swallowed eras (primitives only)
const world = new THREE.Group(); scene.add(world);
const box = (w, h, d, m, x, y, z) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); return o; };
// scenery models from the asset repo (sigco3111/assets-3d-lowpoly: Kenney Car Kit / Space Kit / Castle Kit, CC0); code primitives stay as fallback until loaded
const PROP = {};
const PROP_SPECS = [];
for (const n of ['sedan', 'taxi', 'van', 'suv', 'truck', 'ambulance', 'delivery']) PROP_SPECS.push(['car', 'car-' + n + '.glb', 3.6, 'w', true]);
PROP_SPECS.push(['pod', 'spaceCraft2.glb', 3.2, 'h'], ['crystal', 'detail_crystalLarge.glb', 2.8, 'h'], ['turret', 'weapon_cannon.glb', 1.1, 'h'], ['trap', 'detail_crystal.glb', .8, 'h'], ['spire', 'snow_detail_crystalLarge.glb', 4, 'h'], ['arch', 'towerSquareArch.glb', 4.4, 'w'], ['wall', 'wall.glb', 5.2, 'w'], ['rock', 'rocksSmall.glb', 1.6, 'w']);
const propLoad = ([key, file, size, mode, rot]) => new Promise(res => { try { new GLTFLoader().load('assets/props/' + file, g => { const o = g.scene; const b = new THREE.Box3().setFromObject(o), sz = b.getSize(new THREE.Vector3()); const k = size / (mode === 'h' ? sz.y : Math.max(sz.x, sz.z)); o.scale.setScalar(k); const b2 = new THREE.Box3().setFromObject(o), c = b2.getCenter(new THREE.Vector3()); o.position.set(-c.x, -b2.min.y, -c.z); const w = new THREE.Group(); w.add(o); if (rot && sz.z > sz.x) w.rotation.y = Math.PI / 2; const t = new THREE.Group(); t.add(w); res(t); }, undefined, () => res(null)); } catch (e) { res(null); } });
const propDone = new Set();
// 모든 월드/스킬 소품 모델이 올라올 때까지 기다린다. 실패하면 2회 재시도 후 명시적으로 실패시켜(시작 버튼으로 다시 시도) 도형 대체물로 시작하지 않는다.
async function ensureProps() {
  for (let attempt = 0; attempt < 2; attempt++) {
    const todo = PROP_SPECS.filter(sp => !propDone.has(sp[1]));
    if (!todo.length) return;
    await Promise.all(todo.map(async sp => { const t = await propLoad(sp); if (t) { (PROP[sp[0]] = PROP[sp[0]] || []).push(t); propDone.add(sp[1]); } }));
  }
  const miss = PROP_SPECS.filter(sp => !propDone.has(sp[1])).map(sp => sp[1]); if (miss.length) { const e = new Error('props: ' + miss.join(',')); e.propFail = true; throw e; }
}
ensureProps().catch(() => { });
function freeProp(o) { o.traverse(n => { if (n.isMesh && n.material && n.material.userData && n.material.userData.own) n.material.dispose(); }); } // cloned prop materials are owned per object; geometry stays shared
function useProp(key, tint, k = .25, dark = 1) { const a = PROP[key]; if (!a || !a.length) return null; const o = a[Math.floor(Math.random() * a.length)].clone(true); o.userData.prop = key; o.traverse(n => { if (n.isMesh) { n.material = n.material.clone(); n.material.userData.own = 1; if (tint) n.material.color.lerp(tint, k); n.material.color.multiplyScalar(dark); n.castShadow = true; } }); return o; }
function makeWall(M) { { const pr = useProp('wall', M.stone.color, .6, .75); if (pr) return pr; } const g = new THREE.Group(); g.add(box(5, 3, 1, M.stone, 0, 1.5, 0)); for (let i = 0; i < 4; i++) g.add(box(.9, .8, 1.1, M.stone, -1.9 + i * 1.27, 3.4, 0)); g.add(box(1.6, 5, 1.6, M.stone, 3, 2.5, 0)); return g; }
function makeCar(M) { { const pr = useProp('car'); if (pr) return pr; } const g = new THREE.Group(); g.add(box(3.4, .9, 1.6, M.car, 0, .8, 0)); g.add(box(1.8, .8, 1.4, M.glass, -.2, 1.6, 0)); for (const [x, z] of [[-1.1, .8], [1.1, .8], [-1.1, -.8], [1.1, -.8]]) { const w = new THREE.Mesh(new THREE.CylinderGeometry(.4, .4, .3, 10), M.dark); w.rotation.x = Math.PI / 2; w.position.set(x, .4, z); g.add(w); } return g; }
function makePod(M) { { const pr = useProp('pod', M.stone.color, .6, .55); if (pr) return pr; } const g = new THREE.Group(); const b = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 1.9, 3.6, 8), M.hull); b.position.y = 1.4; g.add(b); const band = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.5, .3, 8), M.glow); band.position.y = 2.2; g.add(band); const fin = box(.3, 2.2, 2.4, M.hull, 1.7, 1, 0); g.add(fin); return g; }
function makeCrystal(M) { { const pr = useProp('crystal', M.glow.color); if (pr) return pr; } const g = new THREE.Group(); for (let i = 0; i < 4; i++) { const c = new THREE.Mesh(new THREE.ConeGeometry(.5 + Math.random() * .5, 2.5 + Math.random() * 3.5, 5), M.crystal); c.position.set((Math.random() - .5) * 2.4, 1.4, (Math.random() - .5) * 2.4); c.rotation.z = (Math.random() - .5) * .5; g.add(c); } return g; }
function makeArch(M) { { const pr = useProp('arch', M.stone.color, .6, .4); if (pr) return pr; } const g = new THREE.Group(); g.add(box(.9, 4.2, 1, M.stone, -2.2, 2.1, 0)); g.add(box(.9, 4.2, 1, M.stone, 2.2, 2.1, 0)); g.add(box(5.3, .9, 1.1, M.stone, 0, 4.4, 0)); g.add(box(3.4, .12, .2, M.glow, 0, 3.8, .55)); return g; } // 지하철 터널 입구
function makeSpire(M) { { const pr = useProp('spire', M.glow.color); if (pr) return pr; } const g = new THREE.Group(); for (let i = 0; i < 6; i++) { const h = 3 + Math.random() * 5; const c = new THREE.Mesh(new THREE.CylinderGeometry(.06, .2 + Math.random() * .12, h, 5), M.spire || M.crystal); c.position.set((Math.random() - .5) * 2.6, h / 2, (Math.random() - .5) * 2.6); c.rotation.z = (Math.random() - .5) * .25; g.add(c); } return g; } // 유리 숲 결정 기둥
let grassMesh = null; const groundCache = {};
function getGround(zi) { const k = zi % ZONES.length; return groundCache[k] || (groundCache[k] = Object.assign(makeGround(k), { env: makeEnv(renderer, ZONES[k]) })); }
function buildWorld(zi) {
  const Z = ZONES[zi % ZONES.length];
  world.children.forEach(freeProp); world.clear();
  const M = { stone: new THREE.MeshStandardMaterial({ color: Z.stone, roughness: 1 }), car: new THREE.MeshStandardMaterial({ color: Z.car, roughness: .7 }), glass: new THREE.MeshStandardMaterial({ color: 0x223044, roughness: .3 }), dark: new THREE.MeshStandardMaterial({ color: 0x15171d }), hull: new THREE.MeshStandardMaterial({ color: Z.hull, roughness: .5, metalness: .4 }), glow: new THREE.MeshBasicMaterial({ color: Z.glow }), crystal: new THREE.MeshStandardMaterial({ color: Z.glow, emissive: Z.glow, emissiveIntensity: .8, roughness: .3 }), spire: new THREE.MeshStandardMaterial({ color: 0x4a7f92, emissive: 0x2a6070, emissiveIntensity: .25, roughness: .35, transparent: true, opacity: .9 }) };
  let seed = 11 + zi * 17; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const mk = [makeWall, makeCar, makePod, makeCrystal, makeArch, makeSpire];
  // debris of the swallowed eras along the road: one SZ-long stretch, repeated 3 times (main.js slides it with the road)
  const spec = [];
  for (let i = 0; i < 16; i++) { const x = (rnd() - .5) * SZ; spec.push({ kind: Z.mix[Math.floor(rnd() * Z.mix.length)], x, z: roadZ(x) - (9 + rnd() * 22), ry: rnd() * 6.28, rz: (rnd() - .5) * .35, s: .9 + rnd() * .8 }); }
  // 새 구역 전용 소품은 길 가까이에도 세워 화면에서 읽히게 한다
  for (const k of Z.mix.filter(k => k >= 4)) for (let i = 0; i < (k === 5 ? 2 : 4); i++) { const x = (rnd() - .5) * SZ; spec.push({ kind: k, x, z: roadZ(x) - (5.5 + rnd() * 5), ry: rnd() * 6.28, rz: (rnd() - .5) * .2, s: k === 5 ? .9 + rnd() * .3 : 1.2 + rnd() * .6 }); }
  spec.forEach(p => { if (p.kind === 2) { p.s = Math.min(p.s, .95); p.z = Math.min(p.z, roadZ(p.x) - 15); } }); // 우주선 소품은 크고 밝아 전투 시야를 덮으므로 작게, 멀리 둔다
  for (let i = 0; i < 12; i++) { const x = (rnd() - .5) * SZ, side = rnd() < .5 ? -1 : 1; spec.push({ rock: .3 + rnd() * .5, x, z: roadZ(x) + side * (3.5 + rnd() * 18) }); }
  for (let c = -1; c <= 1; c++) for (const p of spec) {
    let o; if (p.rock) { o = useProp('rock'); if (o) { o.scale.setScalar(p.rock * 1.6); o.rotation.y = p.x; o.position.set(p.x + c * SZ, 0, p.z); } else { o = new THREE.Mesh(new THREE.DodecahedronGeometry(p.rock), M.stone); o.position.set(p.x + c * SZ, .2, p.z); } }
    else { o = mk[p.kind](M); o.position.set(p.x + c * SZ, 0, p.z); o.rotation.y = p.ry; o.rotation.z = p.rz; o.scale.setScalar(p.s); }
    world.add(o);
  }
  scene.background = skyTexture(Z.skyTop, Z.skyBot); scene.fog.color.set(Z.skyBot).lerp(new THREE.Color(Z.fog), .35); hemi.color.set(Z.hemi); moon.color.set(Z.moon);
  world.traverse(o => { if (o.isMesh) o.castShadow = true; });
  const gt = getGround(zi); for (const x of [gt.map, gt.rough]) { x.wrapS = x.wrapT = THREE.RepeatWrapping; x.repeat.set(2, 2); }
  groundMat.map = gt.map; groundMat.roughnessMap = gt.rough; groundMat.envMap = gt.env; groundMat.needsUpdate = true;
  if (grassMesh) { scene.remove(grassMesh); grassMesh.material.dispose(); grassMesh.dispose(); }
  grassMesh = makeGrass(zi); scene.add(grassMesh);
}
// 파편 가루(시대별 색)
const emberGeo = new THREE.BufferGeometry(); const EN = 140; const emberPos = new Float32Array(EN * 3); const emberSeed = [];
for (let i = 0; i < EN; i++) { emberSeed.push({ a: Math.random() * 6.28, r: 1 + Math.random() * 9, y: Math.random() * 6, v: .3 + Math.random() * .7 }); }
emberGeo.setAttribute('position', new THREE.BufferAttribute(emberPos, 3));
{ const ec = new Float32Array(EN * 3), tc = new THREE.Color(); for (let i = 0; i < EN; i++) { tc.setHex([0xffb35a, 0x5fe6ff, 0xb48cff][i % 3]); ec.set([tc.r, tc.g, tc.b], i * 3); } emberGeo.setAttribute('color', new THREE.BufferAttribute(ec, 3)); }
const embers = new THREE.Points(emberGeo, new THREE.PointsMaterial({ vertexColors: true, size: .08, transparent: true, opacity: .6, depthWrite: false })); scene.add(embers);
function tickEmbers(t, dt) { for (let i = 0; i < EN; i++) { const e = emberSeed[i]; e.y += e.v * dt; if (e.y > 7) e.y = 0; emberPos[i * 3] = Math.cos(e.a + t * .1 * e.v) * e.r; emberPos[i * 3 + 1] = e.y; emberPos[i * 3 + 2] = Math.sin(e.a + t * .1 * e.v) * e.r; } emberGeo.attributes.position.needsUpdate = true; }
// 시대의 파편: 세 시대의 유물 조각(중세 금속편, 현대 기계편, 미래 유리편)이 파티 위를 천천히 돈다. 영웅을 가리지 않게 머리 위 높이에 둔다.
const ERA_COL = [0xffb35a, 0x5fe6ff, 0xb48cff];
const lantern = new THREE.Group();
const shards = [];
{
  // 중세 금속편: 방패 모양 철판과 호박색 가장자리
  const sh = new THREE.Shape(); sh.moveTo(-.2, .26); sh.lineTo(.2, .26); sh.lineTo(.2, -.04); sh.quadraticCurveTo(.2, -.2, 0, -.34); sh.quadraticCurveTo(-.2, -.2, -.2, -.04); sh.closePath();
  const plateGeo = new THREE.ExtrudeGeometry(sh, { depth: .07, bevelEnabled: true, bevelSize: .025, bevelThickness: .02, bevelSegments: 1 }); plateGeo.translate(0, 0, -.035);
  const plate = new THREE.Group();
  plate.add(new THREE.Mesh(plateGeo, new THREE.MeshStandardMaterial({ color: 0x4a4e57, roughness: .4, metalness: .85, emissive: 0x55300c, emissiveIntensity: .8 })));
  const rim = new THREE.LineSegments(new THREE.EdgesGeometry(plateGeo, 20), new THREE.LineBasicMaterial({ color: new THREE.Color(ERA_COL[0]).multiplyScalar(1.6) })); plate.add(rim);
  const cross = new THREE.Mesh(new THREE.BoxGeometry(.06, .3, .09), new THREE.MeshBasicMaterial({ color: new THREE.Color(ERA_COL[0]).multiplyScalar(1.6) })); cross.position.y = .02; plate.add(cross);
  const cross2 = cross.clone(); cross2.scale.set(2.6, .3, 1); cross2.position.y = .1; plate.add(cross2);
  // 현대 기계편: 톱니바퀴와 청록 코어
  const gs = new THREE.Shape(), N = 8; for (let i = 0; i < N * 2; i++) { const a = i / (N * 2) * Math.PI * 2, r = i % 2 ? .22 : .3, a2 = a + Math.PI / (N * 2) * .5; gs.lineTo(Math.cos(a) * r, Math.sin(a) * r); gs.lineTo(Math.cos(a2) * r, Math.sin(a2) * r); }
  gs.closePath(); const hole = new THREE.Path(); hole.absarc(0, 0, .09, 0, Math.PI * 2, true); gs.holes.push(hole);
  const gearGeo = new THREE.ExtrudeGeometry(gs, { depth: .08, bevelEnabled: false }); gearGeo.translate(0, 0, -.04);
  const gear = new THREE.Group();
  gear.add(new THREE.Mesh(gearGeo, new THREE.MeshStandardMaterial({ color: 0xb4bcc8, roughness: .3, metalness: .75, emissive: 0x0b5566, emissiveIntensity: 1.3 })));
  const ring = new THREE.Mesh(new THREE.TorusGeometry(.14, .03, 6, 18), new THREE.MeshBasicMaterial({ color: new THREE.Color(ERA_COL[1]).multiplyScalar(1.8) })); gear.add(ring);
  // 미래 유리편: 투명한 이면체와 안쪽 보라 코어
  const glass = new THREE.Group();
  glass.add(new THREE.Mesh(new THREE.IcosahedronGeometry(.27, 0), new THREE.MeshBasicMaterial({ color: new THREE.Color(ERA_COL[2]).multiplyScalar(1.2), transparent: true, opacity: .32, depthWrite: false })));
  glass.add(new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.IcosahedronGeometry(.27, 0)), new THREE.LineBasicMaterial({ color: 0xe8dcff })));
  glass.add(new THREE.Mesh(new THREE.OctahedronGeometry(.1, 0), new THREE.MeshBasicMaterial({ color: new THREE.Color(ERA_COL[2]).multiplyScalar(2.2) })));
  const hcv = document.createElement('canvas'); hcv.width = hcv.height = 64; { const x = hcv.getContext('2d'), g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(255,255,255,.9)'); g.addColorStop(.35, 'rgba(255,255,255,.28)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); }
  const haloTex = new THREE.CanvasTexture(hcv);
  [plate, gear, glass].forEach((m, i) => {
    m.scale.setScalar(1.7);
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: haloTex, color: new THREE.Color(ERA_COL[i]), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: .75, fog: false })); halo.scale.setScalar(.75); m.add(halo);
    lantern.add(m); shards.push({ m, a: i / 3 * 6.283, r: 3.2, y: 2.4, sp: .22, spin: i === 1 ? 1.2 : .7 });
  });
  const light = new THREE.PointLight(0xdbe9ff, 110, 22, 2); light.position.y = 3.0; light.castShadow = !LOWQ; light.shadow.mapSize.set(MOBILE ? 512 : 1024, MOBILE ? 512 : 1024); light.shadow.bias = -.002; light.shadow.camera.near = .5; light.shadow.camera.far = 30; lantern.add(light);
  lantern.userData = { bulb: light, light }; scene.add(lantern);
}
// 나침반: 파티가 지키는 대상. 시대 조각 세 개는 세계관 연출로 그대로 두고, 파티 앞 높이에 나침반 하나를 띄운다(CC0, Grab3D Brass Compass).
let compassObj = null;
try { new GLTFLoader().load('assets/props/compass.glb', g => { const o = g.scene; o.scale.setScalar(12); o.traverse(n => { if (n.isMesh && n.material) { n.castShadow = false; n.material.metalness = 0; n.material.roughness = 1; n.material.color.multiplyScalar(.28); if (n.material.emissive) n.material.emissive.setHex(0); n.material.envMapIntensity = 0; } }); const c = new THREE.Group(); c.add(o); c.position.set(-2.0, 1.5, 2.6); c.rotation.x = .85; lantern.add(c); compassObj = c; shards.forEach(sh => { sh.m.visible = false; }); }, undefined, () => { }); } catch (e) { }
const _ec = new THREE.Color(), _ec2 = new THREE.Color();
function tickShards(t) {
  if (compassObj) { const pt = innerHeight > innerWidth; compassObj.position.x = pt ? -.6 : -2.0; compassObj.position.z = pt ? 3.6 : 2.6; compassObj.scale.setScalar(pt ? .9 : 1); compassObj.position.y = 1.5 + Math.sin(t * 1.3) * .1; compassObj.rotation.y = Math.sin(t * .5) * .6; } // 세로 화면: 가장자리에서 잘리지 않게 안쪽·작게
  for (const s of shards) { const a = s.a + t * s.sp; s.m.position.set(Math.cos(a) * s.r, s.y + Math.sin(t * 1.1 + s.a * 3) * .12, Math.sin(a) * s.r * .55); s.m.rotation.y = t * s.spin + s.a; s.m.rotation.x = .12 * Math.sin(t * .8 + s.a); }
  const k = (t / 8) % 3, i = Math.floor(k), f = k - i; _ec.setHex(ERA_COL[i % 3]); _ec2.setHex(ERA_COL[(i + 1) % 3]); _ec.lerp(_ec2, f).lerp(_ec2.setHex(0xe6f2ff), .65); lantern.userData.light.color.copy(_ec);
}

// ---------- assets ----------
const loader = new GLTFLoader();
const cache = new Map();
function loadModel(url) {
  if (!cache.has(url)) cache.set(url, new Promise((res, rej) => loader.load(url, res, undefined, rej)));
  return cache.get(url);
}
function findClip(clips, re) { return clips.find(c => re.test(c.name)); }
function makeInstance(gltf, targetH, mode, yaw) {
  const root = SkeletonUtils.clone(gltf.scene);
  const wrap = new THREE.Group(); wrap.add(root);
  root.updateMatrixWorld(true);
  let box = new THREE.Box3().setFromObject(root), size = box.getSize(new THREE.Vector3());
  const dim = mode === 'max' ? Math.max(size.x, size.y, size.z) : size.y;
  const s = targetH / dim; root.scale.multiplyScalar(s); root.rotation.y = yaw || 0;
  root.updateMatrixWorld(true);
  box = new THREE.Box3().setFromObject(root);
  root.position.y -= box.min.y; root.position.x -= (box.min.x + box.max.x) / 2; root.position.z -= (box.min.z + box.max.z) / 2;
  root.traverse(o => { if (o.isMesh) { o.frustumCulled = false; o.castShadow = true; o.receiveShadow = true; } });
  const mixer = new THREE.AnimationMixer(root);
  return { wrap, root, mixer, clips: gltf.animations, actions: {}, cur: null };
}
function play(inst, clip, { loop = true, fade = 0.15, speed = 1 } = {}) {
  if (!clip) return null;
  let a = inst.actions[clip.name]; if (!a) a = inst.actions[clip.name] = inst.mixer.clipAction(clip);
  if (inst.cur === a && loop) return a;
  a.reset(); a.setLoop(loop ? THREE.LoopRepeat : THREE.LoopOnce, Infinity); a.clampWhenFinished = !loop; a.timeScale = speed;
  a.play(); if (inst.cur && inst.cur !== a) inst.cur.crossFadeTo(a, fade, false);
  inst.cur = a; return a;
}

// ---------- state ----------
let G = null; // game state
const heroById = Object.fromEntries(HEROES.map(h => [h.id, h]));
let selected = (save.party || []).filter(id => heroById[id] && save.unlocked.includes(id)).slice(0, 5);
if (Q.get('party')) selected = Q.get('party').split(',').filter(id => heroById[id]).slice(0, 5);
let manual = false;
const keys = {}; let stickVec = { x: 0, y: 0 };

// ---------- synergy ----------
function computeSynergy(ids) {
  const defs = ids.map(i => heroById[i]); const cnt = { medieval: 0, modern: 0, space: 0 }; const roles = {};
  defs.forEach(d => { cnt[d.era]++; roles[d.role] = (roles[d.role] || 0) + 1; });
  const S = { hp: 1, rate: 1, cdr: 1, dmg: 1, taken: 1, gold: 1, aoe: 1, turret: 1, ranged: 1, regen: 0, chips: [] };
  if (cnt.medieval >= 2) { S.hp *= cnt.medieval >= 3 ? 1.3 : 1.12; S.regen += cnt.medieval >= 3 ? 1.5 : .5; S.chips.push(`중세 ${cnt.medieval}: 체력/회복`); }
  if (cnt.modern >= 2) { S.rate *= cnt.modern >= 3 ? 1.25 : 1.1; S.dmg *= cnt.modern >= 3 ? 1.1 : 1; S.chips.push(`현대 ${cnt.modern}: 공속/치명`); }
  if (cnt.space >= 2) { S.cdr *= cnt.space >= 3 ? .7 : .85; S.aoe *= cnt.space >= 3 ? 1.25 : 1.1; S.chips.push(`우주 ${cnt.space}: 쿨다운/범위`); }
  if (cnt.medieval && cnt.modern && cnt.space) { S.gold *= 1.2; S.dmg *= 1.05; S.chips.push('파편 연합: 엠버 +20%, 피해 +5%'); }
  if (roles.tank && roles.aura) { S.taken *= .85; S.chips.push('방패+오라: 받는 피해 -15%'); }
  if (roles.control && roles.caster) { S.aoe *= 1.25; S.chips.push('제어+마법: 범위 피해 +25%'); }
  if ((roles.engineer || roles.trapper) && roles.tank) { S.turret *= 1.3; S.chips.push('설치+방패: 설치물 +30%'); }
  if ((roles.gunner || 0) >= 2) { S.ranged *= 1.1; S.chips.push('사수 2: 원거리 +10%'); }
  return S;
}

// ---------- menu ----------
const SKILL_DESC = { barrier: '나침반 방벽: 4초간 파티 전체 받는 피해 -50%', heal: '치유: 파티와 나침반을 회복', aoe: '범위 마법: 적 무리에 광역 피해와 감속', pull: '중력장: 적을 끌어당기고 늦춤', turret: '포탑 설치: 일정 시간 자동 사격', trap: '함정 설치: 밟으면 폭발하며 감속', volley: '연속 사격: 여러 발을 연달아 발사', dash: '돌진 타격: 적에게 뛰어들어 범위 피해', aura: '지휘 오라: 파티 공격 속도 +25% (5초)', gold: '보급' };
let eraTab = 'all';
function renderMenu() {
  $('contBtn').classList.toggle('hidden', !save.run); if (save.run) $('contBtn').textContent = `이어하기 (스테이지 ${save.run.wave} · Lv${save.run.level})`;
  $('meta').textContent = `보유 엠버 ${save.embers} · 최고 스테이지 ${save.best} · 해금 ${save.unlocked.length}/21`;
  const tabs = $('tabs'); tabs.innerHTML = '';
  [['all', '전체'], ['medieval', '중세'], ['modern', '현대'], ['space', '우주']].forEach(([k, n]) => { const b = document.createElement('button'); b.className = 'tab' + (eraTab === k ? ' on' : ''); b.textContent = n; b.onclick = () => { eraTab = k; renderMenu(); }; tabs.appendChild(b); });
  const grid = $('grid'); grid.innerHTML = '';
  HEROES.filter(h => eraTab === 'all' || h.era === eraTab).forEach(h => {
    const unlocked = save.unlocked.includes(h.id);
    const d = document.createElement('div');
    d.className = `hc e-${h.era}` + (selected.includes(h.id) ? ' sel' : '') + (unlocked ? '' : ' lock');
    d.innerHTML = `${ptHtml(h.id, 'lg')}<b>${h.name}</b><span class="era" style="color:${ERA[h.era].color}">${ERA[h.era].name}</span><span class="role">${h.roleName}</span><p class="bl">${unlocked ? h.blurb : `<span class="lk">잠김 · ${h.cost} 엠버</span>`}</p><span class="info">i</span>${selected.includes(h.id) ? '<span class="pick">편성 ' + (selected.indexOf(h.id) + 1) + '</span>' : ''}`;
    d.querySelector('.info').onclick = e => { e.stopPropagation(); openDetail(h); };
    d.onclick = () => toggleHero(h);
    grid.appendChild(d);
  });
  const slots = $('slots'); slots.innerHTML = '';
  for (let i = 0; i < 5; i++) { const id = selected[i]; const d = document.createElement('div'); d.className = 'slot' + (id ? ' full' : ''); d.textContent = id ? heroById[id].name : `빈 슬롯 ${i + 1}`; if (id) { d.style.setProperty('--era', ERA[heroById[id].era].color); d.onclick = () => { selected = selected.filter(x => x !== id); renderMenu(); }; } slots.appendChild(d); }
  const S = computeSynergy(selected);
  $('preview').innerHTML = selected.length ? (S.chips.length ? S.chips.map(c => `<span class="chip">${c}</span>`).join(' ') : '활성 시너지 없음 (같은 시대 2명 이상이면 발동)') : '영웅을 눌러 파티에 넣으세요. i 버튼은 상세/3D 보기.';
  const b = $('startBtn'); b.disabled = selected.length < 1; b.textContent = selected.length === 5 ? '출정' : `출정 (${selected.length}/5명)`;
  fillPortraits(HEROES.filter(h => (eraTab === 'all' || h.era === eraTab)).sort((a, b) => (selected.includes(b.id) | 0) - (selected.includes(a.id) | 0) || (save.unlocked.includes(b.id) | 0) - (save.unlocked.includes(a.id) | 0)).map(h => h.id));
  $('credits').innerHTML = CREDITS;
}
function toggleHero(h) {
  const unlocked = save.unlocked.includes(h.id);
  if (!unlocked) { if (save.embers >= h.cost) { if (confirm(`${h.name} 해금: 엠버 ${h.cost}`)) { save.embers -= h.cost; save.unlocked.push(h.id); persist(); } } else { $('preview').textContent = `엠버가 부족합니다 (${h.cost} 필요)`; return; } }
  else if (selected.includes(h.id)) selected = selected.filter(x => x !== h.id);
  else if (selected.length < 5) selected.push(h.id);
  renderMenu();
}
// hero portraits: own offscreen render, cached as data URLs
const PORT_IMG = {}; let PORT_R = null, PORT_Q = Promise.resolve();
const EQI = { weapon: '<svg viewBox="0 0 24 24"><path d="M14.5 3.5 20.5 3.5 20.5 9.5 10 20 7.5 17.5 18 7z M5.5 15.5 8.5 18.5 5 22 2 22 2 19z" fill="currentColor"/></svg>', armour: '<svg viewBox="0 0 24 24"><path d="M12 2 20 5.5V12c0 5-3.6 8.6-8 10-4.4-1.4-8-5-8-10V5.5z" fill="currentColor"/></svg>', trinket: '<svg viewBox="0 0 24 24"><path d="M12 2 15 9 22 9.5 16.5 14 18.5 21.5 12 17.5 5.5 21.5 7.5 14 2 9.5 9 9z" fill="currentColor"/></svg>' };
function ptHtml(id, cls) { return `<span class="pt ${cls || ''}"><img data-pid="${id}" alt="" ${PORT_IMG[id] ? `src="${PORT_IMG[id]}"` : ''}></span>`; }
function fillPortraits(ids) {
  ids.forEach(id => { if (PORT_IMG[id]) return; PORT_Q = PORT_Q.then(async () => {
    if (PORT_IMG[id]) return; const def = heroById[id]; if (!def) return;
    try {
      const gltf = await loadModel(def.file);
      if (!PORT_R) { const r = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true }); r.outputColorSpace = THREE.SRGBColorSpace; r.setSize(160, 160, false); const sc = new THREE.Scene(); sc.add(new THREE.HemisphereLight(0xdfe8ff, 0x445066, 2.0)); const dl = new THREE.DirectionalLight(0xffe2b0, 2.2); dl.position.set(1.5, 2.5, 3); sc.add(dl); const cam = new THREE.PerspectiveCamera(26, 1, .1, 50); cam.position.set(0, 1.45, 2.1); cam.lookAt(0, 1.38, 0); PORT_R = { r, sc, cam }; }
      const inst = makeInstance(gltf, 1.75, 'y', 0); PORT_R.sc.add(inst.wrap); inst.mixer.update(0); PORT_R.r.render(PORT_R.sc, PORT_R.cam);
      PORT_IMG[id] = PORT_R.r.domElement.toDataURL('image/png'); PORT_R.sc.remove(inst.wrap);
    } catch (e) { return; }
    document.querySelectorAll(`img[data-pid="${id}"]`).forEach(im => im.src = PORT_IMG[id]);
  }); });
}
// 3D detail preview (own renderer)
let pv = null;
async function openDetail(h) {
  $('detail').classList.remove('hidden');
  const unlocked = save.unlocked.includes(h.id);
  $('dtext').innerHTML = `<b style="font-size:16px">${h.name}</b> <span style="color:${ERA[h.era].color}">${ERA[h.era].name} · ${h.roleName}</span><br>${h.blurb}<br>체력 ${h.hp} · 공격력 ${h.dmg || '-'} · 공속 ${h.rate} · 사거리 ${h.range} · 이동 ${h.speed}<br>스킬: ${SKILL_DESC[h.skill.type] || ''} (재사용 ${h.skill.cd}초)${unlocked ? '' : `<br>🔒 해금 ${h.cost} 엠버`}`;
  const sb = $('dsel'); sb.textContent = !unlocked ? `해금 (${h.cost} 엠버)` : selected.includes(h.id) ? '파티에서 빼기' : '파티에 넣기';
  sb.onclick = () => { toggleHero(h); $('detail').classList.add('hidden'); if (pv) pv.stop = true; };
  $('dclose').onclick = () => { $('detail').classList.add('hidden'); if (pv) pv.stop = true; };
  if (!pv) { const r = new THREE.WebGLRenderer({ canvas: $('pv'), antialias: true, alpha: true }); r.outputColorSpace = THREE.SRGBColorSpace; const sc = new THREE.Scene(); sc.add(new THREE.HemisphereLight(0xffffff, 0x445066, 2.2)); const dl = new THREE.DirectionalLight(0xffffff, 1.6); dl.position.set(2, 4, 3); sc.add(dl); const cam = new THREE.PerspectiveCamera(32, 260 / 320, .1, 50); cam.position.set(0, 1.25, 5.2); cam.lookAt(0, .9, 0); pv = { r, sc, cam, clock: new THREE.Clock(), inst: null, t: 0 }; r.setSize(260, 320, false); }
  pv.stop = false; if (pv.inst) { pv.sc.remove(pv.inst.wrap); pv.inst = null; }
  const gltf = await loadModel(h.file); if (pv.stop) return;
  const inst = makeInstance(gltf, 1.75, 'y', 0); pv.sc.add(inst.wrap); pv.inst = inst; pv.t = 0; pv.clipList = ['Idle', ...h.anim.map(n => ({ melee: 'Sword_Slash', gun: 'Gun_Shoot', punch: 'Punch_Left', kick: 'Kick_Right', cast: 'Interact', wave: 'Wave' }[n]))];
  pv.ci = -1; const loop = () => { if (pv.stop || pv.inst !== inst) return; requestAnimationFrame(loop); const dt = Math.min(pv.clock.getDelta(), .05); pv.t += dt; if (pv.t > (pv.ci <= 0 ? 2.2 : 1.6) || pv.ci < 0) { pv.t = 0; pv.ci = (pv.ci + 1) % pv.clipList.length; play(inst, findClip(inst.clips, new RegExp(pv.pclip = pv.clipList[pv.ci] + '$')), { loop: pv.ci === 0, fade: .12 }); } inst.wrap.rotation.y += dt * .6; inst.mixer.update(dt); pv.r.render(pv.sc, pv.cam); }; loop();
}
// ---------- story scenes (staged in the real game scene; own dialogue) ----------
const STORY = {
  // who: 영웅 id, null: 나레이션. 해당 영웅이 파티에 없으면 그 대사는 alt(중립 나레이션)로 바꾸고, alt가 없으면 생략한다(다른 영웅이 대신 말하지 않음). 모든 대사는 자체 작성.
  intro: [
    { who: null, t: '세 시대가 한 하늘 아래 겹친 밤. 갈라진 하늘 틈, 균열에서 쏟아진 어둠이 모든 불빛을 삼키고 있었다.' },
    { who: 'w_medieval', t: '마지막 나침반이 아직 빛나고 있다. 이 빛이 꺼지면 돌아갈 길도 같이 사라진다.', alt: '마지막 나침반이 아직 빛나고 있었다. 이 빛이 꺼지면 돌아갈 길도 같이 사라질 것이다.' },
    { who: 'm_farmer', t: '성벽이 있던 자리에 철골이 서 있고, 그 위로 별이 부서지고 있어요. 대체 몇 개의 세계가 섞인 거죠?' },
    { who: 'w_soldier', t: '균열의 가장자리는 세 가지 빛깔로 울고 있어. 전부 따라가 보면 중심에 닿을 거야.', alt: '균열의 가장자리가 세 가지 빛깔로 울고 있었다. 따라가 보면 중심에 닿을 것 같았다.' },
    { who: 'm_king', t: '재가 된 왕국의 왕으로서 명한다. 나침반을 지켜라. 그리고 균열의 끝까지 가자.', alt: '누군가 말했다. 나침반을 지키고, 균열의 끝까지 가자고.' },
  ],
  // 구역 도입 장면: 구역이 바뀔 때 한 번씩(save.story). 8구역 이후 순환 시 zone_loop.
  zone_1: [
    { who: null, t: '폐허의 모래가 식고, 길 끝에 겹겹이 쌓인 선로와 철골이 나타났다. 어느 시대의 것인지 아무도 알 수 없었다.' },
    { who: 'w_soldier', t: '저 아래로 굴러다니는 놈들이 달라졌어. 이쪽 목소리를 듣고 먼저 뛰어든다.', alt: '발밑에서 무언가 달려오는 소리가 났다. 이번 적들은 먼저 뛰어들었다.' },
    { who: null, t: '나침반의 빛이 한 걸음 앞에서 흔들렸다. 등불은 계속 길을 비췄다.' },
  ],
  zone_2: [
    { who: null, t: '공기가 시큼해졌다. 안개 너머에서 무언가 침을 뱉듯 빛을 쏘아 보냈다.' },
    { who: 'm_farmer', t: '멀리서 쏘는 것들이 있어요. 가까이 붙기 전에 먼저 맞아야 해요.', alt: '멀리서 쏘는 것들이 있었다. 가까이 붙기 전에 먼저 맞아야 했다.' },
    { who: null, t: '나침반이 낮게 울었다. 이곳에서는 한 곳에 머물면 안 된다는 뜻 같았다.' },
  ],
  zone_3: [
    { who: null, t: '바닥이 갈라지며 끈적한 어둠이 번졌다. 쓰러뜨린 것이 둘로 갈라져 다시 일어섰다.' },
    { who: 'm_king', t: '하나를 베면 둘이 된다. 수를 헤아리지 말고 한 곳에 힘을 모아라.', alt: '누군가 말했다. 하나를 베면 둘이 되니, 수를 헤아리지 말고 힘을 모으라고.' },
    { who: null, t: '균열의 소리가 한층 가까워졌다.' },
  ],
  zone_4: [
    { who: null, t: '붉은 하늘 아래 방패를 든 해골과 불붙은 무언가가 줄지어 다가왔다. 그중 몇은 불을 품고 달려들었다.' },
    { who: 'w_medieval', t: '터지는 것들은 거리를 두고 처리한다. 방패는 정면을 피해 부순다.', alt: '터지는 것들은 거리를 두고 처리해야 했다. 방패는 정면을 피해야 부서졌다.' },
    { who: null, t: '나침반의 불꽃이 가장 밝게 타올랐다. 하지만 이 길은 아직 중간이었다.' },
  ],
  zone_5: [
    { who: null, t: '발밑으로 계단이 열렸다. 잠긴 지하철, 끊긴 불빛 사이로 쥐떼가 선로를 타고 달려왔다.' },
    { who: 'w_soldier', t: '터널 안은 좁아. 돌진해 오는 것들이 먼저다. 줄이 흐트러지지 않게 버텨.', alt: '터널 안은 좁았다. 돌진해 오는 것들을 먼저 막아야 줄이 흐트러지지 않았다.' },
    { who: null, t: '승강장 표지판은 이미 지워진 이름을 가리키고 있었다.' },
  ],
  zone_6: [
    { who: null, t: '결정이 나무처럼 자란 숲. 가지마다 빛 조각이 얼어붙어, 걸을 때마다 유리 소리가 났다.' },
    { who: 'm_farmer', t: '저 반짝이는 해골들, 빠른 대신 한 번 맞으면 깨질 것 같아요.', alt: '반짝이는 해골들은 빠른 대신 한 번 맞으면 깨질 것 같았다.' },
    { who: null, t: '유리에 비친 하늘에는 세 시대의 달이 한꺼번에 떠 있었다.' },
  ],
  zone_7: [
    { who: null, t: '세 시대의 식물이 한 뿌리에서 자라는 정원. 이곳의 적은 지금까지 만난 모든 것을 닮아 있었다.' },
    { who: 'm_king', t: '여기가 균열의 심장에 가까운 곳이다. 모든 방식으로 오는 적을 모든 방식으로 막아라.', alt: '여기가 균열의 심장에 가까운 곳이라고 누군가 말했다. 모든 방식으로 오는 적을 막아야 했다.' },
    { who: null, t: '정원의 끝에서 나침반이 처음으로 두 번 울렸다.' },
  ],
  zone_loop: [
    { who: null, t: '균열이 다시 처음의 길을 열었다. 같은 풍경 같지만, 적의 걸음은 이전보다 거칠어졌다.' },
    { who: 'w_medieval', t: '끝은 아직 아니다. 나침반을 다시 지키자.', alt: '끝은 아직 아니었다. 나침반을 다시 지켜야 했다.' },
    { who: null, t: '등불은 꺼지지 않았다.' },
  ],
  boss_trex_post: [
    { who: null, t: '거대한 포효가 잦아들고, 균열이 한 번 더 크게 흔들렸다.' },
    { who: 'w_soldier', t: '저런 게 더 있다는 거지. 다음 길목까지 숨 돌릴 틈이 없겠어.', alt: '저런 것이 더 있을 것 같았다. 다음 길목까지 숨 돌릴 틈이 없었다.' },
    { who: null, t: '나침반이 다시 밝아졌다.' },
  ],
  // 장면 전환: 보스 등장 전, 첫 길목에서 나침반을 공명시킨 뒤. 각 장면은 한 번만 나온다(save.story[key]).
  boss_ogre_pre: [
    { who: null, t: '길 한가운데, 균열에서 떨어진 거인이 돌 같은 어깨를 들썩이며 일어섰다.' },
    { who: 'w_medieval', t: '균열에서 떨어진 놈이군. 나침반 앞에서 물러서면 이 길은 여기서 끝이다.', alt: '나침반 앞에서 물러서면 이 길은 여기서 끝난다. 모두가 그것을 알았다.' },
    { who: 'w_soldier', t: '머리부터 노릴게. 앞은 부탁해.' },
  ],
  boss_ogre_post: [
    { who: null, t: '거인이 쓰러진 자리에서 재가 흩어지고, 길목의 나침반이 조용히 다시 빛을 받았다.' },
    { who: 'm_farmer', t: '불이 따뜻해졌어요. 다들 상처를 보여 주세요, 이번엔 제대로 감아 드릴게요.' },
    { who: 'm_king', t: '쉬는 건 이 불이 켜져 있는 동안뿐이다. 날이 밝기 전에 다음 길목까지 간다.', alt: '쉴 수 있는 건 이 불이 켜져 있는 동안뿐이었다. 날이 밝기 전에 다음 길목까지 가야 했다.' },
  ],
  boss_trex_pre: [
    { who: null, t: '땅이 울렸다. 어느 먼 시대의 심연에서 올라온 이빨이 어둠 속에서 번뜩였다.' },
    { who: 'w_witch', t: '저건 이쪽 세계 것이 아니야. 균열이 아주 먼 시대의 심연까지 끌어당기고 있어.' },
    { who: 'w_medieval', t: '무엇이든 불빛 앞에서는 똑같다. 간다.', alt: '무엇이든 불빛 앞에서는 똑같았다. 일행은 앞으로 나섰다.' },
  ],
  boss_mech_pre: [
    { who: null, t: '무너진 철골 사이에서 폐허의 기계가 눈을 떴다. 오래 꺼져 있던 붉은 빛이 다시 들어왔다.' },
    { who: 'w_soldier', t: '아직 움직이다니. 이 균열은 시대를 가리지 않는군.' },
    { who: 'm_king', t: '쇠로 된 적이라도 나침반의 빛은 꺼뜨리지 못한다. 진형을 유지하라.', alt: '쇠로 된 적이라도 나침반의 빛은 꺼뜨리지 못한다. 일행은 진형을 유지했다.' },
  ],
  boss_mech_post: [
    { who: null, t: '붉은 빛이 꺼지고, 철골 사이로 바람이 지나갔다. 균열은 아직 닫히지 않았다. 나침반이 한 뼘 더 먼 곳을 비추었다.' },
    { who: 'm_king', t: '여기까지가 첫 길이다. 균열은 더 깊은 곳으로 이어진다. 다음 원정을 준비하라.', alt: '여기까지가 첫 길이었다. 균열은 더 깊은 곳으로 이어지고 있었다. 일행은 다음 원정을 준비했다.' },
    { who: 'w_medieval', t: '나침반이 남아 있는 한 길도 남아 있다. 다시 나서자.', alt: '나침반이 남아 있는 한, 길도 남아 있었다.' },
  ],
};
let CINE = null;
function cineStart() {
  const lx = -1.8, cz = CEN.z, saved = G.heroes.map(h => ({ h, p: h.inst.wrap.position.clone(), r: h.inst.wrap.rotation.y }));
  const n = G.heroes.length;
  G.heroes.forEach((h, i) => { const k = n > 1 ? i / (n - 1) : .5; h.inst.wrap.position.set(lx + 1.3 + k * 4.4, 0, cz + .6 + Math.abs(k - .5) * 1.2); h.inst.wrap.rotation.y = (.5 - k) * .35; try { play(h.inst, findClip(h.inst.clips, /Idle$/), { loop: true, fade: .1 }); } catch (e) { } });
  // the rift: jagged emissive crack + soft glow + pink rim light, built here (own code)
  const rift = new THREE.Group(); const sh = new THREE.Shape(); const pts = [[0, 14], [-.5, 10], [.35, 7.5], [-.7, 4.6], [.6, 2.2], [-.2, 0], [.1, 0], [.8, 2.2], [-.4, 4.6], [.9, 7.5], [.05, 10], [.55, 14]]; sh.moveTo(pts[0][0], pts[0][1]); pts.slice(1).forEach(p => sh.lineTo(p[0], p[1]));
  const crack = new THREE.Mesh(new THREE.ShapeGeometry(sh), new THREE.MeshBasicMaterial({ color: new THREE.Color(1, .85, .97).multiplyScalar(2.4), fog: false })); rift.add(crack);
  const cv = document.createElement('canvas'); cv.width = cv.height = 128; const cx = cv.getContext('2d'), gr = cx.createRadialGradient(64, 64, 0, 64, 64, 64); gr.addColorStop(0, 'rgba(255,120,200,.85)'); gr.addColorStop(.4, 'rgba(170,70,220,.35)'); gr.addColorStop(1, 'rgba(170,70,220,0)'); cx.fillStyle = gr; cx.fillRect(0, 0, 128, 128);
  const glow = new THREE.Mesh(new THREE.PlaneGeometry(16, 20), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(cv), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })); glow.position.set(0, 6, -.2); rift.add(glow);
  rift.scale.x = .55; rift.position.set(lx + 3.2, 0, cz - 9); scene.add(rift);
  const rim = new THREE.PointLight(0xff6fc0, 70, 20, 2); rim.position.set(lx + 3.2, 4, cz - 4); scene.add(rim);
  CINE = { t: 0, saved, rift, rim, lx, cz, tick(dt) { this.t += dt; const k = Math.min(1, this.t / 14), e = k * k * (3 - 2 * k); camera.position.set(this.lx + 4.2 - e * 1.2, 1.5 + e * .2, this.cz + 9.2 - e * 1.6); camera.lookAt(this.lx + 3.4 - e * .5, 1.45 + e * .1, this.cz); this.rim.intensity = 60 + Math.sin(this.t * 2.2) * 14; this.rift.children[1].material.opacity = .85 + Math.sin(this.t * 3.1) * .12; saved.forEach(o => o.h.inst.mixer.update(dt)); } };
  camera.fov = PORT ? 58 : 36; camera.updateProjectionMatrix(); document.body.classList.add('cine');
}
function cineEnd() {
  if (!CINE) return; const c = CINE; CINE = null; scene.remove(c.rift, c.rim); c.saved.forEach(o => { o.h.inst.wrap.position.copy(o.p); o.h.inst.wrap.rotation.y = o.r; });
  document.body.classList.remove('cine'); camera.fov = PORT ? 58 : 42; camera.updateProjectionMatrix();
}
function showStory(key, done) {
  const party = G.heroes.map(h => h.def);
  // 해당 영웅이 파티에 없으면 중립 나레이션(alt)으로 바꾸고, alt가 없으면 생략. 다른 영웅이 대신 말하지 않는다.
  const lines = STORY[key].map(l => (!l.who || party.some(p => p.id === l.who)) ? l : (l.alt ? { who: null, t: l.alt } : null)).filter(Boolean); let i = 0;
  const beat = key !== 'intro';   // 장면 전환(보스 전후): 3D 연출 없이 게임 화면 위에 대사만. 일러스트 파일은 요청하지 않는다.
  const el = document.createElement('div'); el.id = 'story'; if (beat) el.className = 'beat';
  el.innerHTML = `<div class="vig"></div><button class="skip" id="stSkip">건너뛰기</button><div class="dlg" id="stDlg"></div>`;
  document.body.appendChild(el); if (!beat) cineStart();
  fillPortraits(party.map(d => d.id));
  let ended = false;
  const end = () => { if (ended) return; ended = true; el.classList.add('out'); cineEnd(); setTimeout(() => { el.remove(); done(); }, 350); };   // 페이드가 끝나 요소가 사라진 뒤 다음 장면/콜백 진행
  const draw = () => {
    const l = lines[i], d = $('stDlg'), h = l.who ? party.find(p => p.id === l.who) : null;
    d.innerHTML = `${h ? ptHtml(h.id, 'lg') : '<span class="pt lg nar">◈</span>'}<div class="tx"><b class="${h ? '' : 'nar'}" ${h ? `style="color:${ERA[h.era].color}"` : ''}>${h ? h.name : '나레이션'}</b><p>${l.t}</p></div><span class="nx">${i + 1} / ${lines.length} · 클릭하여 계속</span>`;
    d.classList.remove('in'); void d.offsetWidth; d.classList.add('in');
  };
  if (!lines.length) { end(); return; }
  el.onclick = e => { if (e.target.id === 'stSkip') return end(); if (++i >= lines.length) end(); else draw(); };
  draw();
}
// 한 번만 나오는 장면(보스 전후). 사용자가 건너뛰어도 본 것으로 저장한다. ?nostory=1 로 끌 수 있다(시험용).
function storyBeat(key, then) {
  if (!STORY[key] || Q.get('nostory') || (save.story && save.story[key]) || document.getElementById('story')) { then && then(); return; }
  G.storyOpen = true;   // paused는 정비/카드 창과 겹치므로 따로 둔다
  showStory(key, () => { save.story = Object.assign(save.story || {}, { [key]: 1 }); persist(); if (G) G.storyOpen = false; then && then(); });
}
$('startBtn').onclick = () => {
  if (save.run) {
    const g = emberGain(save.run.maxStage, save.run.relics);
    if (!confirm(`진행 중인 원정(스테이지 ${save.run.wave}, Lv${save.run.level})이 있습니다.\n[확인] 포기하고 정산: 엠버 +${g}을 받고, 이 원정의 장비/레벨/은화는 사라지며 새로 출정합니다.\n[취소] 그대로 두고 "이어하기"를 사용합니다.`)) return;
    save.embers += g; save.best = Math.max(save.best || 0, save.run.maxStage); save.run = null; persist();
  }
  save.party = selected.slice(); persist();
  if (!(save.story && save.story.intro)) startGame().then(() => { if (!G || G.over) return; G.paused = true; showStory('intro', () => { save.story = Object.assign(save.story || {}, { intro: 1 }); persist(); if (G) G.paused = false; }); }); else startGame(); };
$('contBtn').onclick = () => { if (save.run) startGame(true); };
$('resetBtn').onclick = () => { if (confirm('저장 데이터를 지울까요?')) { localStorage.removeItem(SAVE_KEY); location.reload(); } };

// ---------- game ----------
const ENY = {}; // enemy loaded defs
// ----- 구역 고유 규칙(약하게 시작) / 구역 수호자(구역 마지막 스테이지의 일반 보스 1마리를 변형) -----
// 규칙은 실제로 구현된 효과만 쓴다. 도입 한 줄(구역 전환 장면) + 구역 입장 토스트 + HUD 표기 + 작동 시 토스트/링으로 알린다.
const ZRULE = [
  { n: '낙석', line: '무너지는 성벽에서 돌이 떨어진다. 바닥의 붉은 원이 보이면 그 자리를 피해라.', t: 13 },
  { n: '대로', line: '넓은 대로에서는 돌격 쥐가 더 자주 달려든다. 돌진 신호를 보고 대비해라.' },
  { n: '신호', line: '정거장의 신호에 이끌려 독침 감염자가 더 자주 쏜다(공격 간격 -25%). 먼저 잡아라.' },
  { n: '잔재', line: '균열의 잔재가 남아, 쓰러진 적 일부가 쥐 한 마리로 다시 일어난다.' },
  { n: '과열', line: '열기에 적이 거칠어진다(적 피해 +10%). 대신 처치로 플레어가 더 빨리 찬다(+30%).' },
  { n: '질주', line: '터널의 어둠 속에서 일반 적이 15% 빠르게 달려든다.' },
  { n: '결정', line: '유리 해골이 쓰러질 때 결정이 터진다. 붉은 원 안에 서 있지 마라.' },
  { n: '개화', line: '정원이 20초마다 개화해 적 체력을 8% 되살린다. 짧게 몰아쳐라.', t: 20 },
];
const zk = () => ((G && G.zone) | 0) % ZONES.length;
const zrule = () => ZRULE[zk()];
const zr = () => zk();
const hudRule = () => ` · 규칙 ${zrule().n}`;
// 수호자: 구역 마지막 스테이지(5의 배수)의 보스 1마리를 그대로 쓰고(중복 출현/보상 2중 처리 없음), 이름·체력·2단계 소환만 바꾼다.
const GUARD = [
  { name: '성문지기', adds: ['shield_skel', 'shield_skel', 'shield_skel'] },
  { name: '대로의 폭주자', adds: ['rush_rat', 'rush_rat', 'rush_rat', 'rush_rat'] },
  { name: '관제 잔해', adds: ['spitter', 'spitter', 'spitter'] },
  { name: '틈새의 포식자', adds: ['splitter', 'splitter'] },
  { name: '심장의 파수꾼', adds: ['bomber', 'bomber', 'bomber', 'bomber'] },
  { name: '선로의 지배자', adds: ['rush_rat', 'rush_rat', 'bomber', 'bomber'] },
  { name: '결정의 군주', adds: ['glass_skel', 'glass_skel', 'glass_skel', 'glass_skel'] },
  { name: '정원의 주인', adds: ['glass_skel', 'splitter', 'bomber', 'spitter'] },
];
function applyGuardian(e) {
  const g = GUARD[zk()]; e.guard = g; e.def = Object.assign({}, e.def, { name: g.name + ' · ' + e.def.name });
  e.hp *= 1.15; e.maxhp = e.hp; e.inst.wrap.scale.setScalar(1.12); ring(e.pos, 5, 0xffd36b, .9); toast(`${e.def.name} 등장!`);
}
function guardAdds(e) {
  if (!e.guard) return; const at = e.pos;
  e.guard.adds.forEach((k, i) => after(.3 + i * .35, () => { if (!G || !G.enemies || !e.alive) return; const c = spawnEnemy(k); c.pos.set(at.x + 2 + i * .9, 0, at.z + (i % 2 ? 1.6 : -1.6)); c.inst.wrap.position.copy(c.pos); ring(c.pos, 1.4, 0xffd36b, .4); }));
  toast('수호자가 수하를 부릅니다!');
}
// 구역 규칙 중 주기 효과(낙석, 개화). 전투 중(fight/boss)에만 돈다.
// 예고 원(낙석/결정): 자동전투 영웅은 원 안에 있으면 벗어나고, 직접 조작(수동) 중이면 플레이어가 피한다.
function hazard(pos, r, life) { (G.hazards = G.hazards || []).push({ pos: pos.clone(), r, until: G.t + life }); }
function zoneNote(t) { const e = $('ruleNote'); if (!e) return; e.textContent = t; e.style.opacity = 1; clearTimeout(zoneNote.h); zoneNote.h = setTimeout(() => e.style.opacity = 0, 1800); }
// 규칙 배너: 구역 첫 진입 때 "대기" 상태로 두고, 이야기 장면/일시정지가 없는 프레임에서 한 번 표시한다(타이머로 기다리지 않음).
function showRuleBanner(zi) { G.pendingRule = zi % ZONES.length; }
function flushRuleBanner() {
  if (G.pendingRule == null || document.getElementById('story') || G.paused || G.storyOpen) return;
  const R = ZRULE[G.pendingRule]; G.pendingRule = null; const e = $('ruleBanner');
  e.textContent = `구역 규칙 · ${R.n}: ${R.line}`; e.style.opacity = 1; clearTimeout(showRuleBanner.h); showRuleBanner.h = setTimeout(() => e.style.opacity = 0, 8000);
}
function zoneRuleStep(dt, living) {
  if (!G.waveActive || !living.length) return; const z = zr(), R = ZRULE[z] || {}; if (!R.t) return;
  G.zrT = (G.zrT == null ? R.t * .6 : G.zrT) - dt; if (G.zrT > 0) return; G.zrT = R.t;
  if (z === 0) {
    const h = living[Math.floor(Math.random() * living.length)], ang = Math.random() * 6.283, at = h.pos.clone().add(new THREE.Vector3(Math.cos(ang) * 1.3, 0, Math.sin(ang) * 1.3));
    ring(at, 2.2, 0xff5a3a, 1.6); hazard(at, 2.2, 1.7); zoneNote('낙석!');
    after(1.6, () => { if (!G || !G.heroes) return; ring(at, 2.2, 0xffe0a0, .35); G.heroes.forEach(x => x.alive && x.pos.distanceTo(at) < 2.2 && damageHero(x, x.maxhp * .06)); });
  } else if (z === 7) {
    const live = G.enemies.filter(e => e.alive); if (!live.length) return;
    live.filter(e => !e.def.boss).forEach(e => { e.hp = Math.min(e.maxhp, e.hp + e.maxhp * .08); }); ring(lightCarrier().pos, 7, 0x9cff7a, .9); zoneNote('정원 개화: 적 체력 +8%');
  }
}
// 구역 도입 한 줄에 규칙을 알리고, 수호자 전용 대사와 나침반 단서(구역마다 한 줄), 첫 순환의 결말을 추가한다.
for (let k = 1; k < ZONES.length; k++) STORY['zone_' + k].splice(1, 0, { who: null, t: '구역 규칙 · ' + ZRULE[k].n + ': ' + ZRULE[k].line });
const N = t => ({ who: null, t });
Object.assign(STORY, {
  guard_0_pre: [N('무너진 석문 위로 거대한 그림자가 일어섰다. 성문을 지키던 것은 사람이 아니었다.'), { who: 'w_medieval', t: '이 문은 내가 아는 문이 아니다. 하지만 지나가야 한다.', alt: '이 문은 아무도 지나갈 수 없다는 듯 막아서고 있었다.' }],
  guard_0_post: [N('문이 열리자 나침반의 바늘이 처음으로 한 방향에 멈췄다. 철골이 서 있는 도시 쪽이었다.')],
  guard_1_pre: [N('대로 한복판에서 불붙은 무언가가 땅을 긁었다. 이 길의 폭주자가 길을 막고 있었다.'), { who: 'w_soldier', t: '저놈 뒤에 쥐떼가 따라온다. 돌진 신호부터 봐.', alt: '그 뒤로 쥐떼가 따라붙고 있었다. 돌진 신호부터 살펴야 했다.' }],
  guard_1_post: [N('폭주자가 쓰러지자 나침반 바늘이 위로 들렸다. 하늘에서 떨어진 무엇인가를 가리켰다.')],
  guard_2_pre: [N('정거장의 관제 잔해가 꺼진 눈을 떴다. 안개 속에서 독침이 쏟아졌다.'), { who: 'm_farmer', t: '멀리서 쏘는 것들부터 줄여야 해요. 가까이 가면 늦어요.', alt: '멀리서 쏘는 것들부터 줄여야 했다.' }],
  guard_2_post: [N('잔해 속에서 나침반 뒷면에 새겨진 선이 한 줄 드러났다. 세 시대가 겹친 곳으로, 라고 읽혔다.')],
  guard_3_pre: [N('균열 틈에서 올라온 것이 몸을 둘로 나누며 웃었다. 이 틈의 포식자였다.'), { who: 'm_king', t: '갈라지는 것을 베지 마라. 본체에 힘을 모아라.', alt: '갈라지는 것을 베지 말고 본체에 힘을 모아야 했다.' }],
  guard_3_post: [N('틈이 잠시 닫혔다. 나침반 바늘이 한참을 돌다가 아래를 가리켰다. 파편의 심장이 있는 곳이었다.')],
  guard_4_pre: [N('심장의 자리를 지키던 파수꾼이 불꽃을 뿜으며 일어섰다. 그 주위로 폭주 쥐들이 몰려들었다.'), { who: 'w_witch', t: '마지막 파편이 저 뒤에서 울고 있어. 꺼뜨리지 마.', alt: '마지막 파편이 그 뒤에서 울고 있었다.' }],
  guard_4_post: [N('파편의 빛이 나침반과 공명했다. 바늘은 땅 밑, 끊긴 선로가 이어진 곳을 가리켰다.')],
  guard_5_pre: [N('선로 끝에서 어둠이 레일을 타고 밀려왔다. 지하의 지배자가 모든 것을 앞세우고 달려왔다.'), { who: 'w_soldier', t: '좁은 곳이다. 먼저 오는 것부터 막아.', alt: '좁은 곳이었다. 먼저 오는 것부터 막아야 했다.' }],
  guard_5_post: [N('승강장 끝, 벽에 비친 나침반 빛이 반짝이는 숲을 가리켰다.')],
  guard_6_pre: [N('결정 가지 사이로 유리의 군주가 걸어 나왔다. 걸음마다 맑은 소리가 났고, 해골들이 그 소리를 따랐다.'), { who: 'm_farmer', t: '터질 때 붉은 원이 생겨요. 그 안에 서 있지 마요.', alt: '터질 때 붉은 원이 생겼다. 그 안에 서 있으면 안 되었다.' }],
  guard_6_post: [N('유리에 비친 하늘에는 세 시대의 달이 한꺼번에 떠 있었다. 나침반이 정원 쪽으로 기울었다.')],
  guard_7_pre: [N('시간의 정원 한가운데, 세 시대의 뿌리가 한 몸에 얽힌 정원의 주인이 일어섰다.'), { who: 'm_king', t: '이것이 길의 끝이다. 지금까지 만난 모든 방식이 섞여 있다. 하나씩 끊어라.', alt: '지금까지 만난 모든 방식이 섞여 있었다. 하나씩 끊어야 했다.' }],
  guard_7_post: [N('정원의 주인이 쓰러지자 꽃들이 일제히 시들었다. 나침반이 처음으로 두 번 울렸다.')],
  ending: [
    N('나침반이 균열의 가장자리를 한 뼘 닫았다. 세 시대의 하늘이 겹쳐 있던 자리에 처음으로 별이 하나 보였다.'),
    { who: 'm_king', t: '길은 끝나지 않았다. 균열은 다시 첫 길로 이어져 있다. 그래도 불은 꺼지지 않았다.', alt: '길은 끝나지 않았다. 균열은 다시 첫 길로 이어져 있었다. 그래도 불은 꺼지지 않았다.' },
    N('나침반의 바늘이 천천히 돌아, 처음 출발한 폐성 쪽을 가리켰다. 원정은 계속된다.'),
  ],
});
// ----- 구역 전용 적: 새 모델 없이 기존 7종 모델을 쓰고, 색/크기/행동만 다르게 한다(행동: armor, charge, ranged, split, regen, bomb) -----
const VARS = {
  shield_skel: { base: 'skeleton', name: '방패 해골', tint: 0x9fb4d0, sc: 1.1, hp: 1.5, armor: .55 },
  rush_rat: { base: 'rat', name: '돌격 쥐', tint: 0xff9a6a, charge: 1 },
  spitter: { base: 'zombie', name: '독침 감염자', tint: 0x9cff7a, hp: .8, ranged: 9, cd: 2.4 },
  splitter: { base: 'zombie', name: '분열 감염자', tint: 0xd68cff, sc: 1.25, hp: 1.6, split: 2 },
  bomber: { base: 'rat', name: '폭주 쥐', tint: 0xffe05a, sc: 1.2, hp: .7, bomb: 1, speedK: 1.4 },
  regen_golem: { base: 'lava', name: '재생 골렘', tint: 0x8affb0, regen: .02, armor: .8 },
  glass_skel: { base: 'skeleton', name: '유리 해골', tint: 0xa8f0ff, hp: .55, speedK: 1.5, dmgK: 1.3 },
  // 구역 정예(구역마다 3번째 스테이지에 1마리): 새 모델 없이 기존 모델을 크게 키우고 구역 규칙에 맞춘 행동을 준다. rew는 정예 보상(>=15)
  el_0: { base: 'skeleton', name: '성문 철갑병', tint: 0xc9b27a, sc: 1.7, hp: 9, armor: .6, dmgK: 1.6, rew: 15 },
  el_1: { base: 'rat', name: '폭주 선봉쥐', tint: 0xff7a4a, sc: 2.6, hp: 22, charge: 1, dmgK: 3, rew: 15 },
  el_2: { base: 'zombie', name: '관제 독침체', tint: 0x7aff9c, sc: 1.5, hp: 7, ranged: 9, cd: 2.2, dmgK: 1.8, rew: 15 },
  el_3: { base: 'zombie', name: '틈새 분열체', tint: 0xe08cff, sc: 1.8, hp: 8, split: 3, rew: 15 },
  el_5: { base: 'rat', name: '선로 폭주체', tint: 0xffe05a, sc: 2.4, hp: 20, bomb: 1, speedK: 1.2, dmgK: 4, rew: 15 },
  el_6: { base: 'skeleton', name: '결정 기사', tint: 0xa8f0ff, sc: 1.6, hp: 8, speedK: 1.25, dmgK: 1.9, armor: .8, rew: 15 },
  el_7: { base: 'lava', name: '뿌리 수호자', tint: 0x9cff7a, regen: .012, armor: .75, rew: 15 },
};
function enemyDef(key) {
  const v = VARS[key]; if (!v) return ENEMIES[key];
  const b = ENEMIES[v.base];
  return Object.assign({}, b, v, { hp: b.hp * (v.hp || 1), speed: b.speed * (v.speedK || 1), animSpeed: b.animSpeed * (v.speedK || 1), dmg: b.dmg * (v.dmgK || 1), h: b.h * (v.sc || 1), r: b.r * (v.sc || 1), reward: v.rew || Math.max(1, Math.round(b.reward * 1.3)), cd: v.cd || b.cd, reach: v.bomb ? 1.2 : b.reach });
}
async function preloadEnemy(key) {
  if (VARS[key]) key = VARS[key].base;
  const d = ENEMIES[key]; if (!d) return;
  if (!d.gltf) d.gltf = await loadModel(d.file);
}
let starting = false;   // 시작/이어하기 진행 중 재진입 방지(중복 호출 시 영웅이 중복 생성되던 문제)
async function startGame(resume) {
  if (starting) return; starting = true;
  const sb = $('startBtn'), cb = $('contBtn'); if (sb) sb.disabled = true; if (cb) cb.disabled = true;
  try { await startGameRun(resume); }
  catch (err) { console.error(err); if (G && G.state === 'init') { try { cleanup(); } catch (e2) { G = null; } } $('loading').classList.add('hidden'); $('menu').classList.remove('hidden'); $('hud').classList.add('hidden'); toast(err && err.propFail ? '모델을 불러오지 못했습니다. 네트워크를 확인하고 다시 눌러 주세요' : '시작에 실패했습니다. 다시 눌러 주세요'); }
  finally { starting = false; if (sb) sb.disabled = selected.length < 1; if (cb) cb.disabled = false; }
}
async function startGameRun(resume) {
  const R = resume ? save.run : null; if (!R) save.run = null;
  $('loading').classList.remove('hidden');
  await ensureProps();
  if (G) cleanup();
  if (R) selected = R.party.filter(id => heroById[id]);
  const S = computeSynergy(selected);
  if (FX.ok) try { FX.ctx.stopAll(); FX.live = []; } catch (e) { }
  G = { S, heroes: [], enemies: [], proj: [], fx: [], turrets: [], timers: [], wave: 0, kills: 0, earned: 0, lantern: 100, lanternMax: 100, over: false, waveActive: false, spawnQ: [], flames: 3, W: 0, state: 'init', packs: [], packNo: 0, packsDone: 0, marching: false, stT: 0, nextW: 0, t: 0, camp: { whet: 0, dress: 0, oil: 0, tonic: 0 }, tonics: 2, loot: [], relics: 0, maxStage: 0, silverMul: 1, xp: 0, level: 1, pendingCards: 0, cardStack: {}, holdCount: 0, st: { downs: 0, minHp: 1, t: 0 }, bonus: { atk: 1, hp: 1, rate: 1, speed: 1, cdr: 1, gold: 1 }, boss: null, flare: 0 };
  for (let i = 0; i < selected.length; i++) {
    const def = heroById[selected[i]]; const gltf = await loadModel(def.file);
    const inst = makeInstance(gltf, 2.5, 'y', 0);
    const hero = { def, inst, hp: def.hp * S.hp, maxhp: def.hp * S.hp, pos: new THREE.Vector3(Math.cos(i * 1.2) * 3 + 0, 0, 3 + Math.sin(i * 1.2) * 2), atkCd: 0, skCd: 3 + i, alive: true, busy: 0, face: 0, idx: i };
    hero.clips = { idle: findClip(inst.clips, /Idle$/) || findClip(inst.clips, /Idle/), walk: findClip(inst.clips, /Walk$/), run: findClip(inst.clips, /Run$/), melee: findClip(inst.clips, /Sword_Slash$/), gun: findClip(inst.clips, /Gun_Shoot$/), punch: findClip(inst.clips, /Punch_Left$/), kick: findClip(inst.clips, /Kick_Right$/), cast: findClip(inst.clips, /Interact$/), wave: findClip(inst.clips, /Wave$/), die: findClip(inst.clips, /Death$/), hit: findClip(inst.clips, /HitRecieve$/) };
    hero.attackClips = def.anim.map(n => hero.clips[n]).filter(Boolean);
    inst.wrap.position.copy(hero.pos); scene.add(inst.wrap); play(inst, hero.clips.idle);
    G.heroes.push(hero);
  }
  buildPartyUI();
  $('menu').classList.add('hidden'); $('modal').classList.add('hidden'); $('hud').classList.remove('hidden'); $('loading').classList.add('hidden');
  $('stick').classList.toggle('hidden', !('ontouchstart' in window));
  updateHUD();
  G.bonus.atk *= 1 + .06 * boonLv('dmg'); G.bonus.gold *= 1 + .1 * boonLv('silver'); G.bonus.xp = (G.bonus.xp || 1) * (1 + .08 * boonLv('xp'));
  { const k = 1 + .06 * boonLv('hp'); G.heroes.forEach(h => { h.maxhp *= k; h.hp *= k; }); }
  const startWave = parseInt(Q.get('wave') || '0', 10) || (1 + Math.min(boonLv('start'), Math.max(0, (save.best || 0) - 3)));
  G.wave = Math.max(1, startWave); G.maxStage = G.wave - 1;
  if (R) { restoreRun(R); toast(`이어하기: 스테이지 ${G.wave}`); }
  await beginStage();   // 첫 스테이지 준비 실패도 startGame의 복구 경로로 잡히게 기다린다
}
function cleanup() {
  if (G.lightMesh) scene.remove(G.lightMesh);
  [...G.heroes.map(h => h.inst.wrap), ...G.enemies.map(e => e.inst.wrap), ...G.proj.map(p => p.mesh), ...G.fx.map(f => f.mesh), ...G.turrets.map(t => t.mesh)].forEach(o => scene.remove(o)); G.turrets.forEach(t => freeProp(t.mesh)); G.fx.forEach(f => { if (f.trail) freePuff(f.mesh); else { f.mesh.geometry.dispose(); f.mesh.material.dispose(); } });
  G = null;
}
function buildPartyUI() {
  const p = $('party'); p.innerHTML = '';
  G.heroes.forEach(h => {
    const c = document.createElement('div'); c.className = 'card'; c.style.setProperty('--era', ERA[h.def.era].color);
    c.innerHTML = `<div class="n">${h.def.name}</div><div class="bar"><div class="hp"></div></div><div class="bar cd"><div class="cd"></div></div>`;
    h.ui = c; p.appendChild(c);
  });
  const syn = $('synergy'); syn.innerHTML = G.S.chips.map(c => `<span class="chip">${c}</span>`).join('');
}
function toast(t) { const e = $('toast'); e.textContent = t; e.style.opacity = 1; clearTimeout(toast.h); toast.h = setTimeout(() => e.style.opacity = 0, 1600); }
function updateHUD() {
  $('flareBtn').textContent = G.flare >= 1 ? '플레어 발사!' : `플레어 ${Math.floor((G.flare || 0) * 100)}%`; $('flareBtn').classList.toggle('ready', G.flare >= 1);
  $('wave').textContent = G.wave; $('kills').textContent = G.kills; $('embers').textContent = G.earned;
  $('lanternFill').style.width = Math.min(100, G.packsDone / 4 * 100) + '%';
  $('lanternTxt').textContent = `${ZONES[Math.max(0, Math.floor((G.wave - 1) / 5)) % ZONES.length].name} · 나침반 ×${G.flames}${hudRule()} · ${Math.min(G.packNo, 3)}/3 무리${G.packsDone >= 4 ? ' · 보스 격파' : ''} · Lv${G.level} (${Math.floor(G.xp)}/${xpNeed(G.level)})`;
  G.heroes.forEach(h => { h.ui.classList.toggle('dead', !h.alive); h.ui.querySelector('.hp').style.width = Math.max(0, h.hp / h.maxhp * 100) + '%'; const cdv = 1 - Math.max(0, h.skCd) / (h.def.skill.cd * G.S.cdr * G.bonus.cdr); h.ui.querySelector('.cd').style.width = Math.min(100, cdv * 100) + '%'; });
  $('modeBtn').textContent = manual ? '수동 (Space)' : '위임 (Space)';
  if (G.boss && G.boss.alive) { $('bossBar').classList.remove('hidden'); $('bossName').textContent = G.boss.def.name + (G.boss.ph2 ? ' · 격분' : ''); $('bossFill').style.width = Math.max(0, G.boss.hp / G.boss.maxhp * 100) + '%'; } else $('bossBar').classList.add('hidden');
}
$('modeBtn').onclick = () => { manual = !manual; };
$('flareBtn').onclick = () => { fireFlare(); };
$('speedBtn').onclick = () => { save.speed = save.speed === 1 ? 2 : save.speed === 2 ? 4 : 1; persist(); $('speedBtn').textContent = save.speed + '배속'; };
$('speedBtn').textContent = save.speed + '배속';
addEventListener('keydown', e => { keys[e.code] = true; if (e.code === 'Space') { e.preventDefault(); if (G && G.storyOpen) return; manual = !manual; e.preventDefault(); } });
addEventListener('keyup', e => keys[e.code] = false);
{ // touch stick
  const st = $('stick'), kn = $('knob'); let act = false;
  const mv = e => { const r = st.getBoundingClientRect(); const t = e.touches ? e.touches[0] : e; let x = (t.clientX - r.left - 55) / 55, y = (t.clientY - r.top - 55) / 55; const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; } stickVec = { x, y }; kn.style.left = 35 + x * 35 + 'px'; kn.style.top = 35 + y * 35 + 'px'; };
  st.addEventListener('touchstart', e => { act = true; mv(e); e.preventDefault(); }, { passive: false });
  st.addEventListener('touchmove', e => { if (act) mv(e); e.preventDefault(); }, { passive: false });
  st.addEventListener('touchend', () => { act = false; stickVec = { x: 0, y: 0 }; kn.style.left = kn.style.top = '35px'; });
}

// ----- waves -----
// 내 설계: 전투를 길게 하려고 무리당 적 수를 늘리고(CROWD), 적 한 마리의 보상/드랍/플레어 충전은 같은 비율로 줄여 경제는 유지한다.
const CROWD = 3.6, crowdK = e => (e.def.boss || e.def.reward >= 15) ? 1 : 1 / CROWD;
function waveComposition(w) {
  const q = []; const z = Math.floor((w - 1) / 5), zk = z % ZONES.length, inZ = (w - 1) % 5; // inZ: 구역 안 순번(0~4)
  const n = Math.round((9 + Math.floor(w * 2.2)) * CROWD);
  // 구역별 적 구성(가중치). 앞 3개 구역은 기존 일반 적 + 구역 전용 적 1~2종, 뒤 구역은 전용 적이 더 많이 섞인다.
  const T = [
    [['rat', 5], ['zombie', 4], ['shield_skel', inZ >= 1 ? 3 : 0]],
    [['rat', 3], ['zombie', 3], ['skeleton', 3], ['rush_rat', inZ >= 1 ? 4 : 2]],
    [['zombie', 3], ['skeleton', 3], ['spitter', inZ >= 1 ? 4 : 2], ['rat', 1]],
    [['rat', 2], ['zombie', 2], ['skeleton', 2], ['splitter', 3], ['spitter', 1]],
    [['skeleton', 2], ['zombie', 2], ['shield_skel', 2], ['bomber', 3], ['spitter', 2]],
    [['rush_rat', 4], ['bomber', 3], ['shield_skel', 2], ['spitter', 2]],
    [['glass_skel', 5], ['spitter', 3], ['splitter', 2], ['shield_skel', 1]],
    [['glass_skel', 2], ['rush_rat', 2], ['bomber', 2], ['splitter', 2], ['spitter', 2], ['shield_skel', 2], ['zombie', 1]],
  ][zk];
  const tot = T.reduce((a, x) => a + x[1], 0);
  for (let i = 0; i < n; i++) {
    let r = Math.random() * tot, k = T[0][0]; for (const x of T) { if (r < x[1]) { k = x[0]; break; } r -= x[1]; }
    if (w < 3 && (k === 'skeleton' || k === 'shield_skel')) k = 'zombie';
    q.push(k);
  }
  // 정예: 재생 골렘은 파편의 심장 이후 구역(4 이상)에서, 그 외엔 기존 용암 골렘
  if (w >= 3 && w % 3 === 0 && w % 5 !== 0 && inZ !== 2) q.push(zk >= 4 && zk !== 5 ? 'regen_golem' : 'lava');
  if (inZ === 2 && w >= 3) q.push(VARS['el_' + zk] ? 'el_' + zk : (zk === 4 ? 'regen_golem' : 'lava'));   // 구역 정예: 구역당 1마리(3번째 스테이지, 보스 스테이지 아님)
  return q;
}
const BOSS_ORDER = ['ogre', 'trex', 'mech'];
const bossBeat = ph => G.wave % 5 === 0 ? `guard_${Math.floor((G.wave - 1) / 5) % ZONES.length}_${ph}` : `boss_${bossOf(G.wave)}_${ph}`;
const bossOf = w => BOSS_ORDER[(w - 1) % 3];
const WALK = 3.4;
const CEN = new THREE.Vector3(), EAST = new THREE.Vector3(1, 0, 0);
// ----- stage flow: march along the road -> 3 packs -> stage boss -> relight -> pick a boon -> next stage -----
async function beginStage() {
  G.st = { downs: 0, minHp: 1, t: 0 }; G.loot = [];
  const zi = Math.floor((G.wave - 1) / 5);
  const zoneNew = G.zone !== zi;
  if (G.zone !== zi) { G.zone = zi; buildWorld(zi); if ((G.wave - 1) % 5 === 0) { setTimeout(() => toast(`구역 ${zi % ZONES.length + 1}: ${ZONES[zi % ZONES.length].name}`), 1700); if (zi > 0) setTimeout(() => storyBeat(zi < ZONES.length ? 'zone_' + zi : 'zone_loop'), 2600); } }
  const all = waveComposition(G.wave), per = Math.ceil(all.length / 3);
  G.packs = [all.slice(0, per), all.slice(per, per * 2), all.slice(per * 2)];
  G.zrSp = 0; G.hazards = []; G.zrT = null; G.packNo = 0; G.packsDone = 0; G.spawnQ = []; G.waveActive = false; G.boss = null;
  const gAdds = G.wave % 5 === 0 ? GUARD[Math.floor((G.wave - 1) / 5) % ZONES.length].adds : []; const spawnDeps = []; if ([...all, ...gAdds].some(k => { const d = enemyDef(k); return d && d.split; }) || zk() === 3) spawnDeps.push('rat');   // 분열 사망/구역3 규칙이 나중에 만드는 모델도 이 스테이지 로딩에 포함(캐시 의존 방지)
  await Promise.all([...new Set([...all, bossOf(G.wave), ...spawnDeps, ...(G.wave % 5 === 0 ? GUARD[Math.floor((G.wave - 1) / 5) % ZONES.length].adds : [])])].map(preloadEnemy));
  G.heroes.forEach(h => { if (!h.alive) { h.alive = true; h.hp = h.maxhp * .6; h.inst.wrap.visible = true; play(h.inst, h.clips.idle); } });
  G.state = 'walk'; G.nextW = G.W + 8; G.stT = 0;
  toast(`스테이지 ${G.wave}`); if (zoneNew) setTimeout(() => showRuleBanner(zi), 900);
  snapshotRun();
  updateHUD();
}
function advance(dt) {
  G.wantMarch = true;
  if (G.heroes.some(h => h.alive && (h.castUntil || 0) > G.t)) { G.marching = false; return; } // 시전 중에는 길이가 흐르지 않는다(서 있는 영웅 아래로 땅이 미끄러지던 문제)
  const dx = WALK * dt; G.W += dx;
  for (const e of G.enemies) e.pos.x -= dx;
  for (const p of G.proj) p.mesh.position.x -= dx;
  for (const f of G.fx) f.mesh.position.x -= dx;
  for (const u of G.turrets) { u.pos.x -= dx; u.mesh.position.x -= dx; }
}
function stageFlow(dt) {
  G.marching = false; G.wantMarch = false; G.stT += dt;
  const alive = G.enemies.filter(e => e.alive);
  if (G.state === 'walk') {
    G.marching = true; advance(dt);
    if (G.W >= G.nextW) {
      if (G.packNo < 3) { G.spawnQ = [...G.packs[G.packNo]]; G.packNo++; G.spawnT = 0; G.waveActive = true; G.state = 'fight'; G.stT = 0; }
      else { G.spawnQ = [bossOf(G.wave)]; G.spawnT = 0; G.waveActive = true; G.state = 'boss'; G.stT = 0; toast(`${ENEMIES[bossOf(G.wave)].name} 등장!`); storyBeat(bossBeat('pre')); }
    }
  } else if (G.state === 'fight' || G.state === 'boss') {
    if (!alive.some(e => e.pos.x < 12) && (alive.length || G.spawnQ.length)) { G.marching = true; advance(dt); }
    if (!alive.length && !G.spawnQ.length) {
      G.heroes.forEach(h => { if (!h.alive) { h.alive = true; h.hp = h.maxhp * .4; h.inst.wrap.visible = true; play(h.inst, h.clips.idle); } else h.hp = Math.min(h.maxhp, h.hp + h.maxhp * Math.min(.4, .03 + .025 * G.camp.dress)); });
      G.waveActive = false; G.stT = 0; G.packsDone++; if (save.autoCamp) autoCamp(); campHint();
      if (G.state === 'boss') { G.boss = null; G.packsDone = 4; G.state = 'relight'; G.maxStage = Math.max(G.maxStage, G.wave); toast('길목의 나침반을 공명시킵니다'); G.postBeat = false; G.heroes.forEach(h => { h.alive = true; h.hp = h.maxhp; h.inst.wrap.visible = true; }); G.tonics = maxTonics(); }
      else { G.state = 'breather'; }
    }
  } else if (G.state === 'breather') {
    if (G.stT > 1) { G.state = 'walk'; G.nextW = G.W + 8 + Math.random() * 3; G.stT = 0; }
  } else if (G.state === 'relight') {
    if (G.stT > 1.3 && !G.postBeat) { G.postBeat = true; storyBeat(bossBeat('post'), G.wave === ZONES.length * 5 ? () => storyBeat('ending') : null); }   // 보스가 사라진 뒤
    if (G.stT > 2.2 && !G.storyOpen) { G.state = 'choice'; offerUpgrade(); }
  } else if (G.state === 'wipe') {
    if (G.stT > 2) {
      if (G.flames <= 0) { end(); return; }
      G.enemies.forEach(e => scene.remove(e.inst.wrap)); G.enemies = []; G.spawnQ = []; G.boss = null;
      G.heroes.forEach(h => { h.alive = true; h.hp = h.maxhp; h.inst.wrap.visible = true; play(h.inst, h.clips.idle); });
      G.wave = Math.max(1, G.wave - 1); G.state = 'init'; beginStage(); toast(`파티가 스테이지 ${G.wave}로 물러납니다`);
    }
  }
}
function nextWave() { G.wave++; G.state = 'init'; beginStage(); }
// 구역 정예 등장/처치 안내 한 줄 (정예 key -> [등장, 처치 단서]); 스테이지당 1회, 이야기 창이나 보스 줄과 겹치면 생략
const ELITE_LINES = {
  el_0: ['성문 철갑병이 길을 막아선다', '철갑 틈에서 문장 조각이 떨어졌다'],
  el_1: ['폭주 선봉쥐가 무리 앞으로 달려온다', '선봉이 쓰러지자 쥐떼의 발소리가 흩어진다'],
  el_2: ['관제 독침체가 멀리서 겨누고 있다', '독침체의 관제 신호가 꺼졌다'],
  el_3: ['틈새 분열체가 갈라질 준비를 한다', '분열체의 틈이 닫히며 길이 조용해졌다'],
  regen_golem: ['재생 골렘이 천천히 다가온다', '골렘의 재생이 멈추고 돌 틈에서 빛이 샌다'],
  el_5: ['선로 폭주체가 터질 듯 달려온다', '폭주체가 선로 위에서 사라졌다'],
  el_6: ['결정 기사가 파편빛을 두르고 나타났다', '결정 갑옷이 부서지며 파편빛이 흩어진다'],
  el_7: ['뿌리 수호자가 길목을 감고 일어선다', '수호자의 뿌리가 풀리며 길이 열렸다'],
};
function eliteNote(e, i) {
  const L = ELITE_LINES[e.key]; if (!L || !G || !G.st || (e.key === 'regen_golem' && (G.wave - 1) % 5 !== 2)) return;
  G.st.eN = G.st.eN || {}; if (G.st.eN[i]) return;
  if (G.storyOpen || document.getElementById('story') || G.pendingRule != null || (G.boss && G.boss.alive)) return;
  G.st.eN[i] = 1;
  const cur = $('toast'), line = (i ? '정예 처치 · ' : '정예 · ') + L[i];
  toast(i && cur.style.opacity === '1' && cur.textContent && !cur.textContent.startsWith('정예') ? cur.textContent + '\n' + line : line);   // 드랍 토스트와 같은 순간이면 덮어쓰지 않고 두 줄로
}
function spawnEnemy(key) {
  const d = enemyDef(key); const inst = makeInstance(d.gltf, d.h * 1.25, d.mode || 'y', d.yaw);
  if (d.tint) { const tc = new THREE.Color(d.tint); inst.root.traverse(o => { if (o.isMesh && o.material) { const f = m => { const c = m.clone(); if (c.color) c.color.lerp(tc, .55); return c; }; o.material = Array.isArray(o.material) ? o.material.map(f) : f(o.material); } }); }
  const sx = 15 + Math.random() * 5; const pos = new THREE.Vector3(sx, 0, roadZ(G.W + sx) + (Math.random() - .5) * 5);
  const sc = d.boss ? 1600 * (.6 + G.wave * .13) / d.hp : 1 + G.wave * .115; // stage bosses share one strength curve, the model only changes the look
  const early = d.boss ? 1 : 1 + .9 * Math.max(0, 6 - G.wave) / 5; // 초반 전투가 너무 짧아 스킬 연출이 안 보여서 1~5스테이지 일반 적 체력만 +90%(스테이지 1) → 0%(스테이지 6)로 감소(내 설계)
  const e = { key, def: d, inst, pos, hp: d.hp * sc * early, maxhp: d.hp * sc * early, dmg: (d.boss ? 30 : d.dmg) * 1.2 * (1 + G.wave * .08) * (zr() === 4 ? 1.1 : 1), atkCd: 0, alive: true, clipW: findClip(inst.clips, d.walk), clipA: findClip(inst.clips, d.atk), dying: 0, hitFlash: 0 };
  if (zr() === 2 && d.ranged) e.def = Object.assign({}, d, { cd: d.cd * .75 });
  inst.wrap.position.copy(pos); scene.add(inst.wrap); play(inst, e.clipW);
  G.enemies.push(e); if (d.rew || key === 'regen_golem') eliteNote(e, 0); if (d.boss) { G.boss = e; if (G.wave % 5 === 0) applyGuardian(e); } return e;
}
function nearest(list, p, maxd = 1e9) { let b = null, bd = maxd; for (const o of list) { if (o.alive === false) continue; const dd = o.pos.distanceTo(p); if (dd < bd) { bd = dd; b = o; } } return b; }
// ---------- 나침반 반경 / 램프유 / 플레어 (원작 규칙을 참고한 독립 구현) ----------
const lightCarrier = () => G.heroes.find(h => h.alive) || G.heroes[0];
const cardLv = id => (G.cardStack && G.cardStack[id]) || 0;
const lightRadius = () => 9 * (1 + .06 * G.camp.oil + .15 * cardLv('p:light')) * (.72 + .0933 * G.flames);
function inLight(pos) { const c = lightCarrier(); return !!c && Math.hypot(pos.x - c.pos.x, pos.z - c.pos.z) < lightRadius(); }
function fireFlare() {
  if (!G || G.over || G.paused || G.storyOpen || G.flare < 1 || G.heroes.every(h => !h.alive)) return false;
  G.flare = 0; const c = lightCarrier(), r = lightRadius(), pf = 1 + .3 * cardLv('p:flare');
  const dmg = G.heroes.reduce((a, h) => a + ((h.def.dmg || 0) * G.bonus.atk * (h.mul || 1) * (h.gm ? h.gm.atk : 1) * G.S.dmg), 0) * 1.5 * pf;
  G.enemies.forEach(e => { if (e.alive && Math.hypot(e.pos.x - c.pos.x, e.pos.z - c.pos.z) < r) damageEnemy(e, dmg); });
  G.heroes.forEach(h => { if (h.alive) h.hp = Math.min(h.maxhp, h.hp + h.maxhp * .1); });
  ring(c.pos, r, 0x9fdcff, .7); try { fxPlay('light', c.pos, Math.min(.8, Math.max(.5, r / 14))); } catch (e) { } toast('나침반 플레어!'); return true;
}
function zoneDeath(e) {
  const z = zr();
  if (z === 3 && !e.def.boss && e.key !== 'rat' && (G.zrSp | 0) < 6 && Math.random() < .08) { const at = e.pos.clone(); G.zrSp = (G.zrSp | 0) + 1; ring(at, 1.2, 0xff5ea8, .5); after(.4, () => { if (!G || !G.enemies || G.over || !G.waveActive) return; const c = spawnEnemy('rat'); c.pos.set(at.x, 0, at.z); c.inst.wrap.position.copy(c.pos); }); }
  if (z === 6 && e.key === 'glass_skel') { const at = e.pos.clone(); ring(at, 2.5, 0xff5a3a, 1.4); hazard(at, 2.5, 1.5); after(1.4, () => { if (!G || !G.heroes) return; ring(at, 2.5, 0xa8f0ff, .3); G.heroes.forEach(x => x.alive && x.pos.distanceTo(at) < 2.5 && damageHero(x, x.maxhp * .035)); }); }
}
function damageEnemy(e, dmg, noLight) {
  if (!e.alive) return; if (e.def.armor) dmg *= e.def.armor; if (!noLight && inLight(e.pos)) dmg *= 1 + .02 * G.camp.oil + .04; e.hp -= dmg; e.hitFlash = .12; dmgText(e.pos, dmg); try { fxHit(e, dmg); } catch (er) { }
  if (e.hp <= 0) { e.alive = false; e.dying = 1; G.kills++; zoneDeath(e); if (e.def.split) { const at = e.pos.clone(); after(.15, () => { if (!G.enemies) return; for (let i = 0; i < e.def.split; i++) { const c = spawnEnemy('rat'); c.pos.set(at.x + (i ? .8 : -.8), 0, at.z + (Math.random() - .5)); c.inst.wrap.position.copy(c.pos); } }); } G.flare = Math.min(1, G.flare + (e.def.boss ? .5 : e.def.reward >= 15 ? .1 : .045 * crowdK(e)) * (1 + .3 * cardLv('p:flare')) * (zr() === 4 ? 1.3 : 1)); const gb = 1 + G.heroes.reduce((a, h) => a + (h.alive ? (h.def.goldBonus || 0) : 0), 0); const held = G.holdCount > 0 ? .8 : 1; dropLoot(e); const gRaw = e.def.reward * crowdK(e) * G.S.gold * G.bonus.gold * gb * held * (G.silverMul || 1); let gain; if (crowdK(e) === 1) gain = Math.ceil(gRaw); else { const tot = gRaw + (G.silverFrac || 0); gain = Math.floor(tot + 1e-9); G.silverFrac = tot - gain; }  /* 분수 보상은 잔여를 누적해 정수로 지급 */  G.earned += gain; addXp(Math.max(.4, e.def.reward * .9 * crowdK(e)) * Math.pow(1.13, G.wave - 1) * (G.bonus.xp || 1) * held); if (e.def.rew || e.key === 'regen_golem') eliteNote(e, 1); if (e.inst.cur) e.inst.cur.paused = true; }
}
const dmgLayer = document.createElement('div'); dmgLayer.style.cssText = 'position:fixed;inset:0;pointer-events:none;overflow:hidden'; document.body.appendChild(dmgLayer);
function dmgText(pos, dmg) {
  if (dmgLayer.childElementCount > 24) return;
  const v = new THREE.Vector3(pos.x, 2, pos.z).project(camera); const el = document.createElement('div');
  el.textContent = Math.round(dmg); el.style.cssText = `position:absolute;left:${(v.x + 1) / 2 * innerWidth}px;top:${(1 - v.y) / 2 * innerHeight}px;color:#fff3c0;font:700 13px system-ui;text-shadow:0 1px 3px #000;transition:transform .6s,opacity .6s`;
  dmgLayer.appendChild(el); requestAnimationFrame(() => { el.style.transform = 'translateY(-26px)'; el.style.opacity = 0; }); setTimeout(() => el.remove(), 650);
}
function damageHero(h, dmg) {
  if (!h.alive) return; h.hp -= dmg * G.S.taken * (h.gm ? h.gm.ward : 1) * (h.shield > 0 ? .5 : 1); // 나침반 방벽: 지속시간 동안 받는 피해 50%(내 설계, 이전엔 배선 누락)
  if (h.hp <= 0) { h.hp = 0; h.alive = false; h.downT = 20; G.st.downs++; play(h.inst, h.clips.die, { loop: false }); }
  else if (h.busy <= 0 && Math.random() < .15) { h.busy = .4; play(h.inst, h.clips.hit, { loop: false }); }
}
function after(t, fn) { G.timers.push({ t, fn }); }
function ring(pos, r, color, life = .45) {
  const m = new THREE.Mesh(new THREE.RingGeometry(r * .85, r, 40), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: .8, side: THREE.DoubleSide }));
  m.rotation.x = -Math.PI / 2; m.position.set(pos.x, .1, pos.z); scene.add(m); G.fx.push({ mesh: m, life, max: life, grow: r });
}
function stepProjectiles(dt) {
  for (const p of G.proj) {
    if (!p.target.alive) { p.dead = true; continue; }
    tmp.copy(p.target.pos).setY(1); const d = tmp.clone().sub(p.mesh.position); const step = p.speed * dt;
    if (d.length() <= step + .3) { p.onHit(p.target); projHit(p); p.dead = true; }
    else { const dir = d.normalize(); p.mesh.position.addScaledVector(dir, step); p.mesh.lookAt(p.mesh.position.x + dir.x, p.mesh.position.y + dir.y, p.mesh.position.z + dir.z); p.tt += dt;
      const sp = p.mesh.getObjectByName('spin'); if (sp) { sp.rotation.x += dt * 9; sp.rotation.y += dt * 7; }
      if (p.kind === 'orb' && (p.tg = (p.tg || 0) + dt) > .02) { p.tg = 0; trailPuff(p.mesh.position, p.color, .11, .22); }
      else if (p.kind === 'bolt' && (p.tg = (p.tg || 0) + dt) > .05) { p.tg = 0; trailPuff(p.mesh.position, 0xffe2a8, .08, .18); } }
  }
  G.proj = G.proj.filter(p => { if (p.dead) scene.remove(p.mesh); return !p.dead; });
}
function stepFx(dt) {
  for (const f of G.fx) { f.life -= dt; const k = 1 - f.life / f.max; if (f.trail) { f.mesh.scale.setScalar(f.trail * (1 - k * .7)); f.mesh.material.opacity = .6 * (1 - k); if (f.vx !== undefined) { f.vy -= 9 * dt; f.mesh.position.x += f.vx * dt; f.mesh.position.y = Math.max(.05, f.mesh.position.y + f.vy * dt); f.mesh.position.z += f.vz * dt; } continue; } f.mesh.scale.setScalar(.3 + k * .7 + .01); f.mesh.material.opacity = Math.max(0, .8 * (1 - k)); }
  G.fx = G.fx.filter(f => { if (f.life <= 0) { if (f.trail) freePuff(f.mesh); else { scene.remove(f.mesh); f.mesh.geometry.dispose(); f.mesh.material.dispose(); } } return f.life > 0; });
}
function trailPuff(pos, color, r, life) {
  const m = getPuff(color, .5); m.scale.setScalar(r); m.position.copy(pos); scene.add(m);
  G.fx.push({ mesh: m, life, max: life, trail: r });
}
function projHit(p) {
  const pos = p.target.pos, c = p.color;
  const n = p.kind === 'orb' ? 7 : 4;
  for (let i = 0; i < n; i++) { const m = getPuff(p.kind === 'bolt' ? 0xffe2a8 : c, .8); m.scale.setScalar(.07); m.position.set(pos.x, 1, pos.z); scene.add(m); G.fx.push({ mesh: m, life: .3, max: .3, trail: .07, vx: (Math.random() - .5) * 5, vy: Math.random() * 3 + 1, vz: (Math.random() - .5) * 5 }); }
  const fl = getPuff(0xffffff, .9); fl.scale.setScalar(p.kind === 'orb' ? .5 : .28); fl.position.set(pos.x, 1, pos.z); scene.add(fl); G.fx.push({ mesh: fl, life: .15, max: .15, trail: p.kind === 'orb' ? .5 : .28 });
}
// projectile models: own procedural meshes (forward = +Z), shared geometry
const PG = {};
const pgeo = (k, f) => PG[k] || (PG[k] = f());
const MC = new Map(); // shared static materials (never mutated, never disposed)
const hex = c => (c && c.getHex) ? c.getHex() : c;
const addMat = (c, o = 1) => { const k = 'a' + hex(c) + '_' + o; let m = MC.get(k); if (!m) { m = new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: o, blending: THREE.AdditiveBlending, depthWrite: false }); MC.set(k, m); } return m; };
const bm = (c, dbl) => { const k = 'b' + hex(c) + (dbl ? 'd' : ''); let m = MC.get(k); if (!m) { m = new THREE.MeshBasicMaterial(dbl ? { color: c, side: THREE.DoubleSide } : { color: c }); MC.set(k, m); } return m; };
// pooled fading puffs/sparks: own material each (opacity animates), reused instead of re-created
const PUFF_POOL = [];
function getPuff(color, op) {
  let m = PUFF_POOL.pop();
  if (!m) m = new THREE.Mesh(pgeo('tp', () => new THREE.SphereGeometry(1, 8, 6)), new THREE.MeshBasicMaterial({ transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
  m.material.color.set(color); m.material.opacity = op; m.visible = true; return m;
}
function freePuff(m) { scene.remove(m); if (PUFF_POOL.length < 160) PUFF_POOL.push(m); else m.material.dispose(); }
const PROJ_KIND = { w_soldier: 'bolt', w_witch: 'orb', m_swat: 'bullet', w_scifi: 'laser', m_astronaut: 'orb' };
function projMesh(kind, color) {
  const g = new THREE.Group();
  const col = new THREE.Color(color);
  if (kind === 'bolt') { // crossbow bolt: wood shaft, steel head, fletching
    const shaft = new THREE.Mesh(pgeo('bs', () => { const q = new THREE.CylinderGeometry(.03, .03, .7, 6); q.rotateX(Math.PI / 2); return q; }), bm(0xc9a46a));
    const head = new THREE.Mesh(pgeo('bh', () => { const q = new THREE.ConeGeometry(.07, .2, 6); q.rotateX(Math.PI / 2); q.translate(0, 0, .45); return q; }), bm(0xdfe6ee));
    const fl = new THREE.Mesh(pgeo('bf', () => { const q = new THREE.PlaneGeometry(.16, .16); q.translate(0, 0, -.3); return q; }), bm(0xb84a3a, true));
    const fl2 = fl.clone(); fl2.rotation.z = Math.PI / 2; g.add(shaft, head, fl, fl2);
    g.add(new THREE.Mesh(pgeo('bg', () => { const q = new THREE.CylinderGeometry(.05, .01, .6, 6, 1, true); q.rotateX(-Math.PI / 2); q.translate(0, 0, -.55); return q; }), addMat(0xffe2a8, .3)));
  } else if (kind === 'orb') { // magic orb: bright core, soft halo, cross shards
    g.add(new THREE.Mesh(pgeo('oc', () => new THREE.SphereGeometry(.11, 10, 8)), bm(col.clone().lerp(new THREE.Color(0xffffff), .75))));
    g.add(new THREE.Mesh(pgeo('oh', () => new THREE.SphereGeometry(.17, 12, 10)), addMat(color, .3)));
    const sh = new THREE.Mesh(pgeo('os', () => new THREE.OctahedronGeometry(.13, 0)), addMat(color, .8)); sh.name = 'spin'; g.add(sh);
  } else if (kind === 'laser') { // energy beam
    g.add(new THREE.Mesh(pgeo('lc', () => { const q = new THREE.CylinderGeometry(.04, .04, 1.3, 6); q.rotateX(Math.PI / 2); return q; }), bm(0xffffff)));
    g.add(new THREE.Mesh(pgeo('lh', () => { const q = new THREE.CylinderGeometry(.11, .11, 1.4, 8); q.rotateX(Math.PI / 2); return q; }), addMat(color, .45)));
  } else { // bullet: brass slug + tracer
    g.add(new THREE.Mesh(pgeo('ul', () => { const q = new THREE.CapsuleGeometry(.05, .22, 3, 6); q.rotateX(Math.PI / 2); return q; }), bm(0xffe9a8)));
    g.add(new THREE.Mesh(pgeo('ut', () => { const q = new THREE.CylinderGeometry(.035, .01, 1.1, 6, 1, true); q.rotateX(-Math.PI / 2); q.translate(0, 0, -.7); return q; }), addMat(color, .55)));
  }
  return g;
}
function shoot(from, to, dmg, color, onHit, kind = 'bullet') {
  const m = projMesh(kind, color);
  m.position.set(from.x, 1.2, from.z); scene.add(m);
  G.proj.push({ mesh: m, target: to, dmg, speed: kind === 'orb' ? 20 : kind === 'bolt' ? 30 : 34, onHit, kind, color, tt: 0 });
}
const teamAtk = h => h.def.dmg * (h.mul || 1) * (h.gm ? h.gm.atk : 1) * G.bonus.atk * G.S.dmg * (h.def.ranged ? G.S.ranged : 1);

function heroAttack(h, tgt) {
  const d = h.def; const clip = h.attackClips[Math.floor(Math.random() * h.attackClips.length)];
  h.atkCd = 1 / (d.rate * G.S.rate * G.bonus.rate * (h.gm ? h.gm.rate : 1) * (h.buffT > 0 ? 1.25 : 1)); h.busy = Math.min(.45, h.atkCd * .9);
  const a = play(h.inst, clip, { loop: false, fade: .08, speed: 1.4 });
  const crit = Math.random() < (d.crit || 0.05) ? 2 : 1;
  const dmg = teamAtk(h) * crit;
  if (d.ranged) after(.18, () => tgt.alive && shoot(h.pos, tgt, dmg, d.color, e => damageEnemy(e, dmg), PROJ_KIND[h.def.id] || (d.anim && d.anim[0] === 'cast' ? 'orb' : 'bullet')));
  else after(.2, () => { if (!tgt.alive) return; damageEnemy(tgt, dmg); if (d.cleave) for (const e of G.enemies) if (e !== tgt && e.alive && e.pos.distanceTo(h.pos) < d.range + 1.2) damageEnemy(e, dmg * .5); });
}
function heroSkill(h) {
  const sk = h.def.skill; const S = G.S; let used = false; const AT = G.bonus.atk * (h.mul || 1) * (h.skMul || 1) * (h.gm ? h.gm.atk * h.gm.skill : 1);
  const live = G.enemies.filter(e => e.alive);
  const hurt = G.heroes.filter(x => x.alive && x.hp < x.maxhp * .75);
  switch (sk.type) {
    case 'barrier': if (live.some(e => e.pos.distanceTo(h.pos) < 6)) { G.heroes.forEach(x => x.shield = 4 * (h.skMul || 1)); ring(h.pos, 2.2, 0xffd36b); used = true; } break;
    case 'heal': if (hurt.length || G.lantern < G.lanternMax * .7) { G.heroes.forEach(x => x.alive && (x.hp = Math.min(x.maxhp, x.hp + sk.power * AT))); G.lantern = Math.min(G.lanternMax, G.lantern + sk.power * .4); ring(h.pos, 2.4, 0x58d68d); used = true; } break;
    case 'aoe': { const t = nearest(live, h.pos, 18); if (t) { const r = sk.r * S.aoe; ring(t.pos, r, sk.color || 0xb86bff, .5); const dmg = sk.power * AT * S.dmg; after(.25, () => G.enemies.forEach(e => e.alive && e.pos.distanceTo(t.pos) < r && (damageEnemy(e, dmg), sk.slow && (e.slow = 2.5)))); used = true; } } break;
    case 'pull': { const t = nearest(live, h.pos, 18); if (t) { ring(t.pos, sk.r * S.aoe * (h.skMul || 1), 0x9b6bdc, .6); G.enemies.forEach(e => { if (e.alive && !e.def.boss && e.pos.distanceTo(t.pos) < sk.r * S.aoe * (h.skMul || 1)) { e.pos.lerp(t.pos, .8); e.slow = 3; } }); used = true; } } break;
    case 'turret': if (live.length) { const tc = new THREE.Color(sk.color || 0x4aa3df); let m = useProp('turret', null, 0, .8), my = 0; if (!m) { m = new THREE.Mesh(new THREE.CylinderGeometry(.35, .5, .9, 8), new THREE.MeshStandardMaterial({ color: tc, emissive: tc, emissiveIntensity: .4 })); my = .45; } let p = null; for (let tr = 0; tr < 16 && !p; tr++) { const q = h.pos.clone().add(new THREE.Vector3((Math.random() - .5) * 8, 0, -(1.6 + Math.random() * 2.4))); if (G.heroes.every(x => !x.alive || x.pos.distanceTo(q) > 2.3) && G.turrets.every(x => x.pos.distanceTo(q) > 1.8)) p = q; } if (!p) p = h.pos.clone().add(new THREE.Vector3((Math.random() < .5 ? -1 : 1) * 3.2, 0, -2.4)); m.position.set(p.x, my, p.z); scene.add(m); G.turrets.push({ mesh: m, pos: p, life: 12, cd: 0, dmg: sk.power * AT * S.turret, blocker: sk.blocker }); used = true; } break;
    case 'trap': if (live.length) { const t = nearest(live, h.pos, 18); let m = useProp('trap'), my = 0; if (!m) { m = new THREE.Mesh(new THREE.CylinderGeometry(.6, .6, .1, 12), new THREE.MeshBasicMaterial({ color: 0xe67e22 })); my = .06; } m.position.set(t.pos.x, my, t.pos.z); scene.add(m); G.turrets.push({ mesh: m, pos: t.pos.clone(), life: 10, trap: true, dmg: sk.power * AT * S.turret, r: 3 }); used = true; } break;
    case 'volley': { const t = nearest(live, h.pos, 20); if (t) { const dmg = sk.power * AT * S.dmg * S.ranged; for (let i = 0; i < sk.n; i++) after(i * .08, () => { const tt = nearest(G.enemies.filter(e => e.alive), h.pos, 22); tt && shoot(h.pos, tt, dmg, h.def.color, e => damageEnemy(e, dmg), PROJ_KIND[h.def.id] || 'bullet'); }); used = true; } } break;
    case 'dash': { const t = nearest(live, h.pos, 20); if (t) { const dir = t.pos.clone().sub(h.pos).setY(0).normalize(); h.pos.copy(t.pos).addScaledVector(dir, -1.2); const dmg = sk.power * AT * S.dmg; G.enemies.forEach(e => e.alive && e.pos.distanceTo(t.pos) < 2.8 && damageEnemy(e, dmg)); ring(t.pos, 2.8, 0xff5555, .3); used = true; } } break;
    case 'aura': G.heroes.forEach(x => x.buffT = 5 * (h.skMul || 1)); ring(h.pos, 2.6, 0xffe08a, .6); used = !!live.length; if (used) G.bonus.atk *= 1; break;
    case 'gold': G.earned += 0; used = false; h.skCd = 9999; break;
  }
  if (used) { try { fxSkill(h, sk, nearest(live, h.pos, 22)); } catch (e) { } h.skCd = sk.cd * S.cdr * G.bonus.cdr * (h.skCdMul || 1) * (h.gm ? h.gm.cdr : 1); { const cc = h.clips.cast || h.clips.melee || h.clips.gun; h.busy = Math.min(1.8, Math.max(.5, cc ? cc.duration : .5)); h.castUntil = G.t + h.busy; G.castEnd = Math.max(G.castEnd || 0, h.castUntil); if (cc) play(h.inst, cc, { loop: false, fade: .1 }); else play(h.inst, h.clips.idle); } }
  else h.skCd = Math.min(h.skCd, 0) + .5;
}

const emberGain = (ms, rel) => Math.max(1, Math.floor(Math.pow(Math.max(0, ms), 1.25) * .75 + rel));
function end(win) {
  if (G.over) return;
  G.over = true; save.run = null; const gain = emberGain(G.maxStage, G.relics);
  save.embers += gain; save.best = Math.max(save.best || 0, G.maxStage); persist();
  const m = $('modal'); m.classList.remove('hidden');
  let retryStop = null, retryDone = false;
  const armRetry = () => { if (retryStop) retryStop(); retryStop = countdown(m, 8, () => { if (!retryDone && save.autoRetry && G && G.over) { retryDone = true; startGame(); } }, '자동으로 다시 출정 (화면을 누르면 멈춤)'); };
  const render = () => {
    m.innerHTML = `<h1>나침반의 빛이 꺼졌습니다</h1><p>도달 스테이지 ${G.maxStage} · 레벨 ${G.level} · 처치 ${G.kills} · 유물 ${G.relics} · 획득 엠버 ${gain}</p><p>보유 엠버 <b>${save.embers}</b> (영구 강화: 다음 런부터 계속 적용)</p>` +
      BOONS.map(b => { const lv = boonLv(b[0]), mx = lv >= b[4]; return `<button class="opt" data-b="${b[0]}" ${mx || save.embers < boonCost(b[0]) ? 'disabled' : ''}><b>${b[1]}</b> ${lv}/${b[4]}<br>${b[2]} · ${mx ? '최대' : '비용 ' + boonCost(b[0])}</button>`; }).join('') +
      '<br><button class="mbtn" id="again">다시 출정</button><div class="endrow"><button class="ghost" id="arBtn"></button><button class="ghost" id="tomenu">영웅 선택으로</button></div><p id="cd" style="opacity:.7;font-size:12px;margin:10px 0 0"></p>';
    const ar = $('arBtn'); ar.textContent = '자동 재도전: ' + (save.autoRetry ? '켜짐' : '꺼짐'); ar.onclick = e => { e.stopPropagation(); save.autoRetry = !save.autoRetry; persist(); render(); if (save.autoRetry) armRetry(); else if (retryStop) retryStop(); };
    m.querySelectorAll('[data-b]').forEach(el => el.onclick = () => { const id = el.dataset.b, c = boonCost(id); if (save.embers >= c && boonLv(id) < BOONS.find(x => x[0] === id)[4]) { save.embers -= c; save.boons[id] = boonLv(id) + 1; persist(); render(); } });
    $('again').onclick = () => { if (retryStop) retryStop(); startGame(); }; $('tomenu').onclick = () => { m.classList.add('hidden'); $('hud').classList.add('hidden'); $('menu').classList.remove('hidden'); cleanup(); renderMenu(); };
  };
  render(); if (save.autoRetry) armRetry();
}
// ---------- 영웅별 장비 (무기/방어구/장신구, 4등급, 유물은 특수 효과) ----------
const GRADES = [['낡은', 1, '#a8a290'], ['단련된', 1.45, '#7fb4d6'], ['도금된', 2, '#e0a33c'], ['유물', 2.9, '#ff7a3a']];
const SLOTS = [['weapon', '무기', '공격력'], ['armour', '방어구', '체력'], ['trinket', '장신구', '스킬 위력']];
const SPECIALS = [['haste', '공격 속도 +12%'], ['cdr', '스킬 재사용 -12%'], ['silver', '은화 +20%'], ['ward', '받는 피해 -10%']];
function makeItem(slot, stage, minGrade) {
  const r = Math.random(); let g = r < .015 ? 3 : r < .1 ? 2 : r < .38 ? 1 : 0; g = Math.max(g, minGrade || 0);
  const pow = Math.max(1, Math.round(7 * Math.pow(1.105, stage - 1) * GRADES[g][1] * (.88 + Math.random() * .24)));
  const it = { slot, g, pow }; if (g === 3) { const sp = SPECIALS[Math.floor(Math.random() * SPECIALS.length)]; it.sp = sp[0]; it.spT = sp[1]; }
  return it;
}
function recalcHero(h) {
  const g = h.gear || {}, w = g.weapon ? g.weapon.pow : 0, a = g.armour ? g.armour.pow : 0, t = g.trinket ? g.trinket.pow : 0;
  const n = k => SLOTS.reduce((c, sl) => c + (g[sl[0]] && g[sl[0]].sp === k ? 1 : 0), 0);
  const nm = { atk: 1 + w / 100, hp: 1 + a / 100, skill: 1 + t / 100, rate: Math.pow(1.12, n('haste')), cdr: Math.pow(.88, n('cdr')), ward: Math.pow(.9, n('ward')), silver: Math.pow(1.2, n('silver')) };
  const o = h.gm || { hp: 1 }; const k = nm.hp / o.hp; h.maxhp *= k; h.hp *= k; h.gm = nm;
  G.silverMul = (1 + .2 * G.heroes.reduce((c, x) => c + SLOTS.reduce((q, sl) => q + ((x.gear || {})[sl[0]] && x.gear[sl[0]].sp === 'silver' ? 1 : 0), 0), 0));
}
const itemName = it => `${GRADES[it.g][0]} ${SLOTS.find(x => x[0] === it.slot)[1]}`;
function dropLoot(e) {
  const boss = !!e.def.boss, elite = !boss && e.def.reward >= 15;
  const p = boss ? 1 : elite ? .3 : .085 * crowdK(e) * (G.wave === 1 && G.packNo <= 1 ? 1.6 : 1);
  const n = boss ? 2 + (Math.random() < .5 ? 1 : 0) : (Math.random() < p ? 1 : 0);
  for (let i = 0; i < n; i++) {
    const h = G.heroes[Math.floor(Math.random() * G.heroes.length)], slot = SLOTS[Math.floor(Math.random() * 3)][0], it = makeItem(slot, G.wave, boss ? 1 : 0);
    h.gear = h.gear || {}; const cur = h.gear[slot], sm = G.silverMul || 1;
    if (!cur || it.pow > cur.pow || (it.g === 3 && cur.g < 3 && it.pow > cur.pow * .85)) {
      if (cur) G.earned += Math.round(cur.pow * .6 * sm);
      h.gear[slot] = it; recalcHero(h); if (it.g === 3) G.relics++;
      G.loot.push(`<span style="color:${GRADES[it.g][2]}">${h.def.name}: ${itemName(it)} +${it.pow}%${it.spT ? ' (' + it.spT + ')' : ''}</span>`);
      toast(`${h.def.name} ${itemName(it)} 획득`);
    } else { const v = Math.round(it.pow * .6 * sm * Math.pow(1.02, G.wave)); G.bag = G.bag || []; it.hi = G.heroes.indexOf(h); G.bag.push(it); }
  }
}
// ---------- 은화로 캠프 자동 강화 ----------
const CAMP = [['whet', '숫돌', '공격력', 8, 45, 1], ['dress', '붕대', '체력', 8, 45, 1.05], ['oil', '공명액', '나침반 반경과 빛 속 회복/피해', 6, 60, 1.5], ['tonic', '탕약', '탕약 개수와 회복량', 1, 70, 1.7]];
const campCost = id => { const c = CAMP.find(x => x[0] === id); return Math.round(c[4] * Math.pow(1.42, G.camp[id])); };
function buyCamp(id) {
  const c = CAMP.find(x => x[0] === id), n = G.camp[id]; if (G.earned < campCost(id)) return false; G.earned -= campCost(id); G.camp[id]++;
  if (id === 'whet') G.bonus.atk *= (1 + .08 * (n + 1)) / (1 + .08 * n);
  else if (id === 'dress') { const k = (1 + .08 * (n + 1)) / (1 + .08 * n); G.heroes.forEach(h => { h.maxhp *= k; h.hp *= k; }); }
  else if (id === 'oil') { /* 나침반 반경/빛 속 효과는 G.camp.oil에서 직접 계산 */ }
  else G.tonics = Math.min(maxTonics(), G.tonics + 1);
  toast(`캠프: ${c[1]} ${G.camp[id]}`);
}
const maxTonics = () => Math.min(6, 2 + Math.floor((G.camp.tonic + 1) / 2));
function autoCamp() {
  for (let g = 0; g < 20; g++) { let best = null, bc = 1e18; for (const c of CAMP) { const cost = campCost(c[0]) * c[5]; if (cost < bc) { bc = cost; best = c; } } if (best && G.earned >= campCost(best[0])) buyCamp(best[0]); else break; }
}
function useTonic(dt) {
  G.tonicCd = (G.tonicCd || 0) - dt; if (G.tonics <= 0 || G.tonicCd > 0) return;
  const h = G.heroes.find(x => x.alive && x.hp < x.maxhp * .33); if (!h) return;
  G.tonics--; G.tonicCd = 5; h.hp = Math.min(h.maxhp, h.hp + h.maxhp * Math.min(.7, .35 + .025 * G.camp.tonic)); toast(`${h.def.name} 탕약 사용`);
}

// ---------- 정비 허브: 언제든 열 수 있고, 열려 있는 동안 전투/행군/자동 타이머가 멈춘다 ----------
const SK_TRAIN = { barrier: '방벽 지속시간 +8% (기본 4초)', aura: '오라 지속시간 +8% (기본 5초)', pull: '중력장 범위 +8%' };
const skTrainable = h => h.def.skill.type !== 'gold';
const trainCost = (h, k) => Math.round(35 * Math.pow(1.38, (h.tr || {})[k] | 0) * (k === 'hp' ? 1 : k === 'sk' ? 1.3 : 1.1));
function train(h, k, free) {
  h.tr = h.tr || {}; const n = h.tr[k] | 0; const c = trainCost(h, k); if (k === 'sk' && !skTrainable(h)) return false; if (!free) { if (G.earned < c) return false; G.earned -= c; }
  h.tr[k] = n + 1; const r = (1 + .06 * (n + 1)) / (1 + .06 * n);
  if (k === 'atk') h.mul = (h.mul || 1) * r; else if (k === 'sk') { const q = (1 + .08 * (n + 1)) / (1 + .08 * n); h.skMul = (h.skMul || 1) * q; } else { h.maxhp *= r; h.hp *= r; } return true;
}
function planCamp() { // 추천 정비: 구매 순서를 시뮬레이션만 하고 적용하지 않는다. 항목별로 묶어 비용 합계를 보여준다.
  let silver = G.earned; const lv = { ...G.camp }, cost = id => { const c = CAMP.find(x => x[0] === id); return Math.round(c[4] * Math.pow(1.42, lv[id])); }, per = {}; let total = 0;
  for (let g = 0; g < 20; g++) { let best = null, bc = 1e18; for (const c of CAMP) { const k = cost(c[0]) * c[5]; if (k < bc) { bc = k; best = c; } } if (best && silver >= cost(best[0])) { const k = cost(best[0]), id = best[0]; silver -= k; total += k; const p = per[id] = per[id] || { name: best[1], from: lv[id], n: 0, c: 0 }; p.n++; p.c += k; lv[id]++; } else break; }
  return { plan: Object.values(per).map(p => `${p.name} Lv ${p.from}→${p.from + p.n} (${p.c} 은화)`), total };
}
let hubOpen = false;
function campHint() { const b = $('campBtn'); if (b) { b.classList.add('ready'); b.textContent = '정비 ●'; } toast('정비 가능 (우상단 정비 버튼)'); }
function openHub(onBack) {
  if (!G || G.over || G.storyOpen || hubOpen) return; const was = G.paused; if (!onBack && was) return;
  hubOpen = true; G.paused = true; const m = $('modal'); m.classList.remove('hidden'); let tab = -1, pv = null, sellArm = null, bagSlot = 'all', bagMore = 40;
  const gearTxt = it => it ? `${itemName(it)} +${it.pow}%${it.spT ? ' (' + it.spT + ')' : ''}` : '없음';
  const close = () => { hubOpen = false; $('campBtn').classList.remove('ready'); $('campBtn').textContent = '정비'; if (onBack) onBack(); else { m.classList.add('hidden'); G.paused = false; } };
  const render = () => {
    const railBtn = (t, label, sub, era, id) => `<button class="rt${tab === t ? ' on' : ''}" data-t="${t}" ${era ? `style="--era:${era}"` : ''}>${id ? ptHtml(id) : ''}<span class="rtx"><b>${label}</b>${sub ? `<em>${sub}</em>` : ''}</span></button>`;
    const tabs = railBtn(-1, '파티 정비', '공용 강화', '') + G.heroes.map((h, i) => railBtn(i, h.def.name, `${ERA[h.def.era].name} · ${h.def.roleName}`, ERA[h.def.era].color, h.def.id)).join('');
    const row = (attr, key, title, sub, cost, dis) => `<button class="opt" ${attr}="${key}" ${dis ? 'disabled' : ''}><span class="ot"><b>${title}</b><em>${sub}</em></span><span class="cost">${cost}<small>은화</small></span></button>`;
    let body = '';
    if (tab === -1) {
      pv = planCamp();
      body = `<h3>공용 강화</h3><div class="list">` + CAMP.map(c => row('data-c', c[0], `${c[1]} <i class="lv">Lv ${G.camp[c[0]]}</i>`, c[2], campCost(c[0]), G.earned < campCost(c[0]))).join('') + `</div>` +
        `<h3>추천 정비</h3><div class="rec">${pv.plan.length ? pv.plan.map(x => `<div>${x}</div>`).join('') + `<div class="tot">합계 <b>${pv.total}</b> 은화 <span>보유 ${Math.round(G.earned)}</span></div>` : '<div class="mute">지금은 살 수 있는 것이 없음</div>'}</div>` +
        `<div class="btnrow"><button class="mbtn" data-rec="1" ${pv.plan.length ? '' : 'disabled'}>추천대로 정비</button><button class="ghost" id="acBtn">자동 정비: ${save.autoCamp ? '켜짐 (팩 종료마다 추천 구매)' : '꺼짐'}</button></div>`;
    } else {
      const h = G.heroes[tab], g = h.gear || {};
      const trn = k => row('data-tr', k, `${k === 'atk' ? '공격 훈련' : k === 'hp' ? '체력 훈련' : '스킬 수련'} <i class="lv">Lv ${(h.tr || {})[k] | 0}</i>`, k === 'atk' ? '기본 공격력 +6%' : k === 'hp' ? '체력 +6%' : (SKILL_DESC[h.def.skill.type] || '스킬').split(':')[0] + ': ' + (SK_TRAIN[h.def.skill.type] || '스킬 위력 +8%'), trainCost(h, k), G.earned < trainCost(h, k) || (k === 'sk' && !skTrainable(h)));
      body = `<div class="hero-head" style="--era:${ERA[h.def.era].color}">${ptHtml(h.def.id, "xl")}<div class="hn"><h2>${h.def.name}</h2><span class="era">${ERA[h.def.era].name} · ${h.def.roleName}</span></div><dl class="stats"><div><dt>체력</dt><dd>${Math.round(h.maxhp)}</dd></div><div><dt>공격 배율</dt><dd>${(h.mul || 1).toFixed(2)}</dd></div></dl></div>` +
        `<h3>장비</h3><div class="gslots">${SLOTS.map(sl => { const it = g[sl[0]]; return `<div class="gslot${it ? '' : ' empty'}"><span class="sn"><i class="eqi">${EQI[sl[0]]}</i>${sl[1]}</span>${it ? `<b>${itemName(it)}</b><i>+${it.pow}%${it.spT ? ' · ' + it.spT : ''}</i>` : '<b>비어 있음</b>'}</div>`; }).join('')}</div>` +
        `<h3>훈련</h3><div class="list">${['atk', 'hp', 'sk'].map(trn).join('')}</div>` +
        (() => { const all = G.bag || [], L = all.map((it, bi) => ({ it, bi })).filter(x => bagSlot === 'all' || x.it.slot === bagSlot).sort((a, b) => b.it.pow - a.it.pow), shown = L.slice(0, bagMore); return `<h3>가방 <span class="mute">${all.length}개 · 판매는 두 번 눌러야 확정됩니다</span></h3><div class="flt">${[['all', '전체'], ...SLOTS.map(x => [x[0], x[1]])].map(f => `<button class="fl${bagSlot === f[0] ? ' on' : ''}" data-f="${f[0]}">${f[1]}</button>`).join('')}</div>` + shown.map(x => `<div class="bagrow"><span><b>${gearTxt(x.it)}</b><em>${G.heroes[x.it.hi] ? G.heroes[x.it.hi].def.name + ' 드랍 · ' : ''}현재 ${h.def.name}: ${gearTxt(g[x.it.slot])}</em></span><button class="sm" data-eq="${x.bi}">장착</button><button class="sm ghost${sellArm === x.it ? ' warn' : ''}" data-sell="${x.bi}">${sellArm === x.it ? '정말 판매? ' : '판매 '}${Math.round(x.it.pow * .6 * (G.silverMul || 1))}</button></div>`).join('') + (L.length > shown.length ? `<button class="ghost" data-more="1">더 보기 (${L.length - shown.length}개 남음)</button>` : ''); })();
    }
    m.innerHTML = `<div class="hub"><header class="hubhead"><div><h1>정비</h1><p class="note">열려 있는 동안 전투는 멈춰 있습니다</p></div><div class="silver"><span>은화</span><b>${Math.round(G.earned)}</b></div></header><div class="hubgrid"><nav class="rail">${tabs}</nav><section class="pane">${body}</section></div><div class="hubfoot"><button class="mbtn" id="hubClose">닫고 계속</button></div></div>`; fillPortraits(G.heroes.map(x => x.def.id));
    m.querySelectorAll('[data-t]').forEach(b => b.onclick = () => { tab = +b.dataset.t; sellArm = null; render(); });
    m.querySelectorAll('[data-c]').forEach(b => b.onclick = () => { buyCamp(b.dataset.c); render(); });
    m.querySelectorAll('[data-tr]').forEach(b => b.onclick = () => { train(G.heroes[tab], b.dataset.tr); render(); });
    m.querySelectorAll('[data-eq]').forEach(b => b.onclick = () => { sellArm = null; const h = G.heroes[tab], it = G.bag[+b.dataset.eq]; G.bag.splice(+b.dataset.eq, 1); h.gear = h.gear || {}; const cur = h.gear[it.slot]; if (cur) { cur.hi = tab; G.bag.push(cur); } delete it.hi; h.gear[it.slot] = it; recalcHero(h); render(); });
    m.querySelectorAll('[data-sell]').forEach(b => b.onclick = () => { const bi = +b.dataset.sell, it = G.bag[bi]; if (!it) return; if (sellArm !== it) { sellArm = it; render(); return; } sellArm = null; G.earned += Math.round(it.pow * .6 * (G.silverMul || 1)); G.bag.splice(+b.dataset.sell, 1); render(); });
    m.querySelectorAll('[data-f]').forEach(b => b.onclick = () => { bagSlot = b.dataset.f; bagMore = 40; sellArm = null; render(); });
    const mo = m.querySelector('[data-more]'); if (mo) mo.onclick = () => { bagMore += 40; sellArm = null; render(); };
    const rc = m.querySelector('[data-rec]'); if (rc) rc.onclick = () => { autoCamp(); render(); };
    const ac = $('acBtn'); if (ac) ac.onclick = () => { save.autoCamp = !save.autoCamp; persist(); render(); };
    $('hubClose').onclick = close;
  };
  render();
}
$('campBtn').onclick = () => openHub();
// ---------- 런 종료: 엠버 정산 + 영구 강화 ----------
const BOONS = [['dmg', '분노의 엠버', '모든 런 공격력 +6%', 2, 20], ['hp', '인내의 엠버', '모든 런 체력 +6%', 2, 20], ['silver', '풍요의 엠버', '모든 런 은화 +10%', 2, 10], ['xp', '기억의 엠버', '모든 런 경험치 +8%', 2, 10], ['start', '길의 엠버', '한 스테이지 앞에서 시작', 4, 12]];
const boonLv = id => save.boons[id] || 0;
const boonCost = id => Math.round(BOONS.find(b => b[0] === id)[3] * (1 + .6 * boonLv(id)));
const xpNeed = L => Math.round(26 * Math.pow(1.4, L - 1) + 8 * (L - 1));
function addXp(x) { G.xp += x; let n = xpNeed(G.level); while (G.xp >= n) { G.xp -= n; G.level++; G.pendingCards++; toast(`레벨 ${G.level}`); n = xpNeed(G.level); } }
// 레벨업 카드: 파티 공용 + 편성에 있는 역할별 카드. 같은 카드는 3번까지 중첩.
function cardPool() {
  const pool = [];
  pool.push({ id: 'p:dmg', name: '날 선 칼날', desc: '파티 전체 공격력 +10%', apply: G => G.bonus.atk *= 1.1 });
  pool.push({ id: 'p:hp', name: '단련', desc: '파티 전체 체력 +12%', apply: G => G.heroes.forEach(h => { h.maxhp *= 1.12; h.hp *= 1.12; }) });
  pool.push({ id: 'p:haste', name: '빠른 행군', desc: '파티 전체 공격 속도 +7%', apply: G => G.bonus.rate *= 1.07 });
  pool.push({ id: 'p:light', name: '밝은 나침반', desc: '나침반 반경 +15%', apply: G => {} });
  pool.push({ id: 'p:flare', name: '가득 찬 저장고', desc: '플레어 충전 +30%, 위력 +30%', apply: G => {} });
  pool.push({ id: 'p:gold', name: '약탈꾼', desc: '획득 은화 +25%', apply: G => G.bonus.gold *= 1.25 });
  const roles = [...new Set(G.heroes.map(h => h.def.role))];
  for (const r of roles) {
    const rn = G.heroes.find(h => h.def.role === r).def.roleName;
    pool.push({ id: 'a:' + r, name: `${rn} 단련`, desc: `${rn} 역할 영웅 공격력 +18%(기본 공격과 스킬)`, apply: G => G.heroes.filter(h => h.def.role === r).forEach(h => h.mul = (h.mul || 1) * 1.18) });
    pool.push({ id: 'h:' + r, name: `${rn} 강건`, desc: `${rn} 역할 영웅 체력 +25%`, apply: G => G.heroes.filter(h => h.def.role === r).forEach(h => { h.maxhp *= 1.25; h.hp *= 1.25; }) });
  }
  for (const t of [...new Set(G.heroes.map(h => h.def.skill.type))].filter(t => !['barrier', 'pull', 'aura', 'gold'].includes(t))) {
    const nm = (SKILL_DESC[t] || t).split(':')[0];
    pool.push({ id: 'sk:' + t, name: `${nm} 숙련`, desc: `'${nm}' 스킬 위력 +25%, 재사용 -10% (스킬 종류별 성장, 원작의 직업별 스킬 카드를 대체한 제 설계)`, apply: G => G.heroes.filter(h => h.def.skill.type === t).forEach(h => { h.skMul = (h.skMul || 1) * 1.25; h.skCdMul = (h.skCdMul || 1) * .9; }) });
  }
  pool.push({ id: 'p:xp', name: '배움의 불꽃', desc: '경험치 +15%', apply: G => G.bonus.xp = (G.bonus.xp || 1) * 1.15 });
  return pool.filter(c => (G.cardStack[c.id] || 0) < 3);
}
function countdown(m, secs, fn, label) {
  let t = secs, stopped = false; const el = m.querySelector('#cd');
  const iv = setInterval(() => { if (stopped) return; t--; if (el) el.textContent = `${t}초 뒤 ${label}`; if (t <= 0) { clearInterval(iv); fn(); } }, 1000);
  m.onpointerdown = () => { stopped = true; if (el) el.textContent = ''; };
  return () => { clearInterval(iv); m.onpointerdown = null; };
}
function openCards() {
  if (G.pendingCards <= 0) return; G.pendingCards--; G.paused = true;
  const pool = cardPool().sort(() => Math.random() - .5).slice(0, 3); if (!pool.length) { G.paused = false; return; }
  const m = $('modal'); m.classList.remove('hidden');
  let rec = 0, bs = -1; pool.forEach((c, i) => { const sc = (c.id.startsWith('p:') ? 1.2 : 1) + Math.random() * .8 + (/^(p:dmg|p:hp|a:)/.test(c.id) ? .3 : 0); if (sc > bs) { bs = sc; rec = i; } });
  m.innerHTML = `<h1>레벨 ${G.level}</h1><p>강화 카드를 하나 고르세요 (화면을 누르면 자동 선택이 멈춥니다)</p>` + pool.map((u, i) => `<button class="opt" data-i="${i}"><b>${u.name}${G.cardStack[u.id] ? ' (' + (G.cardStack[u.id] + 1) + '단계)' : ''}${i === rec ? ' (추천)' : ''}</b><br>${u.desc}</button>`).join('') + '<p id="cd" style="opacity:.7;font-size:12px"></p>';
  let done = false, stop = null;
  const pick = i => { if (done) return; done = true; stop(); const c = pool[i]; c.apply(G); G.cardStack[c.id] = (G.cardStack[c.id] || 0) + 1; m.classList.add('hidden'); G.paused = false; };
  stop = countdown(m, 6, () => pick(rec), '추천 카드 선택');
  m.querySelectorAll('.opt').forEach(b => b.onclick = () => pick(+b.dataset.i));
}
// 보스 뒤 위험도: 전멸 횟수, 최저 체력, 소요 시간으로 계산
function danger(next) {
  const st = G.st; let sc = st.downs * 1.4 + (st.minHp < .3 ? 2 : st.minHp < .5 ? 1 : st.minHp < .65 ? .4 : 0) + (st.t > 170 ? .6 : 0) + (next ? .5 : 0);
  return sc >= 2.2 ? ['치명적', 'DEADLY', '#ff6a5a'] : sc >= .9 ? ['위험', 'RISKY', '#ffb347'] : ['안전', 'SAFE', '#7fd37f'];
}
function stewardPush() { const d = danger(true)[1]; if (d === 'SAFE') return true; if (d === 'RISKY') return G.flames >= 2 || G.holdCount >= 2; return G.holdCount >= 3 + (3 - G.flames); }
// ----- 구역 탐험 사건: 구역마다 스테이지 3 클리어 직후 한 번(구역당 1회, G.evWave로 재진입/불러오기 중복 방지) -----
const ZONE_EVENTS = [
  { t: '무너진 성채의 지하 창고', d: '부서진 벽 틈으로 오래된 보급 상자가 보입니다.', safe: '상자 바깥의 약초만 챙긴다', risk: '무너질 듯한 벽을 헤치고 상자를 연다' },
  { t: '버려진 정비 구덩이', d: '굴러다니던 부품 더미 아래에서 희미한 불빛이 새어 나옵니다.', safe: '겉에 보이는 부품만 챙긴다', risk: '더미를 파헤쳐 불빛의 정체를 확인한다' },
  { t: '독안개 속의 신호', d: '안개 너머에서 규칙적인 신호음이 들립니다.', safe: '신호를 피해 우회한다', risk: '신호의 근원지까지 다가간다' },
  { t: '갈라진 바닥 틈', d: '틈에서 따뜻한 빛이 올라오지만 가장자리가 불안정합니다.', safe: '틈 주변의 빛 조각만 줍는다', risk: '틈 안쪽으로 손을 뻗는다' },
  { t: '불타는 야영지', d: '꺼지지 않는 모닥불 옆에 누군가 남긴 짐이 있습니다.', safe: '불에서 떨어진 짐만 가져간다', risk: '불길 속의 짐까지 꺼낸다' },
  { t: '멈춘 열차 칸', d: '불이 꺼진 객차 안쪽에서 무언가 반짝입니다.', safe: '문 앞의 짐만 챙긴다', risk: '어두운 객차 안까지 들어간다' },
  { t: '유리 숲의 울림', d: '결정 가지가 서로 부딪히며 맑은 소리를 냅니다.', safe: '떨어진 조각만 줍는다', risk: '가장 큰 결정을 흔들어 떨어뜨린다' },
  { t: '시간의 정원 한가운데', d: '세 시대의 식물이 한 열매를 맺고 있습니다.', safe: '떨어진 열매만 줍는다', risk: '가지에 달린 열매를 따낸다' },
];
const EV_OUT = [   // 구역 사건 결과 한 줄(안전/성공/실패): 다음 수호자와 나침반 단서로 이어진다
  { safe: '약초를 챙겨 나오자 멀리서 석문이 낮게 울렸다. 문을 지키는 무언가가 깨어난 소리였다.', ok: '상자 바닥에 성문 문양이 새겨진 쇳조각이 있었다. 성문지기에게는 문이 곧 약점이라는 글귀가 함께였다.', fail: '벽이 무너져 상자는 묻혔다. 흙먼지 너머로 성문지기의 발소리만 가까워졌다.' },
  { safe: '쓸 만한 부품만 챙겼다. 길 끝에서 폭주자의 엔진 소리가 점점 커졌다.', ok: '불빛의 정체는 아직 식지 않은 동력 코어였다. 폭주자도 이 열기에 끌려온 듯했다.', fail: '더미가 무너지며 부품이 흩어졌다. 소리를 들은 폭주자가 방향을 틀었다.' },
  { safe: '신호를 피해 돌아가자 안개 속에서 신호음이 한 번 더 울렸다. 관제 잔해가 아직 깨어 있었다.', ok: '신호의 근원은 부서진 관제함이었다. 남은 기록에 잔해가 지키는 구역의 경로가 있었다.', fail: '신호가 갑자기 비명처럼 커졌다. 잔해가 이쪽을 향해 조준을 맞췄다.' },
  { safe: '빛 조각을 주웠다. 틈은 숨 쉬듯 열렸다 닫히며 포식자의 그림자를 비췄다.', ok: '틈 안쪽에서 나침반 바늘이 한 번 크게 흔들렸다. 틈의 포식자가 이 길 끝에 있다는 뜻이었다.', fail: '가장자리가 부서져 빛이 꺼졌다. 틈 속에서 낮은 울음이 올라왔다.' },
  { safe: '떨어진 짐을 챙겼다. 불길은 더 높이 번지며 파수꾼의 심장 소리를 닮은 열기를 뿜었다.', ok: '불 속의 짐에는 파수꾼이 두른 열을 식히는 법이 적혀 있었다. 흔적은 아직 따뜻했다.', fail: '불길이 짐을 삼켰다. 열기가 몰려오며 심장의 파수꾼이 눈을 떴다.' },
  { safe: '문 앞 짐만 챙기고 물러났다. 어둠 속에서 선로가 낮게 울렸다. 지배자가 오고 있었다.', ok: '객차 안쪽에는 선로 지도가 있었다. 지배자의 구간 끝이 붉게 표시되어 있었다.', fail: '객차의 문이 닫히며 소음이 선로를 타고 퍼졌다. 지배자가 소리의 방향을 알아챘다.' },
  { safe: '조각을 주워 주머니에 넣자 결정들이 한 박자 늦게 따라 울렸다. 군주가 듣고 있었다.', ok: '가장 큰 결정 속에 군주가 비치는 모습이 있었다. 그 아래에서 갈라진 선이 보였다.', fail: '결정이 쏟아지며 맑은 소리가 비명이 되었다. 숲 전체가 군주의 이름으로 울렸다.' },
  { safe: '열매를 주워 향을 맡자 세 시대의 계절이 한꺼번에 스쳤다. 정원의 주인이 가까이 있었다.', ok: '열매를 따자 나침반이 처음으로 두 번 울렸다. 마지막 수호자의 자리가 가까웠다.', fail: '가지가 꺾이며 꽃들이 일제히 시들었다. 정원의 주인이 이쪽을 돌아보았다.' },
];
const failLoss = () => ({ e: Math.min(G.earned, 10 + G.wave), t: G.tonics > 0 ? 1 : 0 });
const failTxt = () => { const f = failLoss(); return f.e || f.t ? `${f.e ? '엠버 -' + f.e : ''}${f.e && f.t ? ' · ' : ''}${f.t ? '물약 -1' : ''}` : '잃는 것 없음'; };
function offerEvent(then) {
  const zi = Math.floor((G.wave - 1) / 5) % ZONES.length, ev = ZONE_EVENTS[zi];
  G.evOpen = G.wave; G.waveActive = false; G.paused = true;
  const m = $('modal'); m.classList.remove('hidden');
  m.innerHTML = `<h1>${ev.t}</h1><p>${ev.d}</p><button class="opt" data-ev="safe"><b>안전하게</b><br>${ev.safe} (물약 +1)</button><button class="opt" data-ev="risk"><b>위험을 감수한다</b><br>${ev.risk} (성공 50%: 엠버 +${20 + G.wave * 2}와 플레어 가득, 실패: ${failTxt()})</button><p id="cd" class="acc"></p>`;
  let done = false, stop = null;
  const pick = kind => {
    if (done) return; done = true; stop && stop(); G.evWave = G.wave; G.evOpen = 0;
    G.evOk = false; if (kind === 'safe') { G.tonics = Math.min(maxTonics(), G.tonics + 1); toast('물약을 얻었습니다'); }
    else if ((G.evOk = Math.random() < .5)) { G.earned += 20 + G.wave * 2; G.flare = 1; toast(`성공! 엠버 +${20 + G.wave * 2}`); }
    else { const txt = failTxt(), f = failLoss(); G.earned -= f.e; G.tonics -= f.t; toast(`실패, ${txt}`); } // 체력이 아닌 저장되는 자원으로 페널티: 새로고침·이어하기와 일관됨
    snapshotRun();
    const o = EV_OUT[zi % EV_OUT.length], line = kind === 'safe' ? o.safe : (G.evOk ? o.ok : o.fail);   // 위험 선택의 성공/실패는 위 분기에서 G.evOk로 기록
    let fin = false, st2 = null; const go = () => { if (fin) return; fin = true; st2 && st2(); m.classList.add('hidden'); then(); };
    m.innerHTML = `<h1>${ev.t}</h1><p>${line}</p><button class="opt" id="evGo"><b>계속</b></button><p id="cd" class="acc"></p>`;
    $('evGo').onclick = go; st2 = countdown(m, 7, go, '자동으로 계속');
  };
  stop = countdown(m, 12, () => pick('safe'), '안전한 선택으로 진행');
  m.querySelectorAll('[data-ev]').forEach(b => b.onclick = () => pick(b.dataset.ev));
}
function offerUpgrade() {
  if (G.wave % 5 === 3 && (G.evWave | 0) !== G.wave && G.evOpen !== G.wave && !Q.get('noevent')) { offerEvent(offerUpgradeMain); return; }
  offerUpgradeMain();
}
function offerUpgradeMain() {
  G.waveActive = false; G.paused = true;
  let extra = G.loot.length ? '<p>' + G.loot.join('<br>') + '</p>' : '';
  if (G.wave % 5 === 0) {
    const locked = HEROES.filter(h => !save.unlocked.includes(h.id)).slice(0, 3);
    locked.forEach(h => save.unlocked.push(h.id)); persist();
    const zn = ZONES[(G.wave / 5 - 1) % ZONES.length];
    extra += `<p class="acc">구역 클리어: ${zn.name}.${locked.length ? '<br>영웅 해금: ' + locked.map(h => h.name).join(', ') : ''}</p>`;
  }
  const dg = danger(true), rec = stewardPush();
  const m = $('modal'); m.classList.remove('hidden');
  m.innerHTML = `<h1>스테이지 ${G.wave} 클리어</h1>${extra}<p>다음 구간 위험도: <b style="color:${dg[2]}">${dg[0]}</b> · 레벨 ${G.level}</p><button class="opt" data-go="1"><b>전진${rec ? ' (추천)' : ''}</b><br>다음 스테이지로 나아갑니다</button><button class="opt" data-go="0"><b>같은 구간 반복${rec ? '' : ' (추천)'}</b><br>경험치·은화 80%, 장비와 경험치를 더 모읍니다</button><button class="opt" id="hubOpen"><b>정비</b><br>장비, 훈련, 캠프를 조정합니다 (열면 자동 진행이 멈춥니다)</button><p id="cd" style="opacity:.7;font-size:12px"></p>`;
  let done = false, stop = null;
  const go = push => { if (done) return; done = true; stop(); m.classList.add('hidden'); G.paused = false; if (push) { G.holdCount = 0; nextWave(); } else { G.holdCount++; G.state = 'init'; beginStage(); } };
  stop = countdown(m, 7, () => go(rec), '추천 선택으로 진행');
  m.querySelectorAll('[data-go]').forEach(b => b.onclick = () => go(b.dataset.go === '1'));
  const html = m.innerHTML, bindClear = () => { m.querySelectorAll('[data-go]').forEach(b => b.onclick = () => go(b.dataset.go === '1')); $('hubOpen').onclick = () => { if (done) return; stop(); hubOpen = false; openHub(() => { m.innerHTML = html; bindClear(); const cd = $('cd'); if (cd) cd.textContent = ''; }); }; };
  bindClear();
}

// ---------- 저장 / 이어하기 (스테이지 시작 시점 스냅샷, 체력은 가득 채워 복원) ----------
function snapshotRun() {
  if (!G || G.over || !G.heroes.length) return;
  save.run = { v: 1, party: G.heroes.map(h => h.def.id), wave: G.wave, maxStage: G.maxStage, level: G.level, xp: G.xp, earned: G.earned, flames: G.flames, camp: { ...G.camp }, tonics: G.tonics, relics: G.relics, kills: G.kills, holdCount: G.holdCount, pendingCards: G.pendingCards, cardStack: { ...G.cardStack }, flare: G.flare, silverFrac: +(G.silverFrac || 0).toFixed(4), gear: G.heroes.map(h => h.gear || {}), train: G.heroes.map(h => ({ ...(h.tr || {}) })), bag: (G.bag || []).slice(), ev: G.evWave | 0 };
  persist();
}
function restoreRun(R) {
  G.wave = Math.max(1, R.wave | 0); G.maxStage = R.maxStage | 0; G.level = R.level || 1; G.xp = R.xp || 0; G.earned = R.earned || 0;
  G.flames = R.flames || 1; G.tonics = R.tonics || 0; G.relics = R.relics || 0; G.kills = R.kills || 0; G.holdCount = R.holdCount || 0; G.evWave = R.ev | 0; G.pendingCards = R.pendingCards || 0;
  G.camp = { whet: 0, dress: 0, oil: 0, tonic: 0, ...R.camp };
  G.bonus.atk *= 1 + .08 * G.camp.whet;
  { const k = 1 + .08 * G.camp.dress; G.heroes.forEach(h => { h.maxhp *= k; h.hp *= k; }); }
  G.heroes.forEach((h, i) => { h.gear = R.gear[i] || {}; recalcHero(h); });
  G.silverFrac = Math.max(0, Math.min(.999, +R.silverFrac || 0)); G.bag = (R.bag || []).slice(); G.heroes.forEach((h, i) => { const t = (R.train || [])[i] || {}; for (let n = 0; n < (t.atk | 0); n++) train(h, 'atk', true); for (let n = 0; n < (t.hp | 0); n++) train(h, 'hp', true); for (let n = 0; n < (t.sk | 0); n++) train(h, 'sk', true); });
  G.cardStack = {};
  const pool = cardPool();
  for (const id in R.cardStack) { const c = pool.find(x => x.id === id); if (c) for (let n = 0; n < R.cardStack[id]; n++) c.apply(G); }
  G.cardStack = { ...R.cardStack };
  G.flare = Math.max(0, Math.min(1, +R.flare || 0));
  G.heroes.forEach(h => h.hp = h.maxhp);
}
// ---------- loop ----------
const TS = Math.max(1, parseInt(Q.get('ts') || '1', 10)); const clock = new THREE.Clock(); const tmp = new THREE.Vector3();
function faceTo(wrap, dir, dt, rate = 12) { if (dir.lengthSq() < 1e-6) return; const a = Math.atan2(dir.x, dir.z); let d = a - wrap.rotation.y; d = Math.atan2(Math.sin(d), Math.cos(d)); wrap.rotation.y += d * Math.min(1, dt * rate); }
// party walks as a column along the road, lantern bearer at the front
function colHome(i) { return new THREE.Vector3(2.4 - i * 2.5, 0, [-1.7, 1.3, -.2, 2, -2.1][i % 5]); }
function update(dt) {
  G.t += dt;
  // timers
  for (const t of G.timers) t.t -= dt; const due = G.timers.filter(t => t.t <= 0); G.timers = G.timers.filter(t => t.t > 0); due.forEach(t => t.fn());
  // spawning
  CEN.set(0, 0, roadZ(G.W)); stageFlow(dt); useTonic(dt);
  { G.st.t += dt; const ht = G.heroes.reduce((a, h) => a + (h.alive ? h.hp : 0), 0) / Math.max(1, G.heroes.reduce((a, h) => a + h.maxhp, 0)); if (ht < G.st.minHp) G.st.minHp = ht; if (G.pendingCards > 0 && !G.paused && (G.state === 'walk' || G.state === 'breather')) openCards(); }
  { const live = G.enemies.filter(e => e.alive);
    if (live.length) G.flare = Math.min(1, G.flare + dt * .012 * (1 + .3 * cardLv('p:flare')));
    if (!manual && G.flare >= 1 && live.length && G.heroes.some(h => h.alive)) {
      const c = lightCarrier(), inR = live.filter(e => Math.hypot(e.pos.x - c.pos.x, e.pos.z - c.pos.z) < lightRadius()).length, ph = G.heroes.reduce((a, h) => a + (h.alive ? h.hp : 0), 0) / Math.max(1, G.heroes.reduce((a, h) => a + h.maxhp, 0));
      if (inR >= Math.min(5, Math.max(3, live.length)) || (G.boss && G.boss.alive && (G.boss.swing || ph < .5)) || G.heroes.some(h => h.alive && h.hp < h.maxhp * .25)) fireFlare();
    }
    if (!G.lightMesh) { const m = new THREE.Mesh(new THREE.RingGeometry(.994, 1, 96), new THREE.MeshBasicMaterial({ color: 0x9fd8ff, transparent: true, opacity: .09, side: THREE.DoubleSide, depthWrite: false })); m.rotation.x = -Math.PI / 2; scene.add(m); G.lightMesh = m; }
    const lc = lightCarrier(); if (lc) { G.lightMesh.position.set(lc.pos.x, .06, lc.pos.z); G.lightMesh.scale.setScalar(lightRadius()); G.lightMesh.material.opacity = G.flare >= 1 ? .3 : .09; } }
  if (G.waveActive && G.spawnQ.length) { G.spawnT -= dt; if (G.spawnT <= 0) { const k = G.spawnQ.shift(); spawnEnemy(k); G.spawnT = Math.max(.25, .8 - G.wave * .02); } }
  const living = G.heroes.filter(h => h.alive);
  // heroes
  const inp = new THREE.Vector3((keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0) + stickVec.x, 0, (keys.KeyS || keys.ArrowDown ? 1 : 0) - (keys.KeyW || keys.ArrowUp ? 1 : 0) + stickVec.y);
  const leader = living[0];
  const liveEn = G.enemies.filter(e => e.alive);
  for (const h of G.heroes) {
    h.atkCd -= dt; h.skCd -= dt; h.busy -= dt; h.buffT = (h.buffT || 0) - dt; h.shield = (h.shield || 0) - dt;
    if (!h.alive) {
      h.inst.mixer.update(dt); h.downT = (h.downT == null ? 20 : h.downT) - dt;
      if (h.downT <= 0 && G.state !== 'wipe' && living.length) { h.alive = true; h.hp = h.maxhp * .35; h.inst.wrap.visible = true; play(h.inst, h.clips.idle); toast(h.def.name + ' 일어납니다'); }
      continue;
    }
    if (G.S.regen) h.hp = Math.min(h.maxhp, h.hp + G.S.regen * dt);
    if (inLight(h.pos)) h.hp = Math.min(h.maxhp, h.hp + h.maxhp * Math.min(.012, .002 + .0007 * G.camp.oil) * dt);
    const d = h.def; let move = new THREE.Vector3(); let speed = d.speed * G.bonus.speed;
    const tgt = nearest(liveEn, h.pos, 30);
    if (manual && h === leader) { if (inp.lengthSq() > .01) move.copy(inp).normalize(); }
    else if (manual) { tmp.copy(leader.pos).add(new THREE.Vector3(Math.cos(h.idx * 1.3) * 2.2, 0, Math.sin(h.idx * 1.3) * 2.2 + 1)); const dd = tmp.sub(h.pos); if (dd.length() > 1.2) move.copy(dd).normalize(); }
    else if (tgt) { // delegated AI by role
      const dist = tgt.pos.distanceTo(h.pos); const hold = d.ranged || d.keep ? d.range * .7 : d.range * .8;
      const fromLantern = h.pos.distanceTo(CEN);
      if (d.keep === 'home') { const home = colHome(h.idx).add(CEN); const dd = home.sub(h.pos); if (dd.length() > .8) move.copy(dd).normalize(); }
      else if (dist > hold) move.copy(tgt.pos).sub(h.pos).setY(0).normalize();
      else if ((d.ranged || d.keep) && dist < d.range * .4) move.copy(h.pos).sub(tgt.pos).setY(0).normalize();
      if (fromLantern > 17 && move.dot(tmp.copy(h.pos).sub(CEN)) > 0) move.set(0, 0, 0);
    } else { const home = colHome(h.idx).add(CEN); const dd = home.sub(h.pos); if (dd.length() > .8) move.copy(dd).normalize(); }
    if (!manual && G.hazards && G.hazards.length) { const hz = G.hazards.find(z => G.t < z.until && z.pos.distanceTo(h.pos) < z.r + .3); if (hz) move.copy(h.pos).sub(hz.pos).setY(0).normalize(); }
    if (h.busy <= 0) { // moving
      if (move.lengthSq() > .01) { h.pos.addScaledVector(move, speed * dt); faceTo(h.inst.wrap, move, dt); play(h.inst, speed > 5 ? h.clips.run : h.clips.walk || h.clips.run, { speed: speed > 5 ? 1 : speed / 3.2 }); }
      else if (G.marching) { faceTo(h.inst.wrap, EAST, dt, 6); play(h.inst, h.clips.walk || h.clips.run, { speed: 1 }); }
      else play(h.inst, h.clips.idle);
    }
    { tmp.copy(h.pos).sub(CEN); const len = tmp.length(); if (len > ARENA - 1) h.pos.copy(CEN).addScaledVector(tmp, (ARENA - 1) / len); }
    h.inst.wrap.position.copy(h.pos);
    if (tgt && tgt.pos.distanceTo(h.pos) <= d.range) {
      tmp.copy(tgt.pos).sub(h.pos); if (h.busy > 0 || move.lengthSq() < .01) faceTo(h.inst.wrap, tmp, dt, 20);
      if (h.atkCd <= 0 && h.busy <= 0 && d.dmg > 0) heroAttack(h, tgt);
    }
    if (h.skCd <= 0 && h.busy <= .3 && !(G.wantMarch && G.t < (G.castEnd || 0) + .5)) heroSkill(h); // 행군 중 연속 시전으로 길이 계속 멈추지 않도록 시전 사이 .5초 행군 틈
    if (h.buffT > 0 && !h.buffApplied) { h.buffApplied = 1; }
    h.inst.mixer.update(dt);
  }
  // aura buff handled as flat bonus on heroes with aura role: +25% to rate while buffT>0
  // enemies
  const lp = CEN; zoneRuleStep(dt, living); flushRuleBanner();
  for (const e of G.enemies) {
    if (!e.alive) { e.dying -= dt * 1.4; e.inst.wrap.scale.setScalar(Math.max(.001, e.dying)); e.inst.wrap.position.y = -(1 - Math.max(0, e.dying)) * .5; continue; }
    e.atkCd -= dt; e.slow = (e.slow || 0) - dt; e.hitFlash -= dt;
    const th = nearest(living, e.pos, 60); const target = th ? th.pos : lp; const dist = e.pos.distanceTo(target);
    const reach = (e.def.ranged ? (PORT ? Math.min(e.def.ranged, PORT_RANGED) : e.def.ranged) : (e.def.reach || 1.6)) + (th ? 0 : 1.5);   // 세로 화면은 시야가 좁아 원거리 적이 멈추는 거리를 화면 안쪽으로 제한
    let sp = e.def.speed * (e.slow > 0 ? .45 : 1) * (zr() === 5 && !e.def.boss ? 1.15 : 1);
    if (e.def.boss) { // 2단계: HP 50%에서 1회 격분, 보스별 패턴 1개(예고 링 -> 동작 -> 결과)
      if (!e.ph2 && e.hp < e.maxhp * .5) { e.ph2 = true; guardAdds(e); e.patT = 2.5; e.dmg *= 1.2; ring(e.pos, 5, 0xff3a3a, .9); toast(`${e.def.name}가 격분합니다!`); }
      if (e.ph2) {
        if (e.wind > 0) {
          e.wind -= dt; e.inst.wrap.scale.setScalar(1 + .05 * Math.sin(e.wind * 30)); if (th) faceTo(e.inst.wrap, tmp.copy(target).sub(e.pos), dt, 6);
          if (e.pat === 'trex' && e.wind < .001) e.rush = .7;
          if (e.wind <= 0) { e.inst.wrap.scale.setScalar(1);
            if (e.pat === 'ogre') { ring(e.pos, 5, 0xffd34a, .45); living.forEach(x => x.pos.distanceTo(e.pos) < 5 && damageHero(x, e.dmg * 1.3)); }
            if (e.pat === 'mech') { for (let k = 0; k < 5; k++) { const tg = living[Math.floor(Math.random() * living.length)]; if (tg) after(k * .12, () => tg.alive && e.alive && shoot(e.pos, tg, 0, 0x6ad2ff, t => damageHero(t, e.dmg * .55), 'orb')); } }
          }
          e.inst.wrap.position.copy(e.pos); e.inst.mixer.update(dt); continue;
        }
        if (e.rush > 0) { e.rush -= dt; tmp.copy(target).sub(e.pos).setY(0).normalize(); e.pos.addScaledVector(tmp, e.def.speed * 4 * dt); faceTo(e.inst.wrap, tmp, dt, 10); living.forEach(x => { if (x.alive && !(x.hitRush === e.rush0) && x.pos.distanceTo(e.pos) < 2.6) { x.hitRush = e.rush0; damageHero(x, e.dmg * 1.1); } }); e.inst.wrap.position.copy(e.pos); e.inst.mixer.update(dt); continue; }
        e.patT -= dt;
        if (e.patT <= 0 && th && living.length) { e.patT = e.def.name.includes('메카') ? 6 : 7; e.pat = e.key; e.wind = e.key === 'ogre' ? .95 : .8; e.rush0 = Math.random(); ring(e.pos, e.key === 'ogre' ? 5 : 2.6, e.key === 'mech' ? 0x6ad2ff : 0xff5a2a, e.wind); }
      }
    }
    if (e.def.regen) e.hp = Math.min(e.maxhp, e.hp + e.maxhp * e.def.regen * dt);
    if (e.def.charge) { e.chT = (e.chT || 0) - dt; if (e.chT <= 0 && dist > 3 && dist < 12) { e.chT = zr() === 1 ? 2.3 : 3.5; e.windT = .55; ring(e.pos, 1.3, 0xff7a2a, .55); } if (e.windT > 0) { e.windT -= dt; sp = 0; e.inst.wrap.scale.setScalar(1 + .12 * Math.sin(e.windT * 40)); if (e.windT <= 0) { e.rushT = .7; e.inst.wrap.scale.setScalar(1); } } else if (e.rushT > 0) { e.rushT -= dt; sp *= 3.2; } }
    if (e.def.bomb && th && dist < 4.5) { e.fuseT = (e.fuseT || 0) - dt; if (e.fuseT <= 0) { e.fuseT = .4; ring(e.pos, 2.6, 0xff2a2a, .3); } }
    if (e.def.bomb && th && dist < 1.7) { ring(e.pos, 2.6, 0xffd34a, .4); G.heroes.forEach(x => x.alive && x.pos.distanceTo(e.pos) < 2.6 && damageHero(x, e.dmg * 1.6)); if (e.def.rew) { damageEnemy(e, 1e9, true); continue; }   // 정예는 터질 때 일반 사망 처리로 보상/드랍/킬을 정확히 1회 지급
      e.alive = false; e.dying = 1; G.kills++; continue; }
    if (dist > reach) { tmp.copy(target).sub(e.pos).setY(0).normalize(); e.pos.addScaledVector(tmp, sp * dt); faceTo(e.inst.wrap, tmp, dt, 8); play(e.inst, e.clipW, { speed: Math.max(.6, sp / e.def.animSpeed) }); }
    else {
      tmp.copy(target).sub(e.pos); faceTo(e.inst.wrap, tmp, dt, 14);
      if (e.atkCd <= 0) { e.atkCd = e.def.cd; play(e.inst, e.clipA, { loop: false, fade: .1 }); const dmg = e.dmg; const hh = th; e.swing = true; after(e.def.hitT || .4, () => { e.swing = false; if (!e.alive) return; if (e.def.ranged) { if (hh && hh.alive) shoot(e.pos, hh, dmg, 0x9cff5a, t => damageHero(t, dmg), 'orb'); } else if (hh) damageHero(hh, dmg); if (e.def.boss) ring(e.pos, 4, 0xff3b3b, .4), G.heroes.forEach(x => x.alive && x.pos.distanceTo(e.pos) < 4 && x !== hh && damageHero(x, dmg * .5)); }); }
      else if (e.inst.cur && e.inst.cur.isRunning && !e.inst.cur.isRunning()) play(e.inst, e.clipW);
    }
    e.inst.wrap.position.copy(e.pos);
    e.inst.mixer.update(dt);
  }
  // separation
  for (let i = 0; i < G.enemies.length; i++) { const a = G.enemies[i]; if (!a.alive) continue; for (let j = i + 1; j < G.enemies.length; j++) { const b = G.enemies[j]; if (!b.alive) continue; tmp.copy(a.pos).sub(b.pos); const d = tmp.length(), r = (a.def.r + b.def.r); if (d < r && d > 1e-4) { tmp.multiplyScalar((r - d) / d * .25); a.pos.add(tmp); b.pos.sub(tmp); } } }
  G.enemies = G.enemies.filter(e => e.alive || e.dying > 0 || (scene.remove(e.inst.wrap), false));
  // projectiles
  stepProjectiles(dt);
  // turrets / traps
  for (const t of G.turrets) { t.life -= dt; t.cd -= dt;
    if (t.trap) { const hit = G.enemies.find(e => e.alive && e.pos.distanceTo(t.pos) < 1.2); if (hit) { G.enemies.forEach(e => e.alive && e.pos.distanceTo(t.pos) < t.r && (damageEnemy(e, t.dmg), e.slow = 3)); ring(t.pos, t.r, 0xe67e22); t.life = 0; } }
    else if (t.cd <= 0) { const tg = nearest(G.enemies.filter(e => e.alive), t.pos, 14); if (tg) { t.cd = .6; shoot(t.pos, tg, t.dmg, 0x7fd0ff, e => damageEnemy(e, t.dmg), 'laser'); } } }
  G.turrets = G.turrets.filter(t => { if (t.life <= 0) { scene.remove(t.mesh); freeProp(t.mesh); } return t.life > 0; });
  // fx
  stepFx(dt);
  if (!G.over && G.state !== 'wipe' && G.state !== 'init' && living.length === 0 && G.heroes.length) { G.state = 'wipe'; G.stT = 0; G.flames--; toast(G.flames > 0 ? '나침반 하나가 빛을 잃었습니다' : '마지막 나침반이 빛을 잃었습니다'); }
  // lantern glow
  const pulse = .85 + Math.sin(G.t * 3) * .1; lantern.userData.light.intensity = 110 * pulse * (.72 + .0933 * Math.max(0, G.flames));
  { const c = new THREE.Vector3(); let n = 0; living.forEach(h => { c.add(h.pos); n++; }); if (n) { c.multiplyScalar(.75 / n); c.x += PORT ? 1.5 : 3; camTarget.lerp(c, Math.min(1, dt * 3)); camera.position.copy(camTarget).add(camOff); camera.lookAt(camTarget.x, .5, camTarget.z + 1); } }
  { const rem = G.W - SZ * Math.round(G.W / SZ); world.position.x = -rem; if (grassMesh) grassMesh.position.x = -rem; const ox = G.W / SZ + .5; groundMat.map.offset.set(ox, .5); groundMat.roughnessMap.offset.set(ox, .5); }
  { const c2 = new THREE.Vector3(); let n2 = 0; G.heroes.forEach(h => { if (h.alive) { c2.add(h.pos); n2++; } }); let tx = n2 ? c2.x / n2 : -1.8, tz = n2 ? c2.z / n2 : CEN.z; if (CINE) { tx = CINE.lx + 3.2; tz = CINE.cz; } lantern.scale.setScalar(CINE ? .62 : 1); if (!lantern.userData.init) { lantern.position.set(tx, 0, tz); lantern.userData.init = 1; } lantern.position.x += (tx - lantern.position.x) * Math.min(1, dt * 3); lantern.position.z += (tz - lantern.position.z) * Math.min(1, dt * 3); }
  embers.position.copy(lantern.position); tickShards(G.t); tickEmbers(G.t, dt);
  updateHUD();
}

// ---------- skill / hit effects (Effekseer runtime, CC0 effect files from the user's effekseer-ko fork; own integration code) ----------
const FX = { ctx: null, fx: {}, ok: false, lastHit: 0, lastCast: {} };
const FX_LIST = { // id: [file, load scale]
  meteor: ['nextsoft/MagicMeteo', .5], thunder: ['nextsoft/MagicThunder', .5], cold: ['nextsoft/MagicCold', .5], tornado: ['nextsoft/MagicTornade', .5], heal: ['nextsoft/MagicHeal2', .5], powerup: ['nextsoft/PowerUp', .5], slash: ['nextsoft/Sword2', .5],
  light: ['tktk/Light', .5], fireball: ['pierre-2/FireBall', .5], ember: ['pierre-2/Sword_Ember', .5], flame: ['pierre-1/Flame', .5], herald: ['pierre-1/Herald', .5], sonic: ['pierre-1/SonicBoom', .5], bolt: ['pierre-1/LightningStrike', .5],
  hit: ['tktk/ToonHit', .4], hit2: ['andrewfm/hit_eff', .4], barrier: ['effekseer-1.6/Barrior01', .5], aura: ['effekseer-1.6/Aura01', .5]
};
async function initFx() {
  try {
    if (!window.effekseer || LOWQ) return;
    await new Promise((ok, no) => window.effekseer.initRuntime('fx/effekseer.wasm', ok, () => no(new Error('fx runtime'))));
    const gl = renderer.getContext(); FX.ctx = window.effekseer.createContext(); FX.ctx.init(gl, { instanceMaxCount: 4000, squareMaxCount: 12000 });
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    await Promise.all(Object.entries(FX_LIST).map(([id, [f, sc]]) => new Promise(res => { const e = FX.ctx.loadEffect('fx/effects/' + f + '.efk', sc, () => { FX.fx[id] = e; res(); }, () => res()); })));
    FX.ok = Object.keys(FX.fx).length > 0;
  } catch (err) { console.warn('fx disabled', err); }
}
function fxPlay(id, pos, scale = 1, speed = 1, y = 0) {
  if (!FX.ok || !FX.fx[id]) return null;
  const h = FX.ctx.play(FX.fx[id], pos.x, y, pos.z); scale = Math.min(scale, 1.6); if (scale !== 1) h.setScale(scale, scale, scale); if (speed !== 1) h.setSpeed(speed); FX.n = (FX.n || 0) + 1; (FX.live = FX.live || []).push(h); return h;
}
const fxPass = { enabled: true, needsSwap: false, clear: false, renderToScreen: false, isPass: true, setSize() { }, dispose() { },
  render(r, wb, rb, delta) {
    if (!FX.ok) return; const c = FX.ctx; const dt = Math.min(delta || .016, .05);
    // 재생 중인 효과가 없으면 update/draw(GL 상태 저장 호출이 많음)를 통째로 건너뛴다
    if (FX.live && FX.live.length) FX.live = FX.live.filter(x => x.exists); if (!FX.live || !FX.live.length) return;
    c.update(dt * 60 * (G && !G.paused ? (save.speed || 1) : 0));
    r.setRenderTarget(rb); c.setProjectionMatrix(camera.projectionMatrix.elements); c.setCameraMatrix(camera.matrixWorldInverse.elements);
    const gl = r.getContext(); gl.bindVertexArray(null); gl.useProgram(null); c.draw(); r.resetState();
  } };
const SKILL_FX = { aoe: ['thunder', .6], pull: ['tornado', .7], heal: ['heal', 1.1], aura: ['powerup', 1], barrier: ['barrier', .65], dash: ['slash', .7], volley: ['fireball', .9], turret: ['flame', .8], trap: ['flame', 1] };
function fxSkill(h, sk, target) {
  const f = SKILL_FX[sk.type]; if (!f) return;
  const now = performance.now(); if (now - (FX.lastCast[h.def.id] || 0) < 400) return; FX.lastCast[h.def.id] = now;
  const onSelf = sk.type === 'heal' || sk.type === 'aura' || sk.type === 'barrier';
  if (onSelf) { if (sk.type === 'heal') G.heroes.forEach(x => x.alive && fxPlay('heal', x.pos, .7)); else fxPlay(f[0], h.pos, f[1]); }
  else if (target) fxPlay(f[0], target.pos, f[1] * (sk.type === 'aoe' ? Math.max(.8, (sk.r || 3) / 3) : 1));
  if (sk.type === 'aoe' && FX.fx.meteor && target && sk.slow) fxPlay('cold', target.pos, 1.2);
}
function fxHit(e, dmg) {
  const now = performance.now(); if (now - FX.lastHit < 90) return; FX.lastHit = now;
  fxPlay(Math.random() < .5 ? 'hit' : 'hit2', e.pos, Math.min(1.2, .6 + dmg / 200), 1.4, 1);
}

function frame() {
  requestAnimationFrame(frame);
  const dt = Math.min(clock.getDelta(), .05);
  if (G && !G.over && !G.paused && !G.storyOpen && $('loading').classList.contains('hidden')) { const n = TS * save.speed; for (let i = 0; i < n && G && !G.over && !G.paused && !G.storyOpen; i++) update(dt); }
  if (CINE) { CINE.tick(dt); lantern.position.set(CINE.lx + 3.2, 0, CINE.cz); lantern.scale.setScalar(.62); tickShards(performance.now() / 1000); }   // 인트로 중에는 update가 멈춰 있어 나침반을 여기서 직접 움직인다
  if (composer) composer.render(); else renderer.render(scene, camera);
}
buildWorld(0);
initFx();
if (!LOWQ) { composer = new EffectComposer(renderer); composer.setSize(innerWidth, innerHeight); composer.addPass(new RenderPass(scene, camera)); composer.addPass(fxPass); composer.addPass(new UnrealBloomPass(new THREE.Vector2(innerWidth / (MOBILE ? 2 : 1), innerHeight / (MOBILE ? 2 : 1)), .5, .6, .9)); composer.addPass(new OutputPass()); }
frame();
renderMenu();
window.__dbg = () => G; // dev
if (Q.get('autostart')) setTimeout(() => { manual = Q.get('mode') !== 'auto'; startGame(); }, 200);
