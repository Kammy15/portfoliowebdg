import {
  AmbientLight,
  Color,
  DirectionalLight,
  Group,
  Mesh,
  PerspectiveCamera,
  PlaneGeometry,
  Scene,
  ShadowMaterial,
  SRGBColorSpace,
  TextureLoader,
  VSMShadowMap,
  WebGLRenderer,
  type Texture,
} from 'three';

/** Posición de la pieza: `x`, `y` y `z` son giros; el resto lo interpreta cada modelo. */
export type Pose = { x: number; y: number; z: number } & Record<string, number>;

export interface Model {
  group: Group;
  size: { w: number; h: number };
  pose(state: Pose): void;
}

const FOV = 26;
export const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const smooth = (v: number) => v * v * (3 - 2 * v);

/** Escena, luz, arrastre y botones que comparten las piezas en 3D. */
export function createStage(root: HTMLElement, reduced: boolean) {
  const stage = root.querySelector<HTMLElement>('[data-stage]')!;
  const buttons = [...root.querySelectorAll<HTMLButtonElement>('[data-view]')];
  const renderer = new WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = VSMShadowMap;

  const small = stage.clientWidth < 600 || renderer.capabilities.maxTextureSize < 4096;
  const loader = new TextureLoader();
  /** Recibe "grande mediana" y carga la que corresponde a la pantalla. */
  async function texture(srcs: string): Promise<Texture> {
    const [large, medium] = srcs.split(' ');
    const map = await loader.loadAsync(small ? medium : large);
    map.colorSpace = SRGBColorSpace;
    map.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    return map;
  }

  function mount(model: Model, views: Record<string, Pose>, order: { first: string; then: string }) {
    const spin = new Group();
    spin.rotation.order = 'XYZ';
    spin.add(model.group);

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

    const state: Pose = { ...views[reduced ? order.then : order.first] };
    let current = order.first;
    const drag = { x: 0, y: 0, tx: 0, ty: 0 };
    let tween: { from: typeof state; to: typeof state; start: number; duration: number } | undefined;
    let frame = 0;

    function draw() {
      model.pose(state);
      model.group.rotation.z = state.z;
      spin.rotation.set(state.x + drag.x, state.y + drag.y, 0);
      const { w, h } = model.size;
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
        for (const k of Object.keys(state)) state[k] = tween.from[k] + (tween.to[k] - tween.from[k]) * e;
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
    function show(view: string) {
      current = view;
      for (const b of buttons) b.setAttribute('aria-pressed', String(b.dataset.view === view));
      // Vuelve por el camino más corto si se la giró a mano.
      const turn = Math.PI * 2;
      drag.y -= Math.round(drag.y / turn) * turn;
      drag.tx = drag.ty = 0;
      const to: Pose = { ...views[view] };
      if (reduced) {
        Object.assign(state, to);
        tween = undefined;
      } else {
        const far = Math.abs(to.open - state.open) > 0.5;
        tween = { from: { ...state }, to, start: performance.now(), duration: far ? 2400 : 1500 };
      }
      request();
    }

    for (const b of buttons) b.addEventListener('click', () => show(b.dataset.view!));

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
    if (reduced) show(order.then);
    else {
      // Cambia sola de posición la primera vez que se ve.
      const seen = new IntersectionObserver(
        ([entry]) => {
          if (!entry.isIntersecting) return;
          seen.disconnect();
          setTimeout(() => {
            if (current === order.first) show(order.then);
          }, 600);
        },
        { threshold: 0.55 },
      );
      seen.observe(stage);
    }

    return { redraw: request };
  }

  return { texture, mount };
}
