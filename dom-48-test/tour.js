(function(){
'use strict';
var M = 1/1000, H = 2500, EYE = 1.6, R = 0.18, GY = -0.55;
var $ = function(id){ return document.getElementById(id); };
var canvas = $('view');
function fail(t){ var f = $('fail'); f.textContent = t; f.hidden = false; }
if(!window.THREE){ fail('Не загрузилась 3D-библиотека. Проверьте подключение к интернету и обновите страницу.'); return; }
var MD = window.MODEL;
if(!MD){ fail('Не загрузились данные модели. Обновите страницу.'); return; }
var renderer;
try { renderer = new THREE.WebGLRenderer({canvas:canvas, antialias:true, powerPreference:'high-performance'}); }
catch(e){ fail('Этот браузер не смог включить 3D-графику (WebGL). Откройте файл в Chrome, Edge или Firefox и проверьте, что в настройках включено аппаратное ускорение.'); return; }
var HI = !/OculusBrowser|Pico|Android|iPhone|iPad|Mobile/i.test(navigator.userAgent);
var ANISO = Math.min(8, renderer.capabilities.getMaxAnisotropy()), MAXT = renderer.capabilities.maxTextureSize;
renderer.outputEncoding = THREE.sRGBEncoding;
renderer.xr.enabled = true;
function cv(w,h){ var c = document.createElement('canvas'); c.width = w; c.height = h; return c; }

/* ---------- scene: geometry and light are precomputed in Blender, the page only displays them ---------- */
var scene = new THREE.Scene();
var camera = new THREE.PerspectiveCamera(65, 1, 0.05, 900);
var rig = new THREE.Group(); rig.add(camera); scene.add(rig);
var EDGE = 'rgb('+MD.edge.join(',')+')';
var ENV = window.ENVD, far, EQ = 'vec2 equv(vec3 d){ vec3 b = vec3(d.x, -d.z, d.y); return vec2(-atan(b.y, b.x)/6.2831853 + 0.5, atan(b.z, length(b.xy))/3.1415927 + 0.5); }\n';
var VS = 'varying vec3 vW; varying vec2 vUv; void main(){ vUv = uv; vec4 w = modelMatrix*vec4(position,1.0); vW = w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }';
function etex(src, rep, mip){ var t = new THREE.Texture(), im = new Image(); t.anisotropy = ANISO;
  if(rep){ t.wrapS = t.wrapT = THREE.RepeatWrapping; }
  if(!mip){ t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; }
  im.onload = function(){ t.image = im; t.needsUpdate = true; }; im.src = src; return t; }
var CP = new THREE.Vector3(5.75, GY + 1.7, 6.5);
if(ENV && ENV.sky){
  var skyT = etex(ENV.sky, false, false), lawnT = etex(ENV.lawn, true, true), K = new THREE.Vector3().fromArray(ENV.lawnk);
  scene.add(new THREE.Mesh(new THREE.SphereGeometry(400,48,24), new THREE.ShaderMaterial({side:THREE.BackSide, depthWrite:false,
    uniforms:{sky:{value:skyT}}, vertexShader:VS,
    fragmentShader:'uniform sampler2D sky; varying vec3 vW; '+EQ+'void main(){ gl_FragColor = vec4(texture2D(sky, equv(normalize(vW - cameraPosition))).rgb, 1.0); }'})));
  var GF = 'uniform sampler2D sky; uniform sampler2D lawn; uniform vec3 K; uniform vec3 C; varying vec3 vW; '+EQ+
    'vec3 lawnc(){ return texture2D(lawn, vW.xz/1.6).rgb*K; }'+
    'vec3 groundc(){ vec3 pc = texture2D(sky, equv(normalize(vW - C))).rgb; float r = length(vW.xz - C.xz); float hv = 1.0 - smoothstep(C.y + 1.0, C.y + 4.0, cameraPosition.y); return mix(lawnc(), pc, 0.0*smoothstep(22.0, 38.0, r)*hv); }';
  far = new THREE.Mesh(new THREE.PlaneGeometry(900,900), new THREE.ShaderMaterial({uniforms:{sky:{value:skyT}, lawn:{value:lawnT}, K:{value:K}, C:{value:CP}},
    vertexShader:VS, fragmentShader:GF+'void main(){ gl_FragColor = vec4(groundc(), 1.0); }'}));
  far.rotation.x = -Math.PI/2; far.position.set(5.75,GY-0.004,4.5); scene.add(far);
  window.__groundMat = function(bt){ var e = MD.edge, el = (0.2126*e[0]+0.7152*e[1]+0.0722*e[2])/255;
    return new THREE.ShaderMaterial({uniforms:{sky:{value:skyT}, lawn:{value:lawnT}, K:{value:K}, C:{value:CP}, baked:{value:bt}, EL:{value:el}}, vertexShader:VS,
      fragmentShader:GF+'uniform sampler2D baked; uniform float EL; varying vec2 vUv; void main(){ vec3 b = texture2D(baked, vUv).rgb; float sh = clamp(dot(b, vec3(0.2126,0.7152,0.0722))/EL, 0.0, 1.15); vec2 edge = min(vW.xz - vec2(-4.4,-4.4), vec2(12.4,11.2) - vW.xz); float blend = smoothstep(0.0,1.85,min(edge.x,edge.y)); gl_FragColor = vec4(groundc()*mix(1.0,sh,blend), 1.0); }'}); };
  var hT = etex(ENV.hedge, false, true), hm = new THREE.MeshBasicMaterial({map:hT, alphaTest:0.5, side:THREE.DoubleSide}); hT.encoding = THREE.sRGBEncoding;
  var HW = ENV.hedgeWH[0]*2.0, HH = ENV.hedgeWH[1]*2.0, hg = new THREE.PlaneGeometry(HW, HH);
  var hedge = function(xa, za, xb, zb){ var L = Math.hypot(xb-xa, zb-za), n = Math.ceil(L/(HW*0.8)), ang = Math.atan2(-(zb-za), xb-xa);
    for(var i=0;i<n;i++){ var t = (i+0.5)/n; for(var o=-1;o<=1;o+=2){ var m = new THREE.Mesh(hg, hm), nx = -(zb-za)/L, nz = (xb-xa)/L;
      m.position.set(xa+(xb-xa)*t + nx*o*0.25, GY + HH/2 - 0.05, za+(zb-za)*t + nz*o*0.25); m.rotation.y = ang; if(o>0) m.scale.x = -1; scene.add(m); } } };
  hedge(-9,-8.5,20.5,-8.5); hedge(-9,-8.5,-9,21.5); hedge(20.5,-8.5,20.5,21.5); hedge(-9,21.5,3.3,21.5); hedge(5.6,21.5,20.5,21.5);
  var tT = etex(ENV.tree, false, true), tm = new THREE.MeshBasicMaterial({map:tT, alphaTest:0.5, side:THREE.DoubleSide}); tT.encoding = THREE.sRGBEncoding;
  [[-7,-6.5,1.4],[-2.5,-11.5,1.6],[14.5,-11,1.5],[19,-4.5,1.3],[-7.5,9,1.5],[18.5,12,1.4],[24,3,1.6],[-12.5,2,1.5]].forEach(function(p){
    var S = ENV.treeS*p[2], g = new THREE.PlaneGeometry(S, S);
    for(var k=0;k<2;k++){ var m = new THREE.Mesh(g, tm); m.position.set(p[0], GY + ENV.treeZ*p[2] + S/2, p[1]); m.rotation.y = k*Math.PI/2 + p[0]; scene.add(m); } });
} else {
(function(){ var c = cv(8,256), g = c.getContext('2d'), gr = g.createLinearGradient(0,0,0,256);
  gr.addColorStop(0,'#a9c4e2'); gr.addColorStop(0.36,'#d6e2ee'); gr.addColorStop(0.5,EDGE); gr.addColorStop(1,EDGE);
  g.fillStyle = gr; g.fillRect(0,0,8,256); var t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding;
  scene.add(new THREE.Mesh(new THREE.SphereGeometry(400,32,20), new THREE.MeshBasicMaterial({map:t, side:THREE.BackSide}))); })();
far = new THREE.Mesh(new THREE.PlaneGeometry(900,900), new THREE.MeshBasicMaterial({color:new THREE.Color(EDGE).convertSRGBToLinear()}));
far.rotation.x = -Math.PI/2; far.position.set(5.75,GY-0.004,4.5); scene.add(far);
}
function b64(s){ var b = atob(s), n = b.length, u = new Uint8Array(n); for(var i=0;i<n;i++) u[i] = b.charCodeAt(i); return u.buffer; }
function tex(k){ var t = new THREE.Texture(), im = new Image(); t.encoding = THREE.sRGBEncoding; t.anisotropy = ANISO;
  im.onload = function(){ var lim = Math.min(MAXT, HI ? 4096 : 2048), src = im;
    if(im.width > lim){ src = cv(lim,lim); src.getContext('2d').drawImage(im,0,0,lim,lim); }
    t.image = src; t.needsUpdate = true; };
  im.src = MD[k].tex; return t; }
function part(k, mat){ var d = MD[k], g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Int16Array(b64(d.pos)),3));
  if(d.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Uint16Array(b64(d.uv)),2,true));
  g.setIndex(new THREE.BufferAttribute(new Uint32Array(b64(d.idx)),1));
  var m = new THREE.Mesh(g, mat || new THREE.MeshBasicMaterial({map:tex(k)})); m.scale.setScalar(0.002); return m; }
var house = new THREE.Group(), roofG = new THREE.Group(), furnG = new THREE.Group(), labelG = new THREE.Group();
house.add(part('shell'), part('floor'), window.__groundMat ? part('ground', window.__groundMat(tex('ground'))) : part('ground'));
roofG.add(part('roof')); furnG.add(part('furn'));
var glass = part('glass', new THREE.MeshBasicMaterial({color:new THREE.Color('#d5e8ee').convertSRGBToLinear(), transparent:true, opacity:0.16, depthWrite:false, side:THREE.DoubleSide}));
glass.renderOrder = 2; house.add(glass);
scene.add(house, roofG, furnG, labelG);

/* ---------- plan (sheet 3): walls here are only for collisions and the minimap ---------- */
var colliders = [];
function wall(x0,y0,x1,y1,ops){
  var ax = (x1-x0) > (y1-y0), s = ax?x0:y0, e = ax?x1:y1, cur = s;
  function piece(a,b){ if(b-a<1) return; var r = ax ? [a,y0,b,y1] : [x0,a,x1,b]; colliders.push([r[0]*M,r[1]*M,r[2]*M,r[3]*M]); }
  ops.slice().sort(function(p,q){return p[0]-q[0];}).forEach(function(o){ piece(cur,o[0]); if(o[2]>300) piece(o[0],o[1]); cur = o[1]; });
  piece(cur,e);
}
wall(0,0,8000,174,[]);
wall(0,5826,8000,6000,[[3120,4120,0,2100]]);
wall(0,174,174,5826,[]);
wall(7826,174,8000,5826,[]);
wall(4581,174,4676,5826,[[309,1209,0,2100],[3163,4063,0,2100]]);
wall(4676,2928,7826,3072,[]);
wall(174,4152,4581,4298,[[3120,4020,0,2100]]);
wall(2936,4298,3031,5826,[[4662,5462,0,2100]]);
var wallCount = colliders.length;
[
  [174,174,2824,774],[174,800,1024,2350],[2000,1950,3100,2650],
  [2097,1550,2497,1950],[2650,1550,3050,1950],[2097,2700,2497,3100],
  [2650,2700,3050,3100],[650,3802,2050,4152],[5826,851,7826,2251],
  [4676,1730,5226,2928],[6926,3200,7826,5200],[5295,3072,6195,3672],
  [5340,5276,6540,5826],[174,4926,1074,5826],[1225,4298,1625,5000],
  [2060,5346,2660,5826],[3035,7010,3098,7155],[4903,7010,4978,7155],
  [2217,4680,2983,4720]
].forEach(function(rect){ colliders.push(rect.map(function(v){return v*M;})); });
var ROOMS = [
  {n:'Кухня-гостиная',a:'17,53',r:[[174,174,4581,4152]]},
  {n:'Спальня 1',a:'8,67',r:[[4676,174,7826,2928]]},
  {n:'Спальня 2',a:'8,67',r:[[4676,3072,7826,5826]]},
  {n:'Санузел',a:'4,22',r:[[174,4298,2936,5826]]},
  {n:'Тамбур',a:'2,37',r:[[3031,4298,4581,5826]]},
  {n:'Крыльцо',a:'2,4',r:[[3000,6000,5000,7200]]}
];
ROOMS.forEach(function(rm){
  var q = rm.r[0], c = cv(512,176), g = c.getContext('2d');
  g.fillStyle = 'rgba(28,32,30,.82)'; g.fillRect(0,0,512,176);
  g.fillStyle = '#fff'; g.textAlign = 'center'; g.font = '600 58px "Golos Text",system-ui,sans-serif'; g.fillText(rm.n,256,76,480);
  g.fillStyle = '#f0a37f'; g.font = '500 46px "JetBrains Mono",monospace'; g.fillText(rm.a+' м²',256,140);
  var t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding;
  var s = new THREE.Sprite(new THREE.SpriteMaterial({map:t, transparent:true}));
  s.position.set((q[0]+q[2])/2*M, 2.15, (q[1]+q[3])/2*M); labelG.add(s);
});

/* ---------- state ---------- */
var SIT = 0, mode = 'out', pos = {x:3.62, z:9.6}, yaw = 0, pitch = 0, floorNow = 0, labelsOn = true;
var ORB = {out:{az:0.55, el:0.3, d:13, t:new THREE.Vector3(4,1.25,3.4)}, top:{az:0, el:1.5, d:10, t:new THREE.Vector3(4,0,3.5)}};
var keys = {}, stick = {x:0,y:0};
function hit(x,z){ for(var i=0;i<colliders.length;i++){ var c = colliders[i]; if(x>c[0]-R && x<c[2]+R && z>c[1]-R && z<c[3]+R) return true; } return false; }
function floorY(x,z){
  if(x>=0 && x<=8 && z>=0 && z<=6) return 0;
  if(x>=3 && x<=5 && z>=6 && z<7.2) return 0;
  if(x>=3 && x<=5 && z>=7.2 && z<7.43) return -0.183;
  if(x>=3 && x<=5 && z>=7.43 && z<7.66) return -0.366;
  return GY;
}
function move(dx,dz){
  var x = pos.x+dx, z = pos.z+dz;
  if(!hit(x,pos.z)) pos.x = x; if(!hit(pos.x,z)) pos.z = z;
  pos.x = Math.max(-12,Math.min(26,pos.x)); pos.z = Math.max(-12,Math.min(22,pos.z));
}
function roomAt(x,z){
  for(var i=0;i<ROOMS.length;i++) for(var j=0;j<ROOMS[i].r.length;j++){ var q = ROOMS[i].r[j];
    if(x>=q[0]*M && x<=q[2]*M && z>=q[1]*M && z<=q[3]*M) return ROOMS[i]; }
  return null;
}
function shade(){}
function setMode(m){
  mode = m; roofG.visible = (m!=='top'); labelG.visible = labelsOn && m==='top';
  labelG.children.forEach(function(s){ var k = m==='top' ? 2.3 : 1; s.scale.set(0.75*k,0.25*k,1); s.position.y = m==='top' ? 2.55 : 2.15; });
  ['out','top','walk'].forEach(function(k){ $('m-'+k).setAttribute('aria-pressed', m===k); });
  $('hint').textContent = m!=='walk'
    ? 'Тяните, чтобы повернуть модель, колесо — приблизить. Нажмите на план, чтобы встать в эту точку.'
    : (matchMedia('(pointer:coarse)').matches ? 'Левая половина экрана — идти, правая — осматриваться.' : 'WASD или стрелки — идти, мышь с зажатой кнопкой — осматриваться.');
  shade();
}
['out','top','walk'].forEach(function(k){ $('m-'+k).onclick = function(){ setMode(k); }; });
$('t-lab').onclick = function(){ labelsOn = !labelsOn; labelG.visible = labelsOn && mode==='top'; this.setAttribute('aria-pressed', labelsOn); };
function quality(hi){
  HI = hi; renderer.setPixelRatio(hi ? Math.min(window.devicePixelRatio||1, 2) : 1);
  $('t-q').setAttribute('aria-pressed', hi); $('t-q').textContent = hi ? 'Качество: высокое' : 'Качество: лёгкое'; resize();
}
$('t-sit').onclick = function(){ SIT = SIT ? 0 : 0.45; this.setAttribute('aria-pressed', !!SIT); };
$('t-q').onclick = function(){ quality(!HI); };

/* ---------- input ---------- */
addEventListener('keydown', function(e){ keys[e.code] = true; if(mode==='walk' && /^Arrow/.test(e.code)) e.preventDefault(); });
addEventListener('keyup', function(e){ keys[e.code] = false; });
addEventListener('blur', function(){ keys = {}; stick.x = stick.y = 0; });
var ptr = {};
canvas.addEventListener('pointerdown', function(e){
  canvas.setPointerCapture(e.pointerId);
  var role = (mode==='walk' && e.pointerType==='touch' && e.clientX < innerWidth/2) ? 'move' : 'look';
  ptr[e.pointerId] = {role:role, x:e.clientX, y:e.clientY, sx:e.clientX, sy:e.clientY};
});
canvas.addEventListener('pointermove', function(e){
  var p = ptr[e.pointerId]; if(!p) return;
  var dx = e.clientX-p.x, dy = e.clientY-p.y; p.x = e.clientX; p.y = e.clientY;
  if(p.role==='move'){ stick.x = Math.max(-1,Math.min(1,(e.clientX-p.sx)/60)); stick.y = Math.max(-1,Math.min(1,(e.clientY-p.sy)/60)); }
  else if(mode==='walk'){ yaw -= dx*0.004; pitch = Math.max(-1.3,Math.min(1.3,pitch-dy*0.004)); }
  else { var o = ORB[mode]; o.az -= dx*0.006; o.el = Math.max(mode==='out'?0.04:0.2,Math.min(1.5,o.el+dy*0.006)); }
});
function up(e){ var p = ptr[e.pointerId]; if(p && p.role==='move'){ stick.x = stick.y = 0; } delete ptr[e.pointerId]; }
canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up);
canvas.addEventListener('wheel', function(e){ if(mode!=='walk'){ var o = ORB[mode]; o.d = Math.max(6,Math.min(45,o.d*(1+e.deltaY*0.001))); e.preventDefault(); } }, {passive:false});

/* ---------- minimap ---------- */
var map = $('map'), mg = map.getContext('2d'), MX = -0.6, MZ = -0.6, MW = 9.2, MH = 8.35, ms = 1;
function css(v){ return getComputedStyle(document.documentElement).getPropertyValue(v).trim(); }
function drawMap(){
  var w = map.clientWidth, h = map.clientHeight, dpr = Math.min(devicePixelRatio||1,2);
  if(map.width !== Math.round(w*dpr)){ map.width = Math.round(w*dpr); map.height = Math.round(h*dpr); }
  ms = Math.min(w/MW, h/MH);
  mg.setTransform(dpr*ms,0,0,dpr*ms,-MX*ms*dpr,-MZ*ms*dpr); mg.clearRect(MX,MZ,MW+2,MH+2);
  var here = mode==='walk' ? roomAt(pos.x,pos.z) : null;
  ROOMS.forEach(function(rm){ mg.fillStyle = rm===here ? css('--accent') : css('--line'); mg.globalAlpha = rm===here ? 0.55 : 0.5;
    rm.r.forEach(function(q){ mg.fillRect(q[0]*M,q[1]*M,(q[2]-q[0])*M,(q[3]-q[1])*M); }); });
  mg.globalAlpha = 1; mg.fillStyle = css('--ink');
  colliders.slice(0,wallCount).forEach(function(c){ mg.fillRect(c[0],c[1],c[2]-c[0],c[3]-c[1]); });
  mg.save(); mg.translate(pos.x,pos.z); mg.rotate(-yaw); mg.fillStyle = css('--accent');
  mg.beginPath(); mg.moveTo(0,-0.55); mg.lineTo(0.33,0.3); mg.lineTo(-0.33,0.3); mg.closePath(); mg.fill(); mg.restore();
}
map.addEventListener('click', function(e){
  var b = map.getBoundingClientRect(), x = (e.clientX-b.left)/ms+MX, z = (e.clientY-b.top)/ms+MZ;
  if(hit(x,z)) return; pos.x = x; pos.z = z; floorNow = floorY(x,z); if(mode!=='walk') setMode('walk');
});

/* ---------- VR ---------- */
var vrBtn = $('vr'), session = null, aiming = null, snapReady = true;
var marker = new THREE.Mesh(new THREE.RingGeometry(0.18,0.26,32), new THREE.MeshBasicMaterial({color:0xd9774f, side:THREE.DoubleSide}));
marker.rotation.x = -Math.PI/2; marker.visible = false; scene.add(marker);
[0,1].forEach(function(i){
  var c = renderer.xr.getController(i);
  var g = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0,0,0), new THREE.Vector3(0,0,-1)]);
  var l = new THREE.Line(g, new THREE.LineBasicMaterial({color:0xd9774f})); l.scale.z = 4; c.add(l);
  c.addEventListener('selectstart', function(){ aiming = c; });
  c.addEventListener('selectend', function(){
    if(aiming===c && marker.visible){ var h = head(); rig.position.x += marker.position.x-h.x; rig.position.z += marker.position.z-h.z; }
    aiming = null; marker.visible = false;
  });
  rig.add(c);
});
var vHead = new THREE.Vector3(), vDir = new THREE.Vector3(), vA = new THREE.Vector3(), vB = new THREE.Vector3(), UP = new THREE.Vector3(0,1,0);
function head(){ var xc = renderer.xr.getCamera(camera); vHead.setFromMatrixPosition(xc.matrixWorld); return vHead; }
function vrUpdate(dt){
  var h = head(), e = renderer.xr.getCamera(camera).matrixWorld.elements;
  vDir.set(-e[8],0,-e[10]); if(vDir.lengthSq()<1e-6) vDir.set(0,0,-1); vDir.normalize();
  var mvx = 0, mvy = 0, turn = 0, src = session.inputSources;
  for(var i=0;i<src.length;i++){ var gp = src[i].gamepad; if(!gp) continue;
    var ax = gp.axes.length>=4 ? gp.axes[2] : (gp.axes[0]||0), ay = gp.axes.length>=4 ? gp.axes[3] : (gp.axes[1]||0);
    if(src[i].handedness==='right' && src.length>1) turn = ax; else { mvx = ax; mvy = ay; } }
  if(Math.abs(mvx)>0.15 || Math.abs(mvy)>0.15){
    var sp = 1.6*dt, dx = (vDir.x*-mvy + -vDir.z*mvx)*sp, dz = (vDir.z*-mvy + vDir.x*mvx)*sp;
    if(!hit(h.x+dx,h.z)) rig.position.x += dx; if(!hit(h.x,h.z+dz)) rig.position.z += dz;
  }
  if(Math.abs(turn)>0.6){ if(snapReady){ snapReady = false; var a = (turn>0?-1:1)*Math.PI/6, ry = rig.position.y;
      vA.copy(rig.position).sub(h).applyAxisAngle(UP,a).add(h); vA.y = ry; rig.position.copy(vA); rig.rotation.y += a; } }
  else if(Math.abs(turn)<0.3) snapReady = true;
  if(aiming){
    aiming.getWorldPosition(vA); aiming.getWorldDirection(vB).negate();
    if(vB.y < -0.05){ var t = (rig.position.y-SIT-vA.y)/vB.y, x = vA.x+vB.x*t, z = vA.z+vB.z*t;
      marker.visible = t>0 && t<16 && !hit(x,z); marker.position.set(x,floorY(x,z)+0.03,z); }
    else marker.visible = false;
  }
  floorNow += (floorY(h.x,h.z)+SIT-floorNow)*Math.min(1,dt*8); rig.position.y = floorNow;
  pos.x = h.x; pos.z = h.z; yaw = Math.atan2(-vDir.x,-vDir.z);
}
function vrOff(msg){ vrBtn.disabled = true; vrBtn.textContent = msg; }
if(navigator.xr && navigator.xr.isSessionSupported){
  navigator.xr.isSessionSupported('immersive-vr').then(function(ok){
    if(!ok) return vrOff('VR недоступен в этом окне');
    vrBtn.disabled = false; vrBtn.textContent = 'Войти в VR';
  }).catch(function(){ vrOff('VR недоступен в этом окне'); });
} else vrOff('VR недоступен в этом окне');
vrBtn.onclick = function(){
  if(session){ session.end(); return; }
  renderer.xr.setFramebufferScaleFactor(HI ? 1.3 : 1.0);
  navigator.xr.requestSession('immersive-vr',{optionalFeatures:['local-floor','bounded-floor']}).then(function(s){
    session = s; setMode('walk'); floorNow = floorY(pos.x,pos.z);
    rig.position.set(pos.x,floorNow,pos.z); rig.rotation.set(0,yaw,0); camera.position.set(0,0,0); camera.rotation.set(0,0,0);
    renderer.xr.setReferenceSpaceType('local-floor'); renderer.xr.setSession(s);
    vrBtn.textContent = 'Выйти из VR';
    s.addEventListener('end', function(){ session = null; aiming = null; marker.visible = false; vrBtn.textContent = 'Войти в VR'; resize(); });
  }).catch(function(){ vrOff('Не удалось запустить VR'); });
};

/* ---------- loop ---------- */
function resize(){ var w = innerWidth, h = innerHeight; if(renderer.xr.isPresenting) return;
  renderer.setSize(w,h,false); camera.aspect = w/h; camera.updateProjectionMatrix(); }
addEventListener('resize', resize);
window.__tour = { cam:camera, room:function(){ var r=roomAt(pos.x,pos.z); return r ? r.n+' · '+r.a+' м²' : ''; }, go:function(x,z,y,p){ pos.x = x; pos.z = z; yaw = y||0; pitch = p||0; floorNow = floorY(x,z); setMode('walk'); }, mode:setMode, hit:hit, move:move, position:function(){return {...pos};}, colliders:colliders, orbit:function(m,az,el,d){ ORB[m].az = az; ORB[m].el = el; ORB[m].d = d; setMode(m); } };
var last = performance.now(), tick = 0;
renderer.setAnimationLoop(function(now){
  var dt = Math.min(0.05,(now-last)/1000); last = now;
  if(renderer.xr.isPresenting && session) vrUpdate(dt);
  else if(mode==='walk'){
    var f = (keys.KeyW||keys.ArrowUp?1:0)-(keys.KeyS||keys.ArrowDown?1:0)-stick.y, s = (keys.KeyD?1:0)-(keys.KeyA?1:0)+stick.x;
    if(keys.ArrowLeft) yaw += 1.8*dt; if(keys.ArrowRight) yaw -= 1.8*dt;
    var sp = (keys.ShiftLeft?3.2:1.7)*dt;
    if(f||s) move((-Math.sin(yaw)*f + Math.cos(yaw)*s)*sp, (-Math.cos(yaw)*f - Math.sin(yaw)*s)*sp);
    floorNow += (floorY(pos.x,pos.z)-floorNow)*Math.min(1,dt*8);
    rig.position.set(pos.x,floorNow,pos.z); rig.rotation.set(0,yaw,0); camera.position.set(0,SIT?EYE-0.45:EYE,0); camera.rotation.set(pitch,0,0);
  } else {
    var o = ORB[mode], d = o.d/Math.min(1,camera.aspect*0.9);
    rig.position.set(0,0,0); rig.rotation.set(0,0,0);
    camera.position.set(o.t.x+d*Math.cos(o.el)*Math.sin(o.az), o.t.y+d*Math.sin(o.el), o.t.z+d*Math.cos(o.el)*Math.cos(o.az));
    camera.lookAt(o.t);
  }
  if((tick++ % 6)===0){
    var rm = mode==='walk' ? roomAt(pos.x,pos.z) : null;
    $('room').innerHTML = mode==='out' ? 'Вид снаружи' : mode==='top' ? 'План, крыша снята' : rm ? rm.n+' <b>'+rm.a+' м²</b>' : 'Снаружи дома';
    drawMap();
  }
  renderer.render(scene,camera);
});
quality(HI); setMode('out');
})();
