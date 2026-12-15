---
name: astra-design-system
description: "The user's house frontend system (born in ASTRA Health): Mona Sans + IBM Plex Mono, space-black / NASA-blue / mission-red palette, light and dark themes, bilingual ES/EN, landing with split hero, dashboard with left sidebar + blue-bordered cards, pill badges, label/value tables, semantic tone classes, typed React primitives, login, settings and dialogs. Use it by default whenever building or restyling ANY frontend for this user (landing, dashboard, admin panel, demo, web app, component) in Next.js/React or plain HTML, unless they ask for a different look. Also use when they say 'el diseño de siempre', 'mis estilos', 'como ASTRA', 'mi skill frontend', or ask to improve typography, colors, types or remove hardcoded styles. Includes a ready app kit (assets/app-kit) and a school-management domain layer (references/gestion-escolar.md) for SisEdu-style admin systems: enrolment, setup, fees, grades, attendance, Spanish-first, realistic Peruvian demo data."
---

# ASTRA design system (frontend)

This is the look, structure and typing the user approved, and they want it in every new project. Pair it with `ui-ux-pro-max` for UX rules (accessibility, touch targets, performance). This file decides the **visual identity, the component anatomy and the TypeScript conventions**. Everything you need is in this file: tokens, CSS class catalogue, typed primitives and layouts.

---

## 1. Rules you must follow

1. **Stack:** Next.js (App Router) + React + TypeScript strict, with the `@/` alias. Write plain CSS with tokens, no Tailwind utilities (classes like `.ring` collide). If the scaffold ships Tailwind, remove its imports from the CSS.
2. **Fonts:** Mona Sans (display and body, 400–800) and IBM Plex Mono (numbers, labels, kickers), loaded through `next/font/google` as `--font-mona` / `--font-plex-mono`. Never use a `<link>` to Google Fonts.
3. **Colours come only from tokens.** Components never contain hex values. A component sets a tone class (`t-ok`, `t-watch`, `t-warn`, `t-crit`, `t-info`, `t-none`, `t-real`, `t-derived`, `t-sim`) and the CSS maps it to `--tone`. The only allowed inline style is a data-driven size, such as `width: 63%` on a bar.
4. **Two real themes.** Set `data-theme="light|dark"` on `<html>`. An inline script sets it before the first paint, so there is no flash. The choice is saved in `localStorage` and shared through a context. Light mode must restyle the whole page, hero included.
5. **Bilingual:** English first, with an ES/EN toggle; **Spanish first** for products whose users are in Peru/LatAm (SisEdu and any school or office system). Strings go through `L(es, en)`, or through a typed copy object `T[lang]` for long landing pages.
6. **Honest data:** every number carries a provenance badge, REAL / DERIVED / SIMULATED. No fake "live" chips, blinking dots or typed text animations. In management apps where all data comes from one source, a single `.demo-pill` in the top bar replaces per-number badges while demo mode is on.
7. **No technology names in the UI** (frameworks, models, databases) unless the user asks for them.
8. **No emoji as icons.** Use inline SVG line icons (24 grid, stroke 1.8, round caps, `aria-hidden`).
9. **Accessibility:** use `aria-pressed` on toggles, `role="switch"` + `aria-checked` on switches, `aria-current="page"` on the active nav item, and `aria-label` on icon buttons. Touch targets are at least 40px. Inputs are at least 16px on mobile, because iOS zooms into smaller fields. Respect `prefers-reduced-motion`.
10. **Docs** go in `docs/` at the repo root.

---

## 2. Tokens

### Dashboard / app (scoped to `.dash`; light is the reference look)

```css
.dash {
  --bg:#EAF2FD; --surface:#FFFFFF; --surface-2:#F4F8FE; --border:#D3E2F6; --card-border:#9CC2F0;
  --primary:#1A62D6; --primary-soft:#E6F0FD; --primary-soft-ink:#6E9BE0; --on-primary:#FFFFFF;
  --accent:#E0341B; --text:#13233F; --muted:#5D6C86;
  --ok:#1E9E5A; --watch:#A87600; --warn:#E26A0E; --crit:#D9343F;
  --real:#1A62D6; --derived:#0E8086; --sim:#6D43D6; --on-tone:#FFFFFF;
  --screen:#050B18; --screen-ink:#E9F0FC; --screen-muted:#9FB0CF;   /* always-dark panels (camera, code) */
  --shadow:0 1px 2px rgba(16,40,90,.05),0 6px 20px rgba(16,40,90,.06);
  --radius:12px; color-scheme:light;
}
:root[data-theme="dark"] .dash {
  --bg:#050B1A; --surface:#0B1631; --surface-2:#0F1D3D; --border:#1C3466; --card-border:#2B5299;
  --primary:#5B9BFF; --primary-soft:#13295A; --primary-soft-ink:#3E73C9; --on-primary:#04101F;
  --accent:#FC3D21; --text:#E9F0FC; --muted:#9FB0CF;
  --ok:#45D18F; --watch:#F2C94C; --warn:#FF9A3D; --crit:#FF5C6C;
  --real:#6AA8FF; --derived:#62D6CC; --sim:#B996FF; --on-tone:#04101F;
  --shadow:0 1px 2px rgba(0,0,0,.3),0 10px 28px rgba(0,0,0,.25); color-scheme:dark;
}
.dash .t-ok{--tone:var(--ok)} .dash .t-watch{--tone:var(--watch)} .dash .t-warn{--tone:var(--warn)}
.dash .t-crit{--tone:var(--crit)} .dash .t-none{--tone:var(--muted)} .dash .t-info{--tone:var(--primary)}
.dash .t-real{--tone:var(--real)} .dash .t-derived{--tone:var(--derived)} .dash .t-sim{--tone:var(--sim)}
```

### Landing (marketing, on `:root`)

```css
:root, :root[data-theme="dark"] {
  --void:#03060e; --hull:#071026; --panel:#0b1736; --line:rgba(79,140,255,.16); --line2:#1c3366;
  --ice:#4f9bff; --text:#ffffff; --muted:#b3c0dc; --derived:#7cc4ff;
  --nasa-blue:#0b3d91; --nasa-blue-2:#1452c8; --nasa-red:#fc3d21; --nasa-red-2:#ff6a4d;
  --card1:#0b1a3d; --card2:#071026; --cardb:#183064; --statbg:rgba(11,61,145,.16); --band:#061433;
  --accent-text:#ff8a73; --link:#8dbcff; --navbg:rgba(3,8,24,.9); --navtext:#dfe7fb; color-scheme:dark;
}
:root[data-theme="light"] {
  --void:#f3f6fc; --hull:#ffffff; --panel:#eef3fb; --line:rgba(11,61,145,.14); --line2:#c9d6ee;
  --ice:#0b3d91; --text:#0a1633; --muted:#4a5876; --derived:#1452c8;
  --ok:#138a5b; --watch:#a67c00; --warn:#d0570c; --crit:#d62c3a; --real:#1452c8; --sim:#6b3fd1;
  --card1:#ffffff; --card2:#f5f8fe; --cardb:#d4def0; --statbg:#f0f5fd; --band:#e7eefb;
  --accent-text:#d42b12; --link:#1452c8; --navbg:rgba(255,255,255,.92); --navtext:#0a1633; color-scheme:light;
}
:root {
  --f-display: var(--font-mona), 'Segoe UI', system-ui, sans-serif;
  --f-body:    var(--font-mona), 'Segoe UI', system-ui, -apple-system, sans-serif;
  --f-mono:    var(--font-plex-mono), ui-monospace, Consolas, monospace;
}
/* zones that are always dark (hero, mission bar, footer, nav over the hero) keep light text in both themes */
.hero, .missionbar, .site-footer, .nav:not(.scrolled) { --text:#fff; --muted:#c3cee6; --link:#8dbcff; --navtext:#fff; }
```

The palette is only "NASA-inspired": never use NASA logos or branding.

---

## 3. Typography

| Use | Spec |
|---|---|
| Landing H1 | `clamp(40px, 5vw, 68px)`, 700, letter-spacing −0.025em. The last words go in `<em>` with a red gradient (`#ff4b2b → --nasa-red → #ff9a6b`, `background-clip: text`). On phones: `clamp(34px, 10vw, 44px)`. |
| Landing section H2 | `clamp(32px, 4.4vw, 50px)`; lead text 18.5px / 1.6 |
| Eyebrow (landing) | 12px Plex Mono, uppercase, tracking .2em, `--accent-text`, preceded by a red bar 28×3px |
| Dashboard H1 | `clamp(24px, 3vw, 32px)`, 700, −0.02em |
| Card title | 17px, 650, **`--primary`** |
| Body | 15px / 1.5 (dashboard), 16px / 1.6 (landing). Lead / muted text: 13.5–14.5px |
| Kicker | 600 11px Plex Mono, uppercase, tracking .14em, `--accent` |
| Numbers | `.mono` = Plex Mono + `font-variant-numeric: tabular-nums` |
| Headings | `text-wrap: balance; line-height: 1.15` |

---

## 4. TypeScript conventions

- Put `'use client'` only on files that use state, effects or the browser. Put a 1–2 line comment at the top of every file explaining **why** it exists.
- Use **union literals instead of enums**. Use **labelled tuples** for compact config data, and `Record<Key, …>` for lookups:

```ts
export type Level = 'ok' | 'watch' | 'warn' | 'crit';
export type Tone = Level | 'none' | 'info' | 'real' | 'derived' | 'sim';
export type Provenance = 'real' | 'derived' | 'sim';
export const toneOf = (l: Level | null | undefined): Tone => l ?? 'none';

export type Lang = 'en' | 'es';
export type Theme = 'dark' | 'light';
export type Bi = [es: string, en: string];                       // L(...pair)
export type NavItem = [href: string, es: string, en: string, icon: IconName];
export type KvRow = [label: ReactNode, value: ReactNode, opts?: { num?: boolean; hint?: ReactNode }];
const ROLE: Record<string, Bi> = { admin: ['Administrador', 'Administrator'], lector: ['Lector', 'Viewer'] };
```

- Icons: `export const ICONS = { home: 'M4 21V8l8-5 8 5v13M9 21v-6h6v6', … } as const; export type IconName = keyof typeof ICONS;` and `<Icon name="home" />`.
- Write props inline or as a local `interface XProps`. Children are typed as `ReactNode`. Make generic controls generic: `Seg<T extends string>`.
- **Browser storage is always wrapped in try/catch** (private mode):
  `const read = (k: string) => { try { return localStorage.getItem(k); } catch { return null; } };`
- **Small preferences** (text size, toggles) use `useSyncExternalStore` plus a custom event, so every mounted component updates:

```ts
export const SETTINGS_EVENT = 'app-settings';
const subscribe = (cb: () => void) => { addEventListener(SETTINGS_EVENT, cb); addEventListener('storage', cb);
  return () => { removeEventListener(SETTINGS_EVENT, cb); removeEventListener('storage', cb); }; };
export const useTextSize = () => useSyncExternalStore(subscribe, () => (read('app-text') ?? 'normal') as TextSize, () => 'normal' as TextSize);
export const setTextSize = (v: TextSize) => { try { localStorage.setItem('app-text', v); } catch {} dispatchEvent(new Event(SETTINGS_EVENT)); };
```

- **Views selected by hash** (deep links that work without routes and in static exports):

```ts
const sub = (cb: () => void) => { addEventListener('hashchange', cb); return () => removeEventListener('hashchange', cb); };
export const useHash = () => useSyncExternalStore(sub, () => location.hash.slice(1), () => '');
export function useView<T extends string>(views: readonly T[]): T {
  const h = useHash(); return (views as readonly string[]).includes(h) ? (h as T) : views[0];
}
```

- **Sync-ready records:** every row has `id`, `updated_at: number` (ms) and `deleted: 0|1` (soft delete). The newest write wins. A local copy is `Local<T> = T & { dirty: number }`. Storage sits behind a `StoreBridge` interface (`list / put / pending / applyRemote / markClean / getMeta / setMeta`), so SQLite (desktop) and browser storage (web) can be swapped.
- One-time sync from storage inside an effect carries the comment `// eslint-disable-next-line react-hooks/set-state-in-effect -- one-time sync from browser storage`.
- Copy for long landing pages: `export const T = { en: {...}, es: {...} }` with the same shape. Menus are `{ label, items: [href, title, desc][] }[]`, and every figure links to its source in a `SRC` record.
- Before delivering: `tsc --noEmit`, lint and `next build` must all pass.

---

## 5. Base wiring

**`app/layout.tsx`**

```tsx
import { IBM_Plex_Mono, Mona_Sans } from 'next/font/google';
const mona = Mona_Sans({ subsets: ['latin'], variable: '--font-mona', display: 'swap' });
const plexMono = IBM_Plex_Mono({ subsets: ['latin'], weight: ['400','500','600'], variable: '--font-plex-mono', display: 'swap' });
const THEME_BOOT = "try{var q=new URLSearchParams(location.search).get('theme');var t=q||localStorage.getItem('app-theme');if(t==='light'||t==='dark')document.documentElement.dataset.theme=t}catch(e){}";
export const viewport = { width: 'device-width', initialScale: 1, viewportFit: 'cover', themeColor: '#03060E' };
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" data-theme="dark" className={`${mona.variable} ${plexMono.variable}`} suppressHydrationWarning>
      <head><script dangerouslySetInnerHTML={{ __html: THEME_BOOT }} /></head>
      <body><PrefsProvider>{children}</PrefsProvider></body>
    </html>
  );
}
```

**`lib/prefs.tsx`**: a context with `{ lang, theme, toggleLang, toggleTheme, L(es, en), locale }`. It restores from `localStorage` (`<prefix>-lang`, `<prefix>-theme`; `?theme=` wins) after hydration and writes `document.documentElement.lang` and `dataset.theme`. `usePrefs()` throws an error when it is used outside the provider. `locale` is `'en-US' | 'es-ES'` and feeds `toLocaleDateString`.

---

## 6. Dashboard: anatomy and class catalogue

**Shell (`AppShell`)**, laid out with `.dash` = grid `252px | 1fr`:
- `.side` is a sticky full-height panel (surface, right border). It holds, in order:
  - `.side-brand` (logo)
  - `.side-label` MODULES with `.side-link` items. The active link gets `.on`: primary-soft background, primary text and an inset 3px left bar.
  - a second group for the current route: either **Views** (hash views, the active one highlighted) or **On this page** (anchors, `.side-link.sub`)
  - `.side-foot` at `margin-top: auto`, holding `.side-user` (avatar of 2 initials + name + mono role), the Settings link, and `.side-link.exit`, which turns red on hover (sign out / exit)
- `.dash-top` is a sticky bar, 60px high, with a translucent surface (`color-mix 90%` + `backdrop-filter: blur(10px)`). It holds `.burger-d` (shown under 1000px only), `.crumbs` (muted home link `/` + bold current page) and `.top-actions` (status pill, ES/EN `.icon-d`, theme `.icon-d`).
- `.dash-body` uses padding `24px 28px 56px` and `max-width: 1440px`. `.dash[data-text="large"] .dash-body { zoom: 1.12 }` gives a larger-text setting.
- Under 1000px, `.side` becomes a fixed drawer (`min(290px, 86vw)`, `translateX(-100%)`) with a `.side-scrim`. The drawer closes on route change and on Escape.

**Page:** `.page` (flex column, gap 20) → `.page-head` (kicker + h1 + lead at max 70ch, actions on the right) → cards in `.grid-2` (2 columns, single column under 1180px), `.grid-scan` (`minmax(340px, 480px) | 1fr`) or `.stack` (column, gap 20).

**Card `.dcard`:** surface, 1px `--card-border`, radius 12, padding `18px 20px`, `--shadow`, `scroll-margin-top: 76px`. Its parts are `.dcard-h` (h2 in primary blue + `.dcard-aside` with badges on the right, wrapping) and `.dcard-lead` (muted 13.5px, max 75ch, `margin: -4px 0 14px`).

**Primitives:**

| Class | Spec |
|---|---|
| `.btn-d` | padding `9px 16px`, 1px border, radius 10, surface, `600 14px`. On hover the border and text turn primary. Modifiers: `.primary` (solid primary), `.sm`, `.danger` (red outline, solid on hover), `[aria-pressed=true]` (primary-soft) |
| `.icon-d` | 36px high, at least 36px wide, radius 10, bordered; `.sm` = 32px |
| `.badge` | pill, padding `3px 10px`, solid `--tone` with `--on-tone` text, `600 11.5px`. Provenance badges (`t-real/derived/sim/none`) are **outlined**: 12% tint, inset 1px ring at 45%, Plex Mono 10.5px, tracking .06em |
| `.dot` | 9px circle in `--tone`; `.dashed` = empty outline |
| `.meter` | 6px track (`.big` = 8px) with an inset border; the `i` child is the fill in `--tone`, width set inline |
| `.ring` | 150px SVG score: track `--surface-2` at stroke 10, value in `--tone` with a round cap, centre `b` 42px/750 in tone + a mono caption of 9.5px |
| `.tiles` / `.tile` | KPI grid of 4 columns (`.three` = 3), 2 columns under 600px. A tile is a `--surface-2` box at radius 10 with `b` 24px/700 + a 12px muted label |
| `.kv` | label/value table: th = 11px uppercase muted; rows alternate `--surface-2`; `td.num` is mono, right-aligned, no wrap; `td small` is a muted sub-line; `.compact` makes the first column 34% muted; `.out` is red. Wrap it in `.tablewrap` (horizontal scroll) |
| `.seg` | group of pill buttons with a minimum height of 40; the pressed one is solid primary; `.compact` = 32px. `.seg-add` = a dashed primary "+ add" pill |
| `.timeline` / `.tl` | row of pressable tiles (min 96px) with a mono label and a 3px tone bar at the bottom. The pressed tile gets a primary-soft background and an inset bottom bar. `.tl-flight` = a dashed red separator tile |
| `.brief` | summary banner: 5px left border in `--tone`, a large score (44px/750 tone) and one sentence at 16.5px |
| `.alert` | `--surface-2` box with a 4px left border in tone, h3 14px/700 in tone, and an optional `dl` grid of facts |
| `.inline-msg` | feedback line with a 3px left tone bar and an 8% tint. Use `role="alert"` for errors and `status` otherwise |
| `.empty-state` | dashed border box, centred muted text |
| `.legend` | muted 13px row of `.dot` + labels |
| `.kicker`, `.note` (12.5px muted), `.meta` (12px mono muted), `.mono` | type helpers |

**Forms:** `label.field` = a column with gap 6 and a `600 13.5px` label. Inputs, selects and textareas have a minimum height of 42, radius 10, a bordered surface, and on focus a primary border plus a `0 0 0 3px var(--primary-soft)` ring. `.form-grid` has 2 columns, with `.span2` for full width. `.row-btns` is a wrapping row of buttons. `.steps` is a numbered list (a 24px primary circle counter). `.stepper` is the wizard header (`li.on` / `li.done`). `.scale-btns` is a 1–5 radio row (`aria-checked`). `.acc` / `.acc-h` is an accordion with a chevron that rotates 180°.

**Dialog:** use a native `<dialog class="dlg">` opened with `showModal()`. It is `min(640px, 100vw − 32px)` wide (`.dlg-wide` = 980), radius 16, with a blurred `::backdrop` and a click on the backdrop closes it. Inside is `.dlg-in` (gap 14, padding `20px 22px`), made of `.dlg-h` (h2 19px primary + a close `.icon-d`), the content, an optional `.dlg-result.t-*` (tinted box with a left bar), and `.dlg-f` (footer with a top border: note on the left, primary action on the right).

**Settings page:** `.page.settings` → `.grid-2` of cards made of `.set-row` items: label `b` 14.5px + `small` hint on the left, `.set-ctl` on the right, with a `--surface-2` divider between rows. Use `.seg.compact` for language and theme, and `.switch` (46×26 track that turns primary when `.on`, with a 20px knob) for booleans. An exit card uses `.exit-card` (red-tinted border) with a `.btn-d.danger` button.

**Connection / sync pill (top bar):** `.sync-pill.t-{ok|watch|warn|none}` is a pill tinted by the tone, holding a `.sync-dot` (which becomes a spinner with `.spin`) and a `.sync-label` (hidden under 600px). Clicking it opens a dialog with a `.kv` table of status, last sync, pending changes and storage.

**Login (`.dash.auth-page`):** a centred column (`min-height: 100dvh`, `margin: auto` on the card so it never pushes past the top edge). It has `.auth-top` (ES/EN + theme icon buttons at the top right; static on phones) and `.auth-card` (`min(420px, 100%)`, radius 16, padding 28). The card holds the logo, h1 26px, `.auth-lead`, an optional `.auth-demo` (dashed primary box with `code` credentials), `.auth-form` (fields at 16px, password with an `.auth-eye` toggle button inside the input), an `.inline-msg.t-crit` for errors, and `.btn-d.primary.auth-submit` (44px high). The return address is accepted only when `next` starts with `/` and not with `//`.

**Charts:** use a single-axis SVG time chart (line / dots / bars, a reference band, event markers, a hover tooltip, colours from tokens). The heatmap is a table whose cells get a `color-mix(--tone 18%)` background. Use small sparklines inside `.kv` rows. Use the `dataviz` skill for anything bigger.

**Responsive breakpoints:** at 1180px, grids collapse to 1 column. At 1000px, the sidebar becomes a drawer and the padding drops to 16px. At 760px, form and review grids drop to 2 columns. At 600px, tiles go to 2 columns, `.kv .hide-s` is hidden, the brief stacks, and the crumbs' home link is hidden. At 480px, forms are 1 column. Grid and flex children always get `min-width: 0`, and the body has `overflow-x: clip`.

---

## 7. Landing: anatomy

1. **Nav** (`.nav`): fixed and transparent over the hero. Past 40px of scroll it becomes `.scrolled`: `--navbg` with blur and an inset 2px red bottom line. It holds the logo (mark + wordmark: `b` 800 tracking .16em, then `i` 600 in red), **dropdown groups** (`.menu-item > .menu-btn` + chevron, `.dropdown` of `b` title + `small` one-line description, external links marked `↗`), `.langbtn`, a round `.iconbtn` for the theme, a red CTA `.btn.primary.sm`, and a burger that opens a `.mobile-panel` (locks body scroll; Escape and outside clicks close it).
2. **Split hero** (`.hero.hero-split`): copy on the left (eyebrow, h1 with red `<em>`, a lede of at most 2 sentences, a red primary CTA + a ghost CTA, then `.hero-proof` with 3 stats, each with a red left border) and the product visual on the right (an image or figure with floating `.fcard` stat cards). Behind it sits a full-bleed photo (`.hero-bg`), dimmed with gradients. **Light mode:** a pale veil (from 94% on the left to about 22% on the right), a top fade so the nav stays readable, and the photo at `opacity: .5` with `saturate(.7)`. At 960px or less it becomes one centred column. At 600px or less the CTAs stack full width, the floating cards are smaller and only 2 remain.
3. **Mission bar** (`.missionbar`): always NASA blue, a row of big numbers + mono labels.
4. Sections at `padding-block: 88px`, inside `.wrap` (`max-width: 1200px`, side padding `max(20px, safe-area)`), with `.sec-head` (eyebrow with a red bar + h2 + lead): problem cards with sourced stats → solution tabs / phases → modules grid (`.mod .ic` = a 48px rounded tile in `--ice` at 12%) → impact → data and limits ("what we do not claim") → CTA + download → `.site-footer` (always dark; in light mode `#e8eefb` with an inset red top line).
5. Buttons: `.btn` (radius 4, blue tint), `.btn.primary` (solid `--nasa-red`, `--nasa-red-2` on hover), `.btn.ghost` (translucent white; in light mode a white background with a `#b9c9e6` border).
6. Copy is short and direct. Every figure links to its source.

---

## 8. Delivery checklist

1. Screenshot both themes with a headless browser at 1440px and at the narrowest real width (Chrome headless on Windows cannot go below 500px; a 390px capture only crops). There must be no horizontal scroll.
2. `rg "#[0-9a-fA-F]{3,6}" components/` should match only SVG brand marks.
3. Text contrast is at least 4.5:1. Focus rings are visible (`2px solid var(--primary)`, offset 2). Icon buttons have an `aria-label`. Touch targets are at least 40px.
4. Heavy assets (models, video, camera) load lazily, only when the user acts. Images are WebP/AVIF.
5. `tsc --noEmit`, lint and `next build` all pass.
6. In management apps, walk the main flow in demo mode end to end (create → advance → a rejected action) before showing it.

---

## 9. Management apps (SisEdu and similar)

For admin systems (school enrolment, setup, fees, attendance, office back-offices) start from the **app kit** instead of the ASTRA demo shell, and read `references/gestion-escolar.md` for the domain layer.

**`assets/app-kit/`** — copy these files unchanged into every system so they stay identical:

| File | What it gives you |
|---|---|
| `app.css` | Full token set + every class of §6 plus: `.toolbar`, `.search`, `.tabs`, `.stepper`, `.wizard-f`, `.radio-cards`, `.entity`/`.facts`/`.flow`, `.events` (timeline), `.people`/`.person`, `.checklist`, `.checks`, `.occ`, `.toast`, `.demo-pill`, `.subcard`, `.side-link.soon`, `input.in.w-xs/sm/md` |
| `AppShell.tsx` | Sidebar + top bar driven by props: `title`, `nav`, `extra` (pages with their own crumb), `pronto` (greyed "coming soon"), user and "back to intranet" in the foot, demo pill, ES/EN, theme |
| `ui.tsx` | `Icon`, `Card`, `Badge` (`soft`), `Dot`, `Meter` (two layers), `Occupancy`, `Tile` (links with `next/link`), `InlineMsg`, `Empty`, `Dialog` (native `showModal`), `Toast`, `Switch`, `Seg<T>`, `Loading` |
| `Inline.tsx` | `InlineInput`: table cell that saves on blur/Enter, reverts on error, Escape cancels |
| `hooks.ts` | `useQuery(fn, deps)` (reloads on the data event), `useHash`, `useView<T>` |
| `prefs.tsx` | Spanish-first prefs context, `L(es, en)`, `locale: 'es-PE' \| 'en-US'` |
| `tone.ts`, `icons.ts` | `Tone`, `Bi`; line icons incl. school, calendar, layers, wallet, door, ban, trash, lock |
| `layout.tsx`, `next.config.ts` | Root layout with theme boot + `AppShell`; static export with `basePath` and dev rewrites to the Go API |

Rules that come with it: domain labels and tones live in one `Record<Estado, [es, en, Tone]>`; screens call only `lib/api.ts` (`MOCK ? demo : http`); the demo enforces the same business rules as the backend; destructive actions go through a `Dialog` with a mandatory reason.

