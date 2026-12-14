import * as T from './vendor.js';
import { OrbitControls, Reflector } from './vendor.js';
const by = (id) => document.getElementById(id),
  V = (x, y, z) => new T.Vector3(x, z, -y),
  views = Array.from(document.querySelectorAll('nav button'));
const small = () => innerWidth / innerHeight < 0.88;
const skyShader = `
uniform vec3 topC,midC,lowC;
uniform float night;
varying vec3 ray;
float hash(vec2 p){return fract(sin(dot(p,vec2(39.36,74.29)))*31976.71);}
void main(){
 vec3 v=normalize(ray);
 float y=max(0.,v.y);
 vec3 col=mix(lowC,midC,smoothstep(-.04,.31,y));
 col=mix(col,topC,smoothstep(.16,.84,y));
 col=mix(col,mix(vec3(.63,.73,.78),vec3(.025,.046,.098),night),smoothstep(.02,.5,-v.y));
 float sun=pow(max(0.,dot(v,normalize(vec3(-.75,.37,-.48)))),11.);
 col+=mix(vec3(.25,.181,.09),vec3(.15,.062,.02),night)*sun;
 vec2 cell=vec2(atan(v.x,v.z),asin(v.y))*163.;
 col+=vec3(.54,.64,.82)*smoothstep(.985,1.,hash(floor(cell)))*(1.-smoothstep(.01,.16,length(fract(cell)-.5)))*night*smoothstep(.05,.35,y);
 gl_FragColor=vec4(col,1.);
 #include <colorspace_fragment>
}`;
const lakeShader = {
  ...Reflector.ReflectorShader,
  uniforms: { ...Reflector.ReflectorShader.uniforms, time: { value: 0 }, night: { value: 0 } },
  vertexShader: `uniform mat4 textureMatrix;
varying vec4 vUv; varying vec3 pos;
void main(){vUv=textureMatrix*vec4(position,1.0);pos=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
  fragmentShader: `
 uniform sampler2D tDiffuse;uniform float time,night;
 varying vec4 vUv; varying vec3 pos;
 float hash(vec2 p){vec3 a=fract(vec3(p.xyx)*.1031);a+=dot(a,a.yzx+33.33);return fract((a.x+a.y)*a.z);}
 float noise(vec2 p){
 vec2 i=floor(p);vec2 f=fract(p);f=f*f*(3.-2.*f);
 return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),mix(hash(i+vec2(0.,1.)),hash(i+1.),f.x),f.y);}
 void main(){
 vec2 uv=vUv.xy/vUv.w;
 vec2 p=pos.xz; vec2 v=p*vec2(1.18,6.8);
 float n=noise(v+vec2(time*.32,time*.5))-.5;
 float h=noise(v*2.86+vec2(-time*.41,time*.78))-.5;
 float w=noise(v*.36+vec2(time*.21,time*.36))-.5;
 float f=abs(normalize(cameraPosition-pos).y);
 vec2 offset=.55*vec2(h*.0031+n*.002,w*.005+n*.008+h*.004);
 vec3 ref=texture2D(tDiffuse,clamp(uv+offset,.002,.998)).rgb;
 vec3 body=mix(vec3(.021,.136,.166),vec3(.004,.022,.043),night);
 float mixVal=clamp(.84*pow(1.-f,3.)+.05,.12,.83);
 vec3 col=mix(body,ref*vec3(.91,.977,1.),mixVal);
 col+=vec3(.17,.285,.29)*(h+n+.72*w)*(.041+.026*f)*(1.-.83*night);
 gl_FragColor=vec4(max(vec3(.002),col),1.);
 #include <colorspace_fragment>
 }`,
};
export async function init(chinese, fail) {
  const canvas = by('view'),
    scene = new T.Scene(),
    cam = new T.PerspectiveCamera(50, 1, 0.07, 1400);
  const r = new T.WebGLRenderer({
    canvas,
    antialias: true,
    powerPreference: 'high-performance',
    preserveDrawingBuffer: false,
  });
  r.setPixelRatio(Math.min(1.8, devicePixelRatio));
  r.setSize(innerWidth, innerHeight, false);
  r.shadowMap.enabled = true;
  r.shadowMap.type = T.PCFSoftShadowMap;
  r.shadowMap.autoUpdate = false;
  r.shadowMap.needsUpdate = true;
  const sun = new T.DirectionalLight(0xffe0b1, 3.8);
  sun.position.set(-64, 63, 57);
  sun.castShadow = true;
  const shadow = sun.shadow;
  shadow.mapSize.setScalar(Math.min(r.capabilities.maxTextureSize, small() ? 2048 : 4096));
  Object.assign(shadow.camera, {
    left: -99,
    right: 99,
    top: 83,
    bottom: -102,
    near: 0.5,
    far: 355,
  });
  shadow.camera.updateProjectionMatrix();
  shadow.bias = -0.00032;
  shadow.normalBias = 0.049;
  const amb = new T.HemisphereLight(0xf2f6ff, 0xffdbbf, 1.25);
  const fill = new T.DirectionalLight(0xfff7e9, 0.59);
  fill.position.set(35, 17, -35);
  scene.add(amb, sun, fill);
  const color = (c) => new T.Color(c);
  const uniform = {
    topC: { value: color(0x517fbc) },
    midC: { value: color(0xa2d1ef) },
    lowC: { value: color(0xffe8c9) },
    night: { value: 0 },
  };
  const sky = new T.Mesh(
    new T.SphereGeometry(760, 40, 28),
    new T.ShaderMaterial({
      side: T.BackSide,
      depthWrite: false,
      uniforms: uniform,
      vertexShader:
        'varying vec3 ray;void main(){ray=position;gl_Position=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);}',
      fragmentShader: skyShader,
    }),
  );
  sky.renderOrder = -12;
  sky.frustumCulled = false;
  scene.add(sky);
  const response = await fetch('./weiming-lake.bin.gz');
  if (!response.ok) throw new Error('Model download failed: ' + response.status);
  const bytes = await response.arrayBuffer();
  // A static host may already have decoded the gzip stream.
  const buf =
    new Uint8Array(bytes)[0] === 0x1f
      ? await new Response(
          new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip')),
        ).arrayBuffer()
      : bytes;
  const n = new Uint32Array(buf, 0, 1)[0],
    meta = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n))),
    start = n + 4;
  const root = new T.Group();
  root.rotation.x = -Math.PI / 2;
  scene.add(root);
  const stone = new T.MeshLambertMaterial({
    side: T.DoubleSide,
    vertexColors: true,
    flatShading: true,
  });
  const tower = stone.clone(),
    leaves = stone.clone(),
    marker = stone.clone();
  // Warm linear grazing light from the 13 cornices, shaded on the actual masonry
  tower.onBeforeCompile = (shader) => {
    shader.uniforms.night = uniform.night;
    shader.vertexShader =
      'varying vec3 towerXYZ;\n' +
      shader.vertexShader.replace(
        '#include <project_vertex>',
        `
     towerXYZ=(modelMatrix*instanceMatrix*vec4(transformed,1.)).xyz;
     #include <project_vertex>`,
      );
    shader.fragmentShader =
      'varying vec3 towerXYZ; uniform float night;\n' +
      shader.fragmentShader.replace(
        '#include <emissivemap_fragment>',
        `
     #include <emissivemap_fragment>
     float ht=towerXYZ.y-4.85;
     float az=mod(atan(towerXYZ.x,towerXYZ.z)+.245+.392699,.785398)-.392699;
     float edge=pow(abs(az)/.392699,3.6)*.33;
     float band=(ht-12.94-edge)/1.73;
     float dy=abs(fract(band+.5)-.5);
     float soffit=1.-smoothstep(.08,.44,dy);
     float beams=pow(.5+.5*cos(az*21.),2.);
     float fade=smoothstep(11.4,13.,ht)*(1.-smoothstep(33.74,34.5,ht));
     float base=(.2+.57*beams)*smoothstep(.5,5.,ht)*(1.-smoothstep(11.,13.4,ht));
     float crown=smoothstep(33.8,36.9,ht);
     vec3 worldN=inverseTransformDirection(normal,viewMatrix);
     float directional=.13+.78*max(0.,dot(worldN,normalize(vec3(.24,-.62,.14)+normalize(vec3(towerXYZ.x,0.,towerXYZ.z)))));
     float lamps=base*.94+fade*(.09+.12*beams+1.56*soffit)+crown*.73;
     totalEmissiveRadiance+=night*lamps*(.1+1.05*directional)*vec3(1.,.48,.14)*(.066+1.84*diffuseColor.rgb);
   `,
      );
  };
  const fillStone = new T.PointLight(0xfff2d9, 9, 6, 1.77);
  fillStone.position.copy(V(-20.42, -105.64, 3.81));
  scene.add(fillStone);
  marker.flatShading = false;
  marker.onBeforeCompile = (shader) => {
    shader.vertexShader =
      'varying vec3 rockP;\n' +
      shader.vertexShader.replace(
        '#include <project_vertex>',
        `
     rockP=transformed;
     #include <project_vertex>`,
      );
    shader.fragmentShader =
      `varying vec3 rockP;
     float crystal(vec3 p){
       p=fract(p*vec3(.1031,.1083,.0947));
       p+=dot(p,p.yxz+33.33);return fract((p.x+p.y)*p.z);}
     float granite(vec3 p){
       vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
       vec3 x=vec3(1.,0.,0.),y=x.yxz,z=x.yzx;
       return mix(mix(mix(crystal(i),crystal(i+x),f.x),mix(crystal(i+y),crystal(i+y+x),f.x),f.y),
                  mix(mix(crystal(i+z),crystal(i+z+x),f.x),mix(crystal(i+z+y),crystal(i+z+y+x),f.x),f.y),f.z);
     }
   ` +
      shader.fragmentShader.replace(
        '#include <color_fragment>',
        `
     #include <color_fragment>
     float g=granite(rockP*7.)*.42+granite(rockP*29.)*.25+granite(rockP*96.)*.33;
     float specks=granite(rockP*254.);
     float cinnabar=step(diffuseColor.g*2.,diffuseColor.r);
     diffuseColor.rgb*=mix(max(.34,.12+1.93*g+(specks-.5)*.89),1.14+.43*(g-.5),cinnabar);
     diffuseColor.rgb+=vec3(.048,.044,.036)*smoothstep(.7,.96,specks)*(1.-cinnabar);
   `,
      );
  };
  const schist = stone.clone();
  schist.onBeforeCompile = (shader) => {
    marker.onBeforeCompile(shader);
    shader.fragmentShader = shader.fragmentShader
      .replace(/float cinnabar=[^;]+;/, 'float cinnabar=0.;')
      .replace('.12+1.93*g+(specks-.5)*.89', '.44+1.12*g+(specks-.5)*.34');
  };
  let lake,
    dirty = true;
  for (const e of meta) {
    const geo = new T.BufferGeometry(),
      cnt = e.nn * 3,
      qp = new Uint16Array(buf, start + e.p, cnt),
      qc = new Uint8Array(buf, start + e.c, cnt);
    const pos = new Float32Array(cnt),
      cols = new Float32Array(cnt);
    for (let i = 0; i < cnt; i++) {
      pos[i] = e.lo[i % 3] + (e.extent[i % 3] * qp[i]) / 65535;
      cols[i] = (qc[i] / 255) ** 2;
    }
    const indices = new (e.nn > 65535 ? Uint32Array : Uint16Array)(buf, start + e.i, 3 * e.nf);
    geo.setAttribute('position', new T.BufferAttribute(pos, 3));
    geo.setAttribute('color', new T.BufferAttribute(cols, 3));
    geo.setIndex(new T.BufferAttribute(indices, 1));
    geo.computeVertexNormals();
    if (e.name.includes('Lake surface')) {
      const w = small() ? 832 : 1536;
      lake = new Reflector(geo, {
        textureWidth: w,
        textureHeight: small() ? 1216 : 928,
        shader: lakeShader,
        multisample: 0,
        clipBias: 0.0002,
      });
      lake.renderOrder = 10;
      const mirror = lake.onBeforeRender;
      lake.onBeforeRender = (...args) => {
        if (dirty) {
          mirror.apply(lake, args);
          dirty = false;
        }
      };
      root.add(lake);
      continue;
    }
    const mat = /台基|塔刹|第\d+檐|莲瓣|首层/.test(e.name)
      ? tower
      : /岸林|垂柳|灌丛|丹枫|岸草/.test(e.name)
        ? leaves
        : e.name.includes('朱书')
          ? marker
          : /沿湖石径|石舫 ·|题名石 ·/.test(e.name)
            ? schist
            : stone;
    let ob = new T.InstancedMesh(geo, mat, e.models.length);
    e.models.forEach((m, i) => ob.setMatrixAt(i, new T.Matrix4().set(...m)));
    ob.castShadow = true;
    ob.receiveShadow = true;
    ob.name = e.name;
    root.add(ob);
  }
  const bars = [];
  for (let level = 0; level < 13; level++) {
    const z = 4.85 + 13.08 + level * 1.73,
      u = level / 12,
      r = 5.51 - 0.89 * u - 0.49 * u ** 3;
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4 - 0.245;
      for (let j = 0; j < 40; j++) {
        const x = j / 20 - 1,
          b = x * r * 0.414214;
        bars.push(
          b * Math.cos(a) + (r + 0.058) * Math.sin(a),
          b * Math.sin(a) - (r + 0.058) * Math.cos(a),
          z + 0.33 * Math.abs(x) ** 3.6 - 0.194,
        );
      }
    }
  }
  const lightsGeom = new T.BufferGeometry();
  lightsGeom.setAttribute('position', new T.Float32BufferAttribute(bars, 3));
  const lights = new T.Points(
    lightsGeom,
    new T.PointsMaterial({
      color: 0xffce73,
      size: 0.145,
      transparent: true,
      opacity: 0.9,
      blending: T.AdditiveBlending,
      depthWrite: false,
    }),
  );
  root.add(lights);
  lights.visible = false;
  scene.fog = new T.FogExp2(0xc1d3e2, 0.00134);
  const orbit = new OrbitControls(cam, canvas);
  orbit.enableDamping = false;
  orbit.minDistance = 1.05;
  orbit.maxDistance = 999;
  orbit.maxPolarAngle = Math.PI * 0.498;
  orbit.minPolarAngle = 0.055;
  orbit.zoomSpeed = 1.03;
  orbit.rotateSpeed = 0.58;
  orbit.screenSpacePanning = true;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let night = false,
    index = 0,
    move = null,
    needs = true;
  function setNight(enable) {
    night = enable;
    document.body.classList.toggle('night', night);
    by('light').setAttribute('aria-pressed', String(night));
    by('light').setAttribute(
      'aria-label',
      chinese ? (night ? '切换至日景' : '切换至夜景') : night ? 'Switch to day' : 'Switch to night',
    );
    by('light').querySelector('span').textContent = chinese
      ? night
        ? '日景'
        : '夜景'
      : night
        ? 'Day'
        : 'Night';
    by('light').title = by('light').getAttribute('aria-label');
    uniform.topC.value.setHex(night ? 0x081733 : 0x517fbc);
    uniform.midC.value.setHex(night ? 0x1f3260 : 0xa2d1ef);
    uniform.lowC.value.setHex(night ? 0x9e7384 : 0xffe8c9);
    uniform.night.value = lake.material.uniforms.night.value = Number(night);
    scene.fog.color.setHex(night ? 0x35416e : 0xc1d3e2);
    sun.color.setHex(night ? 0x8fa8eb : 0xffe0b1);
    sun.intensity = night ? 0.91 : 3.8;
    amb.intensity = night ? 0.5 : 1.25;
    amb.color.setHex(night ? 0x9db1fe : 0xf2f6ff);
    amb.groundColor.setHex(night ? 0x9a8fba : 0xffdbbf);
    fill.intensity = night ? 0.17 : 0.59;
    tower.emissive.setHex(0x000000);
    marker.emissive.setHex(night ? 0x09090c : 0x0b0b0d);
    fillStone.intensity = night ? 5.2 : 11.7;
    lights.visible = night;
    dirty = needs = true;
  }
  function pose(id) {
    const v = small(),
      a = innerWidth / innerHeight;
    const cams = [
      v
        ? [[-8.3, -109.2, 4.41], [0.1, -2, 1.41], 56]
        : [[-17.98, -113.56, 3.48], [-22.56, -2, -1.26], Math.max(47, Math.min(62, 75 / a))],
      [[17, -58, 19], [0, 0, 22.49], v ? 48 : 45],
      [[1.3, -18.45, 26.1], [0, 0, 24.77], v ? 53 : 34],
      v
        ? [[-15, -76, 7.7], [24, -55.92, 3], 62]
        : [[-4, -72, 6.13], [24, -55.74, 2.7], Math.max(34, Math.min(47, 59 / a))],
      [
        [-65, -230, 134],
        [0, -63, 0],
        v ? 64 : Math.max(56, Math.min(85, (2 * Math.atan(0.72 / a) * 180) / Math.PI)),
      ],
      v
        ? [[-20.39, -109.45, 2.32], [-21.87, -103.14, 2], 41]
        : [[-20.72, -109.54, 2.33], [-21.26, -102.88, 2.01], 33],
    ];
    const [p, t] = cams[id];
    if (v && id === 4) {
      p[1] = -274;
      p[0] = -94;
      p[2] = Math.max(318, 245 / a);
      cams[id][2] = (2 * Math.atan(123 / (a * Math.hypot(211, p[2], 94))) * 180) / Math.PI;
    }
    return { p: V(...p), t: V(...t), f: cams[id][2] };
  }
  function mark(i) {
    index = i;
    views.forEach((b, j) => b.setAttribute('aria-pressed', String(i === j)));
  }
  function fromView(to, animated = true) {
    const dest = pose(to);
    if (dest.t.y < 0.1) dest.t.lerp(dest.p, (0.1 - dest.t.y) / (dest.p.y - dest.t.y));
    mark(to);
    needs = dirty = true;
    if (!animated || reduced) {
      move = null;
      cam.position.copy(dest.p);
      orbit.target.copy(dest.t);
      cam.fov = dest.f;
      cam.updateProjectionMatrix();
      orbit.update();
      return;
    }
    const d = cam.position.distanceTo(dest.p);
    move = {
      p: cam.position.clone(),
      t: orbit.target.clone(),
      f: cam.fov,
      dest,
      start: performance.now(),
      lift: Math.min(14, d * 0.103),
    };
  }
  orbit.addEventListener('start', () => {
    move = null;
  });
  orbit.addEventListener('change', () => {
    dirty = needs = true;
    cam.position.y = Math.max(0.34, cam.position.y);
    orbit.target.y = Math.max(-2.5, orbit.target.y);
    orbit.target.x = T.MathUtils.clamp(orbit.target.x, -100, 100);
    orbit.target.z = T.MathUtils.clamp(orbit.target.z, -26, 148);
  });
  function resize() {
    cam.aspect = innerWidth / innerHeight;
    cam.updateProjectionMatrix();
    r.setSize(innerWidth, innerHeight, false);
    dirty = needs = true;
    fromView(index, false);
  }
  function draw(t) {
    if (document.hidden) return;
    if (move) {
      const a = move,
        b = a.dest,
        u = Math.max(0, Math.min(1, (t - a.start) / 1260)),
        s = 0.5 - 0.5 * Math.cos(Math.PI * u);
      cam.position.lerpVectors(a.p, b.p, s);
      orbit.target.lerpVectors(a.t, b.t, s);
      cam.position.y += a.lift * 4 * s * (1 - s);
      cam.fov = a.f + (b.f - a.f) * s;
      cam.updateProjectionMatrix();
      orbit.update();
      dirty = needs = true;
      if (u >= 1) move = null;
    }
    if (needs || (!reduced && t - last > 68)) {
      lake.material.uniforms.time.value = t * 0.00047;
      lights.material.opacity = 0.92 * Math.min(1, 135 / Math.max(cam.position.length(), 1));
      r.render(scene, cam);
      last = t;
      needs = false;
    }
  }
  let last = 0;
  views.forEach((button, i) => (button.onclick = () => fromView(i)));
  by('reset').onclick = () => fromView(0);
  by('light').onclick = () => setNight(!night);
  if (!document.fullscreenEnabled) by('full').hidden = true;
  by('full').onclick = async () => {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await document.documentElement.requestFullscreen();
  };
  window.addEventListener('keydown', (e) => {
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    if (/^[1-6]$/.test(e.key)) fromView(Number(e.key) - 1);
    if (e.key.toLowerCase() === 'n') setNight(!night);
  });
  window.addEventListener('resize', resize);
  canvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    fail(new Error('Context lost'));
  });
  canvas.addEventListener('webglcontextrestored', () => location.reload());
  resize();
  setNight(false);
  draw(performance.now());
  r.setAnimationLoop(draw);
  document.body.classList.add('ready');
}
