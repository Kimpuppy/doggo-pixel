# doggo-pixel

[English](README.md)

doggo-pixel은 MCP로 픽셀 아트를 코드로 만드는 로컬 엔진입니다. AI 에이전트(또는 사람)가 아트 파일을 쓰고, 결과를 보고, 검사한 뒤 스프라이트, 애니메이션, 시트로 내보냅니다.

- 아트 파일(`.dgpx.js`)은 QuickJS(WASM) 샌드박스에서 실행되는 작은 JavaScript DSL입니다. 팔레트와 램프, 텍스트 격자, 도형, 부품, 포즈, 애니메이션, 이펙트, 장면을 다룹니다.
- 렌더러는 결정적입니다. 같은 파일은 언제나 같은 픽셀로 만들어집니다.
- MCP 서버는 에셋을 알아보기 쉬운 크기로 보여 주고, 픽셀 아트 검사(선의 결함, 밴딩, 팔레트 램프, 프레임, 타일, 이펙트의 끝맺음)를 실행하며, PNG, GIF, JSON이 붙은 스프라이트 시트, `.aseprite` 파일, 노멀맵으로 내보내는 도구를 제공합니다.
- 엔진과 서버는 TypeScript이며, 빌드 없이 Node에서 바로 실행됩니다.

<p align="center">
  <img src="docs/previews/scene_fantasy.gif" width="768" height="432" alt="scene_fantasy">
  <br>
  <img src="docs/previews/scene_cyberpunk.gif" width="768" height="432" alt="scene_cyberpunk">
  <br>
  <img src="docs/previews/scene_ink.gif" width="768" height="432" alt="scene_ink">
  <br>
  <img src="docs/previews/scene_mine.gif" width="768" height="432" alt="scene_mine">
</p>

위의 장면은 각각 `examples/`의 아트 파일 하나입니다: [`scene_fantasy`](examples/scene_fantasy.dgpx.js), [`scene_cyberpunk`](examples/scene_cyberpunk.dgpx.js), [`scene_ink`](examples/scene_ink.dgpx.js), [`scene_mine`](examples/scene_mine.dgpx.js). 다른 예제는 [예제](#예제) 절에 있습니다.

doggo-pixel은 아래 프로젝트에서 영감을 받아 제작되었습니다.

- [pxl](https://github.com/crsolver/claude-pxl): 팔레트 키와 램프를 쓰는 픽셀 아트용 텍스트 DSL, 원본 파일의 위치를 기억하는 빌드, 한 번의 호출로 결과를 보면서 검사까지 실행하는 방식, 선의 결함과 밴딩, 램프 같은 픽셀 아트 기법의 측정
- Sprite Fusion의 [Pixel Snapper](https://github.com/Hugo-Dz/spritefusion-pixel-snapper): 확대된 이미지에서 픽셀 격자를 찾아 자르는 방법(`dgpx_import`에서 사용)
- Sprite Fusion의 [Sprite Normals](https://github.com/Hugo-Dz/spritefusion-sprite-normals): 스프라이트의 실루엣 거리와 음영으로 노멀맵을 만드는 방법(`dgpx_export`에서 사용)
- Sprite Fusion의 [pixel art VFX](https://www.spritefusion.com/pixel-art-vfx): 몸의 음영을 유지하는 잔상, 불꽃, 외곽선을 따라 흐르는 빛의 띠, 앞과 뒤로 나뉜 이펙트, 한곳으로 모이는 입자, 다른 입자를 남기는 입자 같은 이펙트 아이디어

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

## 설치

Node 22.18 이상이 필요합니다.

```sh
git clone https://github.com/Kimpuppy/doggo-pixel.git
cd doggo-pixel
npm install
```

## MCP 연결

서버는 stdio로 실행됩니다. MCP 클라이언트에 등록한 뒤 `dgpx_help`를 호출해서 연결을 확인합니다.

1. 위의 설치를 마칩니다.
2. 서버를 등록합니다. 대부분의 클라이언트는 다음 형식을 씁니다.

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

3. 인자 없이 `dgpx_help`를 호출합니다. `doggo-pixel reference`로 시작하는 목록이 나오면 연결된 것입니다. 다음으로 `dgpx_help start`를 읽습니다.

| 설정 | | 설명 |
|---|---|---|
| `command` | 필수 | `node` (22.18 이상) |
| 첫 번째 인자 | 필수 | `src/mcp/main.ts`의 경로 |
| 두 번째 인자 | 선택 | 작업 폴더. 없으면 서버가 시작된 폴더 |
| `DGPX_PROVIDERS` | 선택, 환경 변수 | 이미지 공급자 목록 파일의 경로. 이 변수가 있을 때만 `dgpx_generate`가 나타납니다. |
| `DGPX_RELOAD=1` | 선택, 환경 변수 | 엔진을 개발할 때 씁니다. `src/`가 바뀌고 처리 중인 호출이 없으면 서버가 종료됩니다. 종료된 서버를 다시 시작하는 클라이언트에서만 씁니다. |
| 도구 시간 제한 | 선택, 클라이언트 | `dgpx_generate`는 1~2분이 걸릴 수 있고, 공급자는 기본값으로 최대 300초까지 실행됩니다. 클라이언트의 도구 시간 제한이 이보다 짧으면 늘립니다. |

<details>
<summary>Claude Code</summary>

이 폴더의 `.mcp.json`을 읽어, 폴더를 열 때 `doggo-pixel` 서버를 등록할지 묻습니다. 다른 폴더에서 작업하려면 위의 형식을 그 폴더의 `.mcp.json`에 넣습니다.

</details>

<details>
<summary>Codex</summary>

```sh
codex mcp add doggo-pixel -- node /path/to/doggo-pixel/src/mcp/main.ts /path/to/work-folder
```

이 명령은 `~/.codex/config.toml`에 다음 내용을 추가합니다.

```toml
[mcp_servers.doggo-pixel]
command = "node"
args = ["/path/to/doggo-pixel/src/mcp/main.ts", "/path/to/work-folder"]
```

선택 항목:

```toml
tool_timeout_sec = 360                        # dgpx_generate: 공급자의 시간 제한(기본 300초)보다 길게
env_vars = ["OPENAI_API_KEY"]                 # 이미지 공급자를 위해 셸에서 전달할 환경 변수의 이름
env = { DGPX_PROVIDERS = "/path/to/providers.json" }
default_tools_approval_mode = "approve"       # 아래 설명 참고
```

- 작업 폴더 인자가 없으면 세션의 폴더가 작업 폴더입니다.
- `codex exec`에서는 승인할 사람이 없으므로, 읽기 전용으로 표시되지 않은 도구(`dgpx_look` 포함)를 거부합니다. `default_tools_approval_mode = "approve"`를 넣으면 이 서버의 도구를 묻지 않고 실행합니다.
- Codex는 종료된 서버를 다시 시작하지 않으므로 `DGPX_RELOAD`를 설정하지 않습니다.

</details>

도구 답변의 이미지가 보이지 않는 클라이언트에서는 `dgpx_export`로 만든 파일을 열거나(`share`를 주면 확대한 사본도 만듭니다) `dgpx_ascii`를 씁니다.

서버는 지난 보기를 작업 폴더의 `.dgpx-cache/`에 저장하고, 최근에 쓴 아트 파일 3개를 불러온 채로 둡니다.

## 도구

| 도구 | 역할 |
|---|---|
| `dgpx_help` | DSL 레퍼런스와, 실패한 사례와 해결된 사례를 근거로 둔 기법 (`dgpx_help <기법 이름>`으로 하나씩) |
| `dgpx_new` | 템플릿으로 새 아트 파일 만들기 |
| `dgpx_list` | 아트 파일의 지도: 에셋, 시트, 팔레트 키, 램프, 그 파일을 include하는 파일 |
| `dgpx_look` | 확대한 에셋과 바뀐 점, 경고, 측정값. 큰 에셋의 일부, 원본 이미지와 겹쳐 보기, 다른 에셋이나 PNG와 비교 |
| `dgpx_ascii` | 에셋을 팔레트 키 격자로 보기 |
| `dgpx_check` | 파일이나 에셋 검사. 정리 명령으로 고칠 수 있는 LOOK 항목에는 고칠 후보가 붙음 |
| `dgpx_export` | PNG, GIF, JSON이 붙은 시트, `.aseprite`, 노멀맵. 모든 파일을 다시 읽어 검증하고 `dgpx-export.json`에 기록 |
| `dgpx_import` | 이미지를 격자에 맞춰 팔레트 키 부품으로 들여오기 |
| `dgpx_steps` | 픽셀 하나를 칠한 소스 줄 따라가기 |
| `dgpx_describe` | 장면, 이펙트, 포즈를 프레임별 수치로 설명 |
| `dgpx_patch` | 파일 도구가 없는 클라이언트에서 아트 파일 고치기 |
| `dgpx_approve` | 확정한 프레임을 `<이름>.approved.json`에 기록. 나중에 바뀌면 `dgpx_check`가 경고 |
| `dgpx_generate` | 이미지 공급자에게 초안 받기 (`DGPX_PROVIDERS`가 있을 때만) |

도구 스키마는 토큰 예산 안에서 관리합니다(`src/mcp/budget.ts`).

## 예제

`examples/`에는 아트 파일 77개가 있습니다. 384x216 장면 4개(`scene_*`, 맨 위에 보이는 장면), 슬라임, 기사 걷기, 아이콘, 320x180 배경, 이들을 배치한 장면(`night_walk`), 그리고 이펙트(`fx_*`: 타격, 회복, 베일, 입자, 빛, 날씨, 투사체, 회오리, 수묵풍의 동양 이펙트 등)입니다. 이펙트 예제는 스틱맨과 작은 kit 파일(`fx_kit`, `stickman`, `eastern_kit` 등)을 함께 씁니다. 예제의 출력은 `test/golden.json`에 해시로 고정되어 있습니다.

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

더 많은 이펙트는 [갤러리](docs/gallery.ko.md)에서 카테고리별로 볼 수 있습니다.

명령줄에서 내보내 볼 수 있습니다.

```sh
npm run export -- examples/knight_walk.dgpx.js out --share 8
npm run check-art -- examples/icons.dgpx.js
```

## 이미지 공급자

doggo-pixel에는 기본 이미지 공급자가 없고, 스스로 외부 서비스를 부르지 않습니다. `dgpx_generate`는 공급자 목록 파일에 적은 프로그램을 실행하고, 그 프로그램이 쓴 PNG를 읽습니다. 규약과 설정, 복사해서 고쳐 쓸 공급자 예제(OpenAI, Gemini, ComfyUI)는 [`examples/providers/README.ko.md`](examples/providers/README.ko.md)에 있습니다. API 키는 공급자 프로그램의 환경 변수에 두고, `.mcp.json`에는 적지 마세요.

## 테스트

```sh
npm run check         # 타입 검사와 테스트
npm run test:serial   # 테스트 파일을 하나씩 실행 (메모리가 부족할 때)
npm run golden        # 예제 출력의 새 스냅샷(test/golden.json). 결과를 확인한 뒤에만
node scripts/update-golden.ts reports pixels   # 그 밖의 스냅샷: 도구 문구와 검사 보고, 기준 이미지
```

## 라이선스

doggo-pixel은 MIT 라이선스로 배포됩니다. 저작권 표시와 라이선스 전문을 함께 포함한다면, 상업적인 용도를 포함해 자유롭게 사용, 복사, 수정, 병합, 게시, 배포, 재라이선스, 판매할 수 있습니다. 소프트웨어는 어떠한 보증도 없이 "있는 그대로" 제공됩니다. 라이선스 전문은 [LICENSE](LICENSE)에 있습니다.

`node_modules`에 설치되는 서드파티 패키지에는 각 패키지의 라이선스가 적용됩니다.
