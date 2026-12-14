// Kino answers resolve() only once every pending async call of the plugin has settled, and kino.* cannot be wrapped,
// so once resolveVod has picked, the sources it stopped waiting for are cut at our own call sites (the resolver door,
// the WebView capture, the scrapers' fetch). Reset when the next resolveVod starts.
export const abort = { on: false, noCapture: false };
// noCapture: during the fast sources no WebView capture is tried. A capture Kino refuses (the background "play ahead" on
// the title page) makes Kino throw that whole answer away and resolve again on play, so captures wait for the slow phase.
