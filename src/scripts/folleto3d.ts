import {
  AmbientLight,
  BufferAttribute,
  BufferGeometry,
  Color,
  DirectionalLight,
  FrontSide,
  Group,
  Mesh,
  MeshStandardMaterial,
  PerspectiveCamera,
  PlaneGeometry,
  Scene,
  ShadowMaterial,
  SRGBColorSpace,
  TextureLoader,
  VSMShadowMap,
  WebGLRenderer,
} from 'three';

/** Posiciones de la pieza. `open` va de 0 (cerrada) a 1 (desplegada). */
const VIEWS = {
  cerrado: { open: 0, zigzag: 0, x: 0.1, y: -0.5, z: 0 },
  abierto: { open: 1, zigzag: 0.34, x: 0.1, y: -0.3, z: 0 },
  afiche: { open: 1, zigzag: 0.1, x: 0.06, y: Math.PI - 0.32, z: Math.PI / 2 },
} as const;
type View = keyof typeof VIEWS;

const WIDTH = 2;
const SEGMENTS = 12;
const EPS = 0.012;
const FOV = 26;
const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const smooth = (v: number) => v * v * (3 - 2 * v);

/** Plancha impresa en las dos caras que se pliega en acordeón y después al medio. */
class Sheet {
  readonly group = new Group();
  private readonly points: { panel: number; row: number; s: number; t: number }[] = [];
  private readonly sides: { geometry: BufferGeometry; position: BufferAttribute }[] = [];
  private readonly widths: number[];
  size = { w: 0, h: 0, d: 0 };

  constructor(
    front: MeshStandardMaterial,
    back: MeshStandardMaterial,
    columns: number[],
    private readonly height: number,
  ) {
    const edges = [0, ...columns, 1];
    this.widths = columns.concat(1).map((e, i) => (e - edges[i]) * WIDTH);
    const uv: number[] = [];
    const color: number[] = [];
    const index: number[] = [];
    // Un sombreado leve sobre cada pliegue.
    const crease = (d: number) => 0.13 * Math.exp(-d / 0.014);
    for (let panel = 0; panel < this.widths.length; panel++) {
      for (let row = 0; row < 2; row++) {
        const start = this.points.length;
        for (let j = 0; j <= SEGMENTS; j++) {
          for (let i = 0; i <= SEGMENTS; i++) {
            // Más puntos cerca de los bordes, donde está el pliegue.
            const s = (1 - Math.cos((Math.PI * i) / SEGMENTS)) / 2;
            const t = (1 - Math.cos((Math.PI * j) / SEGMENTS)) / 2;
            this.points.push({ panel, row, s, t });
            uv.push(edges[panel] + (s * this.widths[panel]) / WIDTH, 1 - (row + t) / 2);
            const w = this.widths[panel];
            let shade = crease((row ? t : 1 - t) * (height / 2));
            if (panel > 0) shade += crease(s * w);
            if (panel < this.widths.length - 1) shade += crease((1 - s) * w);
            const c = 1 - Math.min(shade, 0.18);
            color.push(c, c, c);
          }
        }
        const n = SEGMENTS + 1;
        for (let j = 0; j < SEGMENTS; j++) {
          for (let i = 0; i < SEGMENTS; i++) {
            const a = start + j * n + i;
            index.push(a, a + n, a + 1, a + 1, a + n, a + n + 1);
          }
        }
      }
    }
    for (const [material, isBack] of [[front, false], [back, true]] as const) {
      const geometry = new BufferGeometry();
      const position = new BufferAttribute(new Float32Array(this.points.length * 3), 3);
      geometry.setAttribute('position', position);
      geometry.setAttribute('uv', new BufferAttribute(new Float32Array(isBack ? uv.map((v, i) => (i % 2 ? v : 1 - v)) : uv), 2));
      geometry.setAttribute('color', new BufferAttribute(new Float32Array(color), 3));
      geometry.setIndex(isBack ? flip(index) : index);
      const mesh = new Mesh(geometry, material);
      mesh.castShadow = true;
      mesh.frustumCulled = false;
      this.sides.push({ geometry, position });
      this.group.add(mesh);
    }
  }

  fold(open: number, zigzag: number) {
    const unfoldRows = smooth(clamp(open / 0.42));
    const unfoldColumns = smooth(clamp((open - 0.34) / 0.66));
    const count = this.widths.length;
    // Ángulo de cada panel: cerrado, los pares quedan doblados por detrás.
    const angles = this.widths.map((_, i) => {
      const closed = i % 2 ? -Math.PI + EPS : -EPS;
      const opened = i % 2 ? zigzag : -zigzag;
      return closed + (opened - closed) * unfoldColumns;
    });
    const starts: [number, number][] = [[0, 0]];
    angles.forEach((a, i) => {
      const [x, z] = starts[i];
      starts.push([x + Math.cos(a) * this.widths[i], z + Math.sin(a) * this.widths[i]]);
    });
    const xs = starts.map((p) => p[0]);
    const zs = starts.map((p) => p[1]);
    const minX = Math.min(...xs), maxX = Math.max(...xs);
    const minZ = Math.min(...zs), maxZ = Math.max(...zs);
    const cx = (minX + maxX) / 2;
    const half = this.height / 2;
    const rowAngle = Math.PI * (1 - unfoldRows);
    const hinge = minZ - EPS / 2;
    const cz = unfoldRows < 1 ? minZ : (minZ + maxZ) / 2;
    const cy = (half / 2) * (1 - unfoldRows);
    const cos = Math.cos(rowAngle), sin = Math.sin(rowAngle);

    this.points.forEach(({ panel, row, s, t }, k) => {
      const a = angles[panel];
      const w = this.widths[panel];
      // El papel nunca queda perfectamente plano entre pliegues.
      const bow = Math.sin(Math.PI * s) * 0.012 * unfoldColumns * (panel % 2 ? -1 : 1);
      const x = starts[panel][0] + Math.cos(a) * s * w - Math.sin(a) * bow;
      let z = starts[panel][1] + Math.sin(a) * s * w + Math.cos(a) * bow;
      let y = row ? -t * half : (1 - t) * half;
      if (row && rowAngle > 0) {
        const dz = z - hinge;
        const y0 = y;
        y = y0 * cos + dz * sin;
        z = hinge + dz * cos + y0 * sin;
      }
      for (const { position } of this.sides) position.setXYZ(k, x - cx, y - cy, z - cz);
    });
    for (const { geometry, position } of this.sides) {
      position.needsUpdate = true;
      geometry.computeVertexNormals();
    }
    this.size = { w: maxX - minX, h: half + half * unfoldRows, d: count ? maxZ - minZ : 0 };
  }
}

function flip(index: number[]) {
  const out = index.slice();
  for (let i = 0; i < out.length; i += 3) [out[i + 1], out[i + 2]] = [out[i + 2], out[i + 1]];
  return out;
}

export async function mountFolleto(root: HTMLElement, reduced: boolean) {
  const stage = root.querySelector<HTMLElement>('[data-folleto-stage]')!;
  const buttons = [...root.querySelectorAll<HTMLButtonElement>('[data-folleto-view]')];
  const renderer = new WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = VSMShadowMap;

  const small = stage.clientWidth < 600 || renderer.capabilities.maxTextureSize < 4096;
  const loader = new TextureLoader();
  const textures = await Promise.all(
    [root.dataset.front!, root.dataset.back!].map((srcs) => {
      const [large, medium] = srcs.split(' ');
      return loader.loadAsync(small ? medium : large);
    }),
  );
  const [front, back] = textures.map((map) => {
    map.colorSpace = SRGBColorSpace;
    map.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    return new MeshStandardMaterial({ map, vertexColors: true, roughness: 0.75, metalness: 0, side: FrontSide });
  });

  const image = textures[0].image as HTMLImageElement;
  const sheetHeight = (WIDTH * image.height) / image.width;
  const columns = root.dataset.columns!.split(',').map(Number);
  const sheet = new Sheet(front, back, columns, sheetHeight);
  const spin = new Group();
  spin.rotation.order = 'XYZ';
  spin.add(sheet.group);

  const scene = new Scene();
  scene.add(spin);
  scene.add(new AmbientLight(0xffffff, 1.9));
  const key = new DirectionalLight(0xffffff, 1.7);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  key.shadow.radius = 14;
  key.shadow.blurSamples = 20;
  key.shadow.bias = -0.0006;
  key.shadow.normalBias = 0.012;
  Object.assign(key.shadow.camera, { left: -2, right: 2, top: 2, bottom: -2, near: 0.1, far: 9 });
  scene.add(key, key.target);
  const floor = new Mesh(new PlaneGeometry(14, 14), new ShadowMaterial({ color: new Color('#6e1b47'), opacity: 0.3 }));
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);
  const camera = new PerspectiveCamera(FOV, 1, 0.1, 40);

  const state = { ...VIEWS[reduced ? 'abierto' : 'cerrado'] } as Record<keyof (typeof VIEWS)[View], number>;
  const drag = { x: 0, y: 0, tx: 0, ty: 0 };
  let tween: { from: typeof state; to: typeof state; start: number; duration: number } | undefined;
  let frame = 0;

  function draw() {
    sheet.fold(state.open, state.zigzag);
    sheet.group.rotation.z = state.z;
    spin.rotation.set(state.x + drag.x, state.y + drag.y, 0);
    const { w, h } = sheet.size;
    const turned = Math.abs(Math.sin(state.z));
    const vw = w + (h - w) * turned;
    const vh = h + (w - h) * turned;
    const bottom = -vh / 2 - 0.1;
    floor.position.y = bottom;
    key.position.set(-1.3, bottom + 4.2, 2.6);
    key.target.position.set(0, bottom + vh * 0.3, 0);
    // Encuadre: que entre completa a lo alto y a lo ancho, también cuando un borde se acerca al girarla.
    const tan = Math.tan((FOV * Math.PI) / 360);
    const distance = Math.max((vh * 1.2) / 2 / tan, (vw * 1.1) / 2 / tan / camera.aspect) + (Math.abs(Math.sin(spin.rotation.y)) * vw) / 2;
    camera.position.set(0, distance * 0.13, distance);
    camera.lookAt(0, -0.05 * vh, 0);
    renderer.render(scene, camera);
  }
  function tick(now: number) {
    frame = 0;
    let busy = false;
    if (tween) {
      const p = clamp((now - tween.start) / tween.duration);
      const e = p < 0.5 ? 4 * p ** 3 : 1 - (-2 * p + 2) ** 3 / 2;
      for (const k of Object.keys(state) as (keyof typeof state)[]) state[k] = tween.from[k] + (tween.to[k] - tween.from[k]) * e;
      if (p < 1) busy = true;
      else tween = undefined;
    }
    for (const [k, t] of [['x', 'tx'], ['y', 'ty']] as const) {
      const d = drag[t] - drag[k];
      drag[k] = Math.abs(d) < 0.0005 || reduced ? drag[t] : drag[k] + d * 0.14;
      if (drag[k] !== drag[t]) busy = true;
    }
    draw();
    if (busy) request();
  }
  function request() {
    frame ||= requestAnimationFrame(tick);
  }
  function show(view: View) {
    for (const b of buttons) b.setAttribute('aria-pressed', String(b.dataset.folletoView === view));
    // Vuelve por el camino más corto si se la giró a mano.
    const turn = Math.PI * 2;
    drag.y -= Math.round(drag.y / turn) * turn;
    drag.tx = drag.ty = 0;
    const to = { ...VIEWS[view] } as typeof state;
    if (reduced) {
      Object.assign(state, to);
      tween = undefined;
    } else {
      const far = Math.abs(to.open - state.open) > 0.5;
      tween = { from: { ...state }, to, start: performance.now(), duration: far ? 2400 : 1500 };
    }
    request();
  }

  for (const b of buttons) b.addEventListener('click', () => show(b.dataset.folletoView as View));

  const canvas = renderer.domElement;
  let last: { x: number; y: number } | undefined;
  canvas.addEventListener('pointerdown', (e) => {
    last = { x: e.clientX, y: e.clientY };
    canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!last) return;
    drag.ty += (e.clientX - last.x) * 0.008;
    drag.tx = clamp(drag.tx + (e.clientY - last.y) * 0.004, -0.5, 0.5);
    last = { x: e.clientX, y: e.clientY };
    request();
  });
  for (const type of ['pointerup', 'pointercancel'] as const) canvas.addEventListener(type, () => (last = undefined));

  new ResizeObserver(() => {
    const { clientWidth: w, clientHeight: h } = stage;
    if (!w || !h) return;
    renderer.setSize(w, h);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    draw();
  }).observe(stage);

  stage.append(canvas);
  root.classList.add('is-ready');
  if (reduced) show('abierto');
  else {
    // Se despliega sola la primera vez que se ve.
    const seen = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        seen.disconnect();
        setTimeout(() => {
          if (buttons.find((b) => b.getAttribute('aria-pressed') === 'true')?.dataset.folletoView === 'cerrado') show('abierto');
        }, 600);
      },
      { threshold: 0.55 },
    );
    seen.observe(stage);
  }
}
