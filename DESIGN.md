# DESIGN

How `web/` looks and behaves. Values live in `web/src/index.css` (tokens) and `web/src/ui/classes.ts` (shared class lists). Change them there and keep this file in step.

## Principles
1. **Phone first.** Design for one narrow column used with one thumb, in a gym. Wider screens get the same column, centred (`max-w-md`).
2. **Readable at a glance.** High contrast, few colours, one main action per form.
3. **Accessible by default.** Every control has a visible label; colour is never the only signal.
4. **No network needed to look right.** The app must work offline, so no web fonts, remote icons or CDN styles.

## Styling
Tailwind CSS v4 through `@tailwindcss/vite`. There is no `tailwind.config.js`: tokens are declared in `@theme`.

- Use utilities in `className`.
- A class list used by two or more components goes in `web/src/ui/classes.ts`.
- Never build a class name from pieces (`bg-${color}`): Tailwind scans source text and would not generate it.
- Use token colours (`bg-surface`), not palette colours (`bg-slate-100`) or raw hex values.

## Colour
Light and dark follow the system setting (`prefers-color-scheme`); there is no toggle. Dark mode swaps the token values, so components need no `dark:` variants.

| Token | Use | Light | Dark |
|---|---|---|---|
| `canvas` | Page background | `#f8fafc` | `#020617` |
| `surface` | Cards and controls | `#ffffff` | `#0f172a` |
| `ink` | Main text | `#0f172a` | `#f1f5f9` |
| `muted` | Labels, empty states | `#475569` | `#94a3b8` |
| `line` | Card borders, dividers (decorative) | `#e2e8f0` | `#1e293b` |
| `control` | Input and select borders | `#64748b` | `#64748b` |
| `accent` | Primary button, focus ring | `#047857` | `#34d399` |
| `on-accent` | Text on `accent` | `#ffffff` | `#022c22` |
| `danger` | Error text, invalid border | `#b91c1c` | `#fca5a5` |

A new text colour needs at least 4.5:1 contrast on its background in both themes. A control border or focus ring needs 3:1.

## Type
System font stack (Tailwind default), so Thai text uses the phone's own font without a download.

| Role | Classes |
|---|---|
| Page title | `text-2xl font-bold` |
| Card heading | `text-lg font-semibold` |
| Body and inputs | `text-base` (16px; iOS zooms on focus below this) |
| Label, error | `text-sm` |

## Layout and spacing
- Page: `p-4`, `gap-4` between cards.
- Card: 1px `line` border, `p-4`.
- Form: `gap-3` between fields.
- Touch targets are at least 44px high (`h-11`).
- Corners: `rounded-lg` for controls, `rounded-xl` for cards.

## Components
| Component | Rule |
|---|---|
| Card | `card`, with a `heading` when it needs a title |
| Text input, select | `control`, full width, `label` above |
| Primary button | `primaryButton`, full width, one per form |
| Secondary button | `secondaryButton`: Back, Skip, Cancel, Edit, Not now |
| Destructive button | `dangerButton`; deleting asks for a second tap in place, no `window.confirm` |
| File picker | `<input type="file">` styled with `control`, `label` above; result in an `<output>` below |
| Checkbox group | `fieldset` with a `legend`; each row is `checkboxRow` (44px) |
| Stepper | "Step n of 3", a page heading that takes focus, one primary button per page |
| Health data note | `muted` `text-sm`: where the data is kept and that it is not encrypted |
| List | Rows split by `divide-line`; long names wrap (`wrap-anywhere`), never truncate |
| Error | `errorText` in an `<output>` next to what failed |
| Offline note | `muted` `text-sm` sentence in an `<output>` next to the saved data |
| Language switch | `toggleButton`, top right; the current one has `aria-pressed` |
| Update banner | `card` above the page, with a `primaryButton` "Reload"; never reload by itself |

Add a component or variant only when a screen needs it.

## States
| State | Look | Behaviour |
|---|---|---|
| Focus | 2px `accent` outline (`focus-visible`) | Never removed |
| Invalid | `danger` border and a message | `aria-invalid` and `aria-describedby` |
| Busy | 60% opacity | Button `disabled`; the ID lookup input is also `readOnly` (the add form's fields stay editable) |
| Empty | `muted` sentence saying what is missing | |
| Loading list | Nothing shown yet (not designed) | |

## Language
The UI is Thai or English. The first visit follows the phone's language; the `ไทย` / `EN` buttons override it and the choice is kept in `localStorage`.

- All UI text lives in `web/src/i18n/messages.ts`; components call `t(key)`. Never write a visible string in a component; the one exception is the language names on the switch (`ไทย`, `EN`), which are the same in both languages.
- `index.html` says `lang="en"` until the app has started and sets the chosen language.
- Keep message keys or error codes in state, not translated text, so switching language updates what is on screen.
- Exercise names are user data and are not translated. The installed app's name and manifest stay English.
- Dates use `th-TH` (Buddhist year) or `en-GB`.
- The birth-year field is a Christian-era year in both languages; the label says so in Thai, and a Buddhist year gets its own message.

Health numbers (later screens) are shown as ranges and as estimates, never as medical advice (see [CONTEXT.md](CONTEXT.md)).

## Screens

- No router: `Screens.tsx` switches the main screen and the others (workout, programs, import). A new screen has a Back button (`secondaryButton`) and focuses its heading; Back returns the focus to the button that opened it.
- Number entry: `inputMode="numeric"` or `"decimal"` on a text input, fields side by side. After saving a set the focus returns to the reps field.
- A form that repeats per row (one per exercise) builds its IDs with `useId`. Row buttons with the same short text get an `aria-label` that names the row.
- Preview before saving: counts first, long lists inside `<details>`, then Save (`primaryButton`) and Cancel (`secondaryButton`).
