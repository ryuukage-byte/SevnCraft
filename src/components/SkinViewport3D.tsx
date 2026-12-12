import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { Layers, Pause, Play, RotateCcw } from 'lucide-react';
import { MinecraftSkin } from '../types/mod';
import {
  SkinFaceId,
  SkinLayerId,
  SkinPartId,
  getSkinFaceRect,
  renderSkinToCanvas,
} from '../utils/skinEngine';

type SkinAnim = 'walk' | 'idle' | 'wave' | 'static';

interface SkinViewport3DProps {
  skin: MinecraftSkin;
  showOverlay: boolean;
  onToggleOverlay: () => void;
  visibleParts: Record<SkinPartId, boolean>;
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

/** Creates a BoxGeometry with exact Minecraft 64x64 UV coordinates mapped to all 6 faces */
function createMinecraftPartGeometry(
  wUnits: number,
  hUnits: number,
  dUnits: number,
  part: SkinPartId,
  layer: SkinLayerId,
  slimModel: boolean
): THREE.BoxGeometry {
  const geo = new THREE.BoxGeometry(wUnits, hUnits, dUnits);
  const uvAttr = geo.attributes.uv as THREE.BufferAttribute;

  // Three.js BoxGeometry face order: +X (char left), -X (char right), +Y (top), -Y (bottom), +Z (front), -Z (back)
  const faceOrder: SkinFaceId[] = ['left', 'right', 'top', 'bottom', 'front', 'back'];

  faceOrder.forEach((faceId, faceIndex) => {
    const r = getSkinFaceRect(part, layer, faceId, slimModel);
    const u0 = r.x / 64;
    const u1 = (r.x + r.w) / 64;
    const vTop = 1 - r.y / 64;
    const vBot = 1 - (r.y + r.h) / 64;

    const base = faceIndex * 4;
    // Standard Three.js quad vertex UV order: (0,1), (1,1), (0,0), (1,0)
    uvAttr.setXY(base + 0, u0, vTop);
    uvAttr.setXY(base + 1, u1, vTop);
    uvAttr.setXY(base + 2, u0, vBot);
    uvAttr.setXY(base + 3, u1, vBot);
  });

  uvAttr.needsUpdate = true;
  return geo;
}

interface PlayerRig {
  root: THREE.Group;
  head: THREE.Group;
  body: THREE.Group;
  rightArm: THREE.Group;
  leftArm: THREE.Group;
  rightLeg: THREE.Group;
  leftLeg: THREE.Group;
}

export const SkinViewport3D: React.FC<SkinViewport3DProps> = ({
  skin,
  showOverlay,
  onToggleOverlay,
  visibleParts,
}) => {
  const mountRef = useRef<HTMLDivElement>(null);
  const [turntable, setTurntable] = useState(true);
  const [anim, setAnim] = useState<SkinAnim>('walk');

  const sceneRef = useRef<THREE.Scene | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const skinCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const skinTexRef = useRef<THREE.CanvasTexture | null>(null);
  const rigRef = useRef<PlayerRig | null>(null);

  const stateRef = useRef({ turntable, anim });
  stateRef.current = { turntable, anim };

  // Initialize Three.js once
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareGl();
    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#13161e');
    scene.fog = new THREE.Fog('#13161e', 9, 24);
    sceneRef.current = scene;

    const w = container.clientWidth || 460;
    const h = container.clientHeight || 420;
    const camera = new THREE.PerspectiveCamera(38, w / h, 0.1, 50);
    camera.position.set(2.4, 2.2, 4.2);
    cameraRef.current = camera;

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.06;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setSize(w, h);
    renderer.shadowMap.enabled = !isSoftwareGl;
    container.appendChild(renderer.domElement);

    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    pmrem.dispose();

    const hemi = new THREE.HemisphereLight('#d6e4ff', '#1b202b', 0.95);
    scene.add(hemi);
    const key = new THREE.DirectionalLight('#fff4e3', 1.45);
    key.position.set(4, 6.5, 4.5);
    key.castShadow = !isSoftwareGl;
    scene.add(key);
    const rim = new THREE.DirectionalLight('#60a5fa', 0.55);
    rim.position.set(-4, 3, -4);
    scene.add(rim);

    const grid = new THREE.GridHelper(10, 10, '#2b3346', '#1c212e');
    scene.add(grid);

    const canvas = document.createElement('canvas');
    canvas.width = 64;
    canvas.height = 64;
    skinCanvasRef.current = canvas;

    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.magFilter = THREE.NearestFilter;
    texture.minFilter = THREE.NearestFilter;
    texture.generateMipmaps = false;
    skinTexRef.current = texture;

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(0, 1.45, 0);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.08;
    controls.minDistance = 2.0;
    controls.maxDistance = 9.5;
    controls.maxPolarAngle = Math.PI / 2 - 0.02;
    controls.update();
    controlsRef.current = controls;

    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const nw = Math.max(100, entry.contentRect.width);
        const nh = Math.max(100, entry.contentRect.height);
        camera.aspect = nw / nh;
        camera.updateProjectionMatrix();
        renderer.setSize(nw, nh);
      }
    });
    ro.observe(container);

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
        if (st === gl.UNSIGNALED) frameId = window.setTimeout(poll, 5);
        else {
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
      const rig = rigRef.current;

      if (rig) {
        if (stateRef.current.turntable) {
          rig.root.rotation.y += dt * 0.42;
        }
        const mode = stateRef.current.anim;
        if (mode === 'walk') {
          const s = Math.sin(elapsed * 5.2) * 0.58;
          rig.leftLeg.rotation.x = s;
          rig.rightLeg.rotation.x = -s;
          rig.leftArm.rotation.x = -s * 0.85;
          rig.rightArm.rotation.x = s * 0.85;
          rig.rightArm.rotation.z = 0.05;
          rig.leftArm.rotation.z = -0.05;
          rig.head.rotation.y = Math.sin(elapsed * 1.3) * 0.18;
        } else if (mode === 'wave') {
          rig.leftLeg.rotation.x = 0;
          rig.rightLeg.rotation.x = 0;
          rig.leftArm.rotation.x = 0;
          rig.leftArm.rotation.z = -0.08;
          rig.rightArm.rotation.x = -2.6;
          rig.rightArm.rotation.z = 0.25 + Math.sin(elapsed * 7.5) * 0.3;
          rig.head.rotation.y = -0.15 + Math.sin(elapsed * 2) * 0.1;
        } else if (mode === 'idle') {
          const b = Math.sin(elapsed * 2.2) * 0.05;
          rig.leftLeg.rotation.x = 0;
          rig.rightLeg.rotation.x = 0;
          rig.leftArm.rotation.x = 0;
          rig.rightArm.rotation.x = 0;
          rig.leftArm.rotation.z = -0.06 - Math.abs(b);
          rig.rightArm.rotation.z = 0.06 + Math.abs(b);
          rig.head.rotation.y = Math.sin(elapsed * 1.1) * 0.25;
        } else {
          rig.leftLeg.rotation.set(0, 0, 0);
          rig.rightLeg.rotation.set(0, 0, 0);
          rig.leftArm.rotation.set(0, 0, 0);
          rig.rightArm.rotation.set(0, 0, 0);
          rig.head.rotation.set(0, 0, 0);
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
      ro.disconnect();
      controls.dispose();
      texture.dispose();
      envTex.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  // Build / rebuild player rig when slimModel, showOverlay, or visibleParts change
  useEffect(() => {
    const scene = sceneRef.current;
    const texture = skinTexRef.current;
    if (!scene || !texture) return;

    if (rigRef.current) {
      const prevY = rigRef.current.root.rotation.y;
      scene.remove(rigRef.current.root);
      rigRef.current.root.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          obj.geometry.dispose();
          if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
          else obj.material.dispose();
        }
      });
      rigRef.current = null;
      // restore rotation after rebuild below
      void prevY;
    }

    const u = 0.09; // 1 Minecraft skin pixel = 0.09 world units (32px tall = 2.88 units)
    const armW = skin.slimModel ? 3 : 4;

    const baseMat = new THREE.MeshStandardMaterial({
      map: texture,
      roughness: 0.72,
      metalness: 0.05,
      alphaTest: 0.1,
    });
    const overlayMat = new THREE.MeshStandardMaterial({
      map: texture,
      roughness: 0.65,
      metalness: 0.05,
      transparent: true,
      alphaTest: 0.15,
      side: THREE.DoubleSide,
    });

    const addPartBox = (
      parent: THREE.Group,
      part: SkinPartId,
      w: number,
      h: number,
      d: number,
      offsetY: number
    ) => {
      const baseMesh = new THREE.Mesh(
        createMinecraftPartGeometry(w * u, h * u, d * u, part, 'base', skin.slimModel),
        baseMat
      );
      baseMesh.position.y = offsetY;
      baseMesh.castShadow = true;
      parent.add(baseMesh);

      if (showOverlay) {
        const pad = 0.55;
        const ovMesh = new THREE.Mesh(
          createMinecraftPartGeometry((w + pad) * u, (h + pad) * u, (d + pad) * u, part, 'overlay', skin.slimModel),
          overlayMat
        );
        ovMesh.position.y = offsetY;
        parent.add(ovMesh);
      }
    };

    const root = new THREE.Group();

    const head = new THREE.Group();
    head.position.set(0, 24 * u, 0);
    head.visible = visibleParts.head;
    addPartBox(head, 'head', 8, 8, 8, 4 * u);

    const body = new THREE.Group();
    body.position.set(0, 18 * u, 0);
    body.visible = visibleParts.body;
    addPartBox(body, 'body', 8, 12, 4, 0);

    const rightArm = new THREE.Group();
    rightArm.position.set(-(4 + armW / 2) * u, 22 * u, 0);
    rightArm.visible = visibleParts.rightArm;
    addPartBox(rightArm, 'rightArm', armW, 12, 4, -4 * u);

    const leftArm = new THREE.Group();
    leftArm.position.set((4 + armW / 2) * u, 22 * u, 0);
    leftArm.visible = visibleParts.leftArm;
    addPartBox(leftArm, 'leftArm', armW, 12, 4, -4 * u);

    const rightLeg = new THREE.Group();
    rightLeg.position.set(-2 * u, 12 * u, 0);
    rightLeg.visible = visibleParts.rightLeg;
    addPartBox(rightLeg, 'rightLeg', 4, 12, 4, -6 * u);

    const leftLeg = new THREE.Group();
    leftLeg.position.set(2 * u, 12 * u, 0);
    leftLeg.visible = visibleParts.leftLeg;
    addPartBox(leftLeg, 'leftLeg', 4, 12, 4, -6 * u);

    root.add(head, body, rightArm, leftArm, rightLeg, leftLeg);
    scene.add(root);
    rigRef.current = { root, head, body, rightArm, leftArm, rightLeg, leftLeg };
  }, [skin.slimModel, showOverlay, visibleParts]);

  // Update 64x64 texture pixels immediately when painted
  useEffect(() => {
    if (!skinCanvasRef.current || !skinTexRef.current) return;
    renderSkinToCanvas(skin.pixels, skinCanvasRef.current);
    skinTexRef.current.needsUpdate = true;
  }, [skin.pixels]);

  const resetCam = () => {
    if (!cameraRef.current || !controlsRef.current) return;
    cameraRef.current.position.set(2.4, 2.2, 4.2);
    controlsRef.current.target.set(0, 1.45, 0);
    controlsRef.current.update();
  };

  return (
    <div className="relative w-full h-full min-h-[320px] rounded-xl overflow-hidden border border-[#252A36] bg-[#13161E]">
      <div ref={mountRef} className="w-full h-full" />

      <div className="pointer-events-none absolute top-3 left-3 flex items-center gap-2 text-[11px] font-medium text-slate-400">
        <span>3D Player Skin Preview</span>
        <span aria-hidden="true">·</span>
        <span>{skin.slimModel ? 'Slim (3px Alex)' : 'Classic (4px Steve)'}</span>
      </div>

      <div className="absolute bottom-3 left-1/2 -translate-x-1/2 flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#161A23]/95 border border-[#2B3242] max-w-[94%]">
        <button
          type="button"
          onClick={() => setTurntable((v) => !v)}
          className={`flex items-center gap-1 px-2 py-1 rounded text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 ${
            turntable ? 'bg-emerald-600/20 text-emerald-300' : 'text-slate-400 hover:text-slate-100'
          }`}
        >
          {turntable ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
          <span>Spin</span>
        </button>

        <button
          type="button"
          onClick={onToggleOverlay}
          className={`flex items-center gap-1 px-2 py-1 rounded text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 ${
            showOverlay ? 'bg-emerald-600/20 text-emerald-300' : 'text-slate-400 hover:text-slate-100'
          }`}
        >
          <Layers className="w-3 h-3" />
          <span>Overlay</span>
        </button>

        <div className="flex items-center gap-0.5 pl-1.5 ml-1 border-l border-[#2B3242]">
          {(['walk', 'idle', 'wave', 'static'] as SkinAnim[]).map((a) => (
            <button
              key={a}
              type="button"
              onClick={() => setAnim(a)}
              className={`px-2 py-1 rounded text-[11px] font-medium capitalize transition-colors whitespace-nowrap shrink-0 ${
                anim === a ? 'bg-emerald-600 text-white' : 'text-slate-400 hover:text-slate-100'
              }`}
            >
              {a}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={resetCam}
          title="Reset camera"
          className="p-1 ml-0.5 rounded text-slate-400 hover:text-slate-100 hover:bg-[#232938] shrink-0"
        >
          <RotateCcw className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
};
