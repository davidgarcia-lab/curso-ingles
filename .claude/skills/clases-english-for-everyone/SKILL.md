---
name: clases-english-for-everyone
description: Convierte libretos (guiones "Speaker 1 / Speaker 2") de English for Everyone en clases HTML etiquetadas y con formato de libro para este sitio. Úsala al crear, regenerar o corregir clases de English for Everyone (Idioms, Grammar u otras) a partir de un libreto pegado o de una página de Notion.
---

# Clases de English for Everyone con formato de libro

El trabajo se hace en dos pasos: se **marca** el libreto en un `.txt` y un script genera el HTML.
No escribas el HTML a mano: para corregir una clase, edita su `.txt` y vuelve a generar.

## 1. Marcar el libreto

Un archivo por clase: `fuentes/<curso>/NN.txt` (ejemplos: `fuentes/idioms/`).

```
English title – Título en español
Saludo y presentación. Hoy presentamos la clase titulada [English title] – {Título en español.}
## objetivo|Objetivo de la clase
Nuestro objetivo será aprender… Para saber y pensar: [know your stuff, learn by heart] y [go over my head.]
## idioms|Idioms
Empezamos con [know your stuff] – {saber mucho de tu tema.} [Stuff] son cosas. [Our guide knew his stuff.] – {Nuestro guía sabía muchísimo.}
## historia|Historia
Ahora toca escuchar la historia.
[Tom was never a bookworm…]
<< Tom nunca fue un ratón de biblioteca…
Comentario posterior a la historia.
## gramatica|Gramática
## pronunciacion|Pronunciación
## hablar|A hablar
## escribir|A escribir
## despedida|Hasta la próxima
```

| Marca | Uso | HTML |
|---|---|---|
| `[…]` | todo el inglés, también palabras sueltas dentro de una frase | `<span id="sufijo_30">` |
| `{…}` | traducción que **ya está** en el libreto | `<span id="sufijo_31">` |
| `<< …` | traducción **nueva**, escrita por ti, de un párrafo de historia | `<span id="sufijo_23">` (la oculta el botón) |
| `## clave\|Título` | sección; el título visible se puede cambiar (`idioms\|Proverbios`) | `<section>` + `<h3>` |

Los libretos en formato de conversación, sin historia (las 54 clases de Idioms; ejemplo: `fuentes/idioms/01.txt`), usan otras secciones después del saludo:

```
## lista|Expresiones de la clase
Primero, distintas maneras de describir la edad.
[Young at heart] – {Joven de espíritu.}
## idiom|[Young at heart]
Y ahora, el sexto idiom. [Young at heart] – {Joven de espíritu.} [Young at heart.] En español decimos…
## repaso|Repaso
```

Hay un `## idiom` por cada expresión practicada, y el script los numera. Si la clase contrasta palabras en grupos (Idioms 52 y 53), hay uno por grupo: `## idiom|[Look at] / [See] / [Watch]`. Cada expresión que se repite sola en inglés lleva su propia marca. Sin líneas `<<` no aparece el botón de traducción.

Reglas:

- Conserva el 100 % del texto. Solo se eliminan las etiquetas `Speaker 1:` / `Speaker 2:`. Cada turno es una línea.
- La narración en español no lleva marca. No mezcles idiomas dentro de una marca.
- Nunca pongas una traducción nueva entre `{…}`: es solo para la que trae el libreto.
- La puntuación de cierre va dentro de la marca (`[know your stuff.]`), salvo que pertenezca a la frase en español.
- Dos unidades seguidas llevan marcas separadas: `[I'm parched.] [Parched] – {muerto de sed.}`
- Una entrada no termina en punto (`[Learn the ropes] – {…}`); un ejemplo sí (`[She learned fast.] – {…}`). El script usa ese punto para distinguirlos.
- Cada párrafo de historia es una sola marca `[…]` seguida de su línea `<<`. Traduce de forma natural, con « » en los diálogos y los mismos nombres en todo el curso.
- La fonética se escribe `/noʊ/`, sin marca; el script la pone en negrita.
- Si una expresión lleva comas propias (`lock, stock, and barrel`), agrégala a `CON_COMA` en el script.

## 2. Generar

Desde la raíz del repositorio:

```
python .claude/skills/clases-english-for-everyone/scripts/generar_clases.py --fuentes .claude/skills/clases-english-for-everyone/fuentes/idioms --salida english_everyone_idioms --curso "English for Everyone Idioms"
```

Para regenerar solo algunas clases, agrega `--clases 1-10` (o `--clases 7`).

El script imprime los `<li>` para `English_for_everyone.html`. Si el curso es nuevo, pégalos en un `<details>` como los demás. Después actualiza el buscador:

```
node scripts/generar-indice-clases.mjs
```

Los estilos están en `css/clase-libro.css`, bajo `.lesson-book`: no afectan a otros cursos.
El script sobrescribe la carpeta de salida, así que los cambios hechos a mano en el HTML (por ejemplo, un reproductor de Spotify en `.player-fixed`) se pierden al regenerar. Si ya los hay, aplica la corrección en el `.txt` y también en el HTML.

## 3. Qué hace el script

- Las listas del objetivo pasan a viñetas en columnas; ahí desaparecen las comas y la «y» final.
- Las entradas van en `<div class="vocabulary">` y los ejemplos en `<div class="examples">`; la narración se corta en `<p>` antes y después.
- Una narración que queda abierta antes de una lista recibe dos puntos («Empezamos con:»); si acababa en coma, la coma se cambia («Por ejemplo:»).
- Una pareja en medio de una frase se queda en su párrafo; si es una expresión del objetivo, la frase entera va destacada.

## 4. Verificar

1. El texto del HTML, sin etiquetas ni `<h3>`, coincide palabra por palabra con el libreto (salvo la «y» de las listas).
2. No quedan `[`, `]`, `{`, `}` en las páginas, ni inglés sin marcar.
3. En el navegador: botón «Mostrar traducción», anterior/siguiente, y ancho de móvil.
