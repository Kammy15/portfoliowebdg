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
- **Imágenes:** `src/assets/projects/<proyecto>/`, con los nombres `image`, `thumb` e `image2` a `image5` en `.webp`. Un proyecto sin imágenes muestra un recuadro con su título.
- **Videos:** guardalos en `public/videos/` y poné `/videos/archivo.mp4` en el campo `video` del proyecto.
- **Datos de contacto y redes:** `src/data/site.ts`.
- **Colores, tipografía y tamaños:** `src/styles/global.css`.

## Formulario de contacto

Sin configurar, el botón abre el programa de correo de quien visita con el mensaje ya escrito. Para recibir los mensajes directamente, creá un formulario en un servicio como Formspree, copiá `.env.example` como `.env` y completá `PUBLIC_FORM_ENDPOINT` con la dirección que te den.

## Publicarlo

Cualquier hosting estático sirve: el comando es `npm run build` y la carpeta es `dist`. Estas variables son opcionales:

- `SITE_URL`: la dirección final del sitio.
- `BASE_PATH`: solo si el sitio vive en una subcarpeta, por ejemplo `/portfoliowebdg` en GitHub Pages.

## Tipografías

Uncut Sans y Caveat, ambas de licencia abierta. La licencia de Uncut Sans está en `src/assets/fonts/`.
