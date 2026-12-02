# Figma asset manifest

Downloaded directly from Figma node `1:23` (Welcome) and `1:46` (Login). No runtime Figma URL is used.

| Asset | Figma node/layer | Use |
| --- | --- | --- |
| `welcome/background.png` | `blurred-gradient-background-pink-color 1` | Shared pink background texture |
| `welcome/background-mask.svg` | Background mask | Original vector mask |
| `welcome/background-vector.svg` | `Vector` | Original background decoration |
| `welcome/logo-primary.png` | Peach logo layer 1 | MomoTalk logo |
| `welcome/logo-shadow.png` | Peach logo layer 2 | MomoTalk logo shadow/highlight |
| `login/back.svg` | Login back icon | Back control |
| `login/facebook.svg` | Facebook icon | Social login button |
| `login/google.svg` | Google icon | Social login button |

## Typography specified by Figma

- `Nokie Regular`: MomoTalk wordmark.
- `Mochi Boom DEMO Regular`: primary button labels.
- `Nunito Regular`: body copy.

Figma exposes those font family names in design metadata but does **not** export their font binaries as assets. Font files must be supplied through a licensed source before they can be bundled under `assets/fonts/`; until then the app uses the platform system font fallback for those text layers.
