import {
  AmbientLight, BufferGeometry, CatmullRomCurve3, Color, DirectionalLight, DoubleSide,
  Float32BufferAttribute, Group, Mesh, MeshStandardMaterial, OrthographicCamera, Scene,
  Vector3, WebGLRenderer,
} from 'three';

const LENGTH_SEGMENTS = 96;
const WIDTH_SEGMENTS = 12;
const FRONT = new Vector3(0, 0, 1);

function createRibbon(points: Vector3[], width: number, colors: [string, string, string]) {
  const path = new CatmullRomCurve3(points);
  const positions: number[] = [];
  const vertexColors: number[] = [];
  const triangles: number[] = [];
  const edge = new Color(colors[0]);
  const middle = new Color(colors[1]);
  const tip = new Color(colors[2]);
  const color = new Color();
  const row = WIDTH_SEGMENTS + 1;

  for (let i = 0; i <= LENGTH_SEGMENTS; i++) {
    const along = i / LENGTH_SEGMENTS;
    const center = path.getPoint(along);
    const across = path.getTangent(along).cross(FRONT).normalize();
    const taper = width * (.5 + .5 * Math.sin(Math.PI * along));
    const twist = Math.sin(along * Math.PI * 2.1 - .55) * 1.15;
    for (let j = 0; j <= WIDTH_SEGMENTS; j++) {
      const lateral = j / WIDTH_SEGMENTS;
      const offset = lateral - .5;
      const height = Math.cos(Math.PI * offset) * taper * .16;
      positions.push(
        center.x + across.x * offset * taper * Math.cos(twist),
        center.y + across.y * offset * taper * Math.cos(twist),
        center.z + offset * taper * Math.sin(twist) + height,
      );
      color.copy(edge).lerp(middle, Math.pow(lateral, 2)).lerp(tip, along * along * .63);
      vertexColors.push(color.r, color.g, color.b);
      if (i < LENGTH_SEGMENTS && j < WIDTH_SEGMENTS) {
        const a = i * row + j;
        const b = a + row;
        triangles.push(a, b, a + 1, a + 1, b, b + 1);
      }
    }
  }

  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new Float32BufferAttribute(vertexColors, 3));
  geometry.setIndex(triangles);
  geometry.computeVertexNormals();
  return geometry;
}

export function mountHeroRenderer(host: HTMLDivElement, canvas: HTMLCanvasElement) {
  const renderer = new WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'low-power' });
  renderer.setClearColor(0, 0);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));

  const scene = new Scene();
  const camera = new OrthographicCamera(-4.5, 4.5, 2.7, -2.7, .1, 24);
  camera.position.z = 8;
  const sculpture = new Group();
  scene.add(sculpture);

  const key = new DirectionalLight('#baffeb', 3.1);
  key.position.set(-3, 4, 4);
  const rim = new DirectionalLight('#6b87ff', 2.4);
  rim.position.set(4, -3, 2);
  scene.add(new AmbientLight('#b3c8dc', .9), key, rim);

  const material = new MeshStandardMaterial({
    vertexColors: true,
    side: DoubleSide,
    metalness: .38,
    roughness: .39,
  });
  const paths = [
    {
      points: [[-5.9, -1.7, -.3], [-3.6, -1.9, 0], [-1.7, -1.45, .4], [.1, -.5, .75], [2.3, 1.2, .2], [3.9, 1.85, -.1], [6.0, 1.5, -.5]],
      width: 1.0,
      colors: ['#241552', '#adb4ff', '#8763f4'],
    },
    {
      points: [[-5.4, -2.3, -.55], [-3.4, -2.25, -.3], [-1.1, -1.9, .17], [.85, -.83, .40], [2.75, .75, .04], [4.15, 1.4, -.3], [5.8, 1.1, -.65]],
      width: .66,
      colors: ['#381c70', '#7558e3', '#ff9a95'],
    },
    {
      points: [[-5.7, 1.88, -.8], [-3.9, 1.95, -.63], [-1.8, 1.15, -.45], [.25, -.2, -.48], [2.35, -.92, -.17], [4.0, -1.05, .1], [5.7, -.45, -.1]],
      width: .64,
      colors: ['#232051', '#8495ff', '#ffb398'],
    },
  ] satisfies { points: Array<[number, number, number]>; width: number; colors: [string, string, string] }[];
  const geometry = paths.map(({ points, width, colors }) => {
    const ribbon = createRibbon(points.map(([x, y, z]) => new Vector3(x, y, z)), width, colors);
    sculpture.add(new Mesh(ribbon, material));
    return ribbon;
  });

  let visible = true;
  let lost = false;
  let frame = 0;
  let pointerX = 0;
  let pointerY = 0;
  let lastFrame = 0;
  let settleAt = 0;

  function render(now: number) {
    frame = 0;
    if (lost || !visible || document.hidden) return;
    const elapsed = Math.min(now - (lastFrame || now), 50);
    const easing = 1 - Math.exp(-elapsed / 115);
    lastFrame = now;
    sculpture.rotation.x += ((pointerY * .11) - sculpture.rotation.x) * easing;
    sculpture.rotation.y += ((pointerX * .13) - sculpture.rotation.y) * easing;
    sculpture.position.x += ((pointerX * .22) - sculpture.position.x) * easing;
    sculpture.position.y += (pointerY * .13 - sculpture.position.y) * easing;
    renderer.render(scene, camera);
    if (!host.dataset.webgl) host.dataset.webgl = 'true';
    if (now < settleAt) frame = requestAnimationFrame(render);
  }

  function sync() {
    settleAt = performance.now() + 720;
    if (visible && !document.hidden && !lost) {
      if (!frame) {
        lastFrame = 0;
        frame = requestAnimationFrame(render);
      }
    } else if (frame) {
      cancelAnimationFrame(frame);
      frame = 0;
    }
  }

  const watchSize = new ResizeObserver(() => {
    const { clientWidth: width, clientHeight: height } = host;
    if (!width || !height) return;
    renderer.setSize(width, height, false);
    camera.top = 4.5 * height / width;
    camera.bottom = -camera.top;
    camera.updateProjectionMatrix();
    sync();
  });
  const watchViewport = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    sync();
  });
  function move(event: PointerEvent) {
    if (event.pointerType !== 'mouse') return;
    const bounds = host.getBoundingClientRect();
    if (!bounds.width || !bounds.height) return;
    pointerX = (event.clientX - bounds.left) / bounds.width * 2 - 1;
    pointerY = (event.clientY - bounds.top) / bounds.height * 2 - 1;
    sync();
  }
  function leave() {
    pointerX = 0;
    pointerY = 0;
    sync();
  }
  function loseContext(event: Event) {
    event.preventDefault();
    lost = true;
    delete host.dataset.webgl;
    sync();
  }
  function restoreContext() {
    lost = false;
    sync();
  }

  watchSize.observe(host);
  watchViewport.observe(host);
  host.addEventListener('pointermove', move);
  host.addEventListener('pointerleave', leave);
  canvas.addEventListener('webglcontextlost', loseContext);
  canvas.addEventListener('webglcontextrestored', restoreContext);
  document.addEventListener('visibilitychange', sync);
  return () => {
    lost = true;
    cancelAnimationFrame(frame);
    watchSize.disconnect();
    watchViewport.disconnect();
    host.removeEventListener('pointermove', move);
    host.removeEventListener('pointerleave', leave);
    canvas.removeEventListener('webglcontextlost', loseContext);
    canvas.removeEventListener('webglcontextrestored', restoreContext);
    document.removeEventListener('visibilitychange', sync);
    for (const ribbon of geometry) ribbon.dispose();
    material.dispose();
    renderer.dispose();
    delete host.dataset.webgl;
  };
}
