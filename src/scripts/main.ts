import Lenis from 'lenis';

const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const desktop = matchMedia('(min-width: 1300px)');
const $ = <T extends HTMLElement>(s: string, root: ParentNode = document) => root.querySelector<T>(s);
const $$ = <T extends HTMLElement>(s: string, root: ParentNode = document) => [...root.querySelectorAll<T>(s)];

/* Scroll suave */
if (!reduced) new Lenis({ autoRaf: true, anchors: true });

/* Entradas: palabra por palabra o por bloque, al aparecer en pantalla */
for (const el of $$('[data-words]')) {
  const words = (el.textContent ?? '').trim().split(/\s+/);
  el.replaceChildren(
    ...words.flatMap((word, i) => {
      const span = document.createElement('span');
      span.className = 'word';
      span.style.setProperty('--i', String(i));
      span.textContent = word;
      return i ? [' ', span] : [span];
    }),
  );
}
const observer = new IntersectionObserver(
  (entries) => {
    for (const e of entries) {
      if (!e.isIntersecting) continue;
      e.target.classList.add('is-in');
      observer.unobserve(e.target);
    }
  },
  { threshold: 0.2 },
);
$$('[data-words], [data-appear], [data-pop], [data-bar], [data-fan]').forEach((el) => observer.observe(el));

/* Header fijo y tarjetas que se apilan achicándose */
const header = $('[data-header]');
const stacks = $$('[data-stack]').map((s) => [...s.children] as HTMLElement[]);
function onScroll() {
  header?.classList.toggle('is-sticky', scrollY > 120);
  for (const cards of stacks) {
    if (!desktop.matches || reduced) {
      cards.forEach((c) => (c.style.transform = ''));
      continue;
    }
    // Cuánto avanzó cada tarjeta desde que asoma abajo hasta su posición fija
    const progress = cards.map((card) => {
      const stop = parseFloat(getComputedStyle(card).top);
      const top = card.getBoundingClientRect().top;
      return Math.min(1, Math.max(0, (innerHeight - top) / (innerHeight - stop)));
    });
    cards.forEach((card, i) => {
      const covered = progress.slice(i + 1).reduce((a, b) => a + b, 0);
      card.style.transform = covered ? `scale(${1 - 0.05 * covered})` : '';
    });
  }
}
let ticking = false;
const requestScroll = () => {
  if (ticking) return;
  ticking = true;
  requestAnimationFrame(() => {
    ticking = false;
    onScroll();
  });
};
addEventListener('scroll', requestScroll, { passive: true });
addEventListener('resize', requestScroll);
onScroll();

/* Menú mobile */
const burger = $('[data-burger]');
const menu = $('[data-menu]');
function setMenu(open: boolean) {
  document.documentElement.classList.toggle('menu-open', open);
  burger?.setAttribute('aria-expanded', String(open));
  burger?.setAttribute('aria-label', open ? 'Cerrar menú' : 'Abrir menú');
  if (menu) menu.inert = !open;
}
burger?.addEventListener('click', () => setMenu(burger.getAttribute('aria-expanded') !== 'true'));
$('[data-menu-overlay]')?.addEventListener('click', () => setMenu(false));
menu?.addEventListener('click', () => setMenu(false));
addEventListener('keydown', (e) => e.key === 'Escape' && setMenu(false));

/* Fotos del hero que se alternan */
const photos = $$('.intro-image img');
if (photos.length && !reduced) {
  let current = 0;
  setInterval(() => {
    photos[current].classList.remove('is-active');
    current = (current + 1) % photos.length;
    photos[current].classList.add('is-active');
  }, 2000);
}

/* Cursor "Ver proyecto" sobre los proyectos */
const pill = $('[data-cursor-pill]');
if (pill && matchMedia('(hover: hover) and (pointer: fine)').matches) {
  let x = 0, y = 0, tx = 0, ty = 0, frame = 0;
  const place = () => (pill.style.transform = `translate(${x}px, ${y}px) translate(-50%, -50%)`);
  const follow = () => {
    x += (tx - x) * 0.25;
    y += (ty - y) * 0.25;
    place();
    frame = Math.abs(tx - x) + Math.abs(ty - y) > 0.2 ? requestAnimationFrame(follow) : 0;
  };
  for (const target of $$('[data-cursor]')) {
    target.addEventListener('pointerenter', (e) => {
      x = tx = e.clientX;
      y = ty = e.clientY;
      place();
      pill.classList.add('is-visible');
    });
    target.addEventListener('pointermove', (e) => {
      tx = e.clientX;
      ty = e.clientY;
      if (!frame) frame = requestAnimationFrame(follow);
    });
    target.addEventListener('pointerleave', () => pill.classList.remove('is-visible'));
  }
}

/* Filtros de la página de proyectos */
const gallery = $('[data-gallery]');
if (gallery) {
  const size = Number(gallery.dataset.pageSize);
  const tiles = $$('.tile', gallery);
  const more = $('[data-more]', gallery)!;
  const filters = $$('[data-filter]', gallery);
  let category = '';
  let visible = size;
  const render = () => {
    const matches = tiles.filter((t) => !category || t.dataset.category === category);
    tiles.forEach((t) => {
      const show = matches.indexOf(t) >= 0 && matches.indexOf(t) < visible;
      t.classList.toggle('is-entering', show && t.hidden);
      t.hidden = !show;
    });
    more.hidden = matches.length <= visible;
  };
  filters.forEach((f) =>
    f.addEventListener('click', () => {
      category = f.dataset.filter ?? '';
      visible = size;
      filters.forEach((o) => o.setAttribute('aria-pressed', String(o === f)));
      render();
    }),
  );
  more.addEventListener('click', () => {
    visible += size;
    render();
  });
}

/* Preguntas frecuentes */
for (const item of $$('[data-faq]')) {
  const button = $('button', item)!;
  const answer = $('.faq__answer', item)!;
  button.addEventListener('click', () => {
    const open = item.classList.toggle('is-open');
    button.setAttribute('aria-expanded', String(open));
    answer.inert = !open;
  });
}

/* Formulario: se envía por Formspree o, si no está configurado, abre un mail ya escrito */
const form = $<HTMLFormElement>('[data-contact-form]');
form?.addEventListener('submit', async (event) => {
  event.preventDefault();
  const data = new FormData(form);
  const { endpoint, email } = form.dataset;
  const title = `Contacto de ${data.get('nombre')}`;
  if (!endpoint) {
    const subject = encodeURIComponent(title);
    const body = encodeURIComponent(`${data.get('mensaje')}\n\n${data.get('nombre')}\n${data.get('email')}`);
    location.href = `mailto:${email}?subject=${subject}&body=${body}`;
    return;
  }
  const button = $<HTMLButtonElement>('button', form)!;
  const status = $('[data-form-status]', form)!;
  const setState = (state: string, text: string) => {
    button.dataset.state = state;
    status.textContent = text;
  };
  button.disabled = true;
  data.set('subject', title);
  setState('sending', '');
  try {
    const response = await fetch(endpoint, { method: 'POST', body: data, headers: { Accept: 'application/json' } });
    if (!response.ok) throw new Error(String(response.status));
    form.reset();
    setState('sent', '¡Mensaje enviado!');
  } catch {
    setState('error', 'Algo salió mal');
  }
  button.disabled = false;
  setTimeout(() => {
    delete button.dataset.state;
    status.textContent = '';
  }, 4000);
});
