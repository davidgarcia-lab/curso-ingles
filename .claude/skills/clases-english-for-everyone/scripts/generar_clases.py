"""Convierte libretos marcados (.txt) en clases HTML con formato de libro.

Uso (desde la raíz del repositorio):
    python .claude/skills/clases-english-for-everyone/scripts/generar_clases.py \
        --fuentes .claude/skills/clases-english-for-everyone/fuentes/idioms \
        --salida english_everyone_idioms --curso "English for Everyone Idioms"

El formato de las fuentes está descrito en SKILL.md.
"""
import argparse
import html
import re
from pathlib import Path

CLASES = {'lista': 'lesson-list', 'idiom': 'lesson-idiom', 'repaso': 'lesson-review',
          'objetivo': 'lesson-goals', 'idioms': 'lesson-idioms', 'historia': 'lesson-story',
          'gramatica': 'grammar', 'pronunciacion': 'lesson-sounds', 'hablar': 'lesson-speaking',
          'escribir': 'lesson-writing', 'despedida': 'lesson-closing'}
ENTRADAS = {'idioms', 'lista', 'idiom', 'repaso'}   # secciones donde se destacan las expresiones
IPA = re.compile(r'(?<![\w/])/[^/\s][^/]*/')


# Expresiones que llevan comas propias: no se parten al armar las listas
CON_COMA = ['lock, stock, and barrel', 'hook, line, and sinker',
            "you can't have your cake and eat it, too", 'you win some, you lose some']


def separa(t):
    for c in CON_COMA:
        t = t.replace(c, c.replace(', ', '\x00'))
    return [x.replace('\x00', ', ') for x in re.split(r', (?!but\b)', t)]


def esc(t):
    return html.escape(t, quote=False)


def narr(t):
    """Texto en español sin etiqueta; solo la fonética va en negrita."""
    out, i = '', 0
    for m in IPA.finditer(t):
        out += esc(t[i:m.start()]) + f'<strong>{esc(m[0])}</strong>'
        i = m.end()
    return out + esc(t[i:])


def en(t):
    return f'<span id="sufijo_30">{esc(t)}</span>'


def es(t):
    return f'<span id="sufijo_31">{esc(t)}</span>'


def tokens(linea):
    out = []
    for m in re.finditer(r'\[([^\]]*)\]|\{([^}]*)\}|([^\[\]{}]+)', linea):
        out.append(('E', m[1]) if m[1] is not None else ('T', m[2]) if m[2] is not None else ('N', m[3]))
    return out


def pinta(toks):
    out = ''
    for i, (k, t) in enumerate(toks):
        if k == 'T':
            # «¿… {de vanguardia?}»: el cierre pertenece a la frase, no a la traducción
            antes = ''.join(x for q, x in toks[:i])
            if t.endswith('?') and '¿' not in t and '¿' in antes:
                out += es(t[:-1]) + '?'
                continue
        out += {'N': narr, 'E': en, 'T': es}[k](t)
    return out


class Bloques:
    """Acumula <p> y listas, uniendo las listas contiguas del mismo tipo."""

    def __init__(self):
        self.b = []

    def p(self, toks):
        h = pinta(toks).strip()
        if h:
            self.b.append(('p', h))

    def li(self, clase, h):
        if self.b and self.b[-1][0] == clase:
            self.b[-1][1].append(h)
        else:
            self.b.append((clase, [h]))

    def html(self):
        out = []
        for k, v in self.b:
            if k == 'p':
                out.append(f'<p>{v}</p>')
            elif k == 'raw':
                out.append(v)
            else:
                out += [f'<div class="{k}">', '<ul>', *(f'<li>{x}</li>' for x in v), '</ul>', '</div>']
        return '\n'.join(out)


def ultima_frase(toks):
    """Parte el párrafo en (frases cerradas, frase abierta antes del ejemplo)."""
    for i in range(len(toks) - 1, -1, -1):
        k, t = toks[i]
        if k == 'N':
            ms = list(re.finditer(r'[.?!…:]["»)]?(?:\s+|$)', t))
            if ms:
                c = ms[-1].end()
                return toks[:i] + [('N', t[:c])], [x for x in [('N', t[c:])] + toks[i + 1:] if x[1].strip()]
        elif re.search(r'[.?!]["»]?$', t):
            return toks[:i + 1], [x for x in toks[i + 1:] if x[1].strip()]
    return [], [x for x in toks if x[1].strip()]


def normal(t):
    return re.sub(r'[^\w ]', '', t.lower()).strip()


def frases(toks):
    out, act = [], []
    for k, t in toks:
        if k != 'N':
            act.append((k, t))
            if re.search(r'[.?!]["”]?$', t):
                out.append(act)
                act = []
            continue
        for x in re.split(r'(?<=[.?!…])(?=\s+[A-ZÁÉÍÓÚÑ¿¡"])', t):
            if act and re.match(r'\s+[A-ZÁÉÍÓÚÑ¿¡]', x) and re.search(r'[.?!…]$', act[-1][1].rstrip()):
                out.append(act)
                act = []
            act.append((k, x))
        if re.search(r'[.?!…]\s*$', t):
            out.append(act)
            act = []
    return out + ([act] if act else [])


def parrafo(toks, seccion, B, metas):
    """Escribe el párrafo; la frase que presenta una expresión del objetivo va destacada."""
    if seccion != 'idioms':
        return B.p(toks)
    act = []
    for f in frases(toks):
        if any(f[i][0] == 'E' and f[i + 1] == ('N', ' – ') and f[i + 2][0] == 'T' and normal(f[i][1]) in metas
               for i in range(len(f) - 2)):
            B.p(act)
            act = []
            B.b.append(('raw', f'<div class="vocabulary">\n<p>{pinta(f).strip()}</p>\n</div>'))
        else:
            act += f
    B.p(act)


def linea(texto, seccion, B, metas):
    tk, buf, i = tokens(texto), [], 0
    while i < len(tk):
        k, t = tk[i]
        # 1) Lista en inglés tras dos puntos: «Sobre la amistad: [a, b, c] y [d.]»
        if k == 'E' and buf and buf[-1][0] == 'N' and buf[-1][1].rstrip().endswith(':'):
            j, grupo = i, [('E', t)]
            while j + 2 < len(tk) and tk[j + 1][0] == 'N' and tk[j + 1][1] in (', ', ' y ') and tk[j + 2][0] == 'E' \
                    and not re.search(r'[.?!]$', tk[j][1]):
                grupo += tk[j + 1:j + 3]
                j += 2
            seguido = j + 1 < len(tk) and (tk[j + 1][1].startswith(' –') or tk[j + 1][1][0] in ',;')
            seps = [x for q, x in grupo if q == 'N']
            repite = 'epit' in buf[-1][1] or 'epet' in buf[-1][1]
            if not seguido and (seccion == 'objetivo' or repite) and (len(grupo) > 1 or ', ' in t):
                B.p(buf)
                buf = []
                clase = 'vocabulary' if seccion == 'objetivo' else 'examples'
                if ', ' in seps and ' y ' in seps[:-1]:      # parejas: [win] y [beat], [borrow] y [lend]
                    for q in range(0, len(grupo), 4):
                        B.li(clase, en(grupo[q][1].rstrip('.')) + ' y ' + en(grupo[q + 2][1].rstrip('.')))
                else:
                    for q, x in grupo:
                        if q == 'E':
                            for it in separa(x):
                                it = re.sub(r'(?<=\w)\.$', '', it)
                                if seccion == 'objetivo':
                                    metas.add(normal(it))
                                B.li(clase, en(it))
                i = j + 1
                continue
        # 2) Pareja de estudio: «[English] – {traducción.}»
        if k == 'E' and i + 2 < len(tk) and tk[i + 1] == ('N', ' – ') and tk[i + 2][0] == 'T':
            tr = tk[i + 2][1]
            sig = tk[i + 3][1] if i + 3 < len(tk) else ''
            cerradas, abierta = ultima_frase(buf)
            crudo = ''.join(x for q, x in abierta)
            entera = re.search(r'[.?!…,;]["»]?$', tr) and not re.match(r'\s*[–,;:.?!)]', sig)
            en_pregunta = '¿' in crudo and '?' not in crudo
            en_lista = seccion == 'lista' and abierta      # «la palabra [joy] – {alegría.}» no es una entrada
            if entera and not en_pregunta and not en_lista and not crudo.endswith(' y ') and not any(q == 'T' for q, x in abierta):
                cabeza = seccion in ENTRADAS and not re.search(r'[.?!]["”]?$', t)
                clase = 'vocabulary' if cabeza else 'examples'
                par = en(t) + ' – ' + es(tr)
                parrafo(cerradas, seccion, B, metas)
                if len(crudo.split()) == 1 and not crudo.rstrip().endswith(','):                  # «Y», «O», «Pero»: no forma párrafo propio
                    B.b.append(('raw', f'<div class="{clase}">\n<p>{pinta(abierta).strip()} {par}</p>\n</div>'))
                else:
                    if abierta:
                        q, x = abierta[-1]
                        x = re.sub(r',$', ':', x.rstrip())      # «Por ejemplo,» → «Por ejemplo:»
                        abierta[-1] = (q, x)
                        if q == 'E' or not re.search(r'[,;:…]$', x):
                            abierta.append(('N', ':'))
                        B.p(abierta)
                    B.li(clase, par)
                buf = []
                i += 3
                continue
        buf.append((k, t))
        i += 1
    parrafo(buf, seccion, B, metas)


def leccion(texto):
    L = texto.rstrip('\n').split('\n')
    t_en, t_es = L[0].split(' – ', 1)
    out = [f'<h2>{en(t_en)} – {es(t_es)}</h2>']
    sec, B, i, metas = 'inicio', Bloques(), 1, set()

    def cierra():
        h = B.html()
        if h and sec == 'inicio':
            out.append(h)
        elif h:
            out.append(f'<section class="lesson-section {CLASES[sec]}">\n<h3>{pinta(tokens(titulo))}</h3>\n{h}\n</section>')

    titulo = ''
    while i < len(L):
        l = L[i]
        if l.startswith('## '):
            cierra()
            sec, titulo = l[3:].split('|')
            B = Bloques()
        elif i + 1 < len(L) and L[i + 1].startswith('<< '):
            h = []
            while i + 1 < len(L) and L[i + 1].startswith('<< '):
                h.append(f'<p><em>{en(L[i][1:-1])}</em></p>\n<p class="navigate-reading-translation"><span id="sufijo_23">{esc(L[i + 1][3:])}</span></p>')
                i += 2
            B.b.append(('raw', '<div class="reading">\n' + '\n'.join(h) + '\n</div>'))
            continue
        elif sec == 'inicio':
            B.p(tokens(l))
        else:
            linea(l, sec, B, metas)
        i += 1
    cierra()
    return t_en, '\n'.join(out)


# Solo hay botón si la clase tiene traducciones ocultables (sufijo_23)
BOTON = '<button id="toggleBtn">Mostrar traducción</button>\n'

PAGINA = '''<!DOCTYPE html>
<html lang="es">
<head>
    <meta charset="UTF-8">
    <meta http-equiv="X-UA-Compatible" content="IE=edge">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>{n}. {titulo} | {curso}</title>
    <link rel="stylesheet" href="../css/estilos1.css">
    <link rel="stylesheet" href="../css/practica-2.css">
    <link rel="stylesheet" href="../css/practica-everyone.css">
    <link rel="stylesheet" href="../css/clase-libro.css">
    <script src="../js/practica2.js" defer></script>
</head>

<body>

<header id="everyone-header">

<h1>{curso}</h1>

</header>

<div class="contenedor">

<div id="segmento">

<div class="lesson-reader lesson-book">

<div class="player-fixed">

</div>

<div id="texto">

{boton}{cuerpo}

</div>

</div>

</div>

</div>

<script src="../js/script3.js"></script>
<script src="../js/script4.js"></script>

<nav class="barra-clases" aria-label="Navegaci&#243;n entre clases">
  <a href="../English_for_everyone.html" class="barra-volver"><span aria-hidden="true">&#8592;</span> Volver al curso</a>
{nav}</nav>

</body>

</html>
'''


def main():
    a = argparse.ArgumentParser()
    a.add_argument('--fuentes', required=True, type=Path)
    a.add_argument('--salida', required=True, type=Path)
    a.add_argument('--curso', required=True)
    a.add_argument('--clases', help='solo estas clases: 3 o 1-10')
    o = a.parse_args()
    lim = [int(x) for x in (o.clases or '0-9999').split('-')]
    fs = sorted(o.fuentes.glob('*.txt'), key=lambda p: int(p.stem))
    o.salida.mkdir(exist_ok=True)
    for f in fs:
        n = int(f.stem)
        if not lim[0] <= n <= lim[-1]:
            continue
        titulo, cuerpo = leccion(f.read_text(encoding='utf-8'))
        nav = ''
        if n > 1:
            nav += f'  <a href="{n - 1}.html" class="barra-anterior" rel="prev"><span aria-hidden="true">&#8249;</span> Anterior</a>\n'
        if n < len(fs):
            nav += f'  <a href="{n + 1}.html" class="barra-siguiente" rel="next">Siguiente <span aria-hidden="true">&#8250;</span></a>\n'
        (o.salida / f'{n}.html').write_text(
            PAGINA.format(n=n, boton=BOTON if 'sufijo_23' in cuerpo else '', titulo=esc(titulo), curso=o.curso, cuerpo=cuerpo, nav=nav), encoding='utf-8', newline='\n')
        print(f'                <li><a href="{o.salida.name}/{n}.html" target="_blank">{n}. {esc(titulo)}</a></li>')


if __name__ == '__main__':
    main()
