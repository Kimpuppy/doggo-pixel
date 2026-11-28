# Image providers

[한국어](README.ko.md)

`dgpx_generate` gets images from a **provider** you set up. doggo-pixel has no default provider and no code that connects to a particular service. A provider can be any program that follows the protocol below: a script that calls a commercial API, a script that runs a local model or ComfyUI, or a model you trained yourself all plug in the same way.

`openai.ts` and `gemini.ts` in this folder are examples to start from. `comfyui.ts` is an example that connects to a ComfyUI server; how to use it is in the [ComfyUI](#comfyui) section below.

## Setup

1. Make a providers file. Keep it outside the repository, anywhere on your own computer.

   ```json
   {
     "providers": {
       "gpt": { "run": ["node", "/path/to/openai.ts"] },
       "local": { "run": ["python", "/path/to/local.py"], "timeout": 900 }
     }
   }
   ```

   - `run`: the program to run and its arguments. It runs without a shell, so on Windows write a real executable such as `node` or `python`, not a `.cmd` such as `npm`.
   - `timeout`: the run is stopped after this many seconds. The default is 300.

2. Put the path of this file in the MCP server's environment variable `DGPX_PROVIDERS`. The `dgpx_generate` tool appears only when this variable is set, so people who don't set it get no larger tool list or schema.

3. A provider reads its API key from its own environment variables. Providers inherit the MCP server's environment, so set keys as user environment variables of your operating system. Some clients pass on only the variables you name: see your client's block under [Connect over MCP](../../README.md#connect-over-mcp). Never write keys in files that go into a repository (such as `.mcp.json`).

## Protocol (protocol 1)

doggo-pixel runs the provider and writes one request as JSON to its standard input.

```json
{
  "protocol": 1,
  "prompt": "a slime with a leaf on its head",
  "width": 32,
  "height": 32,
  "count": 2,
  "seed": 7,
  "palette": ["#1a1424", "#24306a", "#3a5aa8"],
  "reference": "/work/refs/slime.png",
  "outDir": "/tmp/dgpx-gen-x1y2"
}
```

- `width`, `height`: the pixel size of the art the image is for. The provider decides the actual image size. Even a large image is fine, because `dgpx_import` finds the grid and scales it down.
- `seed`, `palette`, `reference` and `base` come only when given. `palette` is the palette of the art file named in `art`. A provider may ignore any field it doesn't support.
- `base`: comes when `dgpx_generate` is called with `base`. It marks a picture **to edit**, not a picture to refer to.

  ```json
  "base": { "image": "/work/gen/...-base.png", "mask": "/work/gen/...-mask.png", "scale": 24 }
  ```

  - `image`: a frame of the art file scaled up by a whole number. Clear cells are painted magenta (#FF00FF), and the same picture also comes in `reference`, so a provider that doesn't know `base` still works.
  - `mask`: a PNG the same size as `image`. Where the picture may change (the clear cells and 2 cells around them) it is fully transparent; where it must be kept it is opaque. Pass it as it is to an API that edits with a mask (for example OpenAI's image edit).
  - `scale`: how many px one cell of the art takes in `image`.
  - For a model that takes no mask, add an edit instruction such as "draw only in the magenta area and right next to it, and leave every other pixel as it is". An instruction to follow only the style may make the model redraw the whole picture.
- `outDir`: an empty temporary folder. Write the PNGs here.

The provider writes PNGs to `outDir`, answers on standard output with JSON saying which files it made, and exits with code 0.

```json
{ "images": [{ "file": "1.png", "seed": 7, "model": "my-model", "cost": "$0.04" }] }
```

- Only `file` is required; the rest are optional. The values given are kept as they are in the record file.
- On failure, write the reason to standard error and exit with a non-zero code. doggo-pixel shows the end of standard error in its error message.

doggo-pixel moves the PNGs it gets to `gen/` in the work folder (or the folder named in `out`) as `<time>-<provider>-<number>.png`, and records the provider, model, seed, cost, prompt and size in a `.json` of the same name. Then fit them to the art file's palette and grid with `dgpx_import`.

## ComfyUI

`comfyui.ts` runs a workflow on a local or remote ComfyUI server. The workflow decides the base model, LoRA and sampler, so changing the model only takes a different workflow.

1. Finish the workflow in ComfyUI and save it with **Export (API)**. The last node must be `SaveImage`.
2. In the saved JSON, replace the values that change per request with the strings below. `comfyui-workflow.json` is an example edited this way (a basic setup that draws with one checkpoint).

   | String | Value |
   |---|---|
   | `{{prompt}}` | The request's prompt. It can sit inside a longer text (`"<trigger word>, {{prompt}}, pixel art"`) |
   | `{{seed}}` | The seed (a number). It goes up by 1 from the second image on |
   | `{{width}}`, `{{height}}` | The image size (numbers). The art's aspect ratio is kept with the long side at 1024, rounded to a multiple of 64 |
   | `{{reference}}` | The reference image or the `base` picture. It is uploaded to the server and its file name goes in, so use it for `LoadImage`'s `image` |
   | `{{mask}}` | The `base` mask. Where the picture may change is transparent, so reading it with `LoadImage`'s MASK output or `LoadImageMask` (channel `alpha`) gives 1 there |

   When a whole string is one placeholder such as `{{seed}}`, the number goes in as a number. `{{prompt}}` is required. If a workflow uses `{{reference}}` or `{{mask}}` and a request comes without a reference image or `base`, it is not run and gives an error.
3. Register it in the providers file and set the environment variables the provider reads.

   ```json
   { "providers": { "comfy": { "run": ["node", "/path/to/comfyui.ts"], "timeout": 900 } } }
   ```

   - `COMFYUI_WORKFLOW`: the path of the workflow JSON edited in step 2 (required)
   - `COMFYUI_URL`: the server address. The default is `http://127.0.0.1:8188`.

   To use several workflows, keep a small script per workflow that wraps `comfyui.ts`, or run the provider in separate environments. The record file's `model` keeps `comfyui:<workflow file name>`, so naming the file after its model and LoRA makes the source easy to find later.

- When a request asks for several images, the workflow runs several times with different seeds. If the workflow's `batch_size` is 2 or more, it gets several images per run and uses only as many as were asked for.
- For models that take a long time, set a generous `timeout`.
- Check the licence of each model and LoRA separately.

## Cautions

- The programs in the providers file are run as they are. Name in `DGPX_PROVIDERS` only files you wrote or have read. Request contents are passed only through standard input, never as command-line arguments.
- The terms on which generated images may be used follow each service's terms. The record file keeps the provider and model, so the source can be checked later.
