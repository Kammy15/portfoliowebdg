export const site = {
  name: 'Cami Herrera',
  title: 'Cami Herrera - Diseñadora gráfica',
  description:
    'Me especializo en identidad visual y diseño de producto, con experiencia end-to-end diseñando para clientes de agencia.',
  email: 'herreracamila1599@gmail.com',
  phone: '+54 11 2637-0502',
  phoneHref: 'tel:+541126370502',
  location: 'Liniers, CABA',
  behance: 'https://www.behance.net/herreracamiladg',
  /** ID del formulario en Formspree: lo que sigue a formspree.io/f/. Vacío, el botón abre un mail ya escrito. */
  formspreeId: 'xyejnayb',
  linkedin: 'https://www.linkedin.com/in/camilaherrera-dg/',
};

const base = import.meta.env.BASE_URL.replace(/\/$/, '');

/** Link interno que respeta la subcarpeta donde esté publicado el sitio. */
export const url = (path: string) => `${base}${path}`;
