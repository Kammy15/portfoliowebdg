# Portfolio de Cami Herrera

Sitio estático hecho con [Astro](https://astro.build), que reproduce el diseño del proyecto "porfolio" de Framer.

## Usarlo en tu computadora

Necesitás Node 22.12 o superior.

```sh
npm install
npm run dev      # abre el sitio en http://localhost:4321
npm run build    # genera la versión final en dist/
npm run preview  # muestra lo que se generó en dist/
```

## Editar el contenido

- **Proyectos:** `src/data/projects.json`. El orden del archivo es el orden en que aparecen.
- **Mockup 3D:** un proyecto con `leaflet` en `projects.json` muestra su pieza impresa en 3D. Lleva las dos caras (`front`, `back`), una imagen fija de respaldo (`still`) y dónde cae cada pliegue (`columns`, de 0 a 1).
- **Caja 3D:** un proyecto con `box` muestra una caja que se pliega desde su troquel. Cada sabor es una imagen con las caras ubicadas como indica `src/scripts/caja3d.ts`.
- **Imágenes:** `src/assets/projects/<proyecto>/`, con los nombres `image`, `thumb` e `image2` a `image5` en `.webp`. Un proyecto sin imágenes muestra un recuadro con su título.
- **Imágenes dentro del texto:** agregá `images` en `content` o `content2`, con el nombre del archivo y su descripción, como en MUSIC & BEATS.
- **Videos:** guardalos en `public/videos/` y poné `/videos/archivo.mp4` en el campo `video` del proyecto.
- **Datos de contacto y redes:** `src/data/site.ts`.
- **Colores, tipografía y tamaños:** `src/styles/global.css`.

## Formulario de contacto

Los mensajes llegan por [Formspree](https://formspree.io). El ID del formulario, que es lo que sigue a `formspree.io/f/`, va en `formspreeId`, en `src/data/site.ts`. Si queda vacío, el botón abre el programa de correo de quien visita con el mensaje ya escrito.

## Publicarlo

La web está preparada para Firebase Hosting, en el proyecto `portfolio-dg-ae1cd`. La primera vez, iniciá sesión con la cuenta de Google dueña del proyecto:

```sh
npx firebase-tools@latest login
```

Después, cada vez que quieras publicar los cambios:

```sh
npm run deploy
```

La configuración está en `firebase.json` y `.firebaserc`.

También sirve cualquier otro hosting estático: el comando es `npm run build` y la carpeta es `dist`. Estas variables son opcionales:

- `SITE_URL`: la dirección final del sitio.
- `BASE_PATH`: solo si el sitio vive en una subcarpeta, por ejemplo `/portfoliowebdg` en GitHub Pages.

## Tipografías

Uncut Sans y Caveat, ambas de licencia abierta. La licencia de Uncut Sans está en `src/assets/fonts/`.
