import {
  CanvasTexture,
  Color,
  DirectionalLight,
  ExtrudeGeometry,
  Group,
  HemisphereLight,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  OrthographicCamera,
  PlaneGeometry,
  Raycaster,
  Scene,
  Shape,
  SRGBColorSpace,
  Vector2,
  WebGLRenderer,
} from 'three';

type Ink = CanvasRenderingContext2D;
function rect(c: Ink, x: number, y: number, w: number, h: number, r: number, fill: string) {
  c.beginPath();
  c.roundRect(x, y, w, h, r);
  c.fillStyle = fill;
  c.fill();
}
function title(c: Ink, text: string, x: number, y: number, size: number, color: string, weight = 600) {
  c.font = weight + ' ' + size + 'px ' + getComputedStyle(document.body).fontFamily;
  c.fillStyle = color;
  c.fillText(text, x, y);
}
function face(c: Ink, id: number) {
  const bg = ['#201f3a', '#221d3b', '#fff1dc'][id];
  rect(c, 0, 0, 960, 604, 32, bg);
  c.clip();
  rect(c, 0, 0, 960, 66, 0, id === 2 ? '#ffdcba' : '#332f51');
  for (let i = 0; i < 3; i++)
    rect(c, 32 + i * 28, 25, 15, 15, 8, id === 2 ? '#b88270' : ['#ff987a', '#ffca87', '#a99cf0'][i]);
  title(c, ['Editor', 'Preview', 'Notes'][id], 142, 44, 26, id === 2 ? '#653f36' : '#efeaff');
  title(c, '−    □    ×', 800, 44, 27, id === 2 ? '#653f36' : '#e2dcfb');
  if (id === 0) {
    title(c, 'cover.css', 50, 152, 38, '#beb8ff');
    ['.alpine {', '    display: grid;', '    color: #ff925d;', '    gap: 24px;', '}'].forEach((v, i) => {
      c.font = '500 38px monospace';
      c.fillStyle = ['#eda6ff', '#accfff', '#ffb28b', '#9ae7dd', '#eda6ff'][i];
      c.fillText(v, 50, 245 + i * 62);
    });
  } else if (id === 2) {
    title(c, 'THE WEEKEND', 55, 158, 30, '#935251', 700);
    title(c, 'Field notes', 50, 251, 71, '#412635', 700);
    ['Plan the route', 'Pack the camera', 'Watch the sunrise'].forEach((v, i) => {
      rect(c, 56, 306 + i * 66, 29, 29, 9, i < 2 ? '#85597c' : '#ecd4c5');
      title(c, v, 108, 333 + i * 66, 36, '#594254');
    });
    c.save();
    c.translate(741, 313);
    c.rotate(0.088);
    c.translate(-145, -172);
    rect(c, 0, 0, 290, 344, 20, '#fffcf3');
    rect(c, 15, 15, 260, 247, 10, '#f9aa89');
    rect(c, 163, 45, 73, 73, 40, '#fff6bd');
    c.fillStyle = '#985a93';
    c.fill(new Path2D('M15 202 122 89 198 195 239 176 275 207V262H15Z'));
    c.fillStyle = '#633e7f';
    c.fill(new Path2D('M15 195 95 162 144 199 214 136 275 189V262H15Z'));
    c.fillStyle = '#392e61';
    c.fill(new Path2D('M15 196 121 239 275 191V262H15Z'));
    title(c, 'Sunrise   /   06:15', 32, 314, 25, '#673555');
    c.restore();
    ['#ff9864', '#df6581', '#8e69c2', '#312450'].forEach((v, i) => rect(c, 56 + 73 * i, 500, 56, 56, 28, v));
  } else {
    const g = c.createLinearGradient(0, 66, 0, 604);
    ['#6454c6', '#d97eaf', '#ffac76', '#ffd78d', '#853e75'].forEach((v, i) =>
      g.addColorStop([0, 0.22, 0.41, 0.68, 1][i], v),
    );
    c.fillStyle = g;
    c.fillRect(0, 66, 960, 540);
    c.shadowColor = '#ffcf88';
    c.shadowBlur = 50;
    rect(c, 565, 165, 180, 180, 90, '#fff4bd');
    c.shadowBlur = 0;
    function shape(d: string, fill: string) {
      c.fillStyle = fill;
      c.fill(new Path2D(d));
    }
    shape(
      'M0 323 166 221 258 278 338 214 385 260 422 248 528 315 573 286 620 299 732 216 777 245 888 178 960 228V530H0Z',
      '#d36181',
    );
    shape('M0 165 105 229 158 208 335 341 380 325 496 392 661 340 775 248 824 266 960 153V550H0Z', '#733d88');
    shape(
      'M0 165 148 269 158 208 335 341 228 293 215 309 160 268 109 282ZM661 340 775 248 742 300 755 289 717 317 808 270 824 266 960 153 883 247 865 242 809 301Z',
      '#f6897a',
    );
    shape('M0 331 195 376 238 369 391 405 531 412 730 357 823 335 960 245V530H0Z', '#493270');
    const water = c.createLinearGradient(0, 405, 0, 604);
    water.addColorStop(0, '#ffc18b');
    water.addColorStop(1, '#804490');
    c.fillStyle = water;
    c.fillRect(0, 410, 960, 202);
    for (let i = 0; i < 38; i++)
      rect(
        c,
        590 + 77 * Math.sin(i * 8) - i * 2,
        415 + i * 4,
        40 + ((i * 49) % 85),
        2 + (i % 3),
        3,
        '#fff4c388',
      );
    shape('M0 340 342 415 490 434 315 454 0 490ZM960 303 792 405 689 433 960 456Z', '#34245b');
    shape('M0 338 287 461 425 498 596 604H0ZM960 371 831 465 716 513 517 604H960Z', '#171839');
    for (let i = 0; i < 78; i++) {
      const a = (i % 39) * 9,
        x = i < 39 ? a : 960 - a,
        y = 379 + a * 0.42;
      c.save();
      c.translate(x, y);
      const s = (0.7 + ((i * 7) % 11) * 0.12) * (1 - a / 430);
      c.scale(s, s);
      shape('M0 -88 -12 -50 -6 -53 -19 -22 -11 -25 -24 2 24 2 11 -25 19 -22 6 -53 12 -50Z', '#171839');
      c.restore();
    }
    c.shadowColor = '#15153890';
    c.shadowBlur = 12;
    title(c, 'F I E L D   G U I D E     /     0 1', 51, 448, 20, 'white', 600);
    title(c, 'Alpine.', 46, 551, 104, 'white', 700);
  }
}

// Acceleration is proportional to displacement and velocity. Bound the
// integration step so a suspended tab never launches a key off the board.
function spring(value: number) {
  return {
    value,
    v: 0,
    step(goal: number, dt: number, k = 175, d = 23) {
      this.v += ((goal - this.value) * k - this.v * d) * dt;
      this.value += this.v * dt;
      if (Math.abs(goal - this.value) + Math.abs(this.v) < 0.0007) {
        this.value = goal;
        this.v = 0;
      }
      return this.value;
    },
  };
}
export function createStage(canvas: HTMLCanvasElement, change: (action: number) => void) {
  const context = canvas.getContext('webgl2', { alpha: true, antialias: true, powerPreference: 'low-power' });
  if (!context) return;
  const renderer = new WebGLRenderer({ canvas, context, alpha: true, antialias: true });
  renderer.setClearColor(0, 0);
  const scene = new Scene(),
    camera = new OrthographicCamera(-6, 6, 5, -5, 0.1, 60);
  camera.position.set(0, 0, 25);
  scene.add(new HemisphereLight(0xfffaff, 0x8e88cb, 1.7));
  const key = new DirectionalLight(0xfff6ea, 2.15);
  key.position.set(-4, 9, 8);
  scene.add(key);
  const rim = new DirectionalLight(0xb1aeff, 2.2);
  rim.position.set(7, -1, -2);
  scene.add(rim);
  const props = new Group();
  scene.add(props);
  const textures: CanvasTexture[] = [];
  function ink(w: number, h: number, paint: (c: Ink) => void) {
    const el = document.createElement('canvas');
    el.width = w;
    el.height = h;
    paint(el.getContext('2d')!);
    const map = new CanvasTexture(el);
    map.colorSpace = SRGBColorSpace;
    map.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());
    textures.push(map);
    return map;
  }
  function block(
    parent: Group,
    w: number,
    h: number,
    d: number,
    r: number,
    z: number,
    tint: string,
    bevel = 0.042,
  ) {
    const a = w / 2 - bevel,
      b = h / 2 - bevel;
    const path = new Shape();
    path.moveTo(-a + r, -b);
    path.lineTo(a - r, -b);
    path.quadraticCurveTo(a, -b, a, -b + r);
    path.lineTo(a, b - r);
    path.quadraticCurveTo(a, b, a - r, b);
    path.lineTo(-a + r, b);
    path.quadraticCurveTo(-a, b, -a, b - r);
    path.lineTo(-a, -b + r);
    path.quadraticCurveTo(-a, -b, -a + r, -b);
    const geo = new ExtrudeGeometry(path, {
      depth: d,
      bevelEnabled: true,
      bevelSegments: 4,
      steps: 1,
      bevelSize: bevel,
      bevelThickness: bevel,
      curveSegments: 7,
    });
    const mat = new MeshStandardMaterial({ color: tint, roughness: 0.32, metalness: 0.14 });
    const mesh = new Mesh(geo, mat);
    mesh.position.z = z;
    parent.add(mesh);
    return mesh;
  }
  function plane(parent: Group, w: number, h: number, z: number, map: CanvasTexture, opacity = 1) {
    const material = new MeshBasicMaterial({ map, transparent: true, opacity, depthWrite: false });
    const obj = new Mesh(new PlaneGeometry(w, h), material);
    obj.position.z = z;
    parent.add(obj);
    return obj;
  }
  const shadow = ink(256, 256, (c) => {
    const g = c.createRadialGradient(128, 128, 0, 128, 128, 128);
    g.addColorStop(0, '#09071ac4');
    g.addColorStop(0.46, '#0a062865');
    g.addColorStop(1, '#09042900');
    c.fillStyle = g;
    c.fillRect(0, 0, 256, 256);
  });
  const shade = plane(props, 11.2, 1.98, -2, shadow, 0.85);
  shade.position.y = -3.8;
  const screens = [0, 1, 2].map((id) => {
    const group = new Group();
    props.add(group);
    block(group, 6.23, 3.97, 0.11, 0.22, -0.16, id === 2 ? '#ed9980' : '#a6a5e1');
    plane(
      group,
      6.1,
      3.84,
      0.01,
      ink(960, 604, (c) => face(c, id)),
    );
    const sh = plane(group, 8.2, 4.9, -0.23, shadow, 0.75);
    sh.position.y = -0.35;
    group.userData.action = id + 4;
    return {
      group,
      values: [
        spring((id - 1) * 4),
        spring(0.18),
        spring(-2),
        spring(0.76),
        spring((id - 1) * -0.3),
        spring((id - 1) * -0.2),
      ],
    };
  });
  const deck = new Group();
  props.add(deck);
  deck.position.set(0, -2.48, 1.52);
  deck.rotation.set(-0.81, -0.19, -0.12);
  block(deck, 9.1, 2.64, 0.25, 0.45, -0.35, '#7574a0', 0.105);
  block(deck, 9.1, 2.64, 0.1, 0.45, -0.06, '#d8d9fc', 0.08);
  block(deck, 8.76, 2.31, 0.08, 0.32, 0.06, '#312e54', 0.045);
  const keys = [3.02, 1.69, 1.69, 1.69].map((w, i) => {
    const group = new Group();
    deck.add(group);
    group.position.x = [-2.74, -0.275, 1.525, 3.325][i];
    group.userData.action = i;
    const low = ['#174d8c', '#a09dc2', '#a09dc2', '#174488'][i];
    const high = ['#1975ea', '#f0f6ff', '#f0f6ff', '#8dcdff'][i];
    block(group, w, 1.96, 0.35, 0.25, 0, low, 0.08);
    const cap = block(group, w - 0.085, 1.85, 0.2, 0.24, 0.31, high, 0.105);
    const map = ink(Math.round(w * 160), 296, (c) => {
      const x = c.canvas.width / 2;
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      if (i === 0) {
        rect(c, 52, 46, 42, 14, 7, '#b2ffec');
        title(c, 'Caps Lock', x, 166, 66, '#ffffff', 650);
      } else if (i === 3) title(c, 'B', x, 156, 112, '#132b51', 680);
      else {
        c.translate(x, 148);
        if (i === 1) c.rotate(Math.PI);
        c.strokeStyle = '#312b59';
        c.lineWidth = 15;
        c.lineCap = 'round';
        c.lineJoin = 'round';
        c.beginPath();
        c.moveTo(-58, 0);
        c.lineTo(58, 0);
        c.lineTo(10, -49);
        c.moveTo(58, 0);
        c.lineTo(10, 49);
        c.stroke();
      }
    });
    plane(group, w - 0.22, 1.68, 0.625, map);
    return { group, cap, high: new Color(high), key: spring(-0.2) };
  });
  const ray = new Raycaster(),
    point = new Vector2();
  let running = false,
    lost = false,
    disposed = false,
    frame = 0,
    last = 0,
    down = -1,
    hover = -1,
    until = 0;
  let focus = 1,
    grid = false,
    px = 0,
    py = 0,
    scroll = 0,
    dirty = true;
  const aimX = spring(-0.18),
    aimY = spring(-0.1),
    lift = spring(-0.55);
  const visible = () => running && !document.hidden && !lost && !disposed;
  function request() {
    if (visible() && !frame) frame = requestAnimationFrame(render);
  }
  function render(now: number) {
    frame = 0;
    if (!visible()) return;
    const elapsed = Math.min(0.042, Math.max(0.008, (now - last) / 1000));
    last = now;
    let moving = false;
    const steps = Math.ceil(elapsed * 120);
    for (let i = 0; i < steps; i++) {
      const dt = elapsed / steps;
      props.rotation.y = aimX.step(px * 0.19 + scroll * 0.16, dt);
      props.rotation.x = aimY.step(py * 0.13 + scroll * 0.15, dt);
      props.position.y = lift.step(0.08 * py + scroll * 0.45, dt);
      moving = !!(aimX.v || aimY.v || lift.v);
      screens.forEach(({ group, values }, id) => {
        const slot = ((id - focus + 4) % 3) - 1;
        const t = grid
          ? [
              [2.9, 2.8, 0, 0.596, -0.09, 0],
              [-2, 1.56, 0.12, 0.91, -0.09, 0],
              [2.9, 0.33, 0, 0.596, -0.09, 0],
            ][id]
          : [
              slot * 3.13,
              slot ? 1.63 : 1.32,
              slot ? -1.29 : 0.46,
              slot ? 0.75 : 1.05,
              -slot * 0.46 - 0.13,
              -slot * 0.145 - 0.045,
            ];
        const [x, y, z, s, ry, rz] = values.map((p, j) => p.step(t[j], dt, 138, 21));
        group.position.set(x, y, z);
        group.rotation.set(-0.045, ry, rz);
        group.scale.setScalar(s);
        moving ||= values.some((p) => p.v !== 0);
      });
      keys.forEach(({ group, key, cap, high }, id) => {
        const pressed = now < until && (id === down || id === 0);
        group.position.z = key.step(pressed ? 0.025 : hover === id ? 0.4 : 0.29, dt, 520, 29);
        cap.material.color.copy(high).multiplyScalar(hover === id ? 1.17 : 1);
        moving ||= !!key.v;
      });
    }
    renderer.render(scene, camera);
    if (dirty) {
      canvas.dataset.ready = 'true';
      dirty = false;
    }
    if (moving || now < until + 40) request();
  }
  function hit(e: PointerEvent) {
    const b = canvas.getBoundingClientRect();
    point.set((2 * (e.clientX - b.left)) / b.width - 1, 1 - (2 * (e.clientY - b.top)) / b.height);
    ray.setFromCamera(point, camera);
    for (const result of ray.intersectObject(props, true)) {
      if (result.object instanceof Mesh && result.object.material.map === shadow) continue;
      const id = result.object.parent?.userData.action;
      if (typeof id === 'number') return id;
    }
    return -1;
  }
  function move(e: PointerEvent) {
    if (e.pointerType !== 'mouse' || !visible()) return;
    hover = hit(e);
    px = point.x;
    py = -point.y;
    canvas.style.cursor = hover === -1 ? 'default' : 'pointer';
    request();
  }
  function reset() {
    hover = -1;
    px = py = 0;
    pressedAt = undefined;
    request();
  }
  let pressedAt: number[] | undefined;
  function press(e: PointerEvent) {
    if (e.button === 0 && e.isPrimary) pressedAt = [e.clientX, e.clientY, hit(e)];
  }
  function release(e: PointerEvent) {
    if (!pressedAt || !e.isPrimary) return;
    const [x, y, id] = pressedAt;
    pressedAt = undefined;
    if (id >= 0 && Math.hypot(e.clientX - x, e.clientY - y) < 10 && hit(e) === id) change(id);
  }
  function onScroll() {
    if (!running) return;
    scroll = Math.max(0, Math.min(1, -canvas.getBoundingClientRect().top / Math.max(1, canvas.clientHeight)));
    request();
  }
  function resize() {
    if (!canvas.clientWidth) return;
    const ratio = Math.min(1.65, devicePixelRatio || 1, 1240 / canvas.clientWidth);
    renderer.setSize(Math.round(canvas.clientWidth * ratio), Math.round(canvas.clientHeight * ratio), false);
    request();
  }
  function lose(e: Event) {
    e.preventDefault();
    lost = true;
    delete canvas.dataset.ready;
  }
  function restore() {
    lost = false;
    dirty = true;
    request();
  }
  const watch = new IntersectionObserver(([e]) => {
    running = e.isIntersecting;
    if (running) onScroll();
  });
  watch.observe(canvas);
  const sizing = new ResizeObserver(resize);
  sizing.observe(canvas);
  canvas.addEventListener('webglcontextlost', lose);
  canvas.addEventListener('webglcontextrestored', restore);
  canvas.addEventListener('pointermove', move);
  canvas.addEventListener('pointerleave', reset);
  canvas.addEventListener('pointercancel', reset);
  canvas.addEventListener('pointerdown', press);
  canvas.addEventListener('pointerup', release);
  window.addEventListener('scroll', onScroll, { passive: true });
  document.addEventListener('visibilitychange', request);
  return {
    set(f: number, b: boolean, active: number) {
      focus = f;
      grid = b;
      down = active;
      until = active < 0 ? 0 : performance.now() + 145;
      request();
    },
    stop() {
      disposed = true;
      cancelAnimationFrame(frame);
      sizing.disconnect();
      watch.disconnect();
      window.removeEventListener('scroll', onScroll);
      document.removeEventListener('visibilitychange', request);
      canvas.removeEventListener('webglcontextlost', lose);
      canvas.removeEventListener('webglcontextrestored', restore);
      canvas.removeEventListener('pointermove', move);
      canvas.removeEventListener('pointerleave', reset);
      canvas.removeEventListener('pointercancel', reset);
      canvas.removeEventListener('pointerdown', press);
      canvas.removeEventListener('pointerup', release);
      scene.traverse((o) => {
        if (o instanceof Mesh) {
          o.geometry.dispose();
          o.material.dispose();
        }
      });
      textures.forEach((t) => t.dispose());
      renderer.dispose();
      delete canvas.dataset.ready;
    },
  };
}
