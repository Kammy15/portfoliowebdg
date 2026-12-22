import { BackSide, Box3, BufferAttribute, BufferGeometry, FrontSide, Group, Mesh, MeshStandardMaterial, Vector3 } from 'three';
import { clamp, createStage, smooth, type Model, type Pose } from './escena3d';

/** Posiciones de la pieza. `flat` va de 0 (armada) a 1 (troquel desarmado). */
const VIEWS: Record<string, Pose> = {
  desarmada: { flat: 1, x: 0.05, y: -0.16, z: 0 },
  armada: { flat: 0, x: 0.3, y: -0.42, z: 0 },
  dorso: { flat: 0, x: 0.22, y: Math.PI - 0.4, z: 0 },
};

/** Medidas del troquel en milímetros. */
const LENGTH = 320, TOP = 20, FACE = 70, BASE = 60, GLUE = 31, TAB = 9, GAP = 16;
const LEAN = Math.asin((BASE - TOP) / 2 / FACE);
const HEIGHT = Math.cos(LEAN) * FACE;
const MM = 1 / 160;

/** Ubicación de cada cara dentro de la imagen, en píxeles. */
const SHEET = { w: 3072, h: 2764 };
const BODY = { tapa: 0, frente: 192, base: 864, dorso: 1440 };
const SIDE = { w: 576, h: 644, y: 2120, left: 0, right: 600 };

type Point = [x: number, y: number];

export async function mountCaja(root: HTMLElement, reduced: boolean) {
  const stage = createStage(root, reduced);
  const flavors = [...root.querySelectorAll<HTMLButtonElement>('[data-flavor]')];
  const print = new MeshStandardMaterial({ map: await stage.texture(flavors[0].dataset.flavor!), roughness: 0.7, side: FrontSide });
  // Compensa la inclinación de las caras para que los colores no se apaguen.
  print.color.setScalar(1.14);
  const card = new MeshStandardMaterial({ color: '#f1ece2', roughness: 0.9, side: FrontSide });
  const inside = new MeshStandardMaterial({ color: '#f1ece2', roughness: 0.9, side: BackSide });

  /** Cara plana de cartón: contorno en sentido antihorario y, si está impresa, su lugar en la imagen. */
  function panel(points: Point[], pixels?: Point[]) {
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(new Float32Array(points.flatMap(([x, y]) => [x, y, 0])), 3));
    if (pixels) geometry.setAttribute('uv', new BufferAttribute(new Float32Array(pixels.flatMap(([x, y]) => [x / SHEET.w, 1 - y / SHEET.h])), 2));
    geometry.setIndex(points.slice(2).flatMap((_, i) => [0, i + 1, i + 2]));
    geometry.computeVertexNormals();
    const hinge = new Group();
    for (const material of [pixels ? print : card, inside]) {
      const mesh = new Mesh(geometry, material);
      mesh.castShadow = true;
      hinge.add(mesh);
    }
    return hinge;
  }
  /** Tira del cuerpo, de `y0` a `y1` milímetros desde su pliegue. */
  function strip(y0: number, y1: number, top: number) {
    const h = (y1 - y0) * 9.6;
    const x = LENGTH / 2;
    return panel(
      [[-x, y0], [x, y0], [x, y1], [-x, y1]],
      [[1, top + h - 1], [SHEET.w - 1, top + h - 1], [SHEET.w - 1, top + 1], [1, top + 1]],
    );
  }
  /** Solapa para pegar, sobre un borde de `length` milímetros. */
  const tab = (length: number, depth: number, cut: number) => panel([[0, 0], [length, 0], [length - cut, depth], [cut, depth]]);

  const front = strip(0, FACE, BODY.frente);
  const top = strip(0, TOP, BODY.tapa);
  const glue = tab(LENGTH - 2, GLUE, 8);
  const base = strip(-BASE, 0, BODY.base);
  const back = strip(-FACE, 0, BODY.dorso);
  const glueHinge = new Group();
  glue.position.x = 1 - LENGTH / 2;
  glueHinge.add(glue);
  glueHinge.position.y = TOP;
  top.position.y = FACE;
  back.position.y = -BASE;
  top.add(glueHinge);
  base.add(back);
  front.add(top, base);

  const tabs: Group[] = [];
  const sides = ([-1, 1] as const).map((dir) => {
    // Lateral dibujado de pie: base abajo, angosto arriba.
    const inset = 5;
    const left = dir < 0 ? SIDE.left : SIDE.right;
    const u = (x: number) => left + SIDE.w / 2 + (x / BASE) * (SIDE.w - inset * 2);
    const face = panel(
      [[-BASE / 2, 0], [BASE / 2, 0], [TOP / 2, HEIGHT], [-TOP / 2, HEIGHT]],
      [[u(-BASE / 2), SIDE.y + SIDE.h - inset], [u(BASE / 2), SIDE.y + SIDE.h - inset], [u(TOP / 2), SIDE.y + inset], [u(-TOP / 2), SIDE.y + inset]],
    );
    const edges: [x: number, y: number, angle: number, length: number][] = [
      [BASE / 2, 0, Math.PI / 2 + LEAN, FACE],
      [TOP / 2, HEIGHT, Math.PI, TOP],
      [-TOP / 2, HEIGHT, -Math.PI / 2 - LEAN, FACE],
    ];
    for (const [x, y, angle, length] of edges) {
      const edge = new Group();
      edge.position.set(x, y, 0);
      edge.rotation.z = angle;
      // La solapa crece hacia afuera del lateral.
      const flap = panel([[0, 0], [4, -TAB], [length - 4, -TAB], [length, 0]]);
      tabs.push(flap);
      edge.add(flap);
      face.add(edge);
    }
    face.rotation.z = (-dir * Math.PI) / 2;
    const hinge = new Group();
    hinge.position.y = -BASE / 2;
    hinge.add(face);
    base.add(hinge);
    return { hinge, dir };
  });

  const net = new Group();
  net.add(front);
  net.scale.setScalar(MM);
  const group = new Group();
  group.add(net);
  const bounds = new Box3();
  const center = new Vector3();
  const span = new Vector3();
  const quarter = Math.PI / 2;
  const model: Model = {
    group,
    size: { w: 0, h: 0 },
    pose({ flat }) {
      const p = 1 - flat;
      const step = (from: number, to: number) => smooth(clamp((p - from) / (to - from)));
      // Primero se doblan las solapas, después sube el cuerpo y al final cierra la tapa.
      for (const flap of tabs) flap.rotation.x = step(0, 0.25) * (quarter + 0.05);
      for (const { hinge, dir } of sides) {
        hinge.position.x = dir * (LENGTH / 2 + GAP * (1 - step(0.05, 0.3)) - 0.25 * step(0.25, 0.3));
        hinge.rotation.y = dir * quarter * step(0.25, 0.6);
      }
      base.rotation.x = (quarter + LEAN) * step(0.2, 0.6);
      back.rotation.x = (quarter + LEAN) * step(0.45, 0.85);
      glueHinge.rotation.x = -(quarter - LEAN + 0.03) * step(0.4, 0.75);
      top.rotation.x = -(quarter - LEAN) * step(0.6, 1);
      front.rotation.x = -LEAN * step(0.2, 0.7);
      // Siempre centrada, sin importar cuánto se plegó.
      const { x, y, z } = group.rotation;
      const parent = group.parent;
      parent?.remove(group);
      group.rotation.set(0, 0, 0);
      net.position.set(0, 0, 0);
      group.updateMatrixWorld(true);
      bounds.setFromObject(net, true);
      bounds.getCenter(center);
      bounds.getSize(span);
      net.position.copy(center).negate();
      group.rotation.set(x, y, z);
      parent?.add(group);
      model.size = { w: span.x, h: span.y + span.z * 0.3 };
    },
  };
  const view = stage.mount(model, VIEWS, { first: 'desarmada', then: 'armada' });

  let wanted = flavors[0];
  for (const button of flavors) {
    button.addEventListener('click', async () => {
      wanted = button;
      for (const b of flavors) b.setAttribute('aria-pressed', String(b === button));
      const map = await stage.texture(button.dataset.flavor!);
      if (wanted !== button) return map.dispose();
      print.map?.dispose();
      print.map = map;
      view.redraw();
    });
  }
}
