import React, { useCallback, useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { Pause, Play, RotateCcw, Volume2, VolumeX, Zap } from 'lucide-react';
import { CustomEffect, CustomItem, EffectSound, SlashPixelStyle, SwingEasing } from '../types/mod';

interface VfxViewport3DProps {
  effect: CustomEffect;
  linkedItem?: CustomItem;
  onProgressChange?: (progress: number) => void;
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

function evaluateEasing(t: number, easing: SwingEasing): number {
  const x = Math.max(0, Math.min(1, t));
  if (easing === 'snap_out') return 1 - Math.pow(1 - x, 3.4);
  if (easing === 'heavy_windup') return x < 0.35 ? (x / 0.35) * 0.14 : 0.14 + Math.pow((x - 0.35) / 0.65, 2.2) * 0.86;
  if (easing === 'whip') return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
  return x;
}

/** Procedurally paints the 3D slash ribbon texture (pixel crescent, smooth arc, lightning, or runic) */
function createSlashTexture(
  startHex: string,
  endHex: string,
  style: SlashPixelStyle
): THREE.CanvasTexture {
  const w = 128;
  const h = 32;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, w, h);

  // Horizontal = sweep tail (0) to leading blade edge (1); Vertical = inner edge (0) to outer blade tip (1)
  for (let x = 0; x < w; x++) {
    const u = x / (w - 1); // 0 tail -> 1 leading edge
    const tailFade = Math.pow(u, 1.35) * (u > 0.94 ? (1 - u) / 0.06 : 1);

    for (let y = 0; y < h; y++) {
      const v = y / (h - 1); // 0 inner -> 1 outer
      let alpha = 0;

      if (style === 'voxel_crescent') {
        const qx = Math.floor(x / 4) * 4 / w;
        const qy = Math.floor(y / 2) * 2 / h;
        const crescentWidth = Math.sin(qx * Math.PI) * 0.95;
        if (qy > 1 - crescentWidth) {
          const edgeBright = qy > 0.78 ? 1.0 : 0.65;
          alpha = tailFade * edgeBright;
        }
      } else if (style === 'jagged_lightning') {
        const bolt = 0.5 + Math.sin(u * 26) * 0.22 + Math.cos(u * 53) * 0.14;
        const dist = Math.abs(v - bolt);
        if (dist < 0.24) {
          alpha = tailFade * (1 - dist / 0.24);
        }
      } else if (style === 'runic_ribbon') {
        const band = v > 0.22 && v < 0.92 ? 1 : 0;
        const runeGap = Math.floor(x / 8) % 2 === 0 && v > 0.42 && v < 0.68 ? 0.35 : 1;
        alpha = band * tailFade * runeGap;
      } else {
        // smooth_arc
        const crescent = Math.sin(u * Math.PI);
        const edge = Math.max(0, 1 - Math.abs(v - 0.72) / (0.35 + crescent * 0.38));
        alpha = tailFade * edge;
      }

      if (alpha > 0.04) {
        const isHotEdge = v > 0.76 && u > 0.55;
        ctx.fillStyle = isHotEdge ? '#ffffff' : v > 0.48 ? startHex : endHex;
        ctx.globalAlpha = Math.min(1, alpha);
        ctx.fillRect(x, y, 1, 1);
      }
    }
  }
  ctx.globalAlpha = 1;

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.magFilter = style === 'voxel_crescent' ? THREE.NearestFilter : THREE.LinearFilter;
  tex.minFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

/** Builds a curved horizontal arc ribbon mesh spanning angleDeg around origin */
function createSlashRibbonGeometry(
  radius: number,
  thickness: number,
  angleDeg: number,
  segments = 36
): THREE.BufferGeometry {
  const geo = new THREE.BufferGeometry();
  const angleRad = THREE.MathUtils.degToRad(Math.max(25, Math.min(355, angleDeg)));
  const innerR = Math.max(0.25, radius - thickness);
  const outerR = radius;

  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const theta = -angleRad / 2 + t * angleRad;
    const sin = Math.sin(theta);
    const cos = Math.cos(theta);

    // Inner vertex (v=0) and Outer vertex (v=1)
    positions.push(sin * innerR, 0, -cos * innerR);
    uvs.push(t, 0);

    positions.push(sin * outerR, 0, -cos * outerR);
    uvs.push(t, 1);

    if (i < segments) {
      const a = i * 2;
      const b = a + 1;
      const c = a + 2;
      const d = a + 3;
      indices.push(a, b, c, b, d, c);
    }
  }

  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/** Builds a compact 3D voxel weapon mesh from a CustomItem's 16x16 pixel grid */
function buildHeldWeaponGroup(item?: CustomItem): THREE.Group {
  const group = new THREE.Group();
  const s = 0.055;
  const boxGeo = new THREE.BoxGeometry(s, s, 0.065);
  const matCache = new Map<string, THREE.MeshStandardMaterial>();

  if (item && item.texture.some(Boolean)) {
    const buckets = new Map<string, Array<[number, number]>>();
    for (let i = 0; i < 256; i++) {
      const hex = item.texture[i];
      if (!hex) continue;
      const x = i % 16;
      const y = Math.floor(i / 16);
      const arr = buckets.get(hex);
      if (arr) arr.push([x, y]);
      else buckets.set(hex, [[x, y]]);
    }
    const m4 = new THREE.Matrix4();
    buckets.forEach((coords, hex) => {
      let mat = matCache.get(hex);
      if (!mat) {
        mat = new THREE.MeshStandardMaterial({
          color: new THREE.Color(hex),
          roughness: 0.35,
          metalness: 0.45,
        });
        matCache.set(hex, mat);
      }
      const inst = new THREE.InstancedMesh(boxGeo, mat, coords.length);
      coords.forEach(([x, y], idx) => {
        m4.makeTranslation((x - 2) * s, (14 - y) * s, 0);
        inst.setMatrixAt(idx, m4);
      });
      inst.instanceMatrix.needsUpdate = true;
      inst.computeBoundingSphere();
      group.add(inst);
    });
    group.rotation.y = Math.PI / 2;
    group.rotation.z = -Math.PI / 4;
    group.position.set(0, -0.58, -0.18);
  } else {
    // Fallback crisp cyan blade
    const blade = new THREE.Mesh(
      new THREE.BoxGeometry(0.08, 1.05, 0.14),
      new THREE.MeshStandardMaterial({ color: '#2dd4bf', roughness: 0.3, metalness: 0.55 })
    );
    blade.position.set(0, -0.62, -0.45);
    blade.rotation.x = -Math.PI / 2.2;
    group.add(blade);
  }
  return group;
}

/** Synthesizes crisp Web Audio combat sound effects without external audio files */
function playSynthesizedCombatSfx(sound: EffectSound) {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    // White noise buffer for whoosh/impact
    const bufLen = Math.floor(ctx.sampleRate * 0.35);
    const noiseBuf = ctx.createBuffer(1, bufLen, ctx.sampleRate);
    const ch = noiseBuf.getChannelData(0);
    for (let i = 0; i < bufLen; i++) ch[i] = Math.random() * 2 - 1;

    const noise = ctx.createBufferSource();
    noise.buffer = noiseBuf;
    const filter = ctx.createBiquadFilter();
    const nGain = ctx.createGain();

    if (sound === 'sweep_blade' || sound === 'blaze_whoosh') {
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(sound === 'blaze_whoosh' ? 420 : 1200, now);
      filter.frequency.exponentialRampToValueAtTime(240, now + 0.22);
      nGain.gain.setValueAtTime(0.24, now);
      nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
      noise.connect(filter).connect(nGain).connect(ctx.destination);
      noise.start(now);
      noise.stop(now + 0.25);
    } else if (sound === 'heavy_anvil' || sound === 'thunder_crack') {
      const osc = ctx.createOscillator();
      const oGain = ctx.createGain();
      osc.type = sound === 'heavy_anvil' ? 'triangle' : 'sawtooth';
      osc.frequency.setValueAtTime(sound === 'heavy_anvil' ? 210 : 130, now);
      osc.frequency.exponentialRampToValueAtTime(42, now + 0.28);
      oGain.gain.setValueAtTime(0.28, now);
      oGain.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
      osc.connect(oGain).connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.32);

      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(1800, now);
      nGain.gain.setValueAtTime(0.22, now);
      nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
      noise.connect(filter).connect(nGain).connect(ctx.destination);
      noise.start(now);
      noise.stop(now + 0.28);
    } else {
      // amethyst_chime / warden_sonic
      const osc = ctx.createOscillator();
      const oGain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(sound === 'amethyst_chime' ? 880 : 160, now);
      osc.frequency.exponentialRampToValueAtTime(sound === 'amethyst_chime' ? 1480 : 520, now + 0.26);
      oGain.gain.setValueAtTime(0.22, now);
      oGain.gain.exponentialRampToValueAtTime(0.001, now + 0.32);
      osc.connect(oGain).connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.34);
    }

    window.setTimeout(() => ctx.close(), 500);
  } catch {
    // Ignore audio policy restrictions
  }
}

interface ParticleSeed {
  vx: number;
  vy: number;
  vz: number;
  rx: number;
  ry: number;
  scaleJitter: number;
}

// Reusable math objects outside render loop (zero GC churn)
const _mat4 = new THREE.Matrix4();
const _pos = new THREE.Vector3();
const _quat = new THREE.Quaternion();
const _euler = new THREE.Euler();
const _scale = new THREE.Vector3();

export const VfxViewport3D: React.FC<VfxViewport3DProps> = ({
  effect,
  linkedItem,
  onProgressChange,
}) => {
  const mountRef = useRef<HTMLDivElement>(null);
  const [autoLoop, setAutoLoop] = useState(true);
  const [speedMult, setSpeedMult] = useState<number>(1);
  const [soundEnabled, setSoundEnabled] = useState<boolean>(false);
  const [manualScrub, setManualScrub] = useState<number | null>(null);
  const [displayProgress, setDisplayProgress] = useState<number>(0);

  const effectRef = useRef(effect);
  effectRef.current = effect;
  const controlsStateRef = useRef({ autoLoop, speedMult, soundEnabled, manualScrub });
  controlsStateRef.current = { autoLoop, speedMult, soundEnabled, manualScrub };
  const onProgressRef = useRef(onProgressChange);
  onProgressRef.current = onProgressChange;

  const sceneRef = useRef<THREE.Scene | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const orbitRef = useRef<OrbitControls | null>(null);

  // Dynamic rig references updated on effect / item changes
  const wielderArmRef = useRef<THREE.Group | null>(null);
  const wielderBodyRef = useRef<THREE.Group | null>(null);
  const weaponSlotRef = useRef<THREE.Group | null>(null);
  const dummyGroupRef = useRef<THREE.Group | null>(null);
  const dummyMatRef = useRef<THREE.MeshStandardMaterial | null>(null);

  const slashRootRef = useRef<THREE.Group | null>(null);
  const slashMeshARef = useRef<THREE.Mesh | null>(null);
  const slashMeshBRef = useRef<THREE.Mesh | null>(null);
  const impactRootRef = useRef<THREE.Group | null>(null);
  const particleMeshRef = useRef<THREE.InstancedMesh | null>(null);
  const particleSeedsRef = useRef<ParticleSeed[]>([]);

  // Animation clock state
  const cycleTimeRef = useRef<number>(0);
  const hitStopRemainRef = useRef<number>(0);
  const impactedThisCycleRef = useRef<boolean>(false);

  const triggerSlash = useCallback(() => {
    setManualScrub(null);
    cycleTimeRef.current = 0;
    hitStopRemainRef.current = 0;
    impactedThisCycleRef.current = false;
    if (controlsStateRef.current.soundEnabled) {
      playSynthesizedCombatSfx(effectRef.current.soundEffect);
    }
  }, []);

  // Spacebar triggers slash cleanly when not typing in an input
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Space' && !(e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLSelectElement)) {
        e.preventDefault();
        triggerSlash();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [triggerSlash]);

  // Initialize Three.js Combat VFX Arena once
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareGl();
    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#10131a');
    scene.fog = new THREE.Fog('#10131a', 11, 28);
    sceneRef.current = scene;

    const w = container.clientWidth || 640;
    const h = container.clientHeight || 360;
    const camera = new THREE.PerspectiveCamera(42, w / h, 0.1, 60);
    camera.position.set(4.1, 2.7, 3.6);
    cameraRef.current = camera;

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setSize(w, h);
    renderer.shadowMap.enabled = !isSoftwareGl;
    container.appendChild(renderer.domElement);

    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    pmrem.dispose();

    scene.add(new THREE.HemisphereLight('#c4d8ff', '#171b26', 0.85));
    const key = new THREE.DirectionalLight('#fff2dd', 1.4);
    key.position.set(5, 8, 5);
    key.castShadow = !isSoftwareGl;
    scene.add(key);
    const rim = new THREE.DirectionalLight('#38bdf8', 0.55);
    rim.position.set(-5, 4, -4);
    scene.add(rim);

    // Arena floor grid + subtle combat circle
    const grid = new THREE.GridHelper(14, 14, '#293246', '#191e2b');
    scene.add(grid);

    const arenaRing = new THREE.Mesh(
      new THREE.RingGeometry(2.6, 2.68, 48),
      new THREE.MeshBasicMaterial({ color: '#273145', side: THREE.DoubleSide })
    );
    arenaRing.rotation.x = -Math.PI / 2;
    arenaRing.position.y = 0.015;
    scene.add(arenaRing);

    // 1. Articulated Minecraft Wielder Rig (standing at z = +0.95, facing -Z toward target)
    const wielder = new THREE.Group();
    wielder.position.set(0, 0, 0.95);
    const darkArmor = new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.72, metalness: 0.15 });
    const trimMat = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.65, metalness: 0.25 });
    const skinMat = new THREE.MeshStandardMaterial({ color: '#d6a482', roughness: 0.78 });

    const leftLeg = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.84, 0.28), trimMat);
    leftLeg.position.set(-0.16, 0.42, 0);
    const rightLeg = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.84, 0.28), trimMat);
    rightLeg.position.set(0.16, 0.42, 0);
    wielder.add(leftLeg, rightLeg);

    const upperBody = new THREE.Group();
    upperBody.position.set(0, 0.84, 0);
    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.82, 0.34), darkArmor);
    torso.position.y = 0.41;
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.54, 0.54), skinMat);
    head.position.y = 1.09;
    const visor = new THREE.Mesh(
      new THREE.BoxGeometry(0.56, 0.14, 0.1),
      new THREE.MeshStandardMaterial({ color: '#10b981', emissive: '#10b981', emissiveIntensity: 0.5 })
    );
    visor.position.set(0, 1.12, -0.25);

    const leftArm = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.78, 0.24), darkArmor);
    leftArm.position.set(-0.44, 0.44, 0);

    const rightArmPivot = new THREE.Group();
    rightArmPivot.position.set(0.44, 0.74, 0);
    const rightArmMesh = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.78, 0.24), darkArmor);
    rightArmMesh.position.y = -0.34;
    const weaponSlot = new THREE.Group();
    rightArmPivot.add(rightArmMesh, weaponSlot);

    upperBody.add(torso, head, visor, leftArm, rightArmPivot);
    wielder.add(upperBody);
    scene.add(wielder);
    wielderBodyRef.current = upperBody;
    wielderArmRef.current = rightArmPivot;
    weaponSlotRef.current = weaponSlot;

    // 2. Combat Target Training Dummy (standing at z = -1.15)
    const dummy = new THREE.Group();
    dummy.position.set(0, 0, -1.15);
    const postMat = new THREE.MeshStandardMaterial({ color: '#6b4c35', roughness: 0.85 });
    const dummyBodyMat = new THREE.MeshStandardMaterial({ color: '#94a3b8', roughness: 0.65, metalness: 0.15 });
    dummyMatRef.current = dummyBodyMat;

    const standBase = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.1, 0.85), postMat);
    standBase.position.y = 0.05;
    const pole = new THREE.Mesh(new THREE.BoxGeometry(0.16, 1.5, 0.16), postMat);
    pole.position.y = 0.8;
    const dummyTorso = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.88, 0.42), dummyBodyMat);
    dummyTorso.position.y = 1.24;
    const dummyCross = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.16, 0.16), postMat);
    dummyCross.position.y = 1.5;
    const dummyHead = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.52, 0.52), dummyBodyMat);
    dummyHead.position.y = 1.96;
    dummy.add(standBase, pole, dummyTorso, dummyCross, dummyHead);
    scene.add(dummy);
    dummyGroupRef.current = dummy;

    // 3. Slash Ribbon Root & Impact Burst Root
    const slashRoot = new THREE.Group();
    slashRoot.position.set(0, 1.35, 0.55);
    scene.add(slashRoot);
    slashRootRef.current = slashRoot;

    const impactRoot = new THREE.Group();
    impactRoot.position.set(0, 1.28, -1.05);
    scene.add(impactRoot);
    impactRootRef.current = impactRoot;

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(0, 1.15, -0.15);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.08;
    controls.minDistance = 2.2;
    controls.maxDistance = 12;
    controls.maxPolarAngle = Math.PI / 2 - 0.02;
    controls.update();
    orbitRef.current = controls;

    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const nw = Math.max(120, entry.contentRect.width);
        const nh = Math.max(120, entry.contentRect.height);
        camera.aspect = nw / nh;
        camera.updateProjectionMatrix();
        renderer.setSize(nw, nh);
      }
    });
    ro.observe(container);

    let frameId = 0;
    let disposed = false;
    const clock = new THREE.Clock();
    let uiThrottle = 0;

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) return;
        const st = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (st === gl.UNSIGNALED) frameId = window.setTimeout(poll, 5);
        else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    function applyPoseAndVfx(normT: number, fx: CustomEffect) {
      const impactPoint = 0.42;
      const slashEnd = 0.72;

      // 1. Wielder Arm & Body Swing Animation
      const arm = wielderArmRef.current;
      const body = wielderBodyRef.current;
      if (arm && body) {
        if (normT < 0.2) {
          // Wind-up phase
          const wProg = normT / 0.2;
          if (fx.swingStyle === 'overhead_chop') {
            arm.rotation.set(2.55 * wProg, 0, -0.15 * wProg);
            body.rotation.set(-0.18 * wProg, 0, 0);
          } else if (fx.swingStyle === 'thrust_lunge') {
            arm.rotation.set(0.8 * wProg, 0, 0);
            body.position.z = 0.16 * wProg;
          } else {
            const dir = fx.swingStyle === 'diagonal_left' ? -1 : 1;
            arm.rotation.set(1.4 * wProg, -0.9 * dir * wProg, 0.55 * dir * wProg);
            body.rotation.set(0, -0.45 * dir * wProg, 0);
          }
        } else if (normT <= slashEnd) {
          // Active Swing Sweep
          const raw = (normT - 0.2) / (slashEnd - 0.2);
          const eased = evaluateEasing(raw, fx.easing);
          if (fx.swingStyle === 'overhead_chop') {
            arm.rotation.set(2.55 - eased * 3.85, 0, -0.15 + eased * 0.2);
            body.rotation.set(-0.18 + eased * 0.46, 0, 0);
            body.position.z = -0.14 * eased;
          } else if (fx.swingStyle === 'thrust_lunge') {
            arm.rotation.set(1.55, 0, 0);
            body.rotation.set(0.14 * eased, 0, 0);
            body.position.z = 0.16 - eased * 0.65;
          } else if (fx.swingStyle === 'horizontal_sweep' && fx.arcAngle > 240) {
            arm.rotation.set(1.5, 0, 1.2);
            body.rotation.set(0, eased * Math.PI * 2, 0);
            body.position.z = 0;
          } else {
            const dir = fx.swingStyle === 'diagonal_left' ? -1 : 1;
            arm.rotation.set(1.4 - eased * 1.1, (-0.9 + eased * 2.1) * dir, (0.55 - eased * 1.2) * dir);
            body.rotation.set(0.08 * eased, (-0.45 + eased * 1.05) * dir, 0);
            body.position.z = -0.12 * Math.sin(eased * Math.PI);
          }
        } else {
          // Recovery back to combat ready stance
          const rec = (normT - slashEnd) / (1 - slashEnd);
          const damp = 1 - rec;
          arm.rotation.set(
            arm.rotation.x * damp + 0.42 * rec,
            arm.rotation.y * damp,
            arm.rotation.z * damp - 0.06 * rec
          );
          body.rotation.y *= damp;
          body.rotation.x *= damp;
          body.position.z *= damp;
        }
      }

      // 2. 3D Slash Crescent Ribbon visibility, sweep, and fade
      const slashRoot = slashRootRef.current;
      const slashA = slashMeshARef.current;
      const slashB = slashMeshBRef.current;
      if (slashRoot && slashA) {
        const activeSlash = normT >= 0.22 && normT <= 0.78;
        slashRoot.visible = activeSlash;
        if (activeSlash) {
          const sProg = (normT - 0.22) / (0.78 - 0.22);
          const eased = evaluateEasing(sProg, fx.easing);
          const opacity = sProg < 0.18 ? sProg / 0.18 : Math.max(0, 1 - (sProg - 0.18) / 0.82);

          // Tilt slash plane according to swing style
          if (fx.swingStyle === 'diagonal_right') slashRoot.rotation.set(0.1, 0, -0.52);
          else if (fx.swingStyle === 'diagonal_left') slashRoot.rotation.set(0.1, 0, 0.52);
          else if (fx.swingStyle === 'overhead_chop') slashRoot.rotation.set(0, 0, Math.PI / 2);
          else if (fx.swingStyle === 'thrust_lunge') slashRoot.rotation.set(0, 0, 0);
          else slashRoot.rotation.set(0, 0, 0);

          const sweepSpin = (eased - 0.5) * THREE.MathUtils.degToRad(Math.min(180, fx.arcAngle * 0.55));
          slashA.rotation.y = fx.swingStyle === 'diagonal_left' ? -sweepSpin : sweepSpin;
          const sc = 0.75 + eased * 0.35;
          slashA.scale.set(sc, 1, sc);
          (slashA.material as THREE.MeshBasicMaterial).opacity = opacity * Math.min(1, fx.glowIntensity * 0.75);

          if (slashB) {
            slashB.visible = fx.swingStyle === 'double_cross';
            if (slashB.visible) {
              slashB.rotation.z = 1.05;
              slashB.rotation.y = -sweepSpin;
              slashB.scale.set(sc, 1, sc);
              (slashB.material as THREE.MeshBasicMaterial).opacity =
                opacity * Math.min(1, fx.glowIntensity * 0.75);
            }
          }
        }
      }

      // 3. Target Dummy Hit Flash & Recoil + Impact Burst Mesh
      const dummy = dummyGroupRef.current;
      const dummyMat = dummyMatRef.current;
      const impactRoot = impactRootRef.current;
      const postImpact = normT >= impactPoint;
      const impT = postImpact ? Math.min(1, (normT - impactPoint) / (1 - impactPoint)) : 0;

      if (dummy && dummyMat) {
        if (postImpact && impT < 0.45) {
          const hitCurve = Math.sin((impT / 0.45) * Math.PI);
          dummy.rotation.x = -0.26 * hitCurve * Math.min(1.6, 0.6 + fx.knockback * 0.45);
          dummy.position.z = -1.15 - 0.22 * hitCurve * Math.min(1.8, fx.knockback);
          dummyMat.emissive.set(fx.impactColor);
          dummyMat.emissiveIntensity = hitCurve * 0.85;
        } else {
          dummy.rotation.x = 0;
          dummy.position.z = -1.15;
          dummyMat.emissive.set('#000000');
          dummyMat.emissiveIntensity = 0;
        }
      }

      if (impactRoot) {
        impactRoot.visible = postImpact && impT < 0.72;
        if (impactRoot.visible) {
          const life = impT / 0.72;
          const expand =
            fx.impactType === 'void_implosion'
              ? fx.impactScale * (1.25 - life * 0.85)
              : fx.impactScale * (0.25 + Math.pow(life, 0.55) * 1.15);
          impactRoot.scale.setScalar(Math.max(0.05, expand));
          impactRoot.position.y = fx.impactType === 'ground_crater' ? 0.08 : 1.28;
          impactRoot.traverse((child) => {
            if (child instanceof THREE.Mesh) {
              (child.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 1 - life);
            }
          });
        }
      }

      // 4. Instanced 3D Particle Physics Burst
      const pMesh = particleMeshRef.current;
      const seeds = particleSeedsRef.current;
      if (pMesh) {
        pMesh.visible = postImpact && impT < 0.96;
        if (pMesh.visible) {
          const elapsedSec = impT * 0.75;
          const count = Math.min(seeds.length, fx.particleCount);
          const baseOriginY = fx.impactType === 'ground_crater' ? 0.2 : 1.28;
          for (let i = 0; i < count; i++) {
            const sd = seeds[i];
            const drag = 1 - Math.min(0.65, elapsedSec * 0.55);
            const px = sd.vx * fx.particleSpeed * elapsedSec * drag;
            const py =
              baseOriginY +
              sd.vy * fx.particleSpeed * elapsedSec * drag -
              0.5 * fx.particleGravity * 5.2 * elapsedSec * elapsedSec;
            const pz = -1.05 + sd.vz * fx.particleSpeed * elapsedSec * drag;

            const shrink = Math.max(0.001, (1 - impT) * fx.particleSize * sd.scaleJitter);
            _pos.set(px, Math.max(0.04, py), pz);
            _euler.set(sd.rx * elapsedSec * 5, sd.ry * elapsedSec * 5, 0);
            _quat.setFromEuler(_euler);
            _scale.set(shrink, shrink, shrink);
            _mat4.compose(_pos, _quat, _scale);
            pMesh.setMatrixAt(i, _mat4);
          }
          pMesh.instanceMatrix.needsUpdate = true;
        }
      }
    }

    function tick() {
      if (disposed) return;
      const dt = Math.min(clock.getDelta(), 0.06);
      const fx = effectRef.current;
      const { autoLoop: loop, speedMult: spd, manualScrub: scrub, soundEnabled: sfxOn } =
        controlsStateRef.current;

      const totalCycleSec = Math.max(0.75, fx.durationMs / 1000 + 0.55);

      let normT = 0;
      if (scrub !== null) {
        normT = scrub;
      } else {
        if (hitStopRemainRef.current > 0) {
          hitStopRemainRef.current = Math.max(0, hitStopRemainRef.current - dt * 1000);
        } else {
          cycleTimeRef.current += dt * spd;
          if (cycleTimeRef.current >= totalCycleSec) {
            if (loop) {
              cycleTimeRef.current = 0;
              impactedThisCycleRef.current = false;
              if (sfxOn) playSynthesizedCombatSfx(fx.soundEffect);
            } else {
              cycleTimeRef.current = totalCycleSec;
            }
          }
        }
        normT = Math.min(1, cycleTimeRef.current / totalCycleSec);

        // Trigger Hit-Stop freeze & camera shake on exact impact crossing
        if (!impactedThisCycleRef.current && normT >= 0.42) {
          impactedThisCycleRef.current = true;
          if (fx.hitStopMs > 0) {
            hitStopRemainRef.current = fx.hitStopMs / Math.max(0.25, spd);
          }
          if (fx.cameraShake > 0 && cameraRef.current) {
            const kick = fx.cameraShake * 0.14;
            cameraRef.current.position.x += (Math.random() - 0.5) * kick;
            cameraRef.current.position.y += (Math.random() - 0.5) * kick;
          }
        }
      }

      applyPoseAndVfx(normT, fx);

      uiThrottle += dt;
      if (uiThrottle > 0.05) {
        uiThrottle = 0;
        setDisplayProgress(normT);
        onProgressRef.current?.(normT);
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
      ro.disconnect();
      controls.dispose();
      envTex.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  // Rebuild held 3D voxel weapon when linkedItem changes
  useEffect(() => {
    const slot = weaponSlotRef.current;
    if (!slot) return;
    while (slot.children.length > 0) {
      const c = slot.children[0];
      slot.remove(c);
    }
    slot.add(buildHeldWeaponGroup(linkedItem));
  }, [linkedItem]);

  // Rebuild slash ribbon, impact burst meshes, and particle instanced mesh when effect properties change
  useEffect(() => {
    const slashRoot = slashRootRef.current;
    const impactRoot = impactRootRef.current;
    const scene = sceneRef.current;
    if (!slashRoot || !impactRoot || !scene) return;

    // Dispose previous slash meshes
    while (slashRoot.children.length > 0) {
      const c = slashRoot.children[0] as THREE.Mesh;
      slashRoot.remove(c);
      c.geometry?.dispose();
      const mat = c.material as THREE.MeshBasicMaterial;
      mat?.map?.dispose();
      mat?.dispose();
    }

    const slashTex = createSlashTexture(
      effect.trailColorStart,
      effect.trailColorEnd,
      effect.slashPixelStyle
    );
    const slashGeo = createSlashRibbonGeometry(effect.arcRadius, effect.arcThickness, effect.arcAngle);
    const slashMat = new THREE.MeshBasicMaterial({
      map: slashTex,
      transparent: true,
      opacity: 0.95,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const meshA = new THREE.Mesh(slashGeo, slashMat);
    const meshB = new THREE.Mesh(slashGeo.clone(), slashMat.clone());
    meshB.visible = effect.swingStyle === 'double_cross';
    slashRoot.add(meshA, meshB);
    slashMeshARef.current = meshA;
    slashMeshBRef.current = meshB;

    // Dispose previous impact meshes
    while (impactRoot.children.length > 0) {
      const c = impactRoot.children[0] as THREE.Mesh;
      impactRoot.remove(c);
      c.geometry?.dispose();
      (c.material as THREE.Material)?.dispose();
    }

    const impMat = () =>
      new THREE.MeshBasicMaterial({
        color: new THREE.Color(effect.impactColor),
        transparent: true,
        opacity: 0.9,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });

    if (effect.impactType === 'cross_flash') {
      const bar1 = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 0.22), impMat());
      bar1.rotation.z = Math.PI / 4;
      const bar2 = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 0.22), impMat());
      bar2.rotation.z = -Math.PI / 4;
      const ring = new THREE.Mesh(new THREE.RingGeometry(0.42, 0.56, 28), impMat());
      impactRoot.add(bar1, bar2, ring);
    } else if (effect.impactType === 'ground_crater') {
      const r1 = new THREE.Mesh(new THREE.RingGeometry(0.55, 0.85, 32), impMat());
      r1.rotation.x = -Math.PI / 2;
      const r2 = new THREE.Mesh(new THREE.RingGeometry(1.05, 1.22, 32), impMat());
      r2.rotation.x = -Math.PI / 2;
      impactRoot.add(r1, r2);
    } else if (effect.impactType === 'void_implosion') {
      const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.45, 0), impMat());
      const halo = new THREE.Mesh(new THREE.TorusGeometry(0.85, 0.06, 8, 32), impMat());
      impactRoot.add(core, halo);
    } else {
      // shockwave_ring or spark_burst
      const torus = new THREE.Mesh(new THREE.TorusGeometry(0.68, 0.08, 8, 32), impMat());
      const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.32, 0), impMat());
      impactRoot.add(torus, core);
    }

    // Rebuild instanced particles
    if (particleMeshRef.current) {
      scene.remove(particleMeshRef.current);
      particleMeshRef.current.geometry.dispose();
      (particleMeshRef.current.material as THREE.Material).dispose();
      particleMeshRef.current = null;
    }

    const pGeo =
      effect.particleShape === 'star_glint'
        ? new THREE.OctahedronGeometry(1, 0)
        : effect.particleShape === 'smoke_puff'
        ? new THREE.DodecahedronGeometry(1, 0)
        : new THREE.BoxGeometry(1, 1, 1);

    const pMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(effect.particleColor),
      transparent: true,
      opacity: effect.particleShape === 'smoke_puff' ? 0.55 : 0.95,
      blending: effect.particleShape === 'smoke_puff' ? THREE.NormalBlending : THREE.AdditiveBlending,
      depthWrite: false,
    });

    const maxCount = Math.max(8, Math.min(80, effect.particleCount));
    const inst = new THREE.InstancedMesh(pGeo, pMat, maxCount);
    inst.frustumCulled = false;

    const seeds: ParticleSeed[] = [];
    for (let i = 0; i < maxCount; i++) {
      const theta = (i / maxCount) * Math.PI * 2 + (i % 5) * 0.37;
      const elev = ((i * 19) % 100) / 100 - 0.35;
      const spdVar = 0.55 + ((i * 31) % 100) / 110;
      seeds.push({
        vx: Math.cos(theta) * spdVar,
        vy: elev * 1.35 + 0.35,
        vz: Math.sin(theta) * spdVar,
        rx: (i % 3) + 1,
        ry: ((i + 1) % 3) + 1,
        scaleJitter: 0.7 + ((i * 13) % 60) / 100,
      });
    }
    particleSeedsRef.current = seeds;
    particleMeshRef.current = inst;
    scene.add(inst);
  }, [effect]);

  const resetCamera = () => {
    if (!cameraRef.current || !orbitRef.current) return;
    cameraRef.current.position.set(4.1, 2.7, 3.6);
    orbitRef.current.target.set(0, 1.15, -0.15);
    orbitRef.current.update();
  };

  const currentProgress = manualScrub !== null ? manualScrub : displayProgress;

  return (
    <div className="relative w-full h-full min-h-[340px] rounded-xl overflow-hidden border border-[#252A36] bg-[#10131A]">
      <div ref={mountRef} className="w-full h-full" />

      {/* Top-left orientation metadata */}
      <div className="pointer-events-none absolute top-3 left-3 flex items-center gap-2 text-[11px] font-medium text-slate-400">
        <span>3D Combat & VFX Arena</span>
        <span aria-hidden="true">·</span>
        <span>Press Space to Trigger Slash</span>
      </div>

      {/* Bottom Dock: Trigger, Loop, Slow-Mo, Audio, Timeline Scrubber */}
      <div className="absolute bottom-3 left-1/2 -translate-x-1/2 flex flex-wrap items-center justify-center gap-2 px-3 py-2 rounded-lg bg-[#151923]/95 border border-[#2B3242] max-w-[95%]">
        <button
          type="button"
          onClick={triggerSlash}
          className="flex items-center gap-1.5 px-2.5 py-1 rounded bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0"
        >
          <Zap className="w-3.5 h-3.5" />
          <span>Trigger Slash</span>
        </button>

        <button
          type="button"
          onClick={() => {
            setManualScrub(null);
            setAutoLoop((v) => !v);
          }}
          className={`flex items-center gap-1 px-2 py-1 rounded text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 ${
            autoLoop && manualScrub === null
              ? 'bg-emerald-600/20 text-emerald-300'
              : 'text-slate-400 hover:text-slate-100'
          }`}
        >
          {autoLoop && manualScrub === null ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
          <span>Loop</span>
        </button>

        <div className="flex items-center gap-0.5 pl-1.5 border-l border-[#2B3242]">
          {[0.25, 0.5, 1].map((spd) => (
            <button
              key={spd}
              type="button"
              onClick={() => setSpeedMult(spd)}
              className={`px-1.5 py-0.5 rounded font-mono text-[10px] tabular-nums transition-colors ${
                speedMult === spd ? 'bg-[#262E40] text-white' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {spd}x
            </button>
          ))}
        </div>

        {/* Frame Scrubber */}
        <div className="flex items-center gap-2 pl-2 border-l border-[#2B3242]">
          <input
            type="range"
            min={0}
            max={1}
            step={0.01}
            value={currentProgress}
            onChange={(e) => setManualScrub(Number(e.target.value))}
            title="Scrub animation frame"
            className="w-24 sm:w-32 accent-emerald-500"
          />
          <span className="font-mono text-[10px] text-slate-400 w-8 text-right tabular-nums">
            {Math.round(currentProgress * 100)}%
          </span>
        </div>

        <button
          type="button"
          onClick={() => setSoundEnabled((v) => !v)}
          title={soundEnabled ? 'Mute sound preview' : 'Enable sound preview'}
          className={`p-1 rounded transition-colors ${
            soundEnabled ? 'text-emerald-300 bg-emerald-500/15' : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          {soundEnabled ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
        </button>

        <button
          type="button"
          onClick={resetCamera}
          title="Reset camera"
          className="p-1 rounded text-slate-400 hover:text-slate-100 hover:bg-[#232938]"
        >
          <RotateCcw className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
};
