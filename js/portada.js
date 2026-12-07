const track = document.querySelector('#route-track');
const catalog = document.querySelector('#rutas');
const cards = [...track.querySelectorAll('.course')];
const routeItems = cards.map(card => card.parentElement);
const routeNumbers = new Map(routeItems.map((item, index) => [item, index + 1]));
const controls = catalog.querySelector('.carousel-controls');
const toggle = document.querySelector('#carousel-toggle');
const routePosition = controls.querySelector('.carousel-position');
const previous = catalog.querySelector('.carousel-prev');
const next = catalog.querySelector('.carousel-next');
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
let autoPlay = !reducedMotion.matches;
let visible = !('IntersectionObserver' in window);
let timer;
let drag;
let carouselFrame;
let scrollTimer;
let moving = false;
const steps = [];

function routeOffset(item) {
  return item.offsetLeft - track.firstElementChild.offsetLeft;
}

function nearestRoute() {
  return [...track.children].reduce((nearest, item) =>
    Math.abs(routeOffset(item) - track.scrollLeft) < Math.abs(routeOffset(nearest) - track.scrollLeft)
      ? item : nearest);
}

function rebaseCarousel(anchor, align = false) {
  const before = routeOffset(anchor);
  const left = track.scrollLeft;
  let index = [...track.children].indexOf(anchor);
  if (index === 2 && !align) return;

  track.classList.add('is-rebasing');
  while (index < 2) {
    track.insertBefore(track.lastElementChild, track.firstElementChild);
    index++;
  }
  while (index > 2) {
    track.append(track.firstElementChild);
    index--;
  }
  const offset = routeOffset(anchor);
  track.scrollTo({ left: align ? offset : left + offset - before, behavior: 'instant' });
  track.classList.remove('is-rebasing');
  requestCarouselFrame();
}

function finishScroll() {
  if (drag) return;
  rebaseCarousel(nearestRoute());
  moving = false;
  if (steps.length) advance(steps.shift());
}

function scheduleScrollEnd() {
  clearTimeout(scrollTimer);
  scrollTimer = setTimeout(finishScroll, 140);
}

function drawCarousel() {
  carouselFrame = undefined;
  const start = track.scrollLeft;
  const width = track.clientWidth;
  if (!width) return;
  const items = [...track.children].map(element => ({ element, left: element.offsetLeft, width: element.offsetWidth }));
  const visibleItems = items.flatMap(item => {
    const overlap = Math.min(item.left + item.width, start + width) - Math.max(item.left, start);
    const inView = overlap >= item.width * .6;
    for (const control of item.element.querySelectorAll('a, button')) {
      if (control !== document.activeElement && control.tabIndex !== (inView ? 0 : -1)) {
        control.tabIndex = inView ? 0 : -1;
      }
    }
    return inView ? [routeNumbers.get(item.element)] : [];
  });
  const first = visibleItems[0];
  const last = visibleItems.at(-1);
  const range = first === last ? first : first < last ? first + '–' + last
    : (first === items.length ? first : first + '–' + items.length) + ' y ' + (last === 1 ? last : '1–' + last);
  if (first) {
    const text = 'Rutas ' + range + ' de ' + items.length;
    if (routePosition.textContent !== text) routePosition.textContent = text;
  }
  if (reducedMotion.matches) return;

  const center = start + width / 2;
  items.forEach(item => {
    const distance = Math.max(-1, Math.min(1, (item.left + item.width / 2 - center) / (width / 2)));
    const depth = Math.abs(distance);
    const card = item.element.firstElementChild;
    card.style.setProperty('--depth', String(1 - depth * .09));
    card.style.setProperty('--turn', (-distance * 13) + 'deg');
    card.style.setProperty('--lift', (depth * 10) + 'px');
  });
}

function requestCarouselFrame() {
  if (carouselFrame === undefined) carouselFrame = requestAnimationFrame(drawCarousel);
}

function scrollToRoute(left) {
  track.scrollTo({ left, behavior: reducedMotion.matches ? 'instant' : 'smooth' });
}

function advance(direction) {
  if (moving) {
    steps.push(direction);
    return;
  }
  const anchor = nearestRoute();
  rebaseCarousel(anchor);
  const target = direction > 0 ? anchor.nextElementSibling : anchor.previousElementSibling;
  moving = true;
  scrollToRoute(routeOffset(target));
  scheduleScrollEnd();
}

function updatePlayback() {
  clearTimeout(timer);
  toggle.setAttribute('aria-checked', String(autoPlay));
  if (autoPlay && visible && !document.hidden && !drag && !catalog.matches(':hover, :focus-within')) {
    timer = setTimeout(() => {
      advance(1);
      updatePlayback();
    }, 2000);
  }
}

controls.hidden = false;
previous.hidden = next.hidden = false;
track.addEventListener('scroll', () => {
  requestCarouselFrame();
  scheduleScrollEnd();
}, { passive: true });
window.addEventListener('resize', requestCarouselFrame);
rebaseCarousel(routeItems[0], true);
previous.addEventListener('click', () => {
  advance(-1);
  updatePlayback();
});
next.addEventListener('click', () => {
  advance(1);
  updatePlayback();
});
catalog.classList.add('carousel-ready');
toggle.addEventListener('click', () => {
  autoPlay = !autoPlay;
  updatePlayback();
});
for (const event of ['mouseenter', 'mouseleave', 'focusin', 'focusout']) {
  catalog.addEventListener(event, () => setTimeout(updatePlayback, 0));
}
if ('IntersectionObserver' in window) {
  const observer = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    updatePlayback();
  }, { threshold: 0.25 });
  observer.observe(track);
}

track.addEventListener('keydown', event => {
  if (event.target !== track || !['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
  event.preventDefault();
  if (event.key === 'Home' || event.key === 'End') {
    steps.length = 0;
    moving = false;
    rebaseCarousel(event.key === 'Home' ? routeItems[0] : routeItems.at(-1), true);
  } else advance(event.key === 'ArrowRight' ? 1 : -1);
});

track.addEventListener('pointerdown', event => {
  steps.length = 0;
  moving = false;
  if (event.pointerType !== 'mouse') {
    autoPlay = false;
    updatePlayback();
    return;
  }
  if (event.button !== 0) return;
  drag = { id: event.pointerId, x: event.clientX, left: track.scrollLeft };
  updatePlayback();
});
window.addEventListener('pointermove', event => {
  if (drag?.id !== event.pointerId) return;
  const distance = event.clientX - drag.x;
  if (!track.hasAttribute('data-dragging') && Math.abs(distance) < 7) return;
  if (!track.hasPointerCapture(event.pointerId)) track.setPointerCapture(event.pointerId);
  track.setAttribute('data-dragging', '');
  track.scrollLeft = drag.left - distance;
});
function stopDrag(event) {
  if (drag?.id !== event.pointerId) return;
  drag = undefined;
  track.removeAttribute('data-dragging');
  scheduleScrollEnd();
  updatePlayback();
}
window.addEventListener('pointerup', stopDrag);
window.addEventListener('pointercancel', stopDrag);
track.addEventListener('lostpointercapture', stopDrag);
track.addEventListener('dragstart', event => event.preventDefault());

document.addEventListener('visibilitychange', updatePlayback);
reducedMotion.addEventListener('change', () => {
  if (reducedMotion.matches) autoPlay = false;
  requestCarouselFrame();
  updatePlayback();
});
updatePlayback();

for (const card of cards) {
  const button = card.querySelector('.course-details');
  button.hidden = false;
  button.addEventListener('click', () => {
    const expanded = card.toggleAttribute('data-expanded');
    button.setAttribute('aria-expanded', String(expanded));
    button.textContent = expanded ? 'Ocultar detalles' : 'Ver detalles';
  });
}

const search = document.querySelector('.search');
const searchToggle = search.querySelector('.search-toggle');
const searchClear = search.querySelector('.search-clear');
const input = search.querySelector('input');
const results = search.querySelector('.search-panel');
const resultsList = results.querySelector('ul');
const status = results.querySelector('.search-status');

function normalize(text) {
  return text.toLocaleLowerCase('es').normalize('NFD').replace(/\p{M}/gu, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
}

const routes = cards.map(card => {
  const title = card.querySelector('h3').textContent;
  const level = card.querySelector('.course-level').textContent;
  const description = card.querySelector('.course-description').textContent;
  const href = card.querySelector('.course-link').getAttribute('href');
  const image = card.querySelector('.course-art img')?.getAttribute('src');
  return { title, level, href, image, terms: normalize([title, level, description, card.dataset.topics].join(' ')) };
});
const routesByHref = new Map(routes.map(route => [route.href, route]));
const topics = [
  ['presente perfecto', 'present perfect', 'preterito perfecto', 'have you ever', 'have been doing'],
  ['entrevista laboral', 'entrevista de trabajo', 'job interview', 'job interviews'],
  ['trabajo', 'trabajos', 'trabajar', 'work', 'working', 'workplace', 'job', 'jobs', 'profesion', 'profesiones', 'employment', 'occupation', 'occupations', 'empleo', 'career', 'office', 'colleagues', 'colegas', 'work activities', 'job interview'],
  ['familia', 'familias', 'familiar', 'familiares', 'family', 'families', 'relatives', 'parentesco', 'family members', 'family relationships'],
  ['pasado simple', 'past simple', 'simple past', 'preterito simple'],
  ['presente simple', 'present simple', 'simple present'],
  ['presente continuo', 'present continuous', 'present progressive'],
  ['viaje', 'viajes', 'travel', 'travelling', 'traveling', 'trip', 'trips'],
  ['comida', 'food', 'meal', 'meals', 'restaurant', 'restaurante'],
  ['pronunciacion', 'pronunciation', 'fonetica', 'phonetics'],
  ['compras', 'shopping', 'going shopping'],
  ['salud', 'health', 'nursing', 'enfermeria']
];
const ignoredWords = new Set(['el', 'la', 'los', 'las', 'de', 'del', 'en', 'y', 'the', 'of', 'and']);
let indexedLessons;
let indexState;

function matchTerms(text, terms) {
  const padded = ' ' + text + ' ';
  return terms.every(group => group.some(term => padded.includes(' ' + term + ' ') ||
    (group.length === 1 && term.length >= 3 && padded.includes(' ' + term))));
}

function queryTerms(query) {
  const groups = [];
  let remaining = ' ' + query + ' ';
  for (const topic of topics) {
    const matches = topic.filter(term => remaining.includes(' ' + term + ' '));
    if (!matches.length) continue;
    groups.push(topic);
    for (const term of matches) remaining = remaining.replaceAll(' ' + term + ' ', ' ');
  }
  for (const word of remaining.trim().split(/\s+/)) {
    if (word && !ignoredWords.has(word)) groups.push([word]);
  }
  return groups.length ? groups : [[query]];
}

function loadLessons() {
  indexState = 'loading';
  const source = document.createElement('script');
  source.src = 'js/indice-clases.js';
  source.onload = () => {
    indexedLessons = lessonIndex.map(([href, routeHref, title, subtitle, keywords]) => ({
      href, route: routesByHref.get(routeHref), title, subtitle, keywords, name: normalize(title + ' ' + subtitle)
    }));
    indexState = 'ready';
    if (!results.hidden) showResults();
  };
  source.onerror = () => {
    indexState = 'error';
    source.remove();
    if (!results.hidden) showResults();
  };
  document.head.append(source);
}

function addResult({ href, title, detail, image, lesson }) {
  const item = document.createElement('li');
  const link = document.createElement('a');
  const badge = document.createElement(image ? 'img' : 'span');
  const label = document.createElement('span');
  const context = document.createElement('small');
  link.href = href;
  if (image) {
    badge.src = image;
    badge.alt = '';
  } else {
    badge.className = lesson ? 'search-symbol' : 'search-cover';
    badge.textContent = lesson ? 'Aa' : 'HE!';
    badge.setAttribute('aria-hidden', 'true');
  }
  if (lesson) link.className = 'lesson-result';
  label.textContent = title;
  context.textContent = detail;
  label.append(context);
  link.append(badge, label);
  item.append(link);
  resultsList.append(item);
}

function showResults() {
  const query = normalize(input.value.trim());
  resultsList.replaceChildren();
  searchClear.hidden = !input.value;
  results.hidden = false;
  if (!query) {
    status.textContent = 'Busca, por ejemplo, trabajo, familia o presente perfecto.';
    return;
  }

  if (!indexState) loadLessons();
  const terms = queryTerms(query);
  const matches = indexedLessons?.filter(lesson => matchTerms(lesson.keywords + ' ' + lesson.name, terms)) ?? [];
  const routeMatches = routes.filter(route => matchTerms(route.terms, terms));
  const rank = lesson => matchTerms(lesson.name, terms) ? 1 : 0;
  matches.sort((a, b) => rank(b) - rank(a));
  status.textContent = indexState === 'loading' ? 'Cargando el índice de clases…' :
    indexState === 'error' ? 'El índice de clases no se pudo cargar. Escribe de nuevo para reintentar.' :
    matches.length === 0 ? 'No encontramos clases para esa búsqueda.' :
    matches.length === 1 ? '1 clase encontrada' : matches.length + ' clases encontradas';

  for (const lesson of matches) {
    const title = lesson.title;
    const subtitle = lesson.subtitle && normalize(lesson.subtitle) !== normalize(title) ? lesson.subtitle : '';
    const detail = [lesson.route?.title, subtitle].filter(Boolean).join(' · ');
    addResult({ href: lesson.href, title, detail, lesson: true });
  }
  for (const route of routeMatches) {
    addResult({ ...route, detail: 'Temario de la ruta · ' + route.level });
  }
}


function closeSearch() {
  search.removeAttribute('data-open');
  searchToggle.setAttribute('aria-expanded', 'false');
  searchToggle.setAttribute('aria-label', 'Abrir buscador');
  results.hidden = true;
}

search.hidden = false;
searchToggle.addEventListener('click', () => {
  if (search.hasAttribute('data-open')) {
    closeSearch();
    return;
  }
  search.setAttribute('data-open', '');
  searchToggle.setAttribute('aria-expanded', 'true');
  searchToggle.setAttribute('aria-label', 'Cerrar buscador');
  input.focus();
});
searchClear.addEventListener('click', () => {
  input.value = '';
  input.focus();
  showResults();
});
input.addEventListener('input', () => {
  if (indexState === 'error') indexState = undefined;
  showResults();
});
input.addEventListener('focus', showResults);
input.addEventListener('click', () => {
  if (results.hidden) showResults();
});
search.addEventListener('submit', event => {
  event.preventDefault();
  if (results.hidden) showResults();
  resultsList.querySelector('a')?.focus();
});
search.addEventListener('keydown', event => {
  if (event.key === 'Escape' && (!results.hidden || search.hasAttribute('data-open'))) {
    event.preventDefault();
    if (searchToggle.getClientRects().length) searchToggle.focus();
    else input.focus();
    closeSearch();
  }
  if (!['ArrowDown', 'ArrowUp'].includes(event.key) || event.target === searchToggle) return;
  if (results.hidden) showResults();
  const links = [...resultsList.querySelectorAll('a')];
  if (!links.length) return;
  event.preventDefault();
  const index = links.indexOf(document.activeElement);
  if (event.key === 'ArrowDown') (links[index + 1] ?? input).focus();
  else if (index > 0) links[index - 1].focus();
  else if (index === 0) input.focus();
  else links.at(-1).focus();
});
search.addEventListener('focusout', event => {
  if (!search.contains(event.relatedTarget)) closeSearch();
});
document.addEventListener('pointerdown', event => {
  if (!search.contains(event.target)) closeSearch();
});
