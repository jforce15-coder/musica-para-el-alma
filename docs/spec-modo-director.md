# Spec · Modo Director (Música para el Alma)

Kit: construir · Registro de proyectos del Hub: `pjmxkifnjz595` · 12-dic-2026

## Problema

Juan quiere crear música en la app sin saber teoría ni tocar bien un instrumento. Las apps de música piden escoger
instrumentos, compases y pistas con los dedos. La manera natural es la de los músicos que dirigen con la voz: cantan la
idea, le dicen a cada grupo qué tocar y cómo, lo dejan en bucle y suman otra capa.

Referencias que Juan mandó (12-dic-2026, TikTok). Inspiran el método, no se copian:
- **Un cantante pop dirigiendo una orquesta sin saber los términos.** Canta la idea y pide «más suave», «staccato»,
  «busquen el pocket». Lo que importa es lo que se oye.
- **Un músico que arma la canción con la orquesta y el público** (la referencia principal). Pide a cada grupo una nota o
  una frase, ese grupo la repite en bucle y él suma otra («lo mismo pero al revés», «más arriba»). Al final canta encima.
- **Un vocalista que convierte al público en el instrumento** (el creador base). Sin instrumentos, solo voces: cada lugar
  donde se para es una nota, y la gente la canta.

## Solución

Una herramienta de la app, **Música**, cuyo centro es el **Modo Director**:

1. **Haces el sonido:** cantas, tarareas o haces el ritmo con la boca («tum, ta, tum tum, ta»). Queda en bucle.
2. **Dices qué es:** «que suene como chelo, pizzicato». Lo tarareado se vuelve notas (detección de tono) y el ritmo se
   vuelve golpes (bombo, caja, platillo) en ese instrumento.
3. **Diriges cada capa con la voz:** «más suave», «staccato», «una octava arriba», «lo mismo al revés», «a la mitad de
   rápido», «calla los violines», «todos menos el bajo».
4. **Modo voces (la base):** todo con tu voz, sin instrumentos. Tu voz se vuelve coro, armonías, bajo y percusión vocal.
5. **Escalera de notas:** cada lugar de la pantalla es una nota de una escala que siempre suena bien (pentatónica), y la
   vas siguiendo con la voz o con el dedo.
6. **Ideas:** con 3 capas o más, Alma propone 3 caminos para la canción (más bailable, más suave, más épica). Los oyes antes
   de elegir y siempre puedes volver a la original.

Alrededor del Modo Director, lo que ya tiene el prototipo: **Crear** (instrumentos por familia y capas), **Aprender**
(lecciones con notas que caen sobre cualquier instrumento) y **Combinado** (afinador y escuchar el instrumento real).

## Historias de usuario

1. Como usuario, puedo tararear una frase y oírla repetirse en bucle en menos de 2 segundos.
2. Como usuario, puedo decir «que suene como piano» (o chelo, trompeta, kalimba…) y la frase cambia a ese instrumento con
   las mismas notas.
3. Como usuario, puedo hacer el ritmo con la boca y que quede como batería a tiempo con el bucle.
4. Como usuario, puedo dirigir una capa con la voz («más suave», «staccato», «una octava arriba», «al revés») y oír el
   cambio en la siguiente vuelta.
5. Como usuario, puedo crear una canción solo con voces (Modo voces) y que mi voz suene a coro.
6. Como usuario, con 3 capas o más, puedo oír 3 caminos, elegir uno y volver a la original.
7. Como usuario, puedo guardar mi canción y volver a abrirla para seguir sumando capas.
8. Como usuario, puedo cantar encima de todo y grabar esa voz como la última capa.

## Tickets (rebanadas verticales)

- **T1 · Bucle de voz:** micrófono → grabación de 1, 2 o 4 compases con cuenta de entrada → bucle sin cortes y con el tempo
  fijo. Prueba: se oye la frase en bucle y la vuelta no salta.
- **T2 · De la voz a las notas:** detección de tono (YIN) y de golpes → notas y golpes cuantizados → instrumento sintetizado.
- **T3 · Órdenes de director:** voz a texto → Alma convierte la frase en una orden de una lista cerrada (instrumento,
  volumen, articulación, octava, invertir, tempo, callar, solo) → se aplica a la capa. Las órdenes son JSON validado.
- **T4 · Modo voces:** la capa de voz se vuelve coro (armonías por intervalos de la escala, voz grave, percusión vocal).
- **T5 · Ideas y Volver a la original:** 3 variaciones por reglas primero y luego por IA, con copia de la original.
- **T6 · Guardar y abrir:** canciones en el aparato del usuario. Nada sube a un servidor sin su sí.

## Niebla (falta decidir)

- **Dónde vive la página:** GitHub Pages de este repositorio, embebida en la app como herramienta, o servida por el Hub.
  Recomiendo GitHub Pages, porque no toca el Hub y se publica sola al unir.
- **Voz a texto de las órdenes:** la voz local del iPhone (gratis y privada) o la de Alma. Recomiendo la local.
- **Sonidos:** sintetizados (como hoy) o bibliotecas libres de instrumentos reales, más pesadas. Recomiendo empezar
  sintetizado y sumar bibliotecas libres por familia.
- **Micrófono dentro de Pruebas:** el armazón de Pruebas del Hub todavía no deja usar el micrófono (registro
  `pjmxkkdjf8465`). Hasta entonces, el prototipo trae «Simular».
