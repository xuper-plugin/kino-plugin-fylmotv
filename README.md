# FYLMOTV

<img src="previews/1.jpg" width="280" alt="FYLMOTV en Kino">

Plugin de [Kino](https://kinotvapp.github.io/kino-plugins/) con películas, series, canales de TV y radio en un solo catálogo que se actualiza solo.

## Qué trae

- **Inicio «Los mundos»:** entras por el mundo que te gusta (K-dramas, anime, Studio Ghibli, Marvel, Pixar y más) y cada uno tiene su propia
  pantalla.
- **Más secciones:** Películas, Series, Anime, Doramas, Documentales, Animados, Donghua, Explorar (para filtrar), Seguir viendo, TV y Radio.
- **Varias copias por título**, con tu idioma preferido primero. Las demás quedan en el menú **Servidor**.
- Un widget para la pantalla de inicio del celular. Con [API KIMDb](https://github.com/kinotvapp/kino-plugin-imdb-api) y Kino 1.0.0 o más
  nuevo, también el tráiler en la ficha.

## Instalar

En Kino toca **Plugins ▸ Agregar plugins** y busca «FYLMOTV», o toca **+** y pega la dirección de este repositorio. En la TV, la tienda está en
**Ajustes ▸ Plugins**.

Necesita Kino 0.9.94 o más nuevo y el plugin [Kino Resolver](https://github.com/xuper-plugin/kino-plugin-kino-resolver): mientras falte, la pantalla muestra el botón para instalarlo y no reproduce nada.

Al instalar, Kino muestra en rojo que puede reproducir video y canales desde cualquier servidor que indique y conectarse a cualquier servidor
público de internet.

La primera vez sale una invitación a apoyar el plugin. Es voluntaria: entras igual.

## Desarrollo

El código está en `src/`. `npm run build` lo empaqueta en `plugin.js` y `npm test` corre las pruebas. Los cambios de cada versión están en
[CHANGELOG.md](CHANGELOG.md).

No aloja video: solo muestra enlaces que ya están en internet.
