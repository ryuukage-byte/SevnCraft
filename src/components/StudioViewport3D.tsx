import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { Box, Eye, Pause, Play, RotateCcw, Sun } from 'lucide-react';
import { CustomBlock, CustomItem, CustomMob, MobPartKey, PixelGrid } from '../types/mod';
import { createMobPartCanvas, renderPixelGridToCanvas } from '../utils/pixelCanvas';

type ViewportMode = 'block' | 'item' | 'mob';
type MobAnim = 'idle' | 'walk' | 'attack' | 'static';

interface StudioViewport3DProps {
  mode: ViewportMode;
  block?: CustomBlock;
  item?: CustomItem;
  mob?: CustomMob;
  selectedMobPart?: MobPartKey;
}

function detectSoftwareGl(): boolean {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

function createPixelTexture(grid: PixelGrid, maxAniso: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  renderPixelGridToCanvas(grid, canvas, 1);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.anisotropy = Math.min(4, maxAniso);
  tex.needsUpdate = true;
  return tex;
}

function createContactShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(64, 64, 8, 64, 64, 62);
  grad.addColorStop(0, 'rgba(0, 0, 0, 0.55)');
  grad.addColorStop(0.55, 'rgba(0, 0, 0, 0.22)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

function disposeObject3D(obj: THREE.Object3D) {
  obj.traverse((child) => {
    if (child instanceof THREE.Mesh || child instanceof THREE.LineSegments) {
      child.geometry?.dispose();
      const mats = Array.isArray(child.material) ? child.material : [child.material];
      mats.forEach((m) => {
        if (!m) return;
        const std = m as THREE.MeshStandardMaterial;
        std.map?.dispose();
        std.emissiveMap?.dispose();
        m.dispose();
      });
    }
  });
}

function buildBlockGroup(block: CustomBlock, maxAniso: number, wireframe: boolean): THREE.Group {
  const group = new THREE.Group();

  const makeFaceMat = (grid: PixelGrid, roughness = 0.72, metalness = 0.08) => {
    const tex = createPixelTexture(grid, maxAniso);
    const emissiveStrength = block.lightLevel > 0 ? (block.lightLevel / 15) * 0.65 : 0;
    return new THREE.MeshStandardMaterial({
      map: tex,
      roughness,
      metalness,
      transparent: block.transparent,
      alphaTest: block.transparent ? 0.1 : 0,
      emissive: emissiveStrength > 0 ? new THREE.Color('#ffffff') : new THREE.Color('#000000'),
      emissiveMap: emissiveStrength > 0 ? tex : null,
      emissiveIntensity: emissiveStrength,
      wireframe,
    });
  };

  const topGrid = block.multiFaceTextures ? block.textures.top : block.textures.all;
  const sideGrid = block.multiFaceTextures ? block.textures.side : block.textures.all;
  const bottomGrid = block.multiFaceTextures ? block.textures.bottom : block.textures.all;

  const sideMat = makeFaceMat(sideGrid, block.sound === 'metal' ? 0.35 : 0.78, block.sound === 'metal' ? 0.6 : 0.05);
  const topMat = makeFaceMat(topGrid, 0.7, 0.08);
  const bottomMat = makeFaceMat(bottomGrid, 0.85, 0.04);
  const cubeMaterials = [sideMat, sideMat, topMat, bottomMat, sideMat, sideMat];

  if (block.shape === 'cube') {
    const geo = new THREE.BoxGeometry(1.4, 1.4, 1.4);
    const mesh = new THREE.Mesh(geo, cubeMaterials);
    mesh.position.y = 0.7;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
  } else if (block.shape === 'slab') {
    const geo = new THREE.BoxGeometry(1.4, 0.7, 1.4);
    const mesh = new THREE.Mesh(geo, cubeMaterials);
    mesh.position.y = 0.35;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
  } else if (block.shape === 'stairs') {
    const base = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.7, 1.4), cubeMaterials);
    base.position.y = 0.35;
    base.castShadow = true;
    base.receiveShadow = true;
    const step = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.7, 0.7), cubeMaterials);
    step.position.set(0, 1.05, -0.35);
    step.castShadow = true;
    step.receiveShadow = true;
    group.add(base, step);
  } else if (block.shape === 'pillar') {
    const basePlinth = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.28, 1.4), cubeMaterials);
    basePlinth.position.y = 0.14;
    basePlinth.castShadow = true;
    const shaft = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.88, 1.06), cubeMaterials);
    shaft.position.y = 0.72;
    shaft.castShadow = true;
    const capital = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.28, 1.4), cubeMaterials);
    capital.position.y = 1.3;
    capital.castShadow = true;
    group.add(basePlinth, shaft, capital);
  } else if (block.shape === 'lantern') {
    const ironMat = new THREE.MeshStandardMaterial({
      color: '#393e4a',
      roughness: 0.4,
      metalness: 0.75,
      wireframe,
    });
    const base = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.14, 0.95), ironMat);
    base.position.y = 0.07;
    const core = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.84, 0.76), cubeMaterials);
    core.position.y = 0.56;
    core.castShadow = true;
    const cap = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.16, 0.96), ironMat);
    cap.position.y = 1.04;
    const topKnob = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.18, 0.42), ironMat);
    topKnob.position.y = 1.21;
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.04, 8, 16), ironMat);
    ring.position.y = 1.42;
    group.add(base, core, cap, topKnob, ring);
  }

  return group;
}

function buildItemGroup(item: CustomItem, wireframe: boolean): THREE.Group {
  const group = new THREE.Group();
  const voxelSize = 0.095;
  const depth = 0.12;
  const boxGeo = new THREE.BoxGeometry(voxelSize, voxelSize, depth);

  const colorBuckets = new Map<string, Array<[number, number]>>();
  for (let i = 0; i < 256; i++) {
    const hex = item.texture[i];
    if (!hex) continue;
    const x = i % 16;
    const y = Math.floor(i / 16);
    const list = colorBuckets.get(hex);
    if (list) list.push([x, y]);
    else colorBuckets.set(hex, [[x, y]]);
  }

  const itemHolder = new THREE.Group();
  const matrix = new THREE.Matrix4();

  colorBuckets.forEach((coords, hex) => {
    const mat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(hex),
      roughness: item.category === 'sword' || item.category === 'tool' ? 0.32 : 0.55,
      metalness: item.category === 'sword' || item.category === 'tool' ? 0.45 : 0.12,
      emissive: item.hasGlint ? new THREE.Color('#818cf8') : new THREE.Color('#000000'),
      emissiveIntensity: item.hasGlint ? 0.22 : 0,
      wireframe,
    });
    const inst = new THREE.InstancedMesh(boxGeo, mat, coords.length);
    coords.forEach(([x, y], idx) => {
      matrix.makeTranslation((x - 7.5) * voxelSize, (15 - y - 7.5) * voxelSize, 0);
      inst.setMatrixAt(idx, matrix);
    });
    inst.instanceMatrix.needsUpdate = true;
    inst.computeBoundingSphere();
    inst.castShadow = true;
    itemHolder.add(inst);
  });

  // Ground pedestal subtle rim + floating item height
  itemHolder.position.y = 1.02;
  itemHolder.name = 'floatingItem';
  group.add(itemHolder);

  return group;
}

interface MobRigRefs {
  root: THREE.Group;
  head?: THREE.Group;
  leftArm?: THREE.Group;
  rightArm?: THREE.Group;
  leftLeg?: THREE.Group;
  rightLeg?: THREE.Group;
  frontLeftLeg?: THREE.Group;
  frontRightLeg?: THREE.Group;
  body?: THREE.Group;
  isSlime?: boolean;
  isFlying?: boolean;
}

function buildMobGroup(
  mob: CustomMob,
  maxAniso: number,
  wireframe: boolean,
  selectedPart?: MobPartKey
): MobRigRefs {
  const root = new THREE.Group();
  const u = 0.095 * mob.scale; // Minecraft pixel unit -> 3D world unit

  const makePartMat = (key: MobPartKey, seed: number) => {
    const cfg = mob.parts[key];
    const canvas = createMobPartCanvas(cfg.color, cfg.pattern, seed);
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.magFilter = THREE.NearestFilter;
    tex.minFilter = THREE.NearestFilter;
    tex.generateMipmaps = false;
    tex.anisotropy = Math.min(4, maxAniso);
    const isCrystal = cfg.pattern === 'crystal';
    const isHighlighted = selectedPart === key;

    return new THREE.MeshStandardMaterial({
      map: tex,
      roughness: isCrystal ? 0.25 : 0.72,
      metalness: isCrystal ? 0.35 : 0.08,
      emissive: isHighlighted
        ? new THREE.Color('#22c55e')
        : isCrystal
        ? new THREE.Color(cfg.color)
        : new THREE.Color('#000000'),
      emissiveIntensity: isHighlighted ? 0.22 : isCrystal ? 0.25 : 0,
      wireframe,
    });
  };

  const headFaceTex = createPixelTexture(mob.headFaceTexture, maxAniso);
  const headFaceMat = new THREE.MeshStandardMaterial({
    map: headFaceTex,
    roughness: 0.65,
    metalness: 0.08,
    emissive: mob.eyeGlow ? new THREE.Color(mob.eyeColor) : new THREE.Color('#000000'),
    emissiveMap: mob.eyeGlow ? headFaceTex : null,
    emissiveIntensity: mob.eyeGlow ? 0.38 : 0,
    wireframe,
  });

  const headSideMat = makePartMat('head', 11);
  const bodyMat = makePartMat('body', 23);
  const armMat = makePartMat('arms', 37);
  const legMat = makePartMat('legs', 53);
  const accentMat = makePartMat('accent', 71);

  const headMats = [headSideMat, headSideMat, headSideMat, headSideMat, headFaceMat, headSideMat];

  const H = mob.parts.head;
  const B = mob.parts.body;
  const A = mob.parts.arms;
  const L = mob.parts.legs;
  const C = mob.parts.accent;

  const refs: MobRigRefs = { root };

  if (mob.archetype === 'slime') {
    refs.isSlime = true;
    const bodyGroup = new THREE.Group();
    const outerW = B.width * u;
    const outerH = B.height * u;
    const outerD = B.depth * u;

    const outerMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(B.color),
      roughness: 0.2,
      metalness: 0.05,
      transparent: true,
      opacity: 0.58,
      wireframe,
    });
    const outer = new THREE.Mesh(new THREE.BoxGeometry(outerW, outerH, outerD), outerMat);
    outer.position.y = outerH / 2;
    outer.castShadow = true;

    const inner = new THREE.Mesh(
      new THREE.BoxGeometry(outerW * 0.66, outerH * 0.66, outerD * 0.66),
      headMats
    );
    inner.position.y = outerH * 0.48;

    const core = new THREE.Mesh(
      new THREE.BoxGeometry(C.width * u * 0.6, C.height * u * 0.6, C.depth * u * 0.6),
      accentMat
    );
    core.position.set(0, outerH * 0.5, 0);

    bodyGroup.add(outer, inner, core);
    root.add(bodyGroup);
    refs.body = bodyGroup;
    return refs;
  }

  if (mob.archetype === 'quadruped') {
    const legH = L.height * u;
    const bodyH = B.height * u;
    const bodyW = B.width * u;
    const bodyD = B.depth * u * 1.45;

    const bodyGroup = new THREE.Group();
    const torso = new THREE.Mesh(new THREE.BoxGeometry(bodyW, bodyH, bodyD), bodyMat);
    torso.position.y = legH + bodyH / 2;
    torso.castShadow = true;
    bodyGroup.add(torso);

    const saddle = new THREE.Mesh(
      new THREE.BoxGeometry(bodyW + 0.06, C.height * u * 0.5, bodyD * 0.55),
      accentMat
    );
    saddle.position.y = legH + bodyH * 0.72;
    bodyGroup.add(saddle);

    const headGroup = new THREE.Group();
    headGroup.position.set(0, legH + bodyH * 0.75, bodyD / 2 + (H.depth * u) * 0.35);
    const headMesh = new THREE.Mesh(
      new THREE.BoxGeometry(H.width * u, H.height * u, H.depth * u),
      headMats
    );
    headMesh.castShadow = true;
    // Ears
    const earGeo = new THREE.BoxGeometry(H.width * u * 0.25, H.height * u * 0.32, H.depth * u * 0.2);
    const leftEar = new THREE.Mesh(earGeo, accentMat);
    leftEar.position.set(-H.width * u * 0.34, H.height * u * 0.55, 0);
    const rightEar = new THREE.Mesh(earGeo, accentMat);
    rightEar.position.set(H.width * u * 0.34, H.height * u * 0.55, 0);
    headGroup.add(headMesh, leftEar, rightEar);

    const makeLeg = (x: number, z: number) => {
      const g = new THREE.Group();
      g.position.set(x, legH, z);
      const m = new THREE.Mesh(new THREE.BoxGeometry(L.width * u, legH, L.depth * u), legMat);
      m.position.y = -legH / 2;
      m.castShadow = true;
      g.add(m);
      return g;
    };

    const lx = bodyW * 0.32;
    const lz = bodyD * 0.34;
    const fl = makeLeg(-lx, lz);
    const fr = makeLeg(lx, lz);
    const bl = makeLeg(-lx, -lz);
    const br = makeLeg(lx, -lz);

    root.add(bodyGroup, headGroup, fl, fr, bl, br);
    refs.body = bodyGroup;
    refs.head = headGroup;
    refs.frontLeftLeg = fl;
    refs.frontRightLeg = fr;
    refs.leftLeg = bl;
    refs.rightLeg = br;
    return refs;
  }

  if (mob.archetype === 'flying') {
    refs.isFlying = true;
    const bodyGroup = new THREE.Group();
    bodyGroup.position.y = 1.25;

    const torso = new THREE.Mesh(new THREE.BoxGeometry(B.width * u, B.height * u, B.depth * u), bodyMat);
    torso.castShadow = true;
    const core = new THREE.Mesh(
      new THREE.BoxGeometry(C.width * u, C.height * u, C.depth * u + 0.08),
      accentMat
    );
    core.position.z = B.depth * u * 0.3;

    const tail = new THREE.Mesh(new THREE.BoxGeometry(L.width * u, L.height * u, L.depth * u), legMat);
    tail.position.y = -(B.height * u) / 2 - (L.height * u) / 2;

    const headGroup = new THREE.Group();
    headGroup.position.y = (B.height * u) / 2 + (H.height * u) / 2 + 0.04;
    const headMesh = new THREE.Mesh(new THREE.BoxGeometry(H.width * u, H.height * u, H.depth * u), headMats);
    headMesh.castShadow = true;
    headGroup.add(headMesh);

    const leftWing = new THREE.Group();
    leftWing.position.set(-(B.width * u) / 2, 0.1, 0);
    const lwMesh = new THREE.Mesh(new THREE.BoxGeometry(A.width * u, A.height * u, A.depth * u), armMat);
    lwMesh.position.x = -(A.width * u) / 2;
    leftWing.add(lwMesh);

    const rightWing = new THREE.Group();
    rightWing.position.set((B.width * u) / 2, 0.1, 0);
    const rwMesh = new THREE.Mesh(new THREE.BoxGeometry(A.width * u, A.height * u, A.depth * u), armMat);
    rwMesh.position.x = (A.width * u) / 2;
    rightWing.add(rwMesh);

    bodyGroup.add(torso, core, tail, headGroup, leftWing, rightWing);
    root.add(bodyGroup);
    refs.body = bodyGroup;
    refs.head = headGroup;
    refs.leftArm = leftWing;
    refs.rightArm = rightWing;
    return refs;
  }

  // Biped & Golem articulated humanoid rig
  const legH = L.height * u;
  const bodyH = B.height * u;
  const bodyW = B.width * u;
  const bodyD = B.depth * u;
  const armH = A.height * u;
  const armW = A.width * u;

  const bodyGroup = new THREE.Group();
  const torso = new THREE.Mesh(new THREE.BoxGeometry(bodyW, bodyH, bodyD), bodyMat);
  torso.position.y = legH + bodyH / 2;
  torso.castShadow = true;
  bodyGroup.add(torso);

  // Glowing chest crystal / armor crest
  const chestCrest = new THREE.Mesh(
    new THREE.BoxGeometry(C.width * u, C.height * u, C.depth * u),
    accentMat
  );
  chestCrest.position.set(0, legH + bodyH * 0.56, bodyD / 2 + (C.depth * u) * 0.25);
  bodyGroup.add(chestCrest);

  if (mob.archetype === 'golem') {
    const pauldronGeo = new THREE.BoxGeometry(armW * 1.18, armW * 0.65, A.depth * u * 1.15);
    const lp = new THREE.Mesh(pauldronGeo, accentMat);
    lp.position.set(-(bodyW / 2 + armW / 2), legH + bodyH - 0.04, 0);
    const rp = new THREE.Mesh(pauldronGeo, accentMat);
    rp.position.set(bodyW / 2 + armW / 2, legH + bodyH - 0.04, 0);
    bodyGroup.add(lp, rp);
  }

  const headGroup = new THREE.Group();
  headGroup.position.set(0, legH + bodyH, 0);
  const headMesh = new THREE.Mesh(new THREE.BoxGeometry(H.width * u, H.height * u, H.depth * u), headMats);
  headMesh.position.y = (H.height * u) / 2;
  headMesh.castShadow = true;
  headGroup.add(headMesh);

  const leftArm = new THREE.Group();
  leftArm.position.set(-(bodyW / 2 + armW / 2 + 0.02), legH + bodyH - 0.14, 0);
  const laMesh = new THREE.Mesh(new THREE.BoxGeometry(armW, armH, A.depth * u), armMat);
  laMesh.position.y = -armH / 2 + 0.12;
  laMesh.castShadow = true;
  leftArm.add(laMesh);

  const rightArm = new THREE.Group();
  rightArm.position.set(bodyW / 2 + armW / 2 + 0.02, legH + bodyH - 0.14, 0);
  const raMesh = new THREE.Mesh(new THREE.BoxGeometry(armW, armH, A.depth * u), armMat);
  raMesh.position.y = -armH / 2 + 0.12;
  raMesh.castShadow = true;
  rightArm.add(raMesh);

  const legOffsetX = Math.max(L.width * u * 0.56, bodyW * 0.26);
  const leftLeg = new THREE.Group();
  leftLeg.position.set(-legOffsetX, legH, 0);
  const llMesh = new THREE.Mesh(new THREE.BoxGeometry(L.width * u, legH, L.depth * u), legMat);
  llMesh.position.y = -legH / 2;
  llMesh.castShadow = true;
  leftLeg.add(llMesh);

  const rightLeg = new THREE.Group();
  rightLeg.position.set(legOffsetX, legH, 0);
  const rlMesh = new THREE.Mesh(new THREE.BoxGeometry(L.width * u, legH, L.depth * u), legMat);
  rlMesh.position.y = -legH / 2;
  rlMesh.castShadow = true;
  rightLeg.add(rlMesh);

  root.add(bodyGroup, headGroup, leftArm, rightArm, leftLeg, rightLeg);
  refs.body = bodyGroup;
  refs.head = headGroup;
  refs.leftArm = leftArm;
  refs.rightArm = rightArm;
  refs.leftLeg = leftLeg;
  refs.rightLeg = rightLeg;

  return refs;
}

export const StudioViewport3D: React.FC<StudioViewport3DProps> = ({
  mode,
  block,
  item,
  mob,
  selectedMobPart,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const [turntable, setTurntable] = useState<boolean>(true);
  const [wireframe, setWireframe] = useState<boolean>(false);
  const [showHitbox, setShowHitbox] = useState<boolean>(false);
  const [dayLight, setDayLight] = useState<boolean>(true);
  const [mobAnim, setMobAnim] = useState<MobAnim>('walk');

  const sceneRef = useRef<THREE.Scene | null>(null);
  const subjectRootRef = useRef<THREE.Group | null>(null);
  const hitboxRef = useRef<THREE.Box3Helper | null>(null);
  const mobRigRef = useRef<MobRigRefs | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const keyLightRef = useRef<THREE.DirectionalLight | null>(null);
  const hemiLightRef = useRef<THREE.HemisphereLight | null>(null);

  const stateRef = useRef({ turntable, mobAnim, mode });
  stateRef.current = { turntable, mobAnim, mode };

  // Initialize Three.js once
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareGl();
    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#13161e');
    scene.fog = new THREE.Fog('#13161e', 10, 26);
    sceneRef.current = scene;

    const width = container.clientWidth || 500;
    const height = container.clientHeight || 400;

    const camera = new THREE.PerspectiveCamera(40, width / height, 0.1, 60);
    camera.position.set(3.2, 2.5, 3.8);
    cameraRef.current = camera;

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(renderer.domElement);
    rendererRef.current = renderer;

    // Studio environment reflection
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    pmrem.dispose();

    // 3-point warm/cool lighting rig
    const hemi = new THREE.HemisphereLight('#c7d9ff', '#1e222d', 0.9);
    scene.add(hemi);
    hemiLightRef.current = hemi;

    const key = new THREE.DirectionalLight('#fff3df', 1.65);
    key.position.set(4.5, 7, 4);
    key.castShadow = !isSoftwareGl;
    key.shadow.mapSize.set(1024, 1024);
    key.shadow.camera.near = 1;
    key.shadow.camera.far = 20;
    key.shadow.camera.left = -3.5;
    key.shadow.camera.right = 3.5;
    key.shadow.camera.top = 3.5;
    key.shadow.camera.bottom = -3.5;
    key.shadow.bias = -0.0005;
    key.shadow.normalBias = 0.02;
    scene.add(key);
    keyLightRef.current = key;

    const rim = new THREE.DirectionalLight('#60a5fa', 0.65);
    rim.position.set(-4, 3.5, -4);
    scene.add(rim);

    // Subtle architectural floor grid & soft contact shadow
    const gridHelper = new THREE.GridHelper(12, 12, '#2d3548', '#1d2230');
    gridHelper.position.y = 0;
    scene.add(gridHelper);

    const shadowPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(3.2, 3.2),
      new THREE.MeshBasicMaterial({
        map: createContactShadowTexture(),
        transparent: true,
        depthWrite: false,
        opacity: 0.7,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      })
    );
    shadowPlane.rotation.x = -Math.PI / 2;
    shadowPlane.position.y = 0.01;
    scene.add(shadowPlane);

    const subjectRoot = new THREE.Group();
    scene.add(subjectRoot);
    subjectRootRef.current = subjectRoot;

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(0, 0.9, 0);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.08;
    controls.minDistance = 1.6;
    controls.maxDistance = 12;
    controls.maxPolarAngle = Math.PI / 2 - 0.03;
    controls.update();
    controlsRef.current = controls;

    // Resize observer
    const resizeObserver = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const w = Math.max(100, entry.contentRect.width);
        const h = Math.max(100, entry.contentRect.height);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h);
      }
    });
    resizeObserver.observe(container);

    // Render loop with software-WebGL pacing
    let frameId = 0;
    let disposed = false;
    const clock = new THREE.Clock();
    let elapsed = 0;

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) return;
        const st = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (st === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    function tick() {
      if (disposed) return;
      const dt = Math.min(clock.getDelta(), 0.1);
      elapsed += dt;
      const { turntable: spin, mobAnim: anim, mode: currentMode } = stateRef.current;

      if (subjectRootRef.current && spin) {
        subjectRootRef.current.rotation.y += dt * 0.45;
      }

      // Floating animation for Items
      if (currentMode === 'item' && subjectRootRef.current) {
        const floating = subjectRootRef.current.getObjectByName('floatingItem');
        if (floating) {
          floating.position.y = 1.02 + Math.sin(elapsed * 2.2) * 0.08;
        }
      }

      // Articulated Mob Animations
      const rig = mobRigRef.current;
      if (currentMode === 'mob' && rig && anim !== 'static') {
        if (rig.isSlime && rig.body) {
          const bounce = Math.abs(Math.sin(elapsed * (anim === 'walk' ? 4.2 : 2.1)));
          rig.body.position.y = bounce * (anim === 'walk' ? 0.5 : 0.12);
          rig.body.scale.set(1 + (1 - bounce) * 0.12, 1 - (1 - bounce) * 0.14, 1 + (1 - bounce) * 0.12);
        } else if (rig.isFlying && rig.body) {
          rig.body.position.y = 1.25 + Math.sin(elapsed * 3.0) * 0.18;
          const flap = Math.sin(elapsed * (anim === 'attack' ? 14 : 7)) * 0.55;
          if (rig.leftArm) rig.leftArm.rotation.z = flap;
          if (rig.rightArm) rig.rightArm.rotation.z = -flap;
        } else if (anim === 'walk') {
          const swing = Math.sin(elapsed * 6.0) * 0.65;
          if (rig.leftLeg) rig.leftLeg.rotation.x = swing;
          if (rig.rightLeg) rig.rightLeg.rotation.x = -swing;
          if (rig.frontLeftLeg) rig.frontLeftLeg.rotation.x = -swing;
          if (rig.frontRightLeg) rig.frontRightLeg.rotation.x = swing;
          if (rig.leftArm) rig.leftArm.rotation.x = -swing * 0.85;
          if (rig.rightArm) rig.rightArm.rotation.x = swing * 0.85;
          if (rig.head) rig.head.rotation.y = Math.sin(elapsed * 1.5) * 0.18;
        } else if (anim === 'attack') {
          const strike = Math.sin(elapsed * 8.5);
          if (rig.leftArm) rig.leftArm.rotation.x = -1.35 + strike * 0.65;
          if (rig.rightArm) rig.rightArm.rotation.x = -1.35 + strike * 0.65;
          if (rig.head) rig.head.rotation.x = 0.12 + strike * 0.1;
          if (rig.leftLeg) rig.leftLeg.rotation.x = 0;
          if (rig.rightLeg) rig.rightLeg.rotation.x = 0;
        } else if (anim === 'idle') {
          const breath = Math.sin(elapsed * 2.2) * 0.08;
          if (rig.leftArm) rig.leftArm.rotation.z = -0.06 - Math.abs(breath);
          if (rig.rightArm) rig.rightArm.rotation.z = 0.06 + Math.abs(breath);
          if (rig.leftArm) rig.leftArm.rotation.x = 0;
          if (rig.rightArm) rig.rightArm.rotation.x = 0;
          if (rig.leftLeg) rig.leftLeg.rotation.x = 0;
          if (rig.rightLeg) rig.rightLeg.rotation.x = 0;
          if (rig.head) rig.head.rotation.y = Math.sin(elapsed * 1.2) * 0.28;
        }
      }

      controls.update();
      renderer.render(scene, camera);
      if (isSoftwareGl) afterDraw(tick);
      else frameId = requestAnimationFrame(tick);
    }

    tick();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      resizeObserver.disconnect();
      controls.dispose();
      envTex.dispose();
      disposeObject3D(scene);
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  // Update lighting day/night toggle
  useEffect(() => {
    if (!sceneRef.current || !keyLightRef.current || !hemiLightRef.current) return;
    if (dayLight) {
      sceneRef.current.background = new THREE.Color('#13161e');
      sceneRef.current.fog = new THREE.Fog('#13161e', 10, 26);
      keyLightRef.current.intensity = 1.65;
      hemiLightRef.current.intensity = 0.9;
    } else {
      sceneRef.current.background = new THREE.Color('#090b10');
      sceneRef.current.fog = new THREE.Fog('#090b10', 8, 22);
      keyLightRef.current.intensity = 0.35;
      hemiLightRef.current.intensity = 0.28;
    }
  }, [dayLight]);

  // Rebuild subject mesh when active asset changes
  useEffect(() => {
    const subjectRoot = subjectRootRef.current;
    const scene = sceneRef.current;
    const renderer = rendererRef.current;
    if (!subjectRoot || !scene || !renderer) return;

    while (subjectRoot.children.length > 0) {
      const child = subjectRoot.children[0];
      subjectRoot.remove(child);
      disposeObject3D(child);
    }
    if (hitboxRef.current) {
      scene.remove(hitboxRef.current);
      hitboxRef.current.dispose();
      hitboxRef.current = null;
    }
    mobRigRef.current = null;

    const maxAniso = renderer.capabilities.getMaxAnisotropy();

    if (mode === 'block' && block) {
      const g = buildBlockGroup(block, maxAniso, wireframe);
      subjectRoot.add(g);
    } else if (mode === 'item' && item) {
      const g = buildItemGroup(item, wireframe);
      subjectRoot.add(g);
    } else if (mode === 'mob' && mob) {
      const rig = buildMobGroup(mob, maxAniso, wireframe, selectedMobPart);
      mobRigRef.current = rig;
      subjectRoot.add(rig.root);
    }

    if (showHitbox && subjectRoot.children.length > 0) {
      const box = new THREE.Box3().setFromObject(subjectRoot);
      const helper = new THREE.Box3Helper(box, new THREE.Color('#22c55e'));
      scene.add(helper);
      hitboxRef.current = helper;
    }
  }, [mode, block, item, mob, wireframe, showHitbox, selectedMobPart]);

  // Reset camera nicely when switching asset mode
  const resetCamera = () => {
    if (!cameraRef.current || !controlsRef.current) return;
    if (mode === 'mob') {
      cameraRef.current.position.set(3.8, 2.8, 4.4);
      controlsRef.current.target.set(0, 1.25, 0);
    } else {
      cameraRef.current.position.set(2.8, 2.2, 3.2);
      controlsRef.current.target.set(0, 0.85, 0);
    }
    controlsRef.current.update();
  };

  useEffect(() => {
    resetCamera();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode]);

  return (
    <div className="relative w-full h-full min-h-[280px] rounded-xl overflow-hidden border border-[#252A36] bg-[#13161E]">
      {/* Dedicated isolated mount container for WebGL */}
      <div ref={containerRef} className="w-full h-full" />

      {/* Minimal top-left orientation cue */}
      <div className="pointer-events-none absolute top-3 left-3 flex items-center gap-2 text-[11px] font-medium text-slate-400">
        <span>3D Studio Preview</span>
        <span aria-hidden="true">·</span>
        <span>Drag to orbit · Scroll to zoom</span>
      </div>

      {/* Compact solid bottom dock (no backdrop-blur over WebGL) */}
      <div className="absolute bottom-3 left-1/2 -translate-x-1/2 flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#161A23]/95 border border-[#2B3242] max-w-[94%]">
        <button
          type="button"
          onClick={() => setTurntable((v) => !v)}
          title={turntable ? 'Pause turntable' : 'Spin turntable'}
          className={`flex items-center gap-1 px-2 py-1 rounded text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 ${
            turntable ? 'bg-emerald-600/20 text-emerald-300' : 'text-slate-400 hover:text-slate-100'
          }`}
        >
          {turntable ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
          <span>Spin</span>
        </button>

        <button
          type="button"
          onClick={() => setDayLight((v) => !v)}
          title="Toggle Day / Night light preview"
          className={`flex items-center gap-1 px-2 py-1 rounded text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 ${
            !dayLight ? 'bg-amber-500/20 text-amber-300' : 'text-slate-400 hover:text-slate-100'
          }`}
        >
          <Sun className="w-3 h-3" />
          <span>{dayLight ? 'Day' : 'Night'}</span>
        </button>

        <button
          type="button"
          onClick={() => setWireframe((v) => !v)}
          title="Toggle Wireframe"
          className={`flex items-center gap-1 px-2 py-1 rounded text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 ${
            wireframe ? 'bg-emerald-600/20 text-emerald-300' : 'text-slate-400 hover:text-slate-100'
          }`}
        >
          <Box className="w-3 h-3" />
          <span>Wire</span>
        </button>

        <button
          type="button"
          onClick={() => setShowHitbox((v) => !v)}
          title="Toggle Hitbox Bounds"
          className={`flex items-center gap-1 px-2 py-1 rounded text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 ${
            showHitbox ? 'bg-emerald-600/20 text-emerald-300' : 'text-slate-400 hover:text-slate-100'
          }`}
        >
          <Eye className="w-3 h-3" />
          <span>Hitbox</span>
        </button>

        {mode === 'mob' && (
          <div className="flex items-center gap-0.5 pl-1.5 ml-1 border-l border-[#2B3242]">
            {(['idle', 'walk', 'attack', 'static'] as MobAnim[]).map((anim) => (
              <button
                key={anim}
                type="button"
                onClick={() => setMobAnim(anim)}
                className={`px-2 py-1 rounded text-[11px] font-medium capitalize transition-colors whitespace-nowrap shrink-0 ${
                  mobAnim === anim
                    ? 'bg-emerald-600 text-white'
                    : 'text-slate-400 hover:text-slate-100'
                }`}
              >
                {anim}
              </button>
            ))}
          </div>
        )}

        <button
          type="button"
          onClick={resetCamera}
          title="Reset camera"
          className="p-1 ml-0.5 rounded text-slate-400 hover:text-slate-100 hover:bg-[#232938] transition-colors shrink-0"
        >
          <RotateCcw className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
};
