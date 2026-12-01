'use client';

import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/addons/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import type { ChestTier } from '@/lib/royale/chests';
import { initialAutoQuality, type KingdomQuality } from '@/lib/royale/quality';

const lighting = {
  silver: { key: 0xb9dbff, glow: 0x46caff, bloom: .13 },
  gold: { key: 0xffc478, glow: 0xffbc53, bloom: .14 },
  magic: { key: 0xd6acff, glow: 0xcb46ff, bloom: .25 },
  legendary: { key: 0xffbf74, glow: 0x46e0ff, bloom: .23 },
};

function disposeModel(asset: GLTF) {
  const materials = new Set<THREE.Material>();
  asset.scene.traverse(child => {
    if (!(child instanceof THREE.Mesh)) return;
    child.geometry.dispose();
    for (const material of Array.isArray(child.material) ? child.material : [child.material]) materials.add(material);
  });
  for (const material of materials) material.dispose();
}

export default function RoyaleChestScene({ tier, quality, opened, onLoaded, onFail, onOpen, onReveal }: {
  tier: ChestTier; quality: KingdomQuality; opened: boolean;
  onLoaded: () => void; onFail: () => void; onOpen: () => void; onReveal: () => void;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const skip = useRef(false);
  useEffect(() => { skip.current = opened; }, [opened]);
  useEffect(() => {
    const element = canvas.current!;
    const controller = new AbortController();
    const { signal } = controller;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ canvas: element, alpha: true, antialias: true, powerPreference: 'low-power' });
    } catch { onFail(); return; }

    const mode = quality === 'auto' ? initialAutoQuality(window.innerWidth, navigator.hardwareConcurrency || 4) : quality;
    const density = Math.min(window.devicePixelRatio || 1, mode === 'low' ? 1 : mode === 'medium' ? 1.15 : 1.5);
    renderer.setPixelRatio(density);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = .94;

    const scene = new THREE.Scene();
    const palette = lighting[tier];
    const pmrem = new THREE.PMREMGenerator(renderer);
    const room = new RoomEnvironment();
    const map = pmrem.fromScene(room, .04);
    scene.environment = map.texture;
    scene.environmentIntensity = .73;
    room.dispose();
    pmrem.dispose();

    const camera = new THREE.PerspectiveCamera(36, 1, .1, 25);
    for (const [color, intensity, x, y, z] of [[palette.key, 2.45, 4, 5, 6], [0xb4c9ff, 1.65, -4, 4, 4], [palette.glow, 2.1, 1, 4, -5]]) {
      const light = new THREE.DirectionalLight(color, intensity);
      light.position.set(x, y, z);
      scene.add(light);
    }
    const inner = new THREE.PointLight(palette.glow, 0, 4, 2);
    inner.position.set(0, 1.65, .05);
    scene.add(inner);

    let composer: EffectComposer | undefined;
    let bloom: UnrealBloomPass | undefined;
    let output: OutputPass | undefined;
    if ((mode === 'high' || mode === 'ultra') && renderer.extensions.has('EXT_color_buffer_float')) {
      scene.background = new THREE.Color(0x0b1630);
      composer = new EffectComposer(renderer);
      composer.setPixelRatio(density);
      composer.addPass(new RenderPass(scene, camera));
      bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), palette.bloom, .28, 1.35);
      composer.addPass(bloom);
      output = new OutputPass();
      composer.addPass(output);
    }
    const resize = () => {
      const width = Math.max(1, element.clientWidth), height = Math.max(1, element.clientHeight);
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      renderer.setSize(width, height, false);
      composer?.setSize(width, height);
    };
    const observer = new ResizeObserver(resize);
    observer.observe(element);
    resize();

    let model: GLTF | undefined;
    let mixer: THREE.AnimationMixer | undefined;
    let starting: THREE.AnimationAction | undefined;
    let openedPose: THREE.AnimationAction | undefined;
    let start = 0;
    let last = 0;
    let latch = false;
    let rendered = false;
    let complete = false;
    let unavailable = false;
    const fail = () => {
      unavailable = true;
      controller.abort();
      renderer.setAnimationLoop(null);
      onFail();
    };
    const lostContext = (event: Event) => { event.preventDefault(); fail(); };
    element.addEventListener('webglcontextlost', lostContext);
    const showOpen = () => {
      if (complete) return;
      complete = true;
      mixer?.stopAllAction();
      openedPose?.reset().play();
      mixer?.update(0);
      onReveal();
    };

    void fetch('/royale/chest-preview/models/' + tier + '.glb?v=3d00f35', { signal })
      .then(response => {
        if (!response.ok) throw new Error('Chest model');
        return response.arrayBuffer();
      }).then(bytes => new GLTFLoader().parseAsync(bytes, ''))
      .then(asset => {
        if (signal.aborted) { disposeModel(asset); return; }
        model = asset;
        const opening = asset.animations.find(clip => clip.name === 'Opening');
        const open = asset.animations.find(clip => clip.name === 'Opened');
        if (!opening || !open) throw new Error('Chest animation');
        scene.add(asset.scene);
        mixer = new THREE.AnimationMixer(asset.scene);
        starting = mixer.clipAction(opening);
        starting.setLoop(THREE.LoopOnce, 1);
        starting.clampWhenFinished = true;
        openedPose = mixer.clipAction(open);
        openedPose.setLoop(THREE.LoopOnce, 1);
        openedPose.clampWhenFinished = true;
        renderer.setAnimationLoop(now => {
          if (unavailable) return;
          if (!start) { start = now; last = now; }
          const age = (now - start) / 1000;
          const dt = Math.min(.09, (now - last) / 1000);
          last = now;
          if (skip.current) showOpen();
          if (!complete && age >= .30 && !latch) {
            latch = true;
            starting!.play();
            onOpen();
          }
          mixer!.update(dt);
          if (!complete && starting!.time >= opening.duration - .015) showOpen();
          inner.intensity = complete ? Math.min(7, inner.intensity + dt * 30) : Math.max(0, age - .8) * 2;
          const approach = THREE.MathUtils.smoothstep(age, 0, 1.45);
          const framing = Math.max(1, 1.12 / camera.aspect);
          camera.position.set((4.55 - approach * .62) * framing, (3.3 - approach * .1) * framing, (7.5 - approach * .94) * framing);
          camera.lookAt(0, 1.45, 0);
          if (composer) composer.render(dt);
          else renderer.render(scene, camera);
          if (!rendered) { rendered = true; onLoaded(); }
        });
      }).catch(() => { if (!signal.aborted) fail(); });

    return () => {
      controller.abort();
      observer.disconnect();
      element.removeEventListener('webglcontextlost', lostContext);
      renderer.setAnimationLoop(null);
      mixer?.stopAllAction();
      if (model) { mixer?.uncacheRoot(model.scene); disposeModel(model); }
      map.dispose();
      bloom?.dispose();
      output?.dispose();
      composer?.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
    };
  }, [tier, quality, onLoaded, onFail, onOpen, onReveal]);
  return <canvas ref={canvas} aria-hidden="true"/>;
}
