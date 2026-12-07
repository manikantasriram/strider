import {
  BoxGeometry, CanvasTexture, Group, Mesh, MeshBasicMaterial, OrthographicCamera,
  PlaneGeometry, Scene, SRGBColorSpace, WebGLRenderer,
} from 'three';

const palette = {
  body: '#15223c', edge: '#6c8bc7', bar: '#263a63', text: '#eaf1ff',
  blue: '#83afff', violet: '#aa9bff', green: '#7bddce', amber: '#f4c27c',
};

type Panel = 'Editor' | 'Terminal' | 'Browser' | 'Dock';

function windowTexture(type: Panel, width: number, height: number, focused: boolean) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;
  const center = (point: number) => Math.round(point * height);
  function rect(x: number, y: number, w: number, h: number, color: string) {
    ctx.fillStyle = color;
    ctx.fillRect(x * width, y * height, w * width, h * height);
  }
  if (type === 'Dock') {
    ctx.beginPath();
    ctx.roundRect(3, 3, width - 6, height - 6, height / 2);
    ctx.fillStyle = '#182740';
    ctx.fill();
    ctx.strokeStyle = '#6c8bc7';
    ctx.lineWidth = 3;
    ctx.stroke();
    for (let i = 0; i < 5; i++) {
      ctx.beginPath();
      ctx.roundRect(width * (.14 + .155 * i), height * .38, width * (i === 2 ? .12 : .047), height * .24, height * .12);
      ctx.fillStyle = i === 2 ? palette.amber : palette.edge;
      ctx.fill();
    }
  } else {
    ctx.fillStyle = palette.body;
    ctx.fillRect(0, 0, width, height);
    rect(0, 0, 1, .13, palette.bar);
    rect(.04, .046, .027, .044, focused ? palette.amber : palette.blue);
    ctx.font = '600 24px monospace';
    ctx.fillStyle = palette.text;
    ctx.fillText(type, width * .092, center(.087));
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.arc(width * (.86 + i * .04), height * .068, 4, 0, Math.PI * 2);
      ctx.strokeStyle = palette.edge;
      ctx.lineWidth = 2;
      ctx.stroke();
    }
    if (type === 'Browser') {
      rect(.04, .18, .92, .077, '#293d60');
      rect(.04, .31, .92, .43, '#293d6b');
      [0.18, .28, .23, .36, .32, .43, .52].forEach((h, i) => {
        rect(.09 + .065 * i, .686 - h * .59, .047, h * .59, i === 6 ? palette.amber : palette.blue);
      });
      rect(.58, .41, .27, .028, '#bed4ff');
      rect(.58, .49, .30, .019, palette.edge);
      rect(.58, .55, .24, .019, palette.edge);
      for (let i = 0; i < 3; i++) rect(.04 + i * .313, .80, .29, .133, '#273a5b');
    } else if (type === 'Editor') {
      rect(0, .13, .225, .87, '#1b2d4b');
      for (let i = 0; i < 8; i++) {
        rect(.05, .2 + i * .075, .12, .012, palette.edge);
        rect(.29 + i % 3 * .05, .2 + i * .075, (.45 - i % 4 * .07), .015,
          [palette.blue, palette.violet, palette.green][i % 3]);
      }
    } else {
      ctx.font = '700 37px monospace';
      ctx.fillStyle = palette.green;
      ctx.fillText('›', width * .065, center(.285));
      [0.63, 0.45, 0.7, 0.34, 0.56].forEach((w, i) => rect(.15, .24 + i * .104, w, .018, i === 4 ? palette.green : palette.edge));
    }
    ctx.strokeStyle = focused ? palette.amber : palette.edge;
    ctx.lineWidth = focused ? 5 : 3;
    ctx.strokeRect(1, 1, width - 2, height - 2);
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

export function mountHeroRenderer(host: HTMLDivElement, canvas: HTMLCanvasElement) {
  const renderer = new WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'low-power' });
  renderer.setClearColor(0, 0);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
  const scene = new Scene();
  const camera = new OrthographicCamera(-4.2, 4.2, 3, -3, 0.1, 40);
  camera.position.set(0, 0, 15);
  const workspace = new Group();
  workspace.rotation.set(.16, -.28, .125);
  scene.add(workspace);

  const disposables: Array<{ dispose(): void }> = [];
  const side = new MeshBasicMaterial({ color: '#223557' });
  disposables.push(side);
  function addPanel(type: Panel, w: number, h: number, x: number, y: number, z: number) {
    const height = Math.round(640 * h / w);
    const texture = windowTexture(type, 640, height, false);
    const focus = type === 'Dock' ? texture : windowTexture(type, 640, height, true);
    const front = new MeshBasicMaterial({ map: texture, transparent: type === 'Dock' });
    const geometry = type === 'Dock' ? new PlaneGeometry(w, h) : new BoxGeometry(w, h, .10);
    const panel = new Mesh(geometry, type === 'Dock' ? front : [side, side, side, side, front, side]);
    panel.position.set(x, y, z);
    disposables.push(texture, front, geometry);
    if (focus !== texture) disposables.push(focus);
    workspace.add(panel);
    return { panel, front, texture, focus, x, y, z };
  }
  const panels = {
    editor: addPanel('Editor', 4.35, 3.05, -3.65, .11, .06),
    browser: addPanel('Browser', 4.62, 2.9, 0, .04, .06),
    terminal: addPanel('Terminal', 4.05, 2.7, 3.56, .10, .06),
  };
  const dock = addPanel('Dock', 1.91, .45, 0, -2.13, .28);
  const frameColor = { editor: 0, browser: 1, terminal: 2 };
  let lastView: keyof typeof panels | undefined;

  const pointer = { x: 0, y: 0 };
  let frame = 0;
  let visible = true;
  let lost = false;
  const render = (ms: number) => {
    frame = 0;
    if (lost || !visible || document.hidden) return;
    const time = ms / 1000;
    workspace.rotation.y += (-.28 + pointer.x * .14 - workspace.rotation.y) * .09;
    workspace.rotation.x += (.16 - pointer.y * .13 - workspace.rotation.x) * .09;
    const requested = host.dataset.view as keyof typeof panels | undefined;
    const view = requested && Object.hasOwn(panels, requested) ? requested : 'editor';
    const active = panels[view];
    const trackPosition = -active.x;
    if (!lastView) workspace.position.x = trackPosition;
    workspace.position.x += (trackPosition - workspace.position.x) * .075;
    for (const [key, window] of Object.entries(panels)) {
      const focused = key === view;
      const depth = focused ? 1.28 : window.z;
      window.panel.position.z += (depth - window.panel.position.z) * .085;
      window.panel.position.y = window.y + (focused ? Math.sin(time * 1.15) * .045 : 0);
      if (lastView !== view) window.front.map = focused ? window.focus : window.texture;
    }
    dock.panel.position.x = -workspace.position.x;
    dock.panel.position.y = -2.13 + Math.sin(time * 1.15 + frameColor[view]) * .035;
    lastView = view;
    renderer.render(scene, camera);
    host.dataset.webgl = 'true';
    frame = requestAnimationFrame(render);
  };
  function sync() {
    if (visible && !document.hidden && !lost && !frame) frame = requestAnimationFrame(render);
    else if (frame && (!visible || document.hidden || lost)) {
      cancelAnimationFrame(frame);
      frame = 0;
    }
  }
  const watchSize = new ResizeObserver(() => {
    const { clientWidth: width, clientHeight: height } = host;
    if (!width || !height) return;
    const ratio = width / height;
    renderer.setSize(width, height, false);
    camera.top = 4.2 / ratio;
    camera.bottom = -camera.top;
    camera.updateProjectionMatrix();
    sync();
  });
  const watchViewport = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    sync();
  });
  const move = (event: PointerEvent) => {
    if (event.pointerType !== 'mouse') return;
    const bounds = host.getBoundingClientRect();
    pointer.x = (event.clientX - bounds.left) / bounds.width * 2 - 1;
    pointer.y = (event.clientY - bounds.top) / bounds.height * 2 - 1;
  };
  const leave = () => { pointer.x = 0; pointer.y = 0; };
  const loseContext = (event: Event) => {
    event.preventDefault();
    lost = true;
    delete host.dataset.webgl;
    sync();
  };

  watchSize.observe(host);
  watchViewport.observe(host);
  host.addEventListener('pointermove', move);
  host.addEventListener('pointerleave', leave);
  canvas.addEventListener('webglcontextlost', loseContext);
  document.addEventListener('visibilitychange', sync);
  return () => {
    lost = true;
    cancelAnimationFrame(frame);
    watchSize.disconnect();
    watchViewport.disconnect();
    host.removeEventListener('pointermove', move);
    host.removeEventListener('pointerleave', leave);
    canvas.removeEventListener('webglcontextlost', loseContext);
    document.removeEventListener('visibilitychange', sync);
    for (const resource of disposables) resource.dispose();
    renderer.dispose();
    delete host.dataset.webgl;
  };
}
