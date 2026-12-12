# Música para el Alma

Herramienta de Alma (Spacio AM) para crear música **dirigida con la voz**, por capas que se repiten en bucle.
Es una herramienta de la app, no un proyecto, y vive en este repositorio aparte de la app (Juan, 12-dic-2026).

## La idea en una frase

Haces un sonido con la boca, le dices a Alma cómo debe sonar («que sea un chelo, pizzicato»), queda en bucle,
y vas sumando capas y dirigiéndolas con la voz, como un director, hasta tener la canción.

## Qué hay aquí

- `docs/spec-modo-director.md`: el plan (Problema · Solución · Historias · Tickets) y lo que falta decidir.
- `src/index.html` y sus módulos (`ordenes.js`, `notas.js`, `sintes.js`, `motor.js`, `app.js`): el **Modo Director**
  (T1 bucle de voz, T2 del tarareo a notas, T3 órdenes de director sin IA y la escalera de notas). Ábrelo en el navegador;
  sin micrófono, «Simular voz» canta una frase tarareada.
- `pruebas/director.test.js`: las pruebas del intérprete de órdenes y de la cuantización (`node pruebas/director.test.js`).
- `prototipo/banco-musica.html`: el primer prototipo, que suena con Web Audio. Trae Crear, Ideas (3 caminos y
  «Volver a la original»), Aprender (notas que caen) y Combinado (afinador). Ábrelo en el navegador.

## Reglas

- Este repositorio es **público**: aquí no van grabaciones, voces, nombres ni datos de nadie. Lo que cada persona graba
  queda en su aparato o en su propio almacenamiento privado, nunca en el repositorio.
- No se copian sonidos, canciones, diseños ni marcas de otras apps o artistas. Los sonidos se sintetizan o salen de
  bibliotecas libres, con su crédito. Las canciones de ejemplo son de dominio público.
- El método de trabajo es el del Hub de Spacio AM (`jforce15-coder/Hub-Spacioam`: CLAUDE.md, ESTANDARES.md,
  docs/GLOSARIO.md). Todo en español.
