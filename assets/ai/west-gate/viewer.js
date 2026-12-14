import * as T from './vendor.js';
import { OrbitControls, GLTFLoader, MeshoptDecoder } from './vendor.js';
const $ = (id) => document.getElementById(id);
const mix = (a, b, k) => a + (b - a) * k,
  smooth = (t) => 0.5 - 0.5 * Math.cos(t * Math.PI);
const motion = !matchMedia('(prefers-reduced-motion: reduce)').matches;
const vector = (...a) => new T.Vector3(...a);
const controlsList = [...document.querySelectorAll('.views button')];
export async function init(chinese) {
  const label = (zh, en) => (chinese ? zh : en);
  const setAction = (id, name) => {
    $(id).title = name;
    $(id).setAttribute('aria-label', name);
  };
  const doorLabels = chinese
    ? ['三门全开', '闭合三门', '仅开中门']
    : ['Open all gates', 'Close all gates', 'Open the center gate'];
  setAction('door', doorLabels[0]);
  const canvas = $('view'),
    world = new T.Scene(),
    cam = new T.PerspectiveCamera(23, 1, 0.055, 350);
  const r = new T.WebGLRenderer({
    canvas,
    alpha: true,
    antialias: true,
    powerPreference: 'high-performance',
  });
  r.setPixelRatio(Math.min(devicePixelRatio, 2));
  r.shadowMap.enabled = true;
  r.shadowMap.type = T.PCFSoftShadowMap;
  r.shadowMap.autoUpdate = false;
  r.shadowMap.needsUpdate = true;
  cam.position.set(0, 4, 50);
  const orbit = new OrbitControls(cam, canvas);
  orbit.maxPolarAngle = Math.PI * 0.497;
  orbit.minPolarAngle = 0.035;
  orbit.minDistance = 0.75;
  orbit.maxDistance = 230;
  orbit.zoomToCursor = true;
  orbit.zoomSpeed = 1.05;
  orbit.rotateSpeed = 0.72;
  const sun = new T.DirectionalLight(0xffe9c7, 2.61);
  sun.position.set(-15, 20, 12);
  sun.castShadow = true;
  const sh = sun.shadow;
  sh.mapSize.setScalar(Math.min(r.capabilities.maxTextureSize, innerWidth < 600 ? 2048 : 4096));
  Object.assign(sh.camera, { left: -18, right: 18, bottom: -17, top: 17, near: 1, far: 64 });
  sh.camera.updateProjectionMatrix();
  sh.bias = -0.000125;
  sh.normalBias = 0.016;
  sh.radius = 2.7;
  const bounce = new T.DirectionalLight(0xffefd3, 1.12);
  bounce.position.set(7, 9, -13);
  const soft = new T.DirectionalLight(0xfff6eb, 0.64);
  soft.position.set(5, 2, 14);
  world.add(sun, bounce, soft, new T.HemisphereLight(0xfffaff, 0xffe7d4, 1.73));
  const floor = new T.Mesh(
    new T.PlaneGeometry(90, 90),
    new T.ShadowMaterial({ color: 0x4d4336, opacity: 0.155, depthWrite: false }),
  );
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -0.986;
  floor.receiveShadow = true;
  world.add(floor);
  const softCanvas = document.createElement('canvas');
  softCanvas.width = 1024;
  softCanvas.height = 616;
  const ctx = softCanvas.getContext('2d');
  for (const [s, o] of [
    [32, 0.21],
    [12, 0.19],
    [4, 0.33],
  ]) {
    ctx.filter = 'blur(' + s + 'px)';
    ctx.fillStyle = 'rgba(50,37,23,' + o + ')';
    ctx.fillRect(105, 102, 814, 412);
  }
  const tex = new T.CanvasTexture(softCanvas);
  tex.colorSpace = T.SRGBColorSpace;
  const ao = new T.Mesh(
    new T.PlaneGeometry(36, 21.66),
    new T.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false }),
  );
  ao.rotation.x = -Math.PI / 2;
  ao.position.y = -0.985;
  world.add(ao);
  // Some hosts transparently decompress .gz files.
  const response = await fetch('./west-gate.glb.gz');
  if (!response.ok) throw new Error('Model download failed: ' + response.status);
  const model = await response.arrayBuffer();
  const payload =
    new Uint8Array(model)[0] === 0x1f
      ? await new Response(
          new Blob([model]).stream().pipeThrough(new DecompressionStream('gzip')),
        ).arrayBuffer()
      : model;
  const { scene } = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(payload, '');
  const doors = [],
    autumn = [];
  for (const ob of scene.children) {
    if (/间[左右]扇|中门[左右]扇/.test(ob.name))
      doors.push({ ob, center: ob.name.startsWith('中门'), sign: ob.name.includes('左') ? 1 : -1 });
    if (/银杏|花池|落叶/.test(ob.name)) autumn.push(ob);
  }
  scene.traverse((o) => {
    if (!o.isMesh) return;
    o.castShadow = true;
    o.receiveShadow = true;
    const ma = o.material;
    if (!ma.userData.set) {
      ma.userData.set = true;
      if (ma.metalness > 0.14) {
        ma.metalness *= 0.59;
        ma.color.multiplyScalar(1.12);
      }
      if (/秋叶|灌木|草叶|红叶/.test(ma.name)) ma.shadowSide = T.DoubleSide;
    }
  });
  world.add(scene);
  let pose = 0,
    move = null,
    doorMotion = null,
    animating = false,
    doorStep = 0,
    trees = true;
  const views = [
    [[0, 3.58, 0], -10, 11.5, 35.75, 19.6],
    [[0, 3.46, 0], 0, 1.3, 35.1, 16.1],
    [[1, 5.53, 0], 33, 28, 30, 19.4],
    [[0, 3.965, 3.53], -5, -0.8, 7.1, 3.95],
    [[7.65, 1.18, 5.15], 20, 6, 4.15, 4.85],
  ];
  function getView(i) {
    const [p, h, v, width, height] = views[i],
      target = vector(...p),
      dist = Math.max(width / cam.aspect, height) / (2 * Math.tan((cam.fov * Math.PI) / 360));
    const a = (h * Math.PI) / 180,
      b = (v * Math.PI) / 180;
    return {
      to: target,
      offset: vector(Math.sin(a) * Math.cos(b), Math.sin(b), Math.cos(a) * Math.cos(b)).multiplyScalar(
        dist,
      ),
    };
  }
  function updateSize() {
    cam.aspect = innerWidth / innerHeight;
    cam.updateProjectionMatrix();
    r.setSize(innerWidth, innerHeight, false);
    if (pose >= 0) select(pose, true);
    else paint();
  }
  function active(i) {
    document.body.classList.toggle('detail', i > 1 || i < 0);
    pose = i;
    controlsList.forEach((b, n) => b.setAttribute('aria-pressed', String(n === i)));
  }
  function aim(to, offset, instant = false) {
    move = {
      to,
      offset,
      start: performance.now(),
      from: orbit.target.clone(),
      prev: cam.position.clone().sub(orbit.target),
      duration: instant || !motion ? 0 : 770,
    };
    paint();
  }
  function select(i, instant = false) {
    active(i);
    let { to, offset } = getView(i);
    aim(to, offset, instant);
  }
  function paint() {
    if (!animating) {
      animating = true;
      requestAnimationFrame(draw);
    }
  }
  function draw(now) {
    if (move) {
      const m = move,
        t = m.duration ? Math.min(1, Math.max(0, (now - m.start) / m.duration)) : 1,
        k = smooth(t);
      orbit.target.copy(m.from).lerp(m.to, k);
      const dir = m.prev.clone().normalize(),
        q = new T.Quaternion().setFromUnitVectors(dir, m.offset.clone().normalize());
      const rot = new T.Quaternion().slerp(q, k);
      cam.position
        .copy(orbit.target)
        .addScaledVector(dir.applyQuaternion(rot), mix(m.prev.length(), m.offset.length(), k));
      if (t >= 1) {
        cam.position.copy(m.to).add(m.offset);
        move = null;
      }
      orbit.update();
    }
    if (doorMotion) {
      const m = doorMotion,
        t = motion ? Math.max(0, Math.min(1, (now - m.start) / 920)) : 1;
      doors.forEach(({ ob }, i) => (ob.rotation.y = mix(m.from[i], m.to[i], smooth(t))));
      r.shadowMap.needsUpdate = true;
      if (t >= 1) doorMotion = null;
    }
    r.render(world, cam);
    animating = false;
    if (move || doorMotion) paint();
  }
  orbit.addEventListener('start', () => {
    move = null;
    active(-1);
  });
  orbit.addEventListener('change', paint);
  controlsList.forEach((b, i) => (b.onclick = () => select(i)));
  $('tree').onclick = () => {
    trees = !trees;
    autumn.forEach((ob) => (ob.visible = trees));
    const title = trees ? label('隐藏秋景', 'Hide autumn') : label('显示秋景', 'Show autumn');
    $('tree').querySelector('span').textContent = title;
    setAction('tree', title);
    r.shadowMap.needsUpdate = true;
    paint();
  };
  $('door').onclick = () => {
    doorStep = (doorStep + 1) % 3;
    doorMotion = {
      start: performance.now(),
      from: doors.map((d) => d.ob.rotation.y),
      to: doors.map(
        ({ center, sign }) =>
          sign * (center ? (doorStep === 2 ? -1 : 0) : doorStep === 1 ? 1 : 0) * (Math.PI / 2 - 0.042),
      ),
    };
    setAction('door', doorLabels[doorStep]);
    paint();
  };
  if (document.fullscreenEnabled) {
    $('fs').onclick = async () => {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
    };
  } else {
    $('fs').style.display = 'none';
    document.querySelector('.sep').style.display = 'none';
  }
  canvas.addEventListener('dblclick', (e) => {
    const ray = new T.Raycaster();
    ray.setFromCamera(
      { x: (e.clientX / innerWidth) * 2 - 1, y: 1 - (e.clientY / innerHeight) * 2 },
      cam,
    );
    const hit = ray.intersectObjects(
      scene.children.filter((o) => o.visible),
      true,
    )[0];
    if (hit) {
      active(-1);
      aim(
        hit.point,
        cam.position
          .clone()
          .sub(hit.point)
          .setLength(Math.max(1.8, hit.distance * 0.41)),
      );
    }
  });
  if (matchMedia('(pointer:coarse)').matches)
    $('hints').innerHTML = label(
      '<span>单指旋转</span><span>双指缩放或平移</span>',
      '<span>Drag to rotate</span><span>Pinch to zoom</span>',
    );
  window.addEventListener('resize', updateSize);
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Home' || e.key === '0') select(0);
    if ('12345'.includes(e.key) && e.key.length === 1) select(+e.key - 1);
  });
  canvas.addEventListener('webglcontextlost', () => window.showPoster('WebGL context lost'));
  updateSize();
  requestAnimationFrame(() => {
    const el = $('busy');
    el.style.opacity = '0';
    el.style.pointerEvents = 'none';
    setTimeout(() => el.remove(), 430);
  });
}
