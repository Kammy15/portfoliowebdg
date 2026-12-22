import { BufferAttribute, BufferGeometry, FrontSide, Group, Mesh, MeshStandardMaterial } from 'three';
import { clamp, createStage, smooth, type Model, type Pose } from './escena3d';

/** Posiciones de la pieza. `open` va de 0 (cerrada) a 1 (desplegada). */
const VIEWS: Record<string, Pose> = {
  cerrado: { open: 0, zigzag: 0, x: 0.1, y: -0.5, z: 0 },
  abierto: { open: 1, zigzag: 0.34, x: 0.1, y: -0.3, z: 0 },
  afiche: { open: 1, zigzag: 0.1, x: 0.06, y: Math.PI - 0.32, z: Math.PI / 2 },
};

const WIDTH = 2;
const SEGMENTS = 12;
const EPS = 0.012;

/** Plancha impresa en las dos caras que se pliega en acordeón y después al medio. */
class Sheet implements Model {
  readonly group = new Group();
  private readonly points: { panel: number; row: number; s: number; t: number }[] = [];
  private readonly sides: { geometry: BufferGeometry; position: BufferAttribute }[] = [];
  private readonly widths: number[];
  size = { w: 0, h: 0 };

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

  pose({ open, zigzag }: Pose) {
    const unfoldRows = smooth(clamp(open / 0.42));
    const unfoldColumns = smooth(clamp((open - 0.34) / 0.66));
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
    this.size = { w: maxX - minX, h: half + half * unfoldRows };
  }
}

function flip(index: number[]) {
  const out = index.slice();
  for (let i = 0; i < out.length; i += 3) [out[i + 1], out[i + 2]] = [out[i + 2], out[i + 1]];
  return out;
}

export async function mountFolleto(root: HTMLElement, reduced: boolean) {
  const stage = createStage(root, reduced);
  const textures = await Promise.all([root.dataset.front!, root.dataset.back!].map(stage.texture));
  const [front, back] = textures.map(
    (map) => new MeshStandardMaterial({ map, vertexColors: true, roughness: 0.75, metalness: 0, side: FrontSide }),
  );
  const image = textures[0].image as HTMLImageElement;
  const columns = root.dataset.columns!.split(',').map(Number);
  const sheet = new Sheet(front, back, columns, (WIDTH * image.height) / image.width);
  stage.mount(sheet, VIEWS, { first: 'cerrado', then: 'abierto' });
}
