// Marca da Aira em 3D: contorno original extrudado, com piscada, olhar e inclinação.
import { Scene, PerspectiveCamera, WebGLRenderer, Group, Shape, Path, Vector2, ExtrudeGeometry, SphereGeometry,
  ShaderMaterial, MeshBasicMaterial, Mesh, Vector3, DoubleSide } from 'three';
import { mergeVertices, toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import shapes from './shape.json';

const CX = 359, CY = 150, DEPTH = 30;
const PUPILS = [{ x: 219, y: 153, r: 27 }, { x: 493, y: 172, r: 28 }];
const pts = (list) => list.map(([x, y]) => new Vector2(x - CX, CY - y));
const lerp = (a, b, t) => a + (b - a) * t;

// Topo e base da abertura do olho em cada coluna: a pálpebra de baixo sobe exatamente essa distância.
function opening(hole) {
  return (x) => {
    let top = -Infinity, bottom = Infinity;
    for (let i = 0; i < hole.length; i++) {
      const a = hole[i], b = hole[(i + 1) % hole.length];
      if ((a.x <= x) === (b.x <= x)) continue;
      const y = a.y + (b.y - a.y) * (x - a.x) / (b.x - a.x);
      top = Math.max(top, y); bottom = Math.min(bottom, y);
    }
    return top > bottom ? { top, bottom } : null;
  };
}

export function createEyes(canvas) {
  const renderer = new WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'low-power' });
  const scene = new Scene();
  const camera = new PerspectiveCamera(26, 2, 10, 5000);
  // Material próprio e curto: compila rápido mesmo em placa de vídeo simples.
  const glint = { value: new Vector3(0, 0, 190) };
  const shiny = (base, gloss) => new ShaderMaterial({
    side: DoubleSide,
    uniforms: { glint, base: { value: base }, gloss: { value: gloss } },
    vertexShader: `varying vec3 n; varying vec3 w; varying vec3 e;
      void main() { vec4 p = modelMatrix * vec4(position, 1.0); w = p.xyz; n = mat3(modelMatrix) * normal; e = cameraPosition - w; gl_Position = projectionMatrix * viewMatrix * p; }`,
    fragmentShader: `varying vec3 n; varying vec3 w; varying vec3 e; uniform vec3 glint; uniform float base; uniform float gloss;
      void main() {
        vec3 N = normalize(n), E = normalize(e); if (dot(N, E) < 0.0) N = -N;
        vec3 R = reflect(-E, N), G = glint - w; float near = 1.0 / (1.0 + dot(G, G) / 26000.0); G = normalize(G);
        float light = base + 0.34 * max(dot(N, normalize(vec3(-0.45, 0.8, 0.45))), 0.0) + 0.1 * max(dot(N, vec3(0.7, -0.5, 0.5)), 0.0);
        light += 0.2 * smoothstep(-0.1, 0.75, R.y) + 0.26 * near * max(dot(N, G), 0.0);
        light += 0.55 * near * pow(max(dot(R, G), 0.0), gloss);
        light *= 0.72 + 0.28 * abs(N.z);
        gl_FragColor = vec4(vec3(min(light, 1.0)), 1.0);
      }`,
  });
  const white = shiny(0.7, 26), pupilMat = shiny(0.72, 60);
  const black = new MeshBasicMaterial({ color: 0x080808 });
  const root = new Group(); scene.add(root);
  const eyes = []; let beak = null;

  for (const data of shapes) {
    const outline = pts(data.o), shape = new Shape(outline);
    const hole = data.h[0] && pts(data.h[0]);
    if (hole) shape.holes.push(new Path(hole));
    let geo = new ExtrudeGeometry(shape, { depth: DEPTH, bevelEnabled: true, bevelThickness: 9, bevelSize: 4.2, bevelOffset: -4, bevelSegments: 5, curveSegments: 1 });
    geo.translate(0, 0, -DEPTH / 2);
    geo.deleteAttribute('uv'); geo.deleteAttribute('normal');
    geo = toCreasedNormals(mergeVertices(geo, 0.01), 0.75);
    const mesh = new Mesh(geo, white), group = new Group();
    group.add(mesh); root.add(group);
    if (!hole) { beak = group; continue; }

    const at = opening(hole), pos = geo.attributes.position, base = pos.array.slice(), lift = new Float32Array(pos.count);
    for (let i = 0; i < pos.count; i++) {
      const gap = at(base[i * 3]);
      if (gap && base[i * 3 + 1] < (gap.top + gap.bottom) / 2) lift[i] = gap.top - gap.bottom;
    }
    const cx = outline.reduce((s, p) => s + p.x, 0) / outline.length;
    const p = PUPILS[cx < 0 ? 0 : 1];
    const pupil = new Group();
    const ball = new Mesh(new SphereGeometry(p.r, 40, 28), pupilMat); ball.scale.z = 0.42;
    const dot = new Mesh(new SphereGeometry(5.2, 20, 14), black); dot.position.set(-6, 5, 11); dot.scale.z = 0.3;
    pupil.add(ball, dot);
    pupil.position.set(p.x - CX, CY - p.y, -4);
    group.add(pupil);
    eyes.push({ side: cx < 0 ? -1 : 1, group, pos, base, lift, pupil, home: pupil.position.clone(), closed: 0, drawn: -1 });
  }
  eyes.sort((a, b) => a.side - b.side);

  function setLid(eye, v) {
    if (Math.abs(v - eye.drawn) < 0.002) return;
    eye.drawn = v;
    for (let i = 0; i < eye.lift.length; i++) if (eye.lift[i]) eye.pos.array[i * 3 + 1] = eye.base[i * 3 + 1] + eye.lift[i] * v;
    eye.pos.needsUpdate = true;
  }

  const state = { rx: 0, ry: 0, gx: 0, gy: 0, squint: 0, spin: 0, enter: 1 };
  let blinkAt = 1.2, blinks = [], glance = { x: 0, y: 0, until: 0 }, time = 0;

  // Fecha rápido e abre um pouco mais devagar.
  const lid = (t) => (t < 0 || t > 0.3 ? 0 : t < 0.1 ? t / 0.1 : t < 0.14 ? 1 : 1 - (t - 0.14) / 0.16);
  const blink = (side = 0, delay = 0) => blinks.push({ start: time + delay, side });

  renderer.compile(scene, camera);

  return {
    blink, state,
    enter() { state.enter = 0; blinkAt = time + 1.5; },
    spin() { if (state.spin <= 0) state.spin = 1; },
    resize() {
      const w = canvas.clientWidth, h = canvas.clientHeight;
      if (!w || !h) return;
      renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.75));
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      const tan = Math.tan(camera.fov * Math.PI / 360);
      camera.position.z = Math.max(345 / (tan * camera.aspect), 150 / tan);
      camera.updateProjectionMatrix();
    },
    // pointer: {x, y} de -1 a 1, relativo ao centro do olho; null quando não há mouse por perto
    update(dt, pointer, hover) {
      time += dt;
      const ease = 1 - Math.exp(-dt * 6);
      if (time > blinkAt) {
        blink();
        if (Math.random() < 0.3) blink(0, 0.34);
        blinkAt = time + 2.2 + Math.random() * 3.2;
      }
      if (!pointer && time > glance.until) glance = { x: (Math.random() * 2 - 1) * 0.9, y: (Math.random() * 2 - 1) * 0.5, until: time + 1.1 + Math.random() * 1.9 };
      const look = pointer || glance;
      state.gx = lerp(state.gx, look.x, ease * 1.4 > 1 ? 1 : ease * 1.4); state.gy = lerp(state.gy, look.y, ease);
      state.rx = lerp(state.rx, look.y * 0.3, ease * 0.7); state.ry = lerp(state.ry, look.x * 0.5, ease * 0.7);
      state.squint = lerp(state.squint, hover ? 0.3 : 0, ease);
      state.enter = Math.min(1, state.enter + dt / 1.25);
      state.spin = Math.max(0, state.spin - dt / 1.1);
      const inn = 1 - Math.pow(1 - state.enter, 4);
      const spin = state.spin > 0 ? (0.5 - Math.cos((1 - state.spin) * Math.PI) / 2) * Math.PI * 2 : 0;

      root.rotation.set(state.rx + Math.sin(time * 0.9) * 0.045 + (1 - inn) * -0.7, state.ry + Math.sin(time * 0.6) * 0.12 + (1 - inn) * -2.6 + spin, Math.sin(time * 0.75) * 0.018);
      root.position.set(0, Math.sin(time * 1.25) * 5, (1 - inn) * -500);
      root.scale.setScalar(0.35 + 0.65 * inn);

      blinks = blinks.filter((b) => time - b.start < 0.32);
      for (const eye of eyes) {
        let v = state.squint;
        for (const b of blinks) if (!b.side || b.side === eye.side) v = Math.max(v, lid(time - b.start));
        setLid(eye, v);
        const hide = Math.max(0, (v - 0.35) / 0.65);
        eye.pupil.position.set(eye.home.x + state.gx * 25, eye.home.y - state.gy * 8 + v * 7 + hide * 14, eye.home.z - hide * 4);
        eye.pupil.scale.set(1, 1 - 0.82 * hide, 1 - 0.5 * hide);
        eye.group.position.y = -v * 3;
        eye.group.rotation.z = eye.side * (0.035 * state.squint * 2 + Math.sin(time * 1.1) * 0.008);
      }
      if (beak) { beak.position.z = 10 + Math.sin(time * 1.6) * 3; beak.position.y = Math.sin(time * 1.25 - 0.7) * 2; }
      glint.value.x = lerp(glint.value.x, pointer ? pointer.x * 320 : Math.sin(time * 0.8) * 320, ease);
      glint.value.y = lerp(glint.value.y, pointer ? pointer.y * -160 : 60, ease);
      renderer.render(scene, camera);
    },
  };
}
