// VOD sources from FYLMOTV's config, in priority order. Each exports { id, name, kinds, resolve(parsed) }
// where parsed is { kind: "movie"|"episode", id, season?, episode? } and resolve returns one finished
// stream { url, mime?, label?, headers?, alternatives?, subtitles? } or null. A source never throws.
import * as cinejoy from "./cinejoy.js";
import * as frembed from "./frembed.js";
import * as filmu from "./filmu.js";
import * as vidout from "./vidout.js";
import * as vidly from "./vidly.js";
import * as pressplay from "./pressplay.js";
import * as dexter from "./dexter.js";
import * as nxsha from "./nxsha.js";
import * as mapple from "./mapple.js";
import * as server1 from "./server1.js";
import * as fourk from "./fourk.js";
import * as moviesdrive from "./moviesdrive.js";
import * as watched from "./watched.js";

// kino-plugin-latino's HTTP scrapers (Hackstore/SeriesMetro/LaMovie and friends), adapted as VOD sources.
import { scraperSource } from "../scrapers/adapt.js";
import * as lamovie from "../scrapers/sources/lamovie.js";
import * as hackstore from "../scrapers/sources/hackstore.js";
import * as cinecalidad from "../scrapers/sources/cinecalidad.js";
import * as seriesmetro from "../scrapers/sources/seriesmetro.js";
import * as seriesflix from "../scrapers/sources/seriesflix.js";
import * as embed69 from "../scrapers/sources/embed69.js";
import * as zoowomaniacos from "../scrapers/sources/zoowomaniacos.js";
import * as deepflix from "../scrapers/sources/deepflix.js";
import * as pelisplus from "../scrapers/sources/pelisplus.js";
import * as pelispanda from "../scrapers/sources/pelispanda.js";
import * as tioplus from "../scrapers/sources/tioplus.js";

const SCRAPERS = [lamovie, hackstore, cinecalidad, seriesmetro, seriesflix, embed69, zoowomaniacos, deepflix, pelisplus, pelispanda, tioplus].map(scraperSource);

// Priority order: fast API/page sources first, slow multi-step / WebView-capture ones last. Tunable after device testing.
export const SOURCES = [frembed, filmu, vidout, vidly, pressplay, dexter, nxsha, cinejoy, mapple, server1, watched, fourk, moviesdrive, ...SCRAPERS];
