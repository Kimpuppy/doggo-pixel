# doggo-pixel

[한국어](README.ko.md)

doggo-pixel is a local engine for making pixel art as code through MCP. An AI agent (or a person) writes art files, looks at the result, checks it and exports sprites, animations and sheets.

- Art files (`.dgpx.js`) are a small JavaScript DSL run in a QuickJS (WASM) sandbox: palettes and ramps, text grids, shapes, parts, poses, animations, effects and scenes.
- The renderer is deterministic: the same file always builds the same pixels.
- The MCP server gives tools to look at assets at a readable scale, run pixel-art checks (line flaws, banding, palette ramps, frames, tiles, effect endings) and export PNG, GIF, sprite sheets with JSON, `.aseprite` files and normal maps.
- The engine and the server are TypeScript and run on Node without a build step.

<p align="center">
  <img src="docs/previews/scene_fantasy.gif" width="768" height="432" alt="scene_fantasy">
  <br>
  <img src="docs/previews/scene_cyberpunk.gif" width="768" height="432" alt="scene_cyberpunk">
  <br>
  <img src="docs/previews/scene_ink.gif" width="768" height="432" alt="scene_ink">
  <br>
  <img src="docs/previews/scene_mine.gif" width="768" height="432" alt="scene_mine">
</p>

Each of these scenes is one art file in `examples/`: [`scene_fantasy`](examples/scene_fantasy.dgpx.js), [`scene_cyberpunk`](examples/scene_cyberpunk.dgpx.js), [`scene_ink`](examples/scene_ink.dgpx.js) and [`scene_mine`](examples/scene_mine.dgpx.js). More under [Examples](#examples).

doggo-pixel was inspired by the projects below.

- [pxl](https://github.com/crsolver/claude-pxl): a text DSL for pixel art built on palette keys and ramps, builds that remember where each thing came from in the source, a single call that shows the result and runs the checks, and measurements of pixel-art technique such as line flaws, banding and ramps
- Sprite Fusion's [Pixel Snapper](https://github.com/Hugo-Dz/spritefusion-pixel-snapper): finding the pixel grid in a scaled-up image and cutting on it (used by `dgpx_import`)
- Sprite Fusion's [Sprite Normals](https://github.com/Hugo-Dz/spritefusion-sprite-normals): normal maps from a sprite's silhouette distance and shading (used by `dgpx_export`)
- Sprite Fusion's [pixel art VFX](https://www.spritefusion.com/pixel-art-vfx): effect ideas such as afterimages that keep a body's shading, flames, a band of light along an outline, effects split into a back and a front, particles closing in and particles that leave others behind

```js
// examples/slime.dgpx.js
format(1)
use("palette.hex")
ramps("kdGg", "kNRr")

sprite("slime", { mx: true, after: [shade([5, 0, 3, 6]), px(1, 2, "w")], outline: "k", pivot: "bottom" }, `
  ...g
  .ggg
  gggg
  ggkg
  gggg
  GGGG`)

sprite("slime_red", { base: "slime", swap: { g: "r", G: "R", d: "N" } })
```

## Install

Node 22.18 or later.

```sh
git clone https://github.com/Kimpuppy/doggo-pixel.git
cd doggo-pixel
npm install
```

## Connect over MCP

The server runs over stdio. Register it in your MCP client, then call `dgpx_help` to check the connection.

1. Install doggo-pixel as above.
2. Register the server. Most clients take this form:

   ```json
   {
     "mcpServers": {
       "doggo-pixel": {
         "command": "node",
         "args": ["/path/to/doggo-pixel/src/mcp/main.ts", "/path/to/work-folder"]
       }
     }
   }
   ```

3. Call `dgpx_help` with no arguments. An index that begins with `doggo-pixel reference` means the server is connected. Then read `dgpx_help start`.

| Setting | | What it is |
|---|---|---|
| `command` | required | `node`, 22.18 or later |
| first argument | required | Path to `src/mcp/main.ts` |
| second argument | optional | The work folder. Without it, the folder the server was started in |
| `DGPX_PROVIDERS` | optional, environment | Path to an image providers file. `dgpx_generate` appears only when it is set |
| `DGPX_RELOAD=1` | optional, environment | For work on the engine itself: the server ends when `src/` changes and no call is in progress. Use it only with a client that starts an ended server again |
| tool time limit | optional, client | `dgpx_generate` can take one or two minutes, and a provider may run for up to 300 seconds. Raise the client's limit for a tool call if it is shorter |

<details>
<summary>Claude Code</summary>

`.mcp.json` in this folder offers the `doggo-pixel` server when you open the folder. To work in another folder, put the form above in that folder's `.mcp.json`.

</details>

<details>
<summary>Codex</summary>

```sh
codex mcp add doggo-pixel -- node /path/to/doggo-pixel/src/mcp/main.ts /path/to/work-folder
```

This adds to `~/.codex/config.toml`:

```toml
[mcp_servers.doggo-pixel]
command = "node"
args = ["/path/to/doggo-pixel/src/mcp/main.ts", "/path/to/work-folder"]
```

Optional keys:

```toml
tool_timeout_sec = 360                        # dgpx_generate: longer than the provider's timeout (300 s by default)
env_vars = ["OPENAI_API_KEY"]                 # names to pass on from your shell, for an image provider
env = { DGPX_PROVIDERS = "/path/to/providers.json" }
default_tools_approval_mode = "approve"       # see below
```

- Without a work folder argument, the work folder is the session's folder.
- `codex exec` refuses the tools that are not marked read-only, `dgpx_look` among them, as there is no one to approve them. `default_tools_approval_mode = "approve"` runs this server's tools without asking.
- Codex does not start an ended server again, so leave `DGPX_RELOAD` unset.

</details>

If your client does not show the images in tool answers, open the file `dgpx_export` writes (`share` adds an enlarged copy), or use `dgpx_ascii`.

The server keeps the last looks in `.dgpx-cache/` in the work folder, and the three most recently used art files loaded.

## Tools

| Tool | What it does |
|---|---|
| `dgpx_help` | The DSL reference, and techniques, each backed by a case seen to fail and then work (`dgpx_help <technique>` for one) |
| `dgpx_new` | A new art file from a template |
| `dgpx_list` | A map of an art file: assets, sheets, palette keys, ramps, and the files that include it |
| `dgpx_look` | Assets enlarged, with what changed, warnings and measurements; a region of a large asset, an overlay on a source image, a comparison with another asset or a PNG |
| `dgpx_ascii` | An asset as a grid of palette keys |
| `dgpx_check` | Checks on a file or an asset; LOOK entries that a cleanup command can fix carry a suggested fix |
| `dgpx_export` | PNG, GIF, sheets with JSON, `.aseprite`, normal maps; every file is read back and verified, and listed in `dgpx-export.json` |
| `dgpx_import` | An image as palette-keyed parts, cut to a grid |
| `dgpx_steps` | The source lines that painted a pixel |
| `dgpx_describe` | A scene, an effect or a pose described in numbers, frame by frame |
| `dgpx_patch` | Edits an art file, for clients without file tools |
| `dgpx_approve` | Records frames as approved in `<name>.approved.json`; `dgpx_check` warns when they change later |
| `dgpx_generate` | Asks an image provider for drafts (only with `DGPX_PROVIDERS`) |

The tools' schemas are kept within a token budget (`src/mcp/budget.ts`).

## Examples

`examples/` holds 77 art files: four 384x216 scenes (`scene_*`, shown at the top), a slime, a knight's walk, icons, a 320x180 backdrop, a scene that places them (`night_walk`), and effects (`fx_*`: hits, heals, veils, particles, lights, weather, projectiles, tornadoes, ink-style eastern effects and more). The effect examples share a stickman and small kits (`fx_kit`, `stickman`, `eastern_kit`, ...). Their output is pinned by hash in `test/golden.json`.

<table>
  <tr>
    <td align="center"><img src="docs/previews/fx_supernova.gif" width="300" height="172" alt="fx_supernova"><br><a href="examples/fx_supernova.dgpx.js"><code>fx_supernova</code></a></td>
    <td align="center"><img src="docs/previews/fx_blackhole.gif" width="300" height="172" alt="fx_blackhole"><br><a href="examples/fx_blackhole.dgpx.js"><code>fx_blackhole</code></a></td>
  </tr>
  <tr>
    <td align="center"><img src="docs/previews/fx_tornado_fire.gif" width="300" height="172" alt="fx_tornado_fire"><br><a href="examples/fx_tornado_fire.dgpx.js"><code>fx_tornado_fire</code></a></td>
    <td align="center"><img src="docs/previews/fx_weather_storm.gif" width="300" height="172" alt="fx_weather_storm"><br><a href="examples/fx_weather_storm.dgpx.js"><code>fx_weather_storm</code></a></td>
  </tr>
  <tr>
    <td align="center"><img src="docs/previews/fx_laser.gif" width="300" height="172" alt="fx_laser"><br><a href="examples/fx_laser.dgpx.js"><code>fx_laser</code></a></td>
    <td align="center"><img src="docs/previews/fx_shield.gif" width="300" height="172" alt="fx_shield"><br><a href="examples/fx_shield.dgpx.js"><code>fx_shield</code></a></td>
  </tr>
  <tr>
    <td align="center"><img src="docs/previews/fx_freeze.gif" width="300" height="172" alt="fx_freeze"><br><a href="examples/fx_freeze.dgpx.js"><code>fx_freeze</code></a></td>
    <td align="center"><img src="docs/previews/fx_revive.gif" width="300" height="172" alt="fx_revive"><br><a href="examples/fx_revive.dgpx.js"><code>fx_revive</code></a></td>
  </tr>
  <tr>
    <td align="center"><img src="docs/previews/fx_eastern_ink_summon.gif" width="300" height="172" alt="fx_eastern_ink_summon"><br><a href="examples/fx_eastern_ink_summon.dgpx.js"><code>fx_eastern_ink_summon</code></a></td>
    <td align="center"><img src="docs/previews/fx_eastern_swords.gif" width="300" height="172" alt="fx_eastern_swords"><br><a href="examples/fx_eastern_swords.dgpx.js"><code>fx_eastern_swords</code></a></td>
  </tr>
  <tr>
    <td align="center"><img src="docs/previews/fx_eastern_landscape.gif" width="300" height="172" alt="fx_eastern_landscape"><br><a href="examples/fx_eastern_landscape.dgpx.js"><code>fx_eastern_landscape</code></a></td>
    <td align="center"><img src="docs/previews/fx_eastern_bell.gif" width="300" height="172" alt="fx_eastern_bell"><br><a href="examples/fx_eastern_bell.dgpx.js"><code>fx_eastern_bell</code></a></td>
  </tr>
  <tr>
    <td align="center"><img src="docs/previews/fx_eastern_lotus.gif" width="300" height="172" alt="fx_eastern_lotus"><br><a href="examples/fx_eastern_lotus.dgpx.js"><code>fx_eastern_lotus</code></a></td>
    <td align="center"><img src="docs/previews/fx_eastern_yinyang.gif" width="300" height="172" alt="fx_eastern_yinyang"><br><a href="examples/fx_eastern_yinyang.dgpx.js"><code>fx_eastern_yinyang</code></a></td>
  </tr>
</table>

More effects, by category, are in the [gallery](docs/gallery.md).

Export one from the command line:

```sh
npm run export -- examples/knight_walk.dgpx.js out --share 8
npm run check-art -- examples/icons.dgpx.js
```

## Image providers

doggo-pixel ships no image provider and calls no service by itself. `dgpx_generate` runs a program you name in a providers file and reads the PNGs it writes. The protocol, the setup and example providers (OpenAI, Gemini, ComfyUI) to copy and adapt are in [`examples/providers/README.md`](examples/providers/README.md). API keys stay in the provider's own environment variables; do not put them in `.mcp.json`.

## Tests

```sh
npm run check         # type check and tests
npm run test:serial   # tests one file at a time, when memory is short
npm run golden        # new snapshot of the examples' output (test/golden.json), only after checking it
node scripts/update-golden.ts reports pixels   # other snapshots: tool texts and check reports, reference images
```

## License

doggo-pixel is released under the MIT License. You may use, copy, modify, merge, publish, distribute, sublicense and sell it, including for commercial purposes, as long as the copyright notice and the license text are included. The software is provided "as is", without warranty of any kind. The full text is in [LICENSE](LICENSE).

Third-party packages installed in `node_modules` carry their own licenses.
