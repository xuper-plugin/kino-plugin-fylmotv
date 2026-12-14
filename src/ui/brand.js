// The FYLMOTV wordmark: MEGA in white and VIDEO in the accent (#6B47F5), 239 x 64 px, transparent. Rendered once (Arial Black,
// 34 px) and kept as a constant: the screen draws it with no network and no host.
const WORDMARK = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAHIAAABACAMAAADxsdPpAAAAwFBMVEUHCQr8/f0RFxXl5uYLZ0UKVzk0NTVISkomKCjV19YJRy5TVVV0dnYLdlDGx8eoqakGJhmEhoa2t7eXmJgGOCRmaGgJglcXJSA/QUIDNB20x8IRXEJaZGFIhXCdoKFmmYjT4d19gH9/gIBpqpWPvK3d3+DZ5eFdYF+q0MKPx7V+f4ChnZ9OmIAtfGAre14+QD89P0ABYj8dHyAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD8qoVjAAAAQHRSTlP///////////////////////////////////////////////////////////////////8AAAAAAAAAAAAAAAAAEtvrigAAA19JREFUeNrtl9eSmzAUhqUjiSIQHbwum63ZTW/v/3A5ahhscJzEzk34Z3ZGwkLf6fYSsmjRokWLFi26gKDZwlXvL6RASdkURQFF0UjBlboiEiTnSnAuuFRCbfEPN7i8HrHgnK+Rxy20UZILwUUnR6duQhRcjNggTAmMabGW6B3Gd0Vk14wiwSgqvExU1VqoBkA5QmFTCFwVx8ibiyAl+oeQonMEobCYGsk7Tv4cKZVOEgAvpsIqpCkTzGBjqlafFUqqbvUXyNVWNetuLbup5Ded0CW75UiR303hSMytkAeHfzOwDaZH2z4ZAgwo9ghHb/n2M9d+itvbXZJE/kSQaA2RYfmmTgP3sd600f7CIM3zMpQc8GrVTCIRJkTz5e45vqcbG8xK3x77E7HeZR4JJMioUbXCTeg2tTcA9xt8//4OsBD5ZFPhc76+fUftve49s0uGm5B4LxPqxYLBZmPeTXHVoqd4OMdkTLcx8LV4b9/K+4fGzcquc2NM35cB3SsLB5vcETE6YF7KZxMt1GYcG9Q388BkKzLLtkfmdE4hBiSuY6pdy1hd0XR2+Nx5m51y72btQ2UsN8gAnEt11qMqt85JnGlaFUHNsJ5qOjseswNrW10iJleRL560RyYuic4Wl3JrV4hr0OlltMRFNOsmvB0T8302U1c8DHpka43qk+yu1WtWmw/MiTe6W3w1HCPjMdK2mHEztnVgrnXI1B8B8rpPuKlcFlMWFiGjT58YbQF7KYazkC0ZFGoC3skhkkGP8RbaYGgrKX3hYmMWlK1m3HRIFqOyth8iJsgmSiU5F8nCFXr5/ISWr9BLBieRcXTwOB+H+tdIlu1z+dEYHZN5JGPHqe57viZnImtsTbAO64pdzZaP81IfmnYzOBNJE8OosiDKdX+VfV3MIBMy42ZOzkVGOc1w+phu1tMnhtPI6PiDeuDkWcjITipwvfU6R/zBRl9VAw2H+znIwJYOxiti45k9Gb+DsV9+9RMtHA2p014SsjP1Vr741pqWeTMbxxVvyGy8s35i0P30OUYmPgWRK7rq1M9PvISlUyEdOUkgLcvHEoLyQ5laZFSi+vXD44NbJmm6C07+MKpofVg6+2/e8ir/HtTH7bG7LnG6pGo9kqqQ/EtBFAFZtGjRokWL/m/9BLwpJqFKrG4QAAAAAElFTkSuQmCC";
export const WORDMARK_ASPECT = "16:9";
export const wordmark = () => WORDMARK;

// Kino draws no gradient and no outlined text: the scrims and the Top 10 numbers are small PNGs rendered by
// scripts/render-ui-art.mjs (src/ui/art.js). They are wide or tall on purpose: an Image of `fit: cover` in a box shows the
// ramp whole whatever the box (see the script).
import { SCRIM_DOWN, SCRIM_TOP, SCRIM_RIGHT, NUMBERS } from "./art.js";
/** A ramp from transparent (top) to the page's #0B0A10 (bottom), 1024 x 64. */
export const scrimDown = () => SCRIM_DOWN;
/** A ramp from #0B0A10 (left) to transparent (right), 64 x 256. */
/** A ramp from #0B0A10 at 0.88 (top) to transparent (bottom), 16 x 64. */
export const scrimTop = () => SCRIM_TOP;
export const scrimRight = () => SCRIM_RIGHT;
/** The outlined number 1 to 10 as `{ url, aspect }` (outline #10BD8E, the accent, fill the page's colour); null outside 1..10. */
export const numberArt = (n) => { const a = NUMBERS[Math.trunc(Number(n)) - 1]; return a ? { url: a[0], aspect: a[1] } : null; };
