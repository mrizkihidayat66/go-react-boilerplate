# Design System

The single source of truth for this starter's visual language. Every screen
is built from the primitives defined here. If a value is needed and is not
defined here, add it here first — then use it.

**Status:** locked. Change this document deliberately; never diverge from it
silently inside a component.

> Related: [components.md](components.md) (primitive inventory) ·
> [architecture.md](architecture.md) (frontend architecture) ·
> [testing.md](testing.md) (E2E conventions)

The token layer lives in `web/src/index.css`. Every value below exists there
as a CSS custom property on `:root`, overridden on `.dark`, and re-exported
as a Tailwind utility through `@theme inline`. A component reads the
utility; it never hard-codes a hex, a px or a ms.

---

## 1. Design principles

These five rules settle most disagreements.

1. **Depth is earned, not sprayed.** One soft shadow plus a 1px hairline
   separates a surface from the page. Table rows, dividers, labels and
   nested containers stay flat. Never nest more than two elevated surfaces
   in one view — stacked shadows destroy the readability of dense data.

2. **Shadow never carries meaning alone.** Every state a shadow suggests —
   focus, error, selected, disabled — is also expressed through a border, a
   background tint, an icon or text. This is an accessibility requirement,
   not a stylistic preference.

3. **One accent, spent carefully.** The brand violet is the only accent.
   It marks primary actions, current navigation, focus rings and active
   state — nothing else. Target ≤ 10% of any screen's pixel area. If a
   screen has two violet buttons competing, one of them is wrong.

4. **Light is the default; both modes are first-class.** Every token has a
   value in both modes and every component is verified in both before it is
   considered done.

5. **Motion confirms, never performs.** 100–250 ms, ease-out on entry,
   ease-in on exit. Nothing bounces, nothing staggers for decoration,
   nothing animates longer than 250 ms. All motion collapses under
   `prefers-reduced-motion: reduce`.

6. **Stale data must say so.** A value older than its freshness budget
   carries a visible age label — `stale 12m` — and the label is text, not a
   colour. A number whose age is unknown is worse than a number that is
   missing. The `Panel` pattern (§7.11) is the enforcement point: its
   `stale` state always renders the word and the age, never a warning tint
   alone.

7. **Destructive is visually distinct, never merely red.** A delete, a
   ban and a currency adjustment may share a confirmation shape, but they
   do not share a colour-only signal. Every destructive dialog states what
   will change, in plain language, before its confirm button can be
   pressed. `ConfirmDialog` (§7.12) renders that sentence in a tinted
   consequence block with an icon and a heading; for an irreversible
   action it can also require the operator to type a phrase before the
   button enables (§7.12).

Two further rules that come up constantly:

- **Classes, not inline CSS.** Styling lives in class names that read
  tokens. An inline `style` is allowed only for a value that is genuinely
  computed at runtime (a progress width, a chart bar height).
- **Data density is the point.** This is an admin console. Tables do not
  collapse into cards on small screens; they scroll.

---

## 2. Colour

Tokens are CSS custom properties on `:root` (light) and overridden on
`.dark`. The theme class is applied to `<html>` before first paint by
`web/public/theme-init.js`, so there is no flash.

### 2.1 The one swap point

Every brand value in this system is declared in a single block at the top of
`:root` in `web/src/index.css`, headed:

```css
/* ==================================================================
   BRAND — swap these values for your brand.
   ...
   ================================================================== */
```

That block is the **only** place a derived project needs to touch to make
the starter its own. Change the violet hues there and the entire UI —
buttons, links, focus rings, selected rows, charts, status pills — follows.
Nothing else in the codebase names a brand colour.

The block also declares the `.dark` overrides for the same roles, directly
below, because a brand hue usually needs a lighter value on a dark surface.
Keep both halves together; splitting them is how a derived project ends up
with a light-mode accent that fails contrast in dark mode.

### 2.2 Brand — three roles

One value cannot satisfy every job. `#7C5CFF` measures 3.99:1 as text on the
page surface, and white on it measures 4.35:1 — both fail AA at 14px. So the
brand hue is split by role:

| Token | Light | Dark | Use |
|---|---|---|---|
| `--accent` | `#7C5CFF` | `#8B6FFF` | **Decorative only** — dots, borders, focus ring, tints, 2px rules. Never as text. |
| `--accent-text` | `#6E4CE0` | `#A78BFF` | Accent-coloured **text** — links, inline emphasis, required markers |
| `--accent-fill` | `#6E4CE0` | `#6E4CE0` | Accent **surfaces carrying white text** — primary buttons, filled badges |
| `--accent-hover` | `#5F3FD0` | `#5F3FD0` | Hover on filled surfaces |
| `--accent-active` | `#5236B8` | `#5236B8` | Pressed |
| `--accent-subtle` | `rgba(124,92,255,.10)` | `rgba(139,111,255,.16)` | Selected rows, active nav item, tinted chips |
| `--accent-border` | `rgba(124,92,255,.28)` | `rgba(139,111,255,.36)` | Border on tinted surfaces, input focus ring |
| `--on-accent` | `#FFFFFF` | `#FFFFFF` | Text and icons on a filled accent surface |

Measured (WCAG 2.1, sRGB):

| Pair | Light | Dark |
|---|---|---|
| `--accent-text` on `--surface` | 5.11:1 | 6.55:1 |
| `--accent-fill` on `--surface` | 5.11:1 | 3.18:1 ✗ |
| `--on-accent` on `--accent-fill` | 5.57:1 | 5.57:1 |
| `--on-accent` on `--accent-hover` | 6.76:1 | 6.76:1 |
| `--accent` on `--surface` (focus ring, UI minimum is 3:1) | 3.99:1 | 4.90:1 |
| `--accent-text` on `--accent-subtle` over `--surface` | 4.70:1 | 5.46:1 |

The rule that keeps this honest: **`--accent` never appears as a `color:` on
text, and `--accent-fill` never appears as one either.** A fill is only ever
a background behind `--on-accent`. Accent-coloured text is always
`--accent-text`. The table above is why: the fill role measures 3.18:1 as
text in dark mode, which fails.

### 2.3 Surfaces

| Token | Light | Dark | Use |
|---|---|---|---|
| `--surface` | `#F4F5F9` | `#161822` | Page background |
| `--surface-raised` | `#F7F8FC` | `#1B1E2B` | Cards, sidebar, topbar, modals |
| `--surface-sunken` | `#EDEFF6` | `#11131C` | Wells, table header, code blocks |
| `--surface-hover` | `#EFF1F8` | `#212534` | Row and list-item hover |

The raised surface is only marginally lighter than the page. Shadow and the
hairline border do the remaining work, so the fill contrast stays low.

### 2.4 Text

| Token | Light | Dark | Use |
|---|---|---|---|
| `--text` | `#1A1D29` | `#EEF0F7` | Headings, primary content |
| `--text-secondary` | `#5A6076` | `#A8AFC4` | Labels, secondary metadata |
| `--text-muted` | `#656C80` | `#949CB4` | Placeholders, timestamps, empty-state body |

Measured: `--text` 15.40:1 / 15.53:1, `--text-secondary` 5.72:1 / 8.08:1,
`--text-muted` 4.81:1 / 6.46:1 against `--surface`. There is no text token
in this system that is knowingly below AA.

### 2.5 Borders

| Token | Light | Dark | Use |
|---|---|---|---|
| `--border` | `#E3E6EF` | `#2A2E3F` | Cards, panels, floating layers |
| `--border-strong` | `#CDD2E1` | `#3A3F55` | Inputs, buttons, controls |
| `--divider` | `#EAECF3` | `#232636` | Table rows, section rules |

Borders are decorative separators, not information: a 1.4:1 hairline is
correct for a card edge. The exception is an input outline, which is the
only affordance marking a control's boundary — it uses `--border-strong` and
still relies on the label plus focus ring, never on contrast alone.

### 2.6 Status triples

Each status is a triple: a foreground, a tinted surface and a border. The
tint and border keep the original hue so a pill still reads as green or red
at a glance; only the foreground is darkened enough to clear AA against its
own tint.

| Status | Foreground (light / dark) | Surface (light / dark) | Border |
|---|---|---|---|
| `success` | `#008236` / `#05DF72` | `#F0FDF4` / `#032E15` @40% | green @50% / 60% |
| `warning` | `#A65F00` / `#FDC700` | `#FEFCE8` / `#432004` @40% | amber @50% / 60% |
| `info` | `#1447E6` / `#51A2FF` | `#EFF6FF` / `#162456` @40% | blue @50% / 60% |
| `danger` | `#D40C1A` / `#FF6467` | `#FEF2F2` / `#460809` @40% | red @50% / 60% |

Measured foreground-on-own-surface: success 4.72:1 / 8.40:1, warning
4.76:1 / 9.29:1, info 6.26:1 / 5.58:1, danger 4.97:1 / 5.58:1. All AA.

`--status-danger` is an alias of `--destructive`, so there is exactly one red
in the system: the same value is the form error colour and the danger status.

### 2.7 Filled danger

`--danger-fill` is the destructive button and badge surface
(`#B8243C` light / `#9E1F34` dark), always behind `--on-destructive`
(white: 6.26:1 / 7.78:1).

`--destructive` is the **text** role (`#D40C1A` light / `#FF6467` dark:
4.99:1 / 6.11:1 on the page surface). It must never be used as a button
background: in dark mode the text role is a light red, and white on it
measures 2.89:1.

This is the one place where a single shadcn slot was not enough. shadcn's
`--destructive` serves both roles, and no single red can clear 4.5:1 both as
text on a dark page and as a fill under white text. The system therefore
splits the role: `text-destructive` for text, `bg-destructive-fill` for
filled surfaces. `Badge` and `Button` use the latter.

### 2.8 Overlay and charts

- `--overlay`: `rgba(12,14,22,.45)` light / `rgba(0,0,0,.60)` dark — modal
  and drawer scrim. No backdrop blur: it costs GPU and adds nothing.
- `--chart-1` … `--chart-5`: `#7C5CFF`, `#2FBF71`, `#F5A524`, `#3B9EF5`,
  `#EF4B6B`. Chart 1 is the brand hue. Gridlines use `--divider` at 50%;
  axis labels use `--text-muted` at `caption`.

### 2.9 The shadcn compatibility layer

The 45 primitives were written against shadcn/ui's semantic names. Rather
than edit each one, the token layer maps those names onto the palette:

| shadcn token | Maps to |
|---|---|
| `--background` | `--surface` |
| `--foreground` | `--text` |
| `--card` / `--popover` | `--surface-raised` |
| `--primary` | `--accent-fill` |
| `--primary-foreground` | `--on-accent` |
| `--secondary` / `--muted` | `--surface-sunken` |
| `--secondary-foreground` | `--text-secondary` |
| `--muted-foreground` | `--text-muted` |
| `--accent` | `--surface-hover` |
| `--accent-foreground` | `--text` |
| `--destructive` | `--destructive` (text role) |
| `--destructive-foreground` | `--on-destructive` |
| `--border` | `--border` |
| `--input` | `--border-strong` |
| `--ring` | `--accent` |
| `--radius` | `--radius-control` |

**Deliberate divergence from the reference implementation.** There, the
decorative brand hue and shadcn's hover-surface slot both live under the
name `accent`, so `hover:bg-accent` resolves to a solid violet. This
starter binds shadcn's `--accent` to `--surface-hover` instead, because 13
existing usages (`hover:bg-accent` on ghost buttons, menu items, toggles,
nav links) mean "subtle hover", not "brand violet". The decorative hue stays
available as `bg-accent-decor` / `border-accent-decor` and as the focus ring.

Two shadcn utilities needed a source edit rather than a mapping, because one
slot cannot carry two roles:

- `text-primary` → `text-accent-text` in the link variants of `Button`,
  `login.tsx` and `register.tsx`. `--primary` is a fill; as text it measures
  3.18:1 in dark mode.
- `bg-destructive` → `bg-destructive-fill` in `Badge` and `Button`
  (see 2.7).

Everything else re-themes with no primitive edit at all.

### 2.10 Tailwind utility names

`@theme inline` re-exports every token, so these classes exist and follow
the theme automatically:

```
bg-surface  bg-surface-raised  bg-surface-sunken  bg-surface-hover
text-text   text-text-secondary  text-text-muted
border-border  border-border-strong  border-divider
bg-accent-subtle  bg-accent-fill  bg-accent-hover  bg-accent-active
text-accent-text  border-accent-border  bg-accent-decor  text-on-accent
bg-overlay  bg-chart-1 … bg-chart-5
shadow-raised-sm  shadow-raised  shadow-raised-lg  shadow-float
shadow-float-lg  shadow-accent  shadow-inset  shadow-pressed
rounded-sm  rounded-md  rounded-lg  rounded-xl  rounded-pill
text-micro  text-caption  text-body  text-body-lg  text-h4 … text-h1
text-display  text-stat  max-w-content
```

**Every token you add needs both halves.** A custom property that is not
re-exported in `@theme inline` produces **no CSS** when a component uses the
matching utility — silently, with no build error and no visual error; the
class simply does nothing and the colour is whatever it inherits. When you
add a token, grep the built CSS for the class before believing it works.

---

## 3. Typography

**System font stack only.** The app ships under a strict Content-Security
Policy (`font-src 'self'`), so a remote font is not an option, and the
starter must work on an offline machine. If a project wants a custom face,
self-host it under `web/public/` and add it to `--font-sans`.

```css
--font-sans: ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto,
             "Helvetica Neue", Arial, sans-serif;
--font-mono: ui-monospace, "SF Mono", "Cascadia Mono", "Segoe UI Mono",
             Menlo, Consolas, monospace;
```

Numeric columns, counts and IDs use `font-variant-numeric: tabular-nums`
(the `.tabular` helper class) so digits align down a column.

### 3.1 Scale

Base body is **14px / 22px**. This is a data-dense console; a 16px base
pushes tables off-screen.

| Utility | Size / line-height | Weight | Tracking | Use |
|---|---|---|---|---|
| `text-display` | 32 / 40 | 800 | −0.02em | Auth brand panel |
| `text-h1` | 28 / 36 | 700 | −0.02em | Page title |
| `text-h2` | 22 / 30 | 700 | −0.01em | Section title |
| `text-h3` | 18 / 26 | 600 | 0 | Card title, panel header |
| `text-h4` | 16 / 24 | 600 | 0 | Subsection, form legend |
| `text-body-lg` | 16 / 26 | 400 | 0 | Prose |
| `text-body` | 14 / 22 | 400 | 0 | Default text |
| `text-caption` | 12 / 16 | 500 | 0.01em | Timestamps, table captions |
| `text-micro` | 11 / 16 | 600 | 0.06em, uppercase | Stat labels, section eyebrows |
| `text-stat` | 28 / 32 | 700 | −0.02em, tabular | Stat tile value |

Two enforced rules:

- **Never below 12px.** `text-micro` at 11px is the single exception and is
  always uppercase with generous tracking.
- **Eyebrow labels are the only uppercase text.** No uppercase buttons, no
  uppercase table headers.

---

## 4. Spacing, radius and layout

### 4.1 Spacing — 4px base

`4 · 8 · 12 · 16 · 20 · 24 · 32 · 40 · 48 · 64`. Tailwind's default spacing
scale is already this grid; no override is needed. No 13px, no 17px.

### 4.2 Density

Exposed as custom properties so a project can retune density in one place
without editing every primitive. **These tokens govern the components.**
`Button`, `Input`, `Select` and `Toggle` read `--control-height`; `Card`
reads `--card-padding`; `Table` reads `--table-row-height` and the cell
padding pair; `StatTile` and `Panel` read `--stat-tile-height`; the shell
reads the two sidebar widths and `--topbar-height`.

| Token | Value | Consumed by |
|---|---|---|
| `--control-height` | 44px | Buttons, inputs, selects, toggles |
| `--control-height-sm` | 36px | Small buttons and toggles |
| `--control-height-lg` | 52px | Large buttons |
| `--table-row-height` | 44px | Every table body row |
| `--table-cell-padding-y` | 12px | Every table cell |
| `--table-cell-padding-x` | 16px | Every table cell and header cell |
| `--card-padding` | 24px | Cards, panels, table head, toolbar, pager |
| `--field-gap` | 20px | Vertical gap between fields in a form section |
| `--stat-tile-height` | 104px | Stat tiles and panels |
| `--topbar-height` | 64px | Topbar and the sidebar's brand row |
| `--sidebar-width` | 240px | Expanded sidebar |
| `--sidebar-width-collapsed` | 72px | Icon rail |
| `--content-max` | 1440px | `max-w-content` |
| `--grid-gutter` | 16px | Grid gutter |

Tabular rows are 44px rather than 40px: an operations console is scanned
for exceptions, and a taller row is easier to track across eight columns.
Card padding is 24px on every card **and every surface that sits at a
card's level** — a table head, a toolbar and a pager are not a second,
tighter surface inside the card. The 44px control height is the touch
target; the primitives no longer keep a second copy of Tailwind's `h-9`
scale.

### 4.3 Radius

| Token | Value | Utility | Applied to |
|---|---|---|---|
| `--radius-card` | 14px | `rounded-lg` / `rounded-xl` | Cards, modals, drawers, panels, tiles |
| `--radius-control` | 10px | `rounded-md` | Buttons, inputs, selects, menus |
| `--radius-sm` | 6px | `rounded-sm` | Nested elements inside cards |
| `--radius-pill` | 999px | `rounded-pill` | Pills, badges, avatars, toggles |

Nested elements take a smaller radius than their parent. The mapping above
means the existing primitives pick up the new radii without edits: a card's
`rounded-xl` becomes 14px, a button's `rounded-md` becomes 10px.

### 4.4 Grid and content width

12-column grid (`Grid` / `GridItem`), 16px gutter. Content padding 24px
desktop / 16px mobile. Maximum content width **1440px** (`max-w-content`),
centred; beyond that the background extends and the content stays put.

### 4.5 Breakpoints

Tailwind defaults: `sm` 640, `md` 768, `lg` 1024, `xl` 1280.

| Name | Width | Sidebar | Content |
|---|---|---|---|
| `xs` | < 640px | Off-canvas drawer | 1 column |
| `sm` | 640–767px | Off-canvas drawer | 2 columns for cards |
| `md` | 768–1023px | 72px icon rail | 2 columns |
| `lg` | 1024–1279px | 72px icon rail | 3 columns |
| `xl` | ≥ 1280px | Full 240px | 3–4 columns |

**The rail is a state, not a media query the operator is stuck in.** Below
`md` the same toggle opens the drawer; at `md` and up it collapses the
sidebar to the rail and back. The rail starts as the default at `md`/`lg`
and the full column at `xl`, and once the operator toggles it their choice
wins. In rail mode every link keeps its accessible name and gains a
tooltip on hover and focus, so no control is an unlabelled icon (§7.7).

Every component is verified at **375px, 768px and 1440px**.

---

## 5. Elevation

A single directional shadow carries depth; a 1px border keeps the edge
crisp. Neither does the other's job.

### 5.1 Shadow tokens

| Token | Light | Dark |
|---|---|---|
| `--shadow-raised-sm` | `0 1px 2px rgba(16,18,28,.05)` | `0 1px 2px rgba(0,0,0,.30)` |
| `--shadow-raised` | `0 1px 2px rgba(16,18,28,.04), 0 4px 12px rgba(16,18,28,.05)` | `0 1px 2px rgba(0,0,0,.30), 0 4px 12px rgba(0,0,0,.28)` |
| `--shadow-raised-lg` | `0 2px 4px rgba(16,18,28,.05), 0 8px 24px rgba(16,18,28,.08)` | `0 2px 4px rgba(0,0,0,.34), 0 8px 24px rgba(0,0,0,.38)` |
| `--shadow-inset` | `inset 0 1px 2px rgba(16,18,28,.06)` | `inset 0 1px 2px rgba(0,0,0,.35)` |
| `--shadow-pressed` | `inset 0 1px 2px rgba(16,18,28,.10)` | `inset 0 1px 2px rgba(0,0,0,.45)` |
| `--shadow-float` | `0 8px 24px rgba(16,18,28,.14)` | `0 8px 24px rgba(0,0,0,.40)` |
| `--shadow-float-lg` | `0 16px 48px rgba(16,18,28,.22)` | `0 16px 48px rgba(0,0,0,.55)` |
| `--shadow-accent` | `0 1px 2px rgba(110,76,224,.20), 0 4px 12px rgba(110,76,224,.22)` | `0 1px 2px rgba(110,76,224,.30), 0 4px 12px rgba(110,76,224,.28)` |

`--shadow-accent` is the only coloured shadow, and it belongs to the primary
button alone.

Tailwind's default shadow names are re-pointed so existing primitives pick
up the system: `shadow-sm` → `--shadow-raised-sm`, `shadow-md` →
`--shadow-raised`, `shadow-lg` → `--shadow-float`. A card written with
`shadow-sm` therefore gains the raised elevation with no source edit.

### 5.2 Two levels

- **Level 0** — page surface. Flat.
- **Level 1** — cards, tiles, sidebar, topbar. `shadow-raised`.
- **Level 2** — floating layers only: dropdown, popover, toast, modal,
  drawer. `shadow-float`.

Nothing inside a card gets its own shadow. If inner content needs
separating, use a border, a sunken fill, or whitespace.

### 5.3 Border pairing

| Element | Border |
|---|---|
| Card, tile, panel, table card | `--border` |
| Button (surface), input, select, textarea | `--border-strong` |
| Floating layer | `--border` |

Dark mode leans harder on the border, because a shadow on a dark card is
nearly invisible.

---

## 6. Motion

```css
--dur-press: 100ms;
--dur-fast:  150ms;
--dur-base:  200ms;
--dur-theme: 250ms;
--ease-out:   cubic-bezier(.22,.61,.36,1);
--ease-in:    cubic-bezier(.55,.06,.68,.19);
--ease-inout: cubic-bezier(.4,0,.2,1);
```

| Interaction | Duration | Easing |
|---|---|---|
| Button hover | 150ms | ease-out |
| Button press | 100ms | ease-out |
| Card hover lift | 150ms | ease-out |
| Focus ring | 150ms | ease-out |
| Dropdown / popover open | 200ms | ease-out |
| Dropdown / popover close | 150ms | ease-in |
| Drawer open / close | 200ms / 150ms | ease-out / ease-in |
| Modal open / close | 200ms / 150ms | ease-out / ease-in |
| Toast enter / exit | 200ms / 150ms | ease-out / ease-in |
| Sidebar collapse | 200ms | ease-inout |
| Theme colour switch | 250ms | ease |

Only `transform`, `opacity`, `background-color`, `border-color`,
`box-shadow` and `color` are animated. Never `height`, `width`, `top` or
`left` — those force layout and make the interface feel janky.

Page transitions get **no** animation. A skeleton covers the perceived gap.

`--default-transition-duration` and `--default-transition-timing-function`
are set from `--dur-fast` and `--ease-out`, so a bare `transition-colors`
inherits the system's timing without naming a duration.

### 6.1 Reduced motion

```css
@media (prefers-reduced-motion: reduce) {
  *, *::before, *::after {
    animation-duration: .01ms !important;
    animation-iteration-count: 1 !important;
    transition-duration: .01ms !important;
    scroll-behavior: auto !important;
  }
}
```

The skeleton stops pulsing and becomes a static fill — never hidden. The
loading state must still be communicated. `e2e/theme.spec.ts` asserts both
halves of that.

---

## 7. Components

A component is not done until every listed state exists in both themes at
all three verification widths. The living reference for all of this is the
**`/components`** route.

### 7.1 Buttons

| Variant | Fill | Text | Shadow at rest | Use |
|---|---|---|---|---|
| `default` (primary) | `--accent-fill` | `--on-accent` | `shadow-accent` | The one main action per view |
| `outline` | `--surface` | `--text` | none | Secondary actions |
| `secondary` | `--surface-sunken` | `--text-secondary` | none | Lower-emphasis actions |
| `ghost` | transparent | `--text-secondary` | none | Tertiary, row actions |
| `destructive` | `--danger-fill` | `--on-destructive` | none | Destructive, inside a confirm |
| `link` | none | `--accent-text` | none | Inline navigation |

Hover on the primary fill goes to `--accent-hover`, press to
`--accent-active` — not an opacity change, so the fill stays on-palette.

Exactly one primary button per view. A modal may add a second because the
modal is its own view.

### 7.2 Inputs

Fill `--surface`, 1px `--border-strong`, `rounded-md`, flat at rest — an
inset shadow makes a form look like a grid of holes.

| State | Visual |
|---|---|
| Rest | `--border-strong`, no shadow |
| Hover | `--border-strong` (unchanged fill) |
| Focus | `--accent` border + 2px `--accent-border` ring |
| Error | `--destructive` border + ring, plus text (never colour alone) |
| Disabled | `--surface-sunken` fill, muted text, no shadow |

Label above the field; no placeholder-as-label. Helper text below in
`text-text-muted`; error text replaces it in `text-destructive`, always
accompanied by the message itself so the error is never colour-only.

### 7.3 Cards

- `card` — `--surface-raised`, 1px `--border`, `--radius-card`,
  `shadow-raised`, `--card-padding` (24px).
- `card-interactive` — hover → `shadow-raised-lg` + `translateY(-1px)`.
- `card-hero` — `shadow-raised-lg`, **the same 24px padding**. The hero
  differs by elevation only; two paddings put two cards on one screen at
  two insets.
- `card-sunken` — `--surface-sunken`, no shadow.

Cards never nest more than one level. A panel, a table head, a toolbar or
a pager that sits at a card's level uses the same 24px inset, so their
first control lines up with the card's title.

### 7.4 Stat tiles

Card elevation, `--card-padding`, `--stat-tile-height` (104px minimum).
`text-micro` uppercase label on top, `text-stat` value below, optional
delta line at `text-caption` in a status colour. Optional 16px icon
top-right in `text-text-muted`. Values use `tabular-nums`.

A tile with no known value shows `—` and the word `unavailable`, never
`0`. For the full four-state treatment (loaded / stale / unavailable /
loading), use the `Panel` pattern (§7.11).

### 7.5 Tables

The most-used admin component, so the rules are strict.

- Container is a card; the table sits flush inside it with no inner card.
- **Header:** `--surface-sunken`, 40px tall, `text-caption` 500, sentence
  case, 1px `--divider` bottom border, 16px horizontal padding.
- **Rows:** `--table-row-height` (44px), 1px `--divider` bottom border,
  hover uses `--surface-hover`, selected uses `--accent-subtle`.
- **Cells:** 12px vertical / 16px horizontal padding. No vertical borders.
- **Alignment:** text left, numbers right with `tabular-nums`, status pills
  left, actions right.
- **Horizontal scroll:** below `md` the table scrolls inside its card.
  Tables are **not** collapsed into cards.
- **Empty state:** replaces the body, still inside the table card, with the
  header visible so column meanings stay discoverable.
- **Loading:** skeleton rows matching the column widths.
- **Density:** the row height and both cell paddings come from tokens, so
  a project retunes them in `web/src/index.css`, not in the table.

### 7.6 Status pills

Pill radius, `text-caption` 500. Background `--status-*-surface`, text
`--status-*`, 1px `--status-*-border`. An optional dot precedes the label
when the pill floats free of a labelled column. Pills are never interactive
and never wrap.

### 7.7 Shell

The sidebar has three states, and one toggle drives all of them:

| Width | State | Width | Toggle |
|---|---|---|---|
| < 768px (`md`) | Off-canvas drawer over `--overlay` | 240px | Opens the drawer |
| 768–1279px (`md`/`lg`) | Icon rail | 72px | Collapses/expands |
| ≥ 1280px (`xl`) | Full column | 240px | Collapses/expands |

- The **rail is a state the operator leaves**, not a media query they are
  stuck in. The same button opens the drawer on a phone and toggles the
  rail at every width above it.
- **No icon-only control is unlabelled.** In rail mode each link keeps its
  text in a visually hidden span (so its accessible name is intact) and
  gains a tooltip on hover and focus. A bare icon with a `title` alone is
  not enough.
- The closed drawer is `inert` and `aria-hidden`, so its links cannot be
  tabbed to. At `md` and up the sidebar is always visible and never inert.
- Active item: `--accent-fill` with `--on-accent` text. The rail keeps the
  same filled active state so "where you are" does not change meaning with
  the width.
- Topbar is `--topbar-height` (64px), sticky, `--surface-raised`, 1px
  `--divider` bottom border. The sidebar's brand row uses the same height,
  so the two rules meet.

### 7.8 Overlays

Dialogs, sheets, dropdowns and popovers use `--surface-raised`,
`--radius-card` (dialogs) or `--radius-control` (menus), `--border`, and
`shadow-float`. The scrim is `--overlay` with no blur. Focus is trapped,
Escape closes, focus returns to the trigger.

### 7.9 Empty states

Vertically centred. Icon in `--text-muted` (or `--accent` at 35% opacity for
a larger illustration), title `text-h3`, body `text-body` muted, one line.
**The CTA is mandatory**: an empty state with no way forward is a dead end.
Copy is specific, never "No data".

### 7.10 Skeletons

Shape mirrors the real layout exactly — same padding, row heights, columns.
Fill `--surface-sunken` with a pulse. Skeletons are for first load only,
never for actions and never on every filter change.

### 7.11 Panels and degradation states

Every data panel can render four states. This is **the component the
application is built around** (`patterns/panel.tsx`): a read that failed
must never be rendered as a read that returned zero.

| State | Appearance |
|---|---|
| **Loaded** | the value, plus an optional hint |
| **Stale** | the value plus `stale 12m` in `--status-warning`; the word and the age are text, never a colour alone |
| **Unavailable** | `—`, one sentence of reason, and a `Retry` button |
| **Loading** | a skeleton in the shape of the final layout — label bar, value bar, hint bar |

Rules the component enforces:

- **The loading skeleton matches the final layout.** A stat panel shows a
  bar the width of the number; a table shows rows of grey cells. A bare
  spinner that collapses into a different shape is worse than no skeleton.
- **An unavailable panel offers no form and no empty state.** "No data" and
  "the data could not be read" are different facts. A write under a read
  that failed is a write against a database that did not answer, so the
  form comes back when the read does.
- **A missing value is `—`, never `0`.** Zero is a value; unknown is not.
- **Unavailable is neutral, not an error dialog.** The border is dashed and
  the fill stays the card's; the reason and the Retry control carry the
  state. `aria-busy` marks the loading state.
- **Retry is a real button** whose accessible name names the panel
  ("Retry Total users"), so two panels on one page are distinguishable.

### 7.12 Confirmation dialogs

Every destructive action uses one shape (`patterns/confirm-dialog.tsx`):

```
┌──────────────────────────────────────────┐
│  ⚠ Delete this record?                   │
│                                          │
│  What will change                        │
│  This permanently removes the record.    │
│  This action cannot be undone.           │
│                                          │
│              [ Cancel ]  [ Delete ]      │
└──────────────────────────────────────────┘
```

Rules:

- The title is the action, not "Are you sure?".
- The body states the **consequence**, in plain language. For a
  destructive confirm it is rendered in a tinted `--status-danger-surface`
  block with a warning icon and a "What will change" heading — the colour
  is one signal among three (icon, heading, sentence), never the only one.
- The confirm button repeats the verb: "Delete record", not "Confirm".
- The confirm button is disabled until required fields are valid.
- `danger-fill` for irreversible actions, `primary` for reversible ones.
- Escape cancels; a destructive confirmation deliberately ignores an
  outside click, so a mis-click on the scrim cannot dismiss it. Focus is
  trapped and returns to the trigger.
- **Typed confirmation.** For an action the console cannot undo, pass
  `confirmPhrase`: the confirm button stays disabled until the operator
  types the phrase. Typing cannot be done without reading what the dialog
  refers to, and it is a different act from clicking.

### 7.13 Re-authentication

A confirmation for an action that changes who can sign in or what a
session can do (`patterns/reauth-dialog.tsx`). This starter has no TOTP, so
it asks for the **current password**.

- The dialog **states why it is asking**, in the operator's terms.
- It **never says "session expired"**. The session is fine; the action is
  the thing that needs a second proof. Saying the session expired sends the
  operator looking for a problem that does not exist.
- The confirm button repeats the verb ("Change email"), stays disabled
  while the field is empty, and reports a rejected password inline with an
  icon and a sentence.
- The password field has a show/hide toggle whose `aria-label` changes
  state, and `autocomplete="current-password"`.

### 7.14 Tabs

A horizontal row under a card's top edge, separated from the content by a
1px `--divider`. Each tab is 12px vertical padding, `text-body` at 600
weight, `--text-muted` at rest.

| State | Visual |
|---|---|
| Rest | `--text-muted`, transparent bottom border |
| Hover | `--text` |
| Selected | `--accent-text`, 2px `--accent` bottom border |
| Focus-visible | 2px accent outline at −2px inset |

The row scrolls horizontally when it overflows; tabs never wrap onto a
second line, because a wrapped tab row is ambiguous about which panel is
showing. Arrow keys move between tabs, only the selected tab is in the tab
order, the panel is referenced by `aria-controls`, and the selected tab
carries `aria-selected="true"` — all supplied by the Radix primitive.

### 7.15 Toolbar, filter bar and pane bar

These are screen-local layouts, not data components. They never filter,
sort or fetch; the table or page they sit in owns the query.

**`Toolbar` (`patterns/toolbar.tsx`).** One row of equal-height controls
with the actions at the end.

- The row **shrinks instead of wrapping**: every field takes a small flex
  base and gives up width before the row breaks. A 12-column grid inside a
  card gave a numeric field less width than its own value and pushed the
  actions onto a line of their own.
- Below **576px** it is a two-column grid: the search field, a wide select
  and the actions span both columns; a default field takes one.
- `ToolbarField` has three bases — default, `wide` (a select with long
  option labels) and `search` (free text, grows fastest).
- The `DataTable` pattern's `toolbar` slot is its intended home.

**`PaneBar` (`patterns/pane-bar.tsx`).** The scope line above or below a
table: where you are, how many there are, and one switch. A `top` bar
closes with a rule under it; a `bottom` bar opens with a rule above it.
It wraps rather than clipping, so the count and the switch stay reachable
on a phone.

### 7.16 Notice and Alert — one pattern, not two

The reference system has a `Notice` banner with warning, danger and info
tones. **This starter uses `Alert` for it and does not add a second
component.** The justification:

- `Alert` already has the anatomy a notice needs: a tone variant
  (`default` / `success` / `warning` / `info` / `destructive`), a title, a
  body, an icon slot and `role="alert"`.
- A second component with the same anatomy under a different name is a
  near-duplicate: the two drift the first time one is restyled, and a
  reader has to learn which one to reach for.
- The distinction that matters is **notice vs toast**, not notice vs
  alert. A notice is a block in the flow and stays until the condition
  changes; a toast reports a request and auto-dismisses. Use `Alert` for
  the former, `sonner` for the latter.
- A notice that reports a **state** has no dismiss control, because there
  is nothing to dismiss; a notice that reports an **outcome** may have one.
  If that need appears, extend `Alert` rather than forking it.

### 7.17 Composed primitives

These compose the primitives for a job that repeats; each has a narrow,
fixed contract and none fetches data.

| Pattern | File | Contract |
|---|---|---|
| `FormSection` | `patterns/form-section.tsx` | A titled group inside a form: top divider, 3px accent edge on the title, `--field-gap` between fields. No card, no padding of its own. |
| `HelpTooltip` | `patterns/help-tooltip.tsx` | A focusable `?` beside a card title. Hover or keyboard focus reveals the sentence; never inline text truncated with an ellipsis. The accessible name is the explanation (or an explicit `label`). |
| `FileField` | `patterns/file-field.tsx` | Empty, chosen, error and disabled states. The native input is visually hidden; a real button opens the picker; the chosen name and size render beside it; a clear control appears only when a file is chosen. `maxBytes` refuses an oversized file before the request is sent. |
| `Panel` | `patterns/panel.tsx` | The four degradation states (§7.11). |
| `Toolbar`, `ToolbarField` | `patterns/toolbar.tsx` | The filter bar (§7.15). |
| `PaneBar` | `patterns/pane-bar.tsx` | The scope line above or below a table (§7.15). |
| `ReauthDialog` | `patterns/reauth-dialog.tsx` | The current-password confirmation (§7.13). |
| `Chart` | `patterns/chart.tsx` | One series, inline SVG (§7.18). |

### 7.18 Charts

One series at a time. Bars for counts over time; a line only when a trend
over **more than 14 points** matters. No gridlines beyond a single
baseline, and **the value appears as text above the bar**, because the
chart is read at a glance and a bar without numbers is a guess.

- The chart is dependency-free inline SVG. A charting library would spend
  a large share of the entry chunk's 650 kB ceiling on features this
  console does not use.
- Bars use `--chart-1`; the line uses the same token. A second series is a
  design change, not a prop.
- The visible chart is `aria-hidden` and the same data is rendered in a
  visually hidden table, so a screen reader gets the numbers rather than a
  shape. Colour is never the only signal.
- On a phone the bar values are hidden (the labels crowd at 375px); the
  shape still carries the comparison and the hidden table carries the
  numbers.

---

## 8. Accessibility

- **Contrast:** every text token ≥ 4.5:1 on its real background in both
  themes. Status text is measured against its own tint composite. The
  measured table in section 2 is the contract; re-measure it when you change
  a value.
- **Focus:** `outline: 2px solid var(--accent); outline-offset: 2px` via
  `:focus-visible`. Never `outline: none` without a replacement.
- **Targets:** minimum 44×44px for touch, including icon-only buttons.
- **Never colour alone:** status always has a label; errors carry text;
  required fields announce the requirement through `aria-required` (a
  literal asterisk in the label would join the accessible name and break
  exact label lookups).
- **Keyboard:** every interaction is keyboard-operable; modals and the
  drawer trap focus and restore it; dropdowns close on Escape.
- **Announcements:** toasts use `role="status"` (success) and
  `role="alert"` (error); loading regions set `aria-busy`.
- **Zoom:** usable at 200% zoom at 1440px.

The E2E suite selects semantically — by role, label and text — and the repo
uses **zero** `data-testid` attributes. A new component is tested the same
way; adding a test id to make a test pass is not an option.

---

## 9. Dark mode

- `.dark` on `<html>`, overriding the same custom properties. `color-scheme`
  is set per theme, so native controls and scrollbars follow the app.
- `theme-init.js` runs before first paint, so there is no flash. The
  contract: stored preference → system preference → light.
- **`@custom-variant dark` is mandatory.** Tailwind v4 defaults the `dark:`
  variant to `prefers-color-scheme`; without
  `@custom-variant dark (&:where(.dark, .dark *));` the app's class toggle
  would not drive `dark:` utilities at all. `e2e/theme.spec.ts` pins this
  down by asserting computed colours with the OS preference deliberately
  disagreeing with the app.
- Because every token has a `.dark` value, components should need **no**
  `dark:` utilities. If you are writing one, either a token is missing or
  the value belongs in the brand block.
- Switching themes fades colours over 250ms. Never put a permanent
  transition on `*` — it makes scrolling and hovering laggy.

---

## 10. Icons

**Icons are `lucide-react` components, never a webfont.** A font for a
small fixed set would add a vendored binary, a subset step and a flash of
unstyled icons; a React icon is one import, paints in `currentColor` and
costs nothing on a page that does not use it. The CSP forbids a third-party
origin, and lucide is bundled by Vite like any other module.

**Sizes.** 16px inline and inside buttons (`size-4`), 18px in navigation
(`size-[18px]`), 20px in stat tiles and empty states (`size-5`). The
icon-only button is still a 44px target (§4.2); the glyph is smaller than
the hit area.

**An icon is never the only label.** It always sits beside a word or, in a
control with no room, carries an `aria-label` and a tooltip. In the icon
rail (§7.7) each link keeps its text in a visually hidden span and gains a
tooltip on hover and focus.

**Stroke.** lucide's default — 2 at a 24-unit viewBox, round caps and
joins — and the paint comes from CSS (`currentColor`), never a hard-coded
`stroke` attribute.

**Vocabulary.** Fixed so the same idea looks the same everywhere:

| Concept | Icon (`lucide-react`) |
|---|---|
| Dashboard | `LayoutDashboard` |
| Player / user | `User` |
| Users | `Users` |
| Ban | `Ban` |
| Currency | `Coins` |
| Inventory | `Package` |
| Story | `BookOpen` |
| Mission | `Target` |
| Battlepass | `Ticket` |
| Event | `CalendarDays` |
| Present | `Gift` |
| Audit | `History` |
| Access key | `KeyRound` |
| Settings | `Settings` |
| Stale / warning | `TriangleAlert` |
| Unavailable | `Unplug` |
| Admin | `ShieldCheck` |
| Components | `Palette` |
| Patterns | `Puzzle` |
| Refresh | `RefreshCw` |
| Search | `Search` |
| Upload | `Upload` |
| Close | `X` |

**Imagery:** none. This is an operations console; there are no product
images and no illustrations. An operations tool that decorates is an
operations tool that hides data.

---

## 11. Content and microcopy

- **Sentence case everywhere** except eyebrow labels (`text-micro`).
- **Verbs on buttons, nouns on labels.** "Delete user", not "Delete";
  "Email", not "Input your email".
- **Name the thing, not the mechanism.** "The user is signed out", not
  "The session token was invalidated".
- **Errors say what to do.** "That password is not correct. Check it and
  try again." — not "Invalid input".
- **Never blame the user.** "No user matches that email" — not "You typed
  the wrong email".
- **Stale data is stated, not implied.** "stale 12m" — never a colour
  alone.
- **Unavailable is a fact, not a failure of the reader.** "The billing
  service did not answer within 5 seconds." — not "Something went wrong".
- **Numbers are formatted for reading.** `1,284` · `3 Nov 2026, 19:18`.
  Raw integers appear only in monospace identifier fields.
- **Loading keeps the verb.** "Saving…", "Deleting…", not "Loading…".
- **Never "session expired" when the session is fine.** A re-authentication
  dialog (§7.13) says why it is asking; it does not invent an expiry.

---

## 12. Definition of done for any component

- [ ] Every state exists: rest, hover, active, focus-visible, disabled,
      loading, error, empty — and for a data panel, stale and unavailable.
- [ ] Both themes, verified visually.
- [ ] 375, 768 and 1440px, verified visually.
- [ ] Keyboard reachable, focus visible, Escape closes the layer.
- [ ] Contrast measured, not eyeballed (WCAG 2.1, against the real
      background in both themes).
- [ ] No orphan classes: `npm run build && npm run check:utilities` passes.
      Every utility the component uses emits CSS, and every `var(--x)` it
      references is defined.
- [ ] No colour-only signal: status has a word, an error has a sentence,
      stale has an age, destructive has an icon and a consequence.
- [ ] Motion collapses under `prefers-reduced-motion: reduce`; the loading
      state is still communicated when it does.
- [ ] Copy follows §11.
- [ ] Zero `data-testid`; the E2E test selects by role, label or text.

---

## 13. Anti-patterns

Rejected deliberately; do not reintroduce them.

- Shadow carrying meaning alone (focus, error, selected, disabled).
- Nesting more than two elevated surfaces; a shadow inside a card.
- More than one primary button per view.
- `--accent` or `--accent-fill` as a text colour (use `--accent-text`).
- `--destructive` as a button background (use `--danger-fill`).
- Accent covering more than 10% of the pixel area.
- Animating `height`, `width`, `top` or `left`.
- Page transition animations.
- Skeletons on every filter change, or for button submits.
- Collapsing tables into cards on small screens.
- Placeholder-as-label.
- Inline `style` for anything that is not computed at runtime.
- A permanently transitioning `*` selector.
- Backdrop blur on scrims.
- Uppercase buttons or table headers.
- A disabled primary button keeping its accent glow.
- Generic empty-state copy ("No data" and nothing else).
- Raw palette utilities (`bg-emerald-100`, `text-green-700`) instead of
  status tokens.
- A token declared in `:root` but not re-exported in `@theme inline` — the
  utility then silently produces no CSS.
- Remote fonts, or any asset from a third-party origin (the CSP forbids it).
- `data-testid` in application code; select semantically.
