import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

type Mode = 'strip' | 'pair' | 'bento';
type Placement = [number, number, number, number, number, number];

const layouts: Record<Mode, Placement[]> = {
  strip: [[-2.16, .19, -.57, -.31, .10, .76], [.04, .07, .78, -.17, .05, 1], [2.29, -.33, -.44, -.26, -.075, .76]],
  pair: [[-1.59, -.04, .38, -.13, .038, .80], [1.35, -.04, .64, -.14, -.044, .84], [2.35, .37, -1, -.23, -.065, .48]],
  bento: [[-1.46, -.04, .65, -.11, .025, .85], [1.53, .71, .64, -.11, -.018, .59], [1.53, -.83, .64, -.11, -.018, .58]],
};

const screens = [
  { path: '/media/displays.webp', width: 3.74, height: 2.34, color: 0xb9aafb },
  { path: '/media/home.webp', width: 4.25, height: 2.66, color: 0xd1bfff },
  { path: '/media/workspaces.webp', width: 3.22, height: 2.42, color: 0x9487bf },
];

// A damped step response. The windows settle at exactly their target coordinates.
function spring(progress: number) {
  const decay = 8;
  const frequency = 11;
  const response = (time: number) => 1 - Math.exp(-decay * time) * (
    Math.cos(frequency * time) + (decay / frequency) * Math.sin(frequency * time)
  );
  return response(progress) / response(1);
}

export async function createStage(node: HTMLElement, initial: Mode, onLost: () => void) {
  const canvas = document.createElement('canvas');
  const context = canvas.getContext('webgl2', { alpha: true, antialias: true });
  if (!context) return null;
  const renderer = new THREE.WebGLRenderer({ canvas, context, alpha: true, antialias: true });
  const textures: THREE.Texture[] = [];
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const loader = new THREE.TextureLoader();
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(35, 1, .1, 75);
  camera.position.set(0, .45, 12.5);
  camera.lookAt(0, .04, 0);

  const rig = new THREE.Group();
  const dolly = new THREE.Group();
  dolly.add(rig);
  scene.add(dolly, new THREE.AmbientLight(0xd7ccff, 2));
  const key = new THREE.DirectionalLight(0xf3eaff, 3.1);
  key.position.set(-2, 3, 6);
  scene.add(key);

  const available = await Promise.allSettled(screens.map(screen => loader.loadAsync(screen.path)));
  for (const result of available) if (result.status === 'fulfilled') textures.push(result.value);
  if (textures.length !== screens.length) {
    textures.forEach(texture => texture.dispose());
    renderer.dispose();
    renderer.forceContextLoss();
    return null;
  }

  const model = screens.map((screen, index) => {
    const group = new THREE.Group();
    const frame = new RoundedBoxGeometry(screen.width + .092, screen.height + .092, .16, 4, .075);
    const edge = new THREE.MeshStandardMaterial({ color: screen.color, metalness: .22, roughness: .34 });
    const plane = new THREE.PlaneGeometry(screen.width, screen.height);
    const texture = textures[index];
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());
    const face = new THREE.MeshBasicMaterial({ map: texture, toneMapped: false });
    const image = new THREE.Mesh(plane, face);
    image.position.z = .084;
    group.add(new THREE.Mesh(frame, edge), image);
    rig.add(group);
    geometries.push(frame, plane);
    materials.push(edge, face);
    return group;
  });

  const render = () => renderer.render(scene, camera);
  let shown = initial;
  let transition: gsap.core.Timeline | undefined;
  function show(mode: Mode, animate = true) {
    if (shown === mode && animate) return;
    shown = mode;
    transition?.kill();
    if (animate) transition = gsap.timeline({ onUpdate: render, defaults: { duration: .66, ease: spring, overwrite: 'auto' } });
    model.forEach((group, index) => {
      const [x, y, z, rotateY, rotateZ, scale] = layouts[mode][index];
      if (animate && transition) {
        transition.to(group.position, { x, y, z }, 0);
        transition.to(group.rotation, { y: rotateY, z: rotateZ }, 0);
        transition.to(group.scale, { x: scale, y: scale, z: scale }, 0);
      } else {
        group.position.set(x, y, z);
        group.rotation.set(0, rotateY, rotateZ);
        group.scale.setScalar(scale);
      }
    });
    render();
  }

  const tiltX = gsap.quickTo(rig.rotation, 'x', { duration: .32, ease: 'power3.out', onUpdate: render });
  const tiltY = gsap.quickTo(rig.rotation, 'y', { duration: .32, ease: 'power3.out', onUpdate: render });
  function move(event: PointerEvent) {
    if (event.pointerType !== 'mouse') return;
    const bounds = node.getBoundingClientRect();
    tiltX(((event.clientY - bounds.top) / bounds.height - .5) * -.13);
    tiltY(((event.clientX - bounds.left) / bounds.width - .5) * .21);
  }
  function center() {
    tiltX(0);
    tiltY(0);
  }
  function resize() {
    const { clientWidth: width, clientHeight: height } = node;
    if (!width || !height) return;
    camera.aspect = width / height;
    camera.zoom = Math.min(1.24, camera.aspect / 1.22);
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.6));
    renderer.setSize(width, height, false);
    render();
  }
  // Scroll sets the camera-relative angle. Pointer tilt and layout transitions
  // operate on separate child groups, so gestures never fight the scroll tween.
  gsap.registerPlugin(ScrollTrigger);
  const travel = { phase: 0 };
  const entrance = gsap.to(travel, {
    phase: 1, ease: 'none',
    scrollTrigger: { trigger: node, start: 'top bottom', end: 'bottom top', scrub: .32 },
    onUpdate() {
      const distance = travel.phase - .5;
      dolly.rotation.y = .68 * distance;
      dolly.rotation.x = -.25 * distance;
      dolly.position.z = -4 * distance * distance;
      render();
    },
  });
  function stopScroll() {
    entrance.scrollTrigger?.kill();
    entrance.kill();
  }
  function lost(event: Event) {
    stopScroll();
    event.preventDefault();
    transition?.kill();
    tiltX.tween.kill();
    tiltY.tween.kill();
    onLost();
  }
  node.append(canvas);
  node.addEventListener('pointermove', move);
  node.addEventListener('pointerleave', center);
  canvas.addEventListener('webglcontextlost', lost);
  const size = new ResizeObserver(resize);
  size.observe(node);
  show(initial, false);
  resize();

  return {
    show,
    dispose() {
      stopScroll();
      transition?.kill();
      tiltX.tween.kill();
      tiltY.tween.kill();
      size.disconnect();
      node.removeEventListener('pointermove', move);
      node.removeEventListener('pointerleave', center);
      canvas.removeEventListener('webglcontextlost', lost);
      textures.forEach(texture => texture.dispose());
      geometries.forEach(geometry => geometry.dispose());
      materials.forEach(material => material.dispose());
      renderer.dispose();
      renderer.forceContextLoss();
      canvas.remove();
    },
  };
}
