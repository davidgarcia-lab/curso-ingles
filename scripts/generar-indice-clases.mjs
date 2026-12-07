import { existsSync, readFileSync, writeFileSync } from 'node:fs';

const read = file => readFileSync(new URL('../' + file, import.meta.url), 'utf8');
const root = new URL('../', import.meta.url);
const entities = { amp: '&', apos: "'", quot: '"', nbsp: ' ', rsquo: '’', lsquo: '‘', ndash: '–', mdash: '—', hellip: '…', aacute: 'á', eacute: 'é', iacute: 'í', oacute: 'ó', uacute: 'ú', ntilde: 'ñ', uuml: 'ü', iquest: '¿', iexcl: '¡' };

function plain(html) {
  return html.replace(/<[^>]*>/g, ' ')
    .replace(/&(#x[\da-f]+|#\d+|\w+);/gi, (entity, code) => {
      if (code.startsWith('#')) {
        const value = code[1].toLowerCase() === 'x' ? parseInt(code.slice(2), 16) : Number(code.slice(1));
        return value <= 0x10ffff ? String.fromCodePoint(value) : entity;
      }
      return entities[code] ?? entity;
    })
    .replace(/\s+/g, ' ').replace(/\s+([,.;:!?])/g, '$1').trim();
}

function normalize(text) {
  return text.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
}

const home = read('index.html');
const routes = [...home.matchAll(/class="course-link" href="([\w.-]+\.html)"/g)].map(match => match[1]);
if (!routes.length) throw Error('No se encontraron rutas en index.html.');

const lessons = new Map();
const missing = new Set();

for (const route of routes) {
  for (const [, href, label] of read(route).matchAll(/<a\b[^>]*\bhref=["']([\w.-]+\/[\w.-]+\.html)["'][^>]*>([\s\S]*?)<\/a>/gi)) {
    if (lessons.has(href)) continue;
    if (!existsSync(new URL(href, root))) {
      missing.add(href);
      continue;
    }

    const html = read(href).replace(/<!--[\s\S]*?-->|<(script|style|template)\b[^>]*>[\s\S]*?<\/\1>/gi, '');
    const heading = /<h2\b[^>]*>([\s\S]*?)<\/h2>/i.exec(html);
    const content = (heading ? html.slice(heading.index + heading[0].length) : html.split(/<\/h1>/i).at(-1))
      .split(/<h2\b[^>]*\bid=["']he-(?:learning|practice)-title["']/i)[0];
    const title = plain(label);
    const subtitle = heading ? plain(heading[1]) : '';
    const paragraphs = [...content.matchAll(/<(p|li)\b[^>]*>([\s\S]*?)<\/\1>/gi)]
      .slice(0, 9).map(match => plain(match[2]));
    const headings = [...content.matchAll(/<h[2-4]\b[^>]*>([\s\S]*?)<\/h[2-4]>/gi)]
      .map(match => plain(match[1]));
    const intro = paragraphs.filter(text => text.length > 0).join(' ').slice(0, 1500);
    const keywords = normalize([subtitle, ...headings, intro].join(' '));
    lessons.set(href, [href, route, title || subtitle, subtitle, keywords]);
  }
}

const rows = [...lessons.values()];
if (!rows.length) throw Error('El índice de clases está vacío.');
writeFileSync(new URL('js/indice-clases.js', root),
  '// Generado por node scripts/generar-indice-clases.mjs\nconst lessonIndex = [\n' +
  rows.map(row => '  ' + JSON.stringify(row)).join(',\n') + '\n];\n');
console.log(`${rows.length} clases en ${routes.length} rutas. ${missing.size} enlaces sin archivo, omitidos.`);
