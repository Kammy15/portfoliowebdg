import type { ImageMetadata } from 'astro';
import data from './projects.json';

/** Imagen dentro de un bloque de texto: nombre del archivo en la carpeta del proyecto y su descripción. */
export interface ContentImage {
  file: string;
  alt: string;
}

/** Pieza impresa que se muestra en 3D: se pliega en acordeón y al medio. */
export interface Leaflet {
  front: string;
  back: string;
  /** Imagen fija que se ve mientras carga o si el navegador no soporta 3D. */
  still: string;
  /** Dónde cae cada pliegue vertical, de 0 a 1. */
  columns: number[];
  alt: string;
}

/** Caja que se muestra en 3D y se pliega desde su troquel. */
export interface Box {
  /** Imagen fija que se ve mientras carga o si el navegador no soporta 3D. */
  still: string;
  /** Un archivo por sabor, con las caras ubicadas como indica `src/scripts/caja3d.ts`. */
  flavors: { file: string; label: string }[];
  alt: string;
}

export interface Project {
  slug: string;
  title: string;
  category: string;
  /** Carpeta dentro de src/assets/projects con image, thumb, image2… image5 */
  images?: string;
  headline?: string;
  client?: string;
  role?: string;
  link?: string;
  content?: { title: string; body: string[]; images?: ContentImage[] };
  content2?: { title: string; headline: string; body: string[]; images?: ContentImage[] };
  video?: string;
  leaflet?: Leaflet;
  box?: Box;
}

export type ImageKey = 'image' | 'thumb' | 'image2' | 'image3' | 'image4' | 'image5';

const files = import.meta.glob<{ default: ImageMetadata }>('../assets/projects/**/*.webp', { eager: true });
const file = (path: string) => files[`../assets/projects/${path}.webp`]?.default;

export const projects = data as Project[];

export const projectFile = (project: Project, name: string) => file(`${project.images}/${name}`);

export function projectImage(project: Project, key: ImageKey): ImageMetadata | undefined {
  if (!project.images) return undefined;
  const own = file(`${project.images}/${key}`);
  if (own) return own;
  if (key === 'thumb') return projectImage(project, 'image');
  if (key === 'image5') return file('default-image5');
  return undefined;
}

/** Imágenes que van debajo del texto, dentro de la misma columna. */
export function contentImages(project: Project, images: ContentImage[] = []) {
  return images.flatMap(({ file: name, alt }) => {
    const src = file(`${project.images}/${name}`);
    return src ? [{ src, alt }] : [];
  });
}

/** Convierte *cursiva* y **negrita** de los textos en HTML. */
export function rich(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/\*(.+?)\*/g, '<em>$1</em>');
}
