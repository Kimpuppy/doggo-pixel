// The .dgpx.js DSL, run in the sandbox before any art file. Calls only record plain data with the caller's file:line:col;
// the host reads it back as JSON. Nothing is drawn here.
"use strict";
(() => {
  const host = globalThis.__dgpxHost;
  delete globalThis.__dgpxHost;

  const PRELUDE = "<dgpx-prelude>";
  const NAME = /^[A-Za-z_][A-Za-z0-9_-]*$/;
  const HEX = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i;
  const RESERVED = [".", "_", "#", " "];
  const SPRITE_OPTS = ["base", "w", "h", "mx", "my", "after", "reduce", "swap", "flip", "rot", "outline", "outline8", "inline", "edge", "pivot", "seed", "png", "tile"];
  const ANIM_OPTS = SPRITE_OPTS.concat(["frames", "fps", "loop", "dir", "tracks", "hits", "marks", "next", "figure", "points", "move", "rest", "overscan"]);
  const FX_OPTS = ANIM_OPTS.filter((k) => k !== "tracks" && k !== "move").concat(["ms"]);
  const EXPECT_RULES = ["cross", "ground", "steady", "together", "shows"];
  const SCENE_OPTS = ["w", "h", "fps", "frames"];
  const FRAME_OPTS = ["ms", "hold"];
  const BEHIND_OPTS = ["above"];
  const SHEET_OPTS = ["pad", "cols", "ppu", "tracksOnly"];
  const SPLIT_OPTS = ["png", "base", "frame", "under", "line", "pivot", "close"];
  const LAYER_OPTS = ["seeds", "rect", "keys", "flood", "attach", "beneath", "joint", "gap", "bend", "planted", "picture", "rod", "angles", "tip", "turnAt", "seal", "exact", "pieces", "stretch", "yields", "seam", "strip", "thin", "knobs", "strays", "rim", "specks", "cuff"];
  const STYLE_OPTS = ["edge"];
  const OPS = ["px", "rect", "line", "band", "circ", "ring", "ellipse", "poly", "fill", "text", "grid", "stamp", "pose", "shade", "light", "close", "despeck", "unblend", "restrict", "bridge", "uniform", "mirror", "trim", "fade", "sweep", "trail", "glint", "lights", "bolt", "arc", "burst", "emit", "aura", "scan", "crumble", "onFloor"];

  const reg = { formats: {}, pal: [], palettes: [], ramps: [], assets: [], sheets: [], splits: [], expects: [], style: undefined };
  const fns = [];
  const tables = new Map();
  const defined = {};
  const sheetsDefined = {};

  // parsing a stack is costly and a looped op repeats its stack, so each is parsed once
  const seenStacks = new Map();

  /** The first stack frame outside this prelude: where the art file called us. */
  function here() {
    const stack = String(new Error().stack);
    if (seenStacks.has(stack)) return seenStacks.get(stack);
    let loc = null;
    for (const raw of stack.split("\n")) {
      const line = raw.trim();
      const m = /\((.*):(\d+):(\d+)\)$/.exec(line) || /^at (.*):(\d+):(\d+)$/.exec(line);
      if (m && m[1] !== PRELUDE) {
        loc = { file: m[1], line: +m[2], col: +m[3] };
        break;
      }
    }
    if (seenStacks.size >= 10000) seenStacks.clear();
    seenStacks.set(stack, loc);
    return loc;
  }

  function fail(code, message, extra) {
    const e = new Error(message);
    e.dgpx = true;
    e.code = code;
    e.loc = (extra && extra.loc) || here();
    if (extra && extra.asset) e.asset = extra.asset;
    if (extra && extra.hint) e.hint = extra.hint;
    // { name, from }: the host picks the closest of `from` for a "did you mean" hint
    if (extra && extra.suggest) e.suggest = extra.suggest;
    throw e;
  }

  const fmt = (loc) => `${loc.file}:${loc.line}:${loc.col}`;
  const isPlain = (v) => v !== null && typeof v === "object" && !Array.isArray(v) && Object.getPrototypeOf(v) === Object.prototype;
  const isRecord = (v) => isPlain(v) && (v.__op === true || v.__frame === true || v.__behind === true);
  function valueText(v) {
    if (v === null) return "null";
    if (v === undefined) return "undefined";
    if (Array.isArray(v)) return "an array";
    if (typeof v === "string") return JSON.stringify(v);
    if (typeof v === "number") return String(v);
    return `a ${typeof v}`;
  }

  /** The art file must have called format(1) before any other DSL call. */
  function need(what) {
    const loc = here();
    if (!loc || !reg.formats[loc.file]) fail("format", `${what}() before format(1): an art file starts with format(1)`, { loc, hint: "put format(1) on the first line" });
    return loc;
  }

  /** Whether v is plain data throughout: checkData's fast path, without the error wording. */
  function isData(v) {
    if (v === null || typeof v === "string" || typeof v === "boolean") return true;
    if (typeof v === "number") return Number.isFinite(v);
    if (Array.isArray(v)) {
      for (let i = 0; i < v.length; i++) if (!isData(v[i])) return false;
      return true;
    }
    if (!isPlain(v)) return false;
    for (const k of Object.keys(v)) if (k !== "loc" && !isData(v[k])) return false;
    return true;
  }

  /** Options and op arguments are plain data: numbers, strings, booleans, null, arrays and objects. */
  function checkData(v, path, loc, asset) {
    if (v === null || typeof v === "string" || typeof v === "boolean") return;
    if (typeof v === "number") {
      if (!Number.isFinite(v)) fail("item", `${path} is ${v}; numbers must be finite`, { loc, asset });
      return;
    }
    if (Array.isArray(v)) return v.forEach((x, i) => checkData(x, `${path}[${i}]`, loc, asset));
    if (isPlain(v)) {
      for (const k of Object.keys(v)) if (k !== "loc") checkData(v[k], `${path}.${k}`, loc, asset);
      return;
    }
    fail("item", `${path} is ${valueText(v)}; only items can be functions, and options hold plain data`, { loc, asset });
  }

  function checkOpts(opts, allowed, what, loc, asset) {
    for (const k of Object.keys(opts)) {
      if (!allowed.includes(k)) fail("option", `${what} has no option '${k}'`, { loc, asset, suggest: { name: k, from: allowed } });
    }
  }

  /** Items as data: grids, ops, frames (anim only) and functions (kept here, by id). */
  function items(list, owner, loc, where) {
    const out = [];
    for (const v of list) {
      if (Array.isArray(v)) out.push(...items(v, owner, loc, where));
      else if (typeof v === "string") out.push({ kind: "grid", text: v, loc });
      else if (typeof v === "function") out.push({ kind: "fn", id: fns.push(v) - 1, loc });
      else if (isPlain(v) && v.__op === true) out.push({ kind: "op", name: v.name, args: v.args, loc: v.loc });
      else if (isPlain(v) && v.__frame === true) {
        if (where !== "anim") fail("item", `frame() belongs in an anim(); here it is in ${where}`, { loc: v.loc, asset: owner });
        out.push({ kind: "frame", opts: v.opts, items: v.items, loc: v.loc });
      } else if (isPlain(v) && v.__behind === true) {
        if (where === "an after: list") fail("item", "behind() goes in an fx()'s items; here it is in an after: list", { loc: v.loc, asset: owner });
        out.push({ kind: "behind", above: v.above, items: v.items, loc: v.loc });
      } else {
        fail("item", `got ${valueText(v)} as an item; items are grid strings, drawing ops, frame() or functions`, { loc, asset: owner });
      }
    }
    return out;
  }

  function checkName(kind, name, loc) {
    if (typeof name !== "string" || !NAME.test(name)) {
      fail("asset", `${kind}() needs a name of letters, digits, _ and -, starting with a letter or _; got ${valueText(name)}`, { loc });
    }
  }

  function define(kind, name, args, allowed) {
    const loc = need(kind);
    checkName(kind, name, loc);
    if (defined[name]) fail("asset", `'${name}' is already defined at ${fmt(defined[name])}`, { loc, asset: name });
    let opts = {};
    let rest = args;
    if (isPlain(args[0]) && !isRecord(args[0])) {
      opts = Object.assign({}, args[0]);
      rest = args.slice(1);
    }
    checkOpts(opts, allowed, `${kind} '${name}'`, loc, name);
    if (opts.after !== undefined) opts.after = items([opts.after], name, loc, "an after: list");
    // a track's x, y and below may be functions, kept by id like function items
    if (Array.isArray(opts.tracks)) {
      opts.tracks = opts.tracks.map((t) => {
        if (!isPlain(t)) return t;
        const out = Object.assign({}, t);
        for (const k of ["x", "y", "below"]) {
          if (typeof out[k] !== "function") continue;
          // below as (t, T, x) gives a row per column; a default or rest parameter hides from f.length, so refuse it
          const f = out[k];
          if (k === "below" && f.length < 3) {
            const m = /^[^(=]*\(([^)]*)\)/.exec(String(f));
            const shown = m ? m[1].split(",").filter((p) => p.trim()) : [];
            if (shown.length >= 3 || shown.some((p) => p.trim().startsWith("..."))) {
              fail("option", `track '${t.asset}': below is a function of ${m[1].trim()}; it is (t, T) for a row, or (t, T, x) for the row at each column x, written with no default and no rest`, { loc });
            }
          }
          out[k] = { fn: fns.push(f) - 1, ...(k === "below" && f.length >= 3 ? { columns: true } : {}) };
        }
        // a veil's strength, (t, T) => 0 to 1, kept the same way
        if (isPlain(out.veil) && typeof out.veil.strength === "function") out.veil = Object.assign({}, out.veil, { strength: { fn: fns.push(out.veil.strength) - 1 } });
        return out;
      });
    }
    checkData(Object.assign({}, opts, { after: null }), `${kind} '${name}' options`, loc, name);
    defined[name] = loc;
    const list = items(rest, name, loc, kind === "anim" || kind === "fx" ? "anim" : kind === "scene" ? "a scene" : "a sprite");
    const hasBehind = (l) => l.some((i) => i.kind === "behind" || (i.kind === "frame" && hasBehind(i.items)));
    if (kind !== "fx" && hasBehind(list)) fail("item", `behind() goes in an fx(); here it is in ${kind}() '${name}'`, { loc, asset: name, hint: "fx() has a clock of its own, and its tracks can take each side" });
    // a scene holds place() items and nothing else; place() is only for scenes
    const bad = list.find((i) => (kind === "scene") !== (i.kind === "op" && i.name === "place"));
    if (bad) {
      if (kind === "scene") fail("item", `scene '${name}' holds place() items; got ${bad.kind === "op" ? `${bad.name}()` : bad.kind === "fn" ? "a function" : "a grid"}`, { loc: bad.loc, asset: name, hint: 'place("hero", 40, 120): draw in an asset, then place it' });
      fail("item", "place() belongs in a scene(); in an asset, stamp() draws another asset", { loc: bad.loc, asset: name });
    }
    reg.assets.push(kind === "fx" ? { kind: "anim", name, opts: Object.assign(opts, { fx: true }), items: list, loc } : { kind, name, opts, items: list, loc });
  }

  function checkKey(key, loc) {
    if (typeof key !== "string" || [...key].length !== 1) fail("palette", `palette keys are one character; got ${valueText(key)}`, { loc });
    if (RESERVED.includes(key)) fail("palette", `'${key}' is reserved: . is clear, _ erases, # and space can't be keys`, { loc });
    if (/\s/.test(key)) fail("palette", "a palette key can't be whitespace", { loc });
  }

  /**
   * A host call with the calling file appended for relative paths. JSON answer: { ok }, { err: { code, message, hint } }, or
   * err "nested" when an included file failed (the host keeps that error).
   */
  function ask(fn, loc, ...args) {
    const r = JSON.parse(fn(...args, loc.file));
    if (r.err === "nested") fail("nested", "an included file failed", { loc });
    if (r.err) fail(r.err.code, r.err.message, { loc, hint: r.err.hint });
    return r.ok;
  }

  const dsl = {
    format(n) {
      const loc = here();
      if (loc && reg.formats[loc.file]) fail("format", "format() is called twice in this file", { loc });
      if (n !== 1) fail("format", `format(${valueText(n)}) is not one this doggo-pixel reads; it reads format(1)`, { loc, hint: "start the file with format(1)" });
      reg.formats[loc.file] = 1;
    },

    pal(map) {
      const loc = need("pal");
      if (!isPlain(map)) fail("palette", `pal() takes an object of key: "#rrggbb"; got ${valueText(map)}`, { loc });
      for (const key of Object.keys(map)) {
        checkKey(key, loc);
        const v = map[key];
        if (typeof v !== "string" || !HEX.test(v)) {
          fail("palette", `pal(): '${key}' is ${valueText(v)}; a color is "#rgb" or "#rrggbb"`, { loc, hint: `e.g. pal({ ${key}: "#1a1424" })` });
        }
        reg.pal.push({ key, hex: v, loc });
      }
    },

    use(path) {
      const loc = need("use");
      if (typeof path !== "string" || !/\.hex$/i.test(path)) fail("palette", `use() reads a .hex palette file; got ${valueText(path)}`, { loc });
      const r = ask(host.readPalette, loc, path);
      for (const e of r.entries) {
        const at = { file: r.file, line: e.line, col: 1 };
        checkKey(e.key, at);
        reg.pal.push({ key: e.key, hex: e.hex, loc: at });
      }
    },

    /** Other palettes for the same keys, by name: a .hex file or { key: "#rrggbb" }. */
    palettes(map) {
      const loc = need("palettes");
      if (!isPlain(map)) fail("palette", `palettes() takes an object of name: "file.hex" or { key: "#rrggbb" }; got ${valueText(map)}`, { loc });
      for (const name of Object.keys(map)) {
        if (!/^[A-Za-z][A-Za-z0-9_-]*$/.test(name)) fail("palette", `palettes(): '${name}' is not a palette name: a letter, then letters, digits, _ or -`, { loc });
        if (reg.palettes.some((p) => p.name === name)) fail("palette", `palette '${name}' is defined twice`, { loc });
        const v = map[name];
        let entries;
        if (typeof v === "string" && /\.hex$/i.test(v)) {
          const r = ask(host.readPalette, loc, v);
          entries = r.entries.map((e) => ({ key: e.key, hex: e.hex, loc: { file: r.file, line: e.line, col: 1 } }));
        } else if (isPlain(v)) {
          entries = Object.keys(v).map((key) => {
            if (typeof v[key] !== "string" || !HEX.test(v[key])) fail("palette", `palette '${name}': '${key}' is ${valueText(v[key])}; a color is "#rgb" or "#rrggbb"`, { loc });
            return { key, hex: v[key], loc };
          });
        } else fail("palette", `palette '${name}' is ${valueText(v)}; give a .hex file or { key: "#rrggbb" }`, { loc });
        for (const e of entries) checkKey(e.key, e.loc);
        reg.palettes.push({ name, entries, loc });
      }
    },

    ramps(...keys) {
      const loc = need("ramps");
      for (const k of keys) {
        if (typeof k !== "string" || [...k].length < 2) fail("ramp", `a ramp is a string of two keys or more, dark to light; got ${valueText(k)}`, { loc });
        reg.ramps.push({ keys: k, loc });
      }
    },

    include(path) {
      const loc = need("include");
      if (typeof path !== "string" || !/\.dgpx\.js$/.test(path)) fail("include", `include() reads another .dgpx.js file; got ${valueText(path)}`, { loc });
      ask(host.include, loc, path);
    },

    sprite(name, ...args) {
      define("sprite", name, args, SPRITE_OPTS);
    },

    anim(name, ...args) {
      define("anim", name, args, ANIM_OPTS);
    },

    scene(name, ...args) {
      define("scene", name, args, SCENE_OPTS);
    },

    /** An effect: a one-shot anim with no edge and a stated pivot; ms: [a time per frame]. */
    fx(name, ...args) {
      define("fx", name, args, FX_OPTS);
    },

    /** Where t lies between a and b, 0 to 1, clamped outside them. */
    seg(t, a, b) {
      for (const v of [t, a, b]) if (typeof v !== "number" || !Number.isFinite(v)) fail("runtime", `seg(t, a, b) takes three numbers; got ${valueText(v)}`);
      if (a === b) return t < a ? 0 : 1;
      return Math.max(0, Math.min(1, (t - a) / (b - a)));
    },

    /**
     * For k rounds per `loop` ms starting `phase` in: [round index 0 to k - 1, progress 0 to 1]. Any t, before 0 or past the loop,
     * folds into the loop.
     */
    cycle(t, loop, k = 1, phase = 0) {
      const num = (v) => typeof v === "number" && Number.isFinite(v);
      if (!num(t) || !num(loop) || !num(k) || !num(phase)) fail("runtime", `cycle(t, loop, k, phase) takes numbers; got ${[t, loop, k, phase].map(valueText).join(", ")}`);
      if (loop <= 0) fail("runtime", `cycle(): loop is ${loop}; it is the loop's length in ms, more than 0`);
      if (!Number.isInteger(k) || k < 1) fail("runtime", `cycle(): k is ${k}; it is how many times round a loop, a whole number from 1`);
      const v = (t / loop) * k + phase;
      const n = Math.floor(v);
      return [((n % k) + k) % k, v - n];
    },

    /**
     * One choice per frame with the least total cost over the run: choices[f] lists frame f's options, cost(choice, f) a frame's
     * cost, apart(a, b) the cost between neighbouring frames (Infinity: never). loop joins last to first; keep: n keeps each
     * frame's n cheapest choices first.
     */
    fitCycle(choices, opts = {}) {
      const loc = "fitCycle(choices, { cost, apart, loop, keep })";
      if (!Array.isArray(choices) || !choices.length || !choices.every((c) => Array.isArray(c) && c.length)) fail("runtime", `${loc} takes a list of frames, each a list of choices; got ${valueText(choices)}`);
      if (opts === null || typeof opts !== "object" || Array.isArray(opts)) fail("runtime", `${loc}: the options are an object; got ${valueText(opts)}`);
      const { cost = () => 0, apart = () => 0, loop = false, keep, ...rest } = opts;
      if (typeof cost !== "function" || typeof apart !== "function" || typeof loop !== "boolean" || (keep !== undefined && !(Number.isInteger(keep) && keep >= 1)) || Object.keys(rest).length) {
        fail("runtime", `${loc}: cost(choice, frame) and apart(a, b) are functions giving numbers, loop true or false, keep a whole number from 1; got ${Object.keys(opts).join(", ")}`);
      }
      const number = (v, what) => {
        if (typeof v !== "number" || Number.isNaN(v)) fail("runtime", `fitCycle(): ${what} gave ${valueText(v)}; it gives a number (Infinity: never)`);
        return v;
      };
      // each frame's choices with their own costs, the cheapest kept
      const frames = choices.map((cs, f) => {
        const all = cs.map((c) => ({ c, own: number(cost(c, f), `cost(choice, ${f})`) }));
        return keep === undefined ? all : all.slice().sort((p, q) => p.own - q.own).slice(0, keep);
      });
      const F = frames.length;
      // step costs between neighbouring frames, computed once
      const step = (a, b) => a.map((p) => b.map((q) => number(apart(p.c, q.c), "apart(a, b)")));
      const steps = frames.slice(1).map((cs, f) => step(frames[f], cs));
      const close = loop && F > 1 ? step(frames[F - 1], frames[0]) : undefined;
      // the cheapest run (per fixed start when looping)
      let best;
      const starts = close ? frames[0].map((_, j) => j) : [-1];
      for (const s0 of starts) {
        let at = frames[0].map((p, j) => (s0 < 0 || j === s0 ? p.own : Infinity));
        const back = [];
        for (let f = 1; f < F; f++) {
          const prev = at;
          const from = frames[f].map(() => -1);
          at = frames[f].map((p, j) => {
            let v = Infinity;
            prev.forEach((pv, i) => {
              const w = pv + steps[f - 1][i][j];
              if (w < v) {
                v = w;
                from[j] = i;
              }
            });
            return v + p.own;
          });
          back.push(from);
        }
        const end = at.map((v, j) => (close ? v + close[j][s0] : v));
        let j = end.reduce((bj, v, k) => (v < end[bj] ? k : bj), 0);
        if (!(end[j] < Infinity) || (best && end[j] >= best.total)) continue;
        const path = [j];
        for (let f = F - 1; f > 0; f--) path.unshift((j = back[f - 1][j]));
        best = { total: end[path[F - 1]], path };
      }
      if (!best) fail("runtime", `fitCycle(): no run goes through all ${F} frames${loop ? " and back to the first" : ""}: apart(a, b) is Infinity for every way on somewhere`, { hint: "allow a bigger step between frames, or more choices" });
      return best.path.map((j, f) => frames[f][j].c);
    },

    /** Curves over 0 to 1, for what seg() gives: in starts slowly, out ends slowly. */
    ease: Object.freeze({ in: (u) => u * u, out: (u) => 1 - (1 - u) * (1 - u) }),

    /** An asset in a scene: its pivot on (x, y), playing by the scene's clock. */
    place(...args) {
      const loc = need("place");
      checkData(args, "place()", loc);
      return { __op: true, name: "place", args, loc };
    },

    frame(...args) {
      const loc = need("frame");
      let opts = {};
      let rest = args;
      if (isPlain(args[0]) && !isRecord(args[0])) {
        opts = Object.assign({}, args[0]);
        rest = args.slice(1);
      }
      checkOpts(opts, FRAME_OPTS, "frame()", loc);
      checkData(opts, "frame() options", loc);
      return { __frame: true, opts, items: items(rest, "frame", loc, "a frame()"), loc };
    },

    /** In an fx(): its items draw behind the body; with above: y, only above that row. */
    behind(...args) {
      const loc = need("behind");
      let opts = {};
      let rest = args;
      if (isPlain(args[0]) && !isRecord(args[0])) {
        opts = args[0];
        rest = args.slice(1);
      }
      checkOpts(opts, BEHIND_OPTS, "behind()", loc);
      if (opts.above !== undefined && !Number.isInteger(opts.above)) fail("option", `behind(): above is ${valueText(opts.above)}; it is a row of the fx, a whole number`, { loc });
      return { __behind: true, above: opts.above, items: items(rest, "behind", loc, "a behind()"), loc };
    },

    sheet(name, members, opts) {
      const loc = need("sheet");
      checkName("sheet", name, loc);
      if (sheetsDefined[name]) fail("sheet", `sheet '${name}' is already defined at ${fmt(sheetsDefined[name])}`, { loc });
      if (!Array.isArray(members) || members.length === 0 || !members.every((m) => typeof m === "string")) {
        fail("sheet", `sheet '${name}' takes a list of asset names or globs; got ${valueText(members)}`, { loc });
      }
      const o = opts === undefined ? {} : opts;
      if (!isPlain(o)) fail("sheet", `sheet '${name}' options are an object; got ${valueText(o)}`, { loc });
      checkOpts(o, SHEET_OPTS, `sheet '${name}'`, loc);
      checkData(o, `sheet '${name}' options`, loc);
      sheetsDefined[name] = loc;
      reg.sheets.push({ name, members: members.slice(), opts: Object.assign({}, o), loc });
    },

    /**
     * A rule the check holds a pose() anim to: "cross" (two layers swap front and back), "ground" (a layer on the ground row
     * every frame), "steady" (at most n px per frame), "together" (follow layers move with the lead), "shows" (each layer shows
     * at least a share every frame).
     */
    expect(asset, rule, ...args) {
      const loc = need("expect");
      if (typeof asset !== "string") fail("option", `expect() takes an anim's name first; got ${valueText(asset)}`, { loc });
      if (!EXPECT_RULES.includes(rule)) fail("option", `expect(): the rule is ${EXPECT_RULES.map((r) => `"${r}"`).join(", ")}; got ${valueText(rule)}`, { loc, asset });
      checkData(args, `expect("${asset}", "${rule}")`, loc, asset);
      reg.expects.push({ asset, rule, args, loc });
    },

    /** Project-wide rules, called once: edge, for assets that set none. */
    style(opts) {
      const loc = need("style");
      if (reg.style) fail("option", `style() is called twice; the first is at ${fmt(reg.style.loc)}`, { loc });
      if (!isPlain(opts)) fail("option", `style() takes { ${STYLE_OPTS.join(", ")} }; got ${valueText(opts)}`, { loc });
      checkOpts(opts, STYLE_OPTS, "style()", loc);
      checkData(opts, "style()", loc);
      reg.style = { opts: Object.assign({}, opts), loc };
    },

    /**
     * Cuts one picture (png, or base and frame) into layers, bottom to top, each a sprite <name>_<layer> of its size.
     * A layer is seed points or { seeds, rect, keys, flood }; the cut happens at build time.
     */
    split(name, opts, layers) {
      const loc = need("split");
      checkName("split", name, loc);
      const twice = reg.splits.find((s) => s.name === name);
      if (twice) fail("asset", `split '${name}' is already defined at ${fmt(twice.loc)}`, { loc });
      if (!isPlain(opts)) fail("option", `split '${name}' options are an object: { png or base, frame, under, line, pivot }; got ${valueText(opts)}`, { loc });
      checkOpts(opts, SPLIT_OPTS, `split '${name}'`, loc, name);
      checkData(opts, `split '${name}' options`, loc, name);
      if ((opts.png === undefined) === (opts.base === undefined)) fail("option", `split '${name}' cuts one picture: give png or base`, { loc });
      if (!isPlain(layers) || Object.keys(layers).length === 0) {
        fail("option", `split '${name}' takes its layers as { layer: seeds or { seeds, rect, keys, flood } }, bottom to top; got ${valueText(layers)}`, { loc });
      }
      checkData(layers, `split '${name}' layers`, loc, name);
      const list = [];
      for (const layer of Object.keys(layers)) {
        const part = `${name}_${layer}`;
        if (!NAME.test(layer)) fail("asset", `split '${name}': layer '${layer}' is not a name of letters, digits, _ and -, starting with a letter or _`, { loc });
        if (defined[part]) fail("asset", `split '${name}' makes '${part}', which is already defined at ${fmt(defined[part])}`, { loc, asset: part });
        const v = layers[layer];
        const sel = Array.isArray(v) ? { seeds: v } : isPlain(v) ? Object.assign({}, v) : fail("option", `split '${name}': layer '${layer}' is ${valueText(v)}; give seed points [[x, y], ...] or { seeds, rect, keys, flood }`, { loc });
        checkOpts(sel, LAYER_OPTS, `split '${name}' layer '${layer}'`, loc, part);
        list.push(Object.assign({ name: layer }, sel));
        defined[part] = loc;
        reg.assets.push({ kind: "sprite", name: part, opts: { split: { of: name, layer } }, items: [], loc });
      }
      reg.splits.push({ name, opts: Object.assign({}, opts), layers: list, loc });
    },

    /** `point` turned `deg` degrees clockwise (y down) about `center`, as stamp's rot turns a part: where the next joint lands. */
    turn(point, center, deg) {
      const pair = (v) => Array.isArray(v) && v.length === 2 && v.every((n) => typeof n === "number" && Number.isFinite(n));
      if (!pair(point) || !pair(center)) fail("runtime", `turn() takes a point [x, y], a center [x, y] and degrees; got ${valueText(point)} and ${valueText(center)}`);
      if (typeof deg !== "number" || !Number.isFinite(deg)) fail("runtime", `turn(): degrees is ${valueText(deg)}; it is a number`);
      const rad = (deg * Math.PI) / 180;
      const [dx, dy] = [point[0] - center[0], point[1] - center[1]];
      return [center[0] + dx * Math.cos(rad) - dy * Math.sin(rad), center[1] + dx * Math.sin(rad) + dy * Math.cos(rad)];
    },

    /** A seeded random(): the same numbers on every build (mulberry32). */
    rng(seed) {
      if (!Number.isInteger(seed)) fail("runtime", `rng() takes an integer seed; got ${valueText(seed)}`);
      let a = seed >>> 0;
      return () => {
        a = (a + 0x6d2b79f5) >>> 0;
        let t = a;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
      };
    },
  };

  // a particle's from (birth ms, index) and to (drawn ms) may be functions, kept by id
  const withFns = (name, args) => {
    if ((name !== "burst" && name !== "emit") || !isPlain(args[0]) || !["from", "to"].some((k) => typeof args[0][k] === "function")) return args;
    const o = Object.assign({}, args[0]);
    for (const k of ["from", "to"]) if (typeof o[k] === "function") o[k] = { fn: fns.push(o[k]) - 1 };
    return [o, ...args.slice(1)];
  };

  for (const name of OPS) {
    dsl[name] = (...given) => {
      const loc = need(name);
      const args = withFns(name, given);
      checkData(args, `${name}()`, loc);
      return { __op: true, name, args, loc };
    };
  }

  for (const name of Object.keys(dsl)) {
    // burst stays configurable: an art file's own function of that name may stand in for it
    Object.defineProperty(globalThis, name, { value: dsl[name], writable: false, enumerable: false, configurable: name === "burst" });
  }

  // builds must be reproducible: no clock, no unseeded randomness
  Math.random = function random() {
    fail("sandbox", "Math.random() is not available in art files: a build must come out the same every time", { hint: "use rng(seed): const r = rng(1); r()" });
  };
  const NoDate = function Date() {
    fail("sandbox", "Date is not available in art files: a build must come out the same every time", { hint: "animate with the frame clock (c.frame, c.t) in a function item" });
  };
  NoDate.now = NoDate;
  globalThis.Date = NoDate;

  // a figure's point at `when` from rows [from, to, { name: [x, y] }] (fx ms, anim px), minus the canvas place `at`; `of` picks
  // the figure by asset or track name (first shown of a list). Used by c.point and particle functions; `what` names the call
  const pointOf = (figure, at, what, name, when, of) => {
    if (typeof name !== "string" || name === "") fail("item", `${what}() is given ${name === undefined ? "nothing" : valueText(name)}; it takes a figure's point, as "nearHand"`, { loc: here() });
    if (typeof when !== "number" || !Number.isFinite(when)) fail("item", `${what}("${name}", t) is given ${valueText(when)} for t; it is ms of the fx's own clock, as c.t`, { loc: here() });
    const names = of === undefined ? undefined : Array.isArray(of) ? of : [of];
    if (names && !(names.length && names.every((n) => typeof n === "string" && n !== ""))) fail("item", `${what}("${name}", t, figure) is given ${valueText(of)} for figure; it is the name of a figure's asset in the anim (or its track's name), or a list of them`, { loc: here() });
    // rows are time-ordered and disjoint: binary search for `when`
    const rows = figure || [];
    let [lo, hi] = [0, rows.length - 1];
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      const [from, to, points] = rows[mid];
      if (when < from) hi = mid - 1;
      else if (when >= to) lo = mid + 1;
      else {
        let p = names ? undefined : points[name];
        if (names) for (let k = 0; k < names.length && !p; k++) p = points[`${names[k]}\u0000${name}`];
        return p ? [p[0] - at[0], p[1] - at[1]] : undefined;
      }
    }
    return undefined;
  };

  Object.defineProperty(globalThis, "__dgpx", {
    value: Object.freeze({
      export: () => JSON.stringify({ pal: reg.pal, palettes: reg.palettes, ramps: reg.ramps, assets: reg.assets, sheets: reg.sheets, splits: reg.splits, expects: reg.expects, style: reg.style, fnCount: fns.length }),
      hasFormat: (file) => reg.formats[file] === 1,
      /** Stores figure table `n`, sent once instead of with every frame. */
      figures: (n, json) => {
        tables.set(n, JSON.parse(json));
      },
      /**
       * Runs function item `id` with the frame's clock: its ops as [name, args] and whether it asked c.point. On an anim track,
       * ctx.table names the figure table and ctx.at the canvas place. Op locs only with `located` (a stack read is costly).
       */
      call: (id, ctxJson, located) => {
        const ctx = JSON.parse(ctxJson);
        const figure = ctx.table === undefined ? undefined : tables.get(ctx.table);
        const at = ctx.at;
        delete ctx.table;
        delete ctx.at;
        const ops = [];
        const locs = located ? [] : undefined;
        let asked = false;
        const c = Object.assign({}, ctx, { rng: dsl.rng });
        for (const name of OPS) {
          c[name] = (...given) => {
            const args = withFns(name, given);
            if (!isData(args)) checkData(args, `c.${name}()`, here());
            ops.push([name, args]);
            if (locs) locs.push(here());
          };
        }
        // c.point("nearHand", t, of): an earlier figure's point at t ms (default: frame start) in its own px, picked by `of`;
        // undefined where none shows or built alone
        c.point = (name, t, of) => {
          asked = true;
          return pointOf(figure, at, "c.point", name, t === undefined ? ctx.t : t, of);
        };
        fns[id](Object.freeze(c));
        return JSON.stringify(locs ? { ops, asked, locs } : { ops, asked });
      },
      /** A track's x, y or below function at each of its first n ms in whole px, given track ms and anim ms (`from` more). */
      path: (id, n, from = 0) => {
        const out = [];
        for (let t = 0; t < n; t++) {
          const v = fns[id](t, from + t);
          if (typeof v !== "number" || !Number.isFinite(v)) fail("option", `a track's x, y or below function gave ${valueText(v)} at ${t} ms; it gives a number`);
          out.push(Math.round(v));
        }
        return JSON.stringify(out);
      },
      /** A veil's strength function at each of the track's first n ms, 0 to 1, with the same arguments as path. */
      strength: (id, n, from = 0) => {
        const out = [];
        for (let t = 0; t < n; t++) {
          const v = fns[id](t, from + t);
          if (typeof v !== "number" || !(v >= 0 && v <= 1)) fail("option", `a veil's strength function gave ${valueText(v)} at ${t} ms; it gives a number from 0 to 1`);
          out.push(v);
        }
        return JSON.stringify(out);
      },
      /** A below function (t, T, x) every `step` ms of its first n (at least once), per canvas column: whole rows per time. */
      columns: (id, n, from, w, step) => {
        const out = [];
        for (let t = 0; t < Math.max(1, n); t += step) {
          const rows = [];
          for (let x = 0; x < w; x++) {
            const v = fns[id](t, from + t, x);
            if (typeof v !== "number" || !Number.isFinite(v)) fail("option", `a track's below function gave ${valueText(v)} at ${t} ms, column ${x}; it gives a number`);
            rows.push(Math.round(v));
          }
          out.push(rows);
        }
        return JSON.stringify(out);
      },
      /**
       * A particle's from function at each ms, and whether it read a point. Arguments: (t, point, i): point reads a figure's point
       * like c.point; i is the particle's index among these times. undefined where a read point is missing means not born (null).
       * A to function works the same at drawn ms, without i.
       */
      points: (id, timesJson, ctxJson, what = "from") => {
        const ctx = ctxJson === undefined ? {} : JSON.parse(ctxJson);
        const figure = ctx.table === undefined ? undefined : tables.get(ctx.table);
        const out = [];
        let asked = false;
        JSON.parse(timesJson).forEach((t, i) => {
          let missed = false;
          const point = (name, when, of) => {
            asked = true;
            const p = pointOf(figure, figure ? ctx.at[i] : [0, 0], "point", name, when === undefined ? t : when, of);
            if (!p) missed = true;
            return p;
          };
          const v = what === "from" ? fns[id](t, point, i) : fns[id](t, point);
          if (v === undefined && missed) return out.push(null);
          if (!Array.isArray(v) || v.length !== 2 || !v.every((n) => typeof n === "number" && Number.isFinite(n))) fail("option", `a particle's ${what} function gave ${valueText(v)} at ${t} ms; it gives [x, y]${v === undefined ? ", or undefined only where a point it read isn't there" : ""}`);
          out.push([v[0], v[1]]);
        });
        return JSON.stringify({ at: out, asked });
      },
    }),
    enumerable: false,
  });
})();
