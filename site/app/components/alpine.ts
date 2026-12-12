import {
  BufferGeometry, Color, DoubleSide, Float32BufferAttribute,
  Mesh, MeshBasicMaterial, OrthographicCamera, Scene, WebGLRenderer,
} from 'three';
import landscape from './alpine-mesh.json';

// Higgsfield Alpine light, revision 2. The GLB is reduced to indexed
// triangles, millimetre-precision positions and an sRGB colour per vertex.
// Unlit colours preserve the illustration without a lighting pass.
export function mountAlpine(stage: HTMLElement, canvas: HTMLCanvasElement) {
  const context = canvas.getContext('webgl2', { alpha: false, antialias: true, powerPreference: 'low-power' });
  if (!context) return;
  const renderer = new WebGLRenderer({ canvas, context });
  const scene = new Scene();
  const camera = new OrthographicCamera(-8, 8, 4.5, -4.5, .1, 60);
  const paint = new MeshBasicMaterial({ vertexColors: true, side: DoubleSide });
  const colour = new Color();
  const surfaces = landscape.map(({ name, positions, tints, indices }) => {
    const geometry = new BufferGeometry();
    const colours = new Float32Array(positions.length);
    for (let i = 0; i < positions.length; i += 3) {
      colour.setHex(tints[i / 3] ?? tints[0]).toArray(colours, i);
    }
    geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
    geometry.setAttribute('color', new Float32BufferAttribute(colours, 3));
    geometry.setIndex(indices);
    const layer = new Mesh(geometry, paint);
    layer.name = name;
    scene.add(layer);
    return layer;
  });
  const glints = scene.getObjectByName('FX_Ripples');
  const clouds = scene.getObjectByName('FX_Clouds');
  let frame = 0, last = 0, onScreen = false, lost = false;
  let ratio = 16 / 9, x = -1.8, y = .25, drive = 0, glide = 0, px = 0, py = 0;
  function request() {
    if (!frame && !lost && onScreen && !document.hidden) frame = requestAnimationFrame(draw);
  }
  function draw(now: number) {
    frame = 0;
    if (lost || !onScreen || document.hidden) return;
    const ease = 1 - Math.exp(-Math.min(now - last, 50) / 155);
    last = now;
    const dx = drive + px - x, dy = py - y, dz = Math.abs(drive) - glide;
    x += dx * ease;
    y += dy * ease;
    glide += dz * ease;
    // Truck the camera on the horizontal axis. The sun stays visible
    // while near and far slopes move at different speeds.
    const h = Math.min(9.6, 20 / ratio) - glide * .38;
    const centre = Math.max(0, 2.1 - ratio * 1.2);
    camera.left = -h * ratio / 2;
    camera.right = -camera.left;
    camera.top = h / 2;
    camera.bottom = -camera.top;
    camera.position.set(centre + x, 7.5 + y, 24);
    camera.lookAt(centre, 3.25, 0);
    camera.updateProjectionMatrix();
    if (glints) glints.position.x = -.19 * x + y * .6;
    if (clouds) clouds.position.x = x * .24;
    renderer.render(scene, camera);
    if (!canvas.hasAttribute('data-ready')) canvas.setAttribute('data-ready', '');
    if (Math.abs(dx) + Math.abs(dy) + Math.abs(dz) > .002) request();
  }
  function compose() {
    drive = Number(stage.dataset.shot || 0);
    request();
  }
  function point(event: PointerEvent) {
    if (event.pointerType !== 'mouse' || event.buttons) return;
    const rect = stage.getBoundingClientRect();
    px = (Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width)) - .5) * 1.9;
    py = ((event.clientY - rect.top) / rect.height - .5) * .72;
    request();
  }
  function centre() { px = py = 0; request(); }
  function lose(event: Event) {
    event.preventDefault();
    lost = true;
    canvas.removeAttribute('data-ready');
  }
  function restore() { lost = false; request(); }
  // Keep a common drawing buffer across the animated window sizes. Only
  // resize its backing store when the entire stage changes dimensions.
  const resize = new ResizeObserver(entries => {
    for (const {target, contentRect: bounds} of entries) {
      if (!bounds.width || !bounds.height) continue;
      if (target === stage) {
        const scale = Math.min(1.5, devicePixelRatio || 1);
        renderer.setSize(Math.min(1200, bounds.width * .7 * scale), Math.min(680, bounds.height * .82 * scale), false);
      } else ratio = bounds.width / bounds.height;
    }
    request();
  });
  resize.observe(stage);
  resize.observe(canvas);
  const visible = new IntersectionObserver(([entry]) => { onScreen = entry.isIntersecting; request(); });
  visible.observe(canvas);
  const layout = new MutationObserver(compose);
  layout.observe(stage, { attributes: true, attributeFilter: ['data-shot'] });
  stage.addEventListener('pointermove', point);
  stage.addEventListener('pointerleave', centre);
  document.addEventListener('visibilitychange', request);
  canvas.addEventListener('webglcontextlost', lose);
  canvas.addEventListener('webglcontextrestored', restore);
  compose();
  return () => {
    onScreen = false;
    cancelAnimationFrame(frame);
    layout.disconnect();
    visible.disconnect();
    resize.disconnect();
    stage.removeEventListener('pointermove', point);
    stage.removeEventListener('pointerleave', centre);
    document.removeEventListener('visibilitychange', request);
    canvas.removeEventListener('webglcontextlost', lose);
    canvas.removeEventListener('webglcontextrestored', restore);
    canvas.removeAttribute('data-ready');
    surfaces.forEach(layer => layer.geometry.dispose());
    paint.dispose();
    renderer.dispose();
  };
}
