import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

const names = { silver: 'Серебряный', gold: 'Золотой', magic: 'Магический', legendary: 'Легендарный' };
const stage = document.querySelector('#canvas-host');
const status = document.querySelector('#status');
const buttons = [...document.querySelectorAll('[data-tier]')];
const opening = document.querySelector('#opening');
const idle = document.querySelector('#idle');
const bloomControl = document.querySelector('#bloom');
const number = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 1 });

function start() {
  const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, powerPreference: 'low-power' });
  const pixelRatio = Math.min(window.devicePixelRatio || 1, 1.4);
  renderer.setPixelRatio(pixelRatio);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = .91;
  stage.append(renderer.domElement);
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x132448);
  const base = new THREE.Mesh(
    new THREE.CylinderGeometry(2.02, 2.12, .17, 64),
    new THREE.MeshStandardMaterial({ color: 0x162541, roughness: .34, metalness: .32 }),
  );
  base.position.y = -.027;
  scene.add(base);
  const pmrem = new THREE.PMREMGenerator(renderer);
  const environment = new RoomEnvironment();
  scene.environment = pmrem.fromScene(environment, .045).texture;
  scene.environmentIntensity = .67;
  environment.dispose();
  pmrem.dispose();
  for (const [lightColor, intensity, position] of [[0xc4dcff, 1.85, [-3, 5, 4]], [0xffb862, 1.6, [4, 4, 1]], [0x5e87ff, 1.8, [0, 4, -4]]]) {
    const light = new THREE.DirectionalLight(lightColor, intensity);
    light.position.set(...position);
    scene.add(light);
  }

  const camera = new THREE.PerspectiveCamera(34, stage.clientWidth / stage.clientHeight, .1, 45);
  let composer;
  let bloom;
  if (renderer.extensions.has('EXT_color_buffer_float')) {
    const multisample = new THREE.WebGLRenderTarget(1, 1, {
      type: THREE.HalfFloatType,
      samples: Math.min(renderer.capabilities.maxSamples, 2),
    });
    composer = new EffectComposer(renderer, multisample);
    composer.setPixelRatio(pixelRatio);
    composer.addPass(new RenderPass(scene, camera));
    bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), .25, .31, 1.05);
    composer.addPass(bloom);
    composer.addPass(new OutputPass());
  } else {
    bloomControl.checked = false;
    bloomControl.disabled = true;
    bloomControl.closest('label').title = 'HDR-свечение недоступно в этом браузере';
  }
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enablePan = false;
  controls.minDistance = 3.5;
  controls.maxDistance = 12;
  controls.maxPolarAngle = Math.PI * .54;
  const reset = () => {
    controls.target.set(0, 1.56, 0);
    camera.position.set(4.05, 3.22, camera.aspect < 1.16 ? 7.8 : 7.15);
    controls.update();
  };
  new ResizeObserver(() => {
    camera.aspect = stage.clientWidth / stage.clientHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(stage.clientWidth, stage.clientHeight, false);
    composer?.setSize(stage.clientWidth, stage.clientHeight);
  }).observe(stage);
  reset();

  function zoom(scale) {
    const offset = camera.position.clone().sub(controls.target).multiplyScalar(scale);
    camera.position.copy(controls.target).add(offset);
    controls.update();
  }
  function rotate(angle) {
    const offset = camera.position.clone().sub(controls.target);
    offset.applyAxisAngle(new THREE.Vector3(0, 1, 0), angle);
    camera.position.copy(controls.target).add(offset);
    controls.update();
  }
  document.querySelector('#zoom-out').onclick = () => zoom(1.2);
  document.querySelector('#zoom-in').onclick = () => zoom(.83);
  document.querySelector('#orbit-left').onclick = () => rotate(.4);
  document.querySelector('#orbit-right').onclick = () => rotate(-.4);
  document.querySelector('#reset-camera').onclick = reset;

  const loader = new GLTFLoader();
  let active;
  let generation = 0;
  let mixer;
  let clips;
  function play(name, loop = false) {
    mixer.stopAllAction();
    const action = mixer.clipAction(clips[name]);
    action.setLoop(loop ? THREE.LoopRepeat : THREE.LoopOnce, loop ? Infinity : 1);
    action.clampWhenFinished = !loop;
    action.reset().play();
    mixer.update(0);
  }
  opening.onclick = () => {
    opening.disabled = true;
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    play(reduced ? 'Opened' : 'Opening');
  };
  idle.onclick = () => { play('Idle', true); opening.disabled = false; };
  function dispose(gltf) {
    gltf.scene.traverse(child => {
      if (!child.isMesh) return;
      child.geometry.dispose();
      const materials = Array.isArray(child.material) ? child.material : [child.material];
      for (const material of materials) material.dispose();
    });
  }
  async function load(tier) {
    const id = ++generation;
    status.hidden = false;
    status.textContent = 'Загружаем модель…';
    opening.disabled = idle.disabled = true;
    for (const button of buttons) button.setAttribute('aria-pressed', String(button.dataset.tier === tier));
    document.querySelector('#tier-name').textContent = names[tier] + ' сундук';
    const size = document.querySelector('#size');
    const count = document.querySelector('#triangles');
    size.textContent = count.textContent = '—';
    try {
      const file = await fetch('./models/' + tier + '.glb');
      if (!file.ok) throw Error('HTTP ' + file.status);
      const bytes = await file.arrayBuffer();
      const model = await loader.parseAsync(bytes, '');
      if (id !== generation) { dispose(model); return; }
      clips = Object.fromEntries(model.animations.map(clip => [clip.name, clip]));
      if (!clips.Idle || !clips.Opening || !clips.Opened) { dispose(model); throw Error('Animation clips'); }
      if (active) { mixer.stopAllAction(); scene.remove(active.scene); dispose(active); }
      active = model;
      if (bloom) {
        bloom.strength = { silver: .15, gold: .12, magic: .27, legendary: .24 }[tier];
        bloom.threshold = { silver: 1.55, gold: 1.65, magic: 1.25, legendary: 1.38 }[tier];
      }
      scene.add(model.scene);
      mixer = new THREE.AnimationMixer(model.scene);
      let triangles = 0;
      model.scene.traverse(child => {
        if (child.isMesh) triangles += (child.geometry.index?.count ?? child.geometry.attributes.position.count) / 3;
      });
      size.textContent = number.format(bytes.byteLength / 1024) + ' КиБ';
      count.textContent = number.format(triangles);
      play('Idle', true);
      opening.disabled = idle.disabled = false;
      status.hidden = true;
    } catch (error) {
      if (id !== generation) return;
      status.textContent = 'Модель не загрузилась. Выбери сундук ещё раз.';
      console.error(error);
    }
  }
  for (const button of buttons) button.onclick = () => void load(button.dataset.tier);
  let frame = performance.now();
  renderer.setAnimationLoop(time => {
    mixer?.update(Math.min(.05, (time - frame) / 1000));
    frame = time;
    if (composer && bloomControl.checked) composer.render();
    else renderer.render(scene, camera);
  });
  void load('silver');
}

try { start(); }
catch (error) {
  status.textContent = 'Для просмотра моделей нужен браузер с WebGL 2.';
  console.error(error);
}
