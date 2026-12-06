# UI components

The frontend separates **UI** from **wiring**, in three layers:

| Layer | Path | What it is |
|---|---|---|
| Primitives | `web/src/design-system/primitives/` | One component, one job, no app knowledge — `Button`, `Table`, `Dialog`, `Select`. The shadcn/ui shape: a headless primitive styled with Tailwind + CVA. |
| Patterns | `web/src/design-system/patterns/` | A fixed composition of primitives for a job that repeats across pages — a page header, a paginated table, a stat tile, a confirm dialog. Still no data fetching. |
| Shell | `web/src/design-system/shell/` | The frames routes live inside — the authenticated `AppShell`, the centred `AuthShell`, and the app-level `ErrorBoundary`. |

A **feature** (`web/src/features/<name>/`) owns the wiring: typed API
calls, query hooks, form contracts, its own components, and the page
component itself. `web/src/features/users/` is the reference — copy its
shape for a new domain. Simple routes that own nothing but their own
state (`dashboard`, `profile`, `login`) still live as a single file in
`web/src/pages/`.

A page imports patterns first, primitives second, and reaches for a
primitive directly only when no pattern fits.

The primitives and patterns are rendered, with their variants and
states, on the **`/components`** route — the living style guide. Open
that page first when you restyle the design system; it is the fastest
way to see what a token change does.

The primitives follow the shadcn/ui pattern: a thin wrapper around a
headless primitive (usually Radix) styled with Tailwind and CVA
variants, using the design tokens declared in `web/src/index.css`.
You own the source — edit the file, not a theme config.

The tokens themselves are specified in **[Design-System.md](Design-System.md)**
— read that before adding a colour, a shadow or a duration. This page is
the inventory of what exists; that page is the contract for what the
values are and why.

## Tokens

`web/src/index.css` has three parts, in this order:

1. **`:root` / `.dark`** — the raw values. Every brand colour lives in one
   commented block at the top headed *"swap these values for your brand"*.
   That block is the only place a derived project edits to re-theme the UI.
2. **`@theme inline`** — re-exports each token as a Tailwind utility, keeping
   the `var()` reference live so `.dark` overrides follow automatically.
3. **`@layer base`** — the body defaults, the focus ring and `.tabular`.

**Every token needs both halves.** A custom property in `:root` that is not
re-exported in `@theme inline` produces **no CSS** for its utility — no
build error, no visual error, the class just does nothing and the colour is
whatever it inherits. When you add a token, add the `--color-*` entry too,
then run `npm run check:utilities` (below), or grep the built CSS for the
class:

```bash
grep -o -- '\.bg-surface-raised{[^}]*}' internal/webui/dist/assets/*.css
```

That should print a rule with `background-color:var(--surface-raised)`. An
empty result means the utility is not generated.

### The utility names

| Group | Utilities |
|---|---|
| Surfaces | `bg-surface`, `bg-surface-raised`, `bg-surface-sunken`, `bg-surface-hover` |
| Text | `text-text`, `text-text-secondary`, `text-text-muted` |
| Borders | `border-border`, `border-border-strong`, `border-divider` |
| Accent | `bg-accent-fill`, `text-accent-text`, `bg-accent-subtle`, `border-accent-border`, `bg-accent-decor`, `text-on-accent`, `bg-accent-hover`, `bg-accent-active` |
| Status | `text-status-{success,warning,info,danger}`, `bg-status-*-surface`, `border-status-*-border` |
| Danger fill | `bg-destructive-fill`, `text-destructive-foreground` |
| Elevation | `shadow-raised-sm`, `shadow-raised`, `shadow-raised-lg`, `shadow-float`, `shadow-float-lg`, `shadow-accent`, `shadow-inset`, `shadow-pressed` |
| Radius | `rounded-sm`, `rounded-md`, `rounded-lg`, `rounded-xl`, `rounded-pill` |
| Type | `text-display`, `text-h1` … `text-h4`, `text-body-lg`, `text-body`, `text-caption`, `text-micro`, `text-stat` |
| Layout | `max-w-content` |

The shadcn names (`bg-background`, `bg-card`, `text-muted-foreground`,
`bg-primary`, `border-input`, `shadow-sm`, `rounded-xl`, …) are re-pointed
onto this palette, which is why the primitives below needed no edits.

### Density tokens govern the primitives

The density block in `:root` is not documentation: the primitives read it.

| Token | Read by |
|---|---|
| `--control-height`, `--control-height-sm`, `--control-height-lg` | `Button`, `Input`, `Select`, `Toggle`, `Pagination` |
| `--card-padding` | `Card`, `CardHeader`, `CardContent`, `CardFooter`, `StatTile`, `Panel` |
| `--table-row-height`, `--table-cell-padding-x`, `--table-cell-padding-y` | `TableHead`, `TableCell` |
| `--stat-tile-height` | `StatTile`, `Panel` |
| `--sidebar-width`, `--sidebar-width-collapsed`, `--topbar-height` | `AppShell` |
| `--field-gap` | `FormSection` |

Changing a value in `web/src/index.css` changes the UI; no component keeps
a second copy of the measurement. The values are specified in
Design-System.md §4.2 (44px row, 24px card padding, 12/16px cell padding).

### Two slots that could not be mapped

Both are documented in Design-System.md; repeat them here because they are
the exception to "primitives are never edited for theming":

- **`text-primary` → `text-accent-text`.** `--primary` is a *fill* role. As
  text it measures 3.18:1 on the dark surface. Used by `Button`'s `link`
  variant and the auth pages' cross-links.
- **`bg-destructive` → `bg-destructive-fill`.** `--destructive` is the
  *text* red, which is light in dark mode; white on it measures 2.89:1.
  Used by `Badge` and `Button`.

If you add a filled red surface, use `bg-destructive-fill`. If you add red
text, use `text-destructive`. Never swap them.

### One deliberate divergence: `bg-accent`

shadcn's `accent` slot means "subtle hover surface", and that is what its 13
existing usages in this repo mean (`hover:bg-accent` on ghost buttons, menu
items, toggles, nav links). It stays bound to `--surface-hover`. The brand
violet is `bg-accent-fill` / `text-accent-text` / `bg-accent-decor` instead.
Writing `bg-accent` expecting violet will give you a grey wash — that is
intentional, and it is why the roles have their own names.

## Inventory

Every file below is in `web/src/design-system/primitives/`. Import it as
`@/design-system/primitives/<name>`.

### Layout & structure

| Component | File | Notes |
|---|---|---|
| `Card` | `card.tsx` | Panel with `CardHeader` / `CardTitle` / `CardDescription` / `CardContent` / `CardFooter` |
| `Grid`, `GridItem` | `grid.tsx` | 12-column responsive grid. `span` takes a number or `{ base, sm, md, lg, xl }` |
| `Separator` | `separator.tsx` | Horizontal or vertical rule |
| `ScrollArea` | `scroll-area.tsx` | Custom scrollbar for a fixed-height region |
| `AspectRatio` | `aspect-ratio.tsx` | Reserves media space so the layout doesn't jump while loading |
| `Collapsible` | `collapsible.tsx` | Single show/hide region |
| `Accordion` | `accordion.tsx` | Stacked collapsible sections, single or multiple open |

### Navigation

| Component | File | Notes |
|---|---|---|
| `Breadcrumb` | `breadcrumb.tsx` | `List` / `Item` / `Link` / `Page` / `Separator` |
| `Pagination` | `pagination.tsx` | `Link` takes `isActive`; plus `Previous` / `Next` / `Ellipsis` |
| `Tabs` | `tabs.tsx` | Keyboard-navigable panels |
| `Stepper` | `stepper.tsx` | Multi-step progress; `current` is a zero-based index |

### Forms

| Component | File | Notes |
|---|---|---|
| `Input`, `Textarea`, `Label` | `input.tsx`, `textarea.tsx`, `label.tsx` | Base fields |
| `Checkbox`, `RadioGroup`, `Switch` | `checkbox.tsx`, `radio-group.tsx`, `switch.tsx` | Boolean, single-choice, toggle |
| `Select` | `select.tsx` | Radix select with search-free dropdown |
| `Combobox` | `combobox.tsx` | Searchable single-select; options take `keywords` |
| `Slider` | `slider.tsx` | One thumb per value — pass two for a range |
| `DatePicker` | `date-picker.tsx` | Popover-hosted date input |
| `Toggle`, `ToggleGroup` | `toggle.tsx`, `toggle-group.tsx` | Pressable formatting-style controls |

### Overlays

| Component | File | Notes |
|---|---|---|
| `Dialog` | `dialog.tsx` | `role="dialog"`; closes on Escape and outside click; has `DialogClose`. For a confirm, use the `ConfirmDialog` pattern. |
| `Sheet` | `sheet.tsx` | Off-canvas drawer; `side` = top / bottom / left / right |
| `DropdownMenu` | `dropdown-menu.tsx` | Includes `CheckboxItem` for toggles |
| `ContextMenu` | `context-menu.tsx` | Right-click actions |
| `Popover` | `popover.tsx` | Anchored content panel |
| `Tooltip` | `tooltip.tsx` | Short hint on hover/focus |
| `HoverCard` | `hover-card.tsx` | Rich hover preview (vs a plain tooltip) |
| `Command`, `CommandDialog` | `command.tsx` | cmdk-based ⌘K palette |

### Data display

| Component | File | Notes |
|---|---|---|
| `Table` | `table.tsx` | Presentational only — `Header` / `Body` / `Row` / `Head` / `Cell` |
| `DataTable` | `data-table.tsx` | The interactive layer: sorting, filtering, row selection, bulk actions, column visibility, pagination |
| `List` | `list.tsx` | Vertical item rows for settings and feeds |
| `Descriptions` | `descriptions.tsx` | Key/value pairs for detail views |
| `Timeline` | `timeline.tsx` | Activity / audit history |
| `Stat`, `StatGroup` | `stat.tsx` | Dashboard metric tiles with a delta |
| `Badge` | `badge.tsx` | Status chips |
| `Avatar` | `avatar.tsx` | Identity |
| `Progress` | `progress.tsx` | Determinate bar |

### Feedback

| Component | File | Notes |
|---|---|---|
| `Alert` | `alert.tsx` | Inline message; variants default / success / warning / destructive |
| `EmptyState` | `empty-state.tsx` | Zero-data screen with an optional action |
| `Spinner` | `spinner.tsx` | Indeterminate loading, sizes sm / default / lg |
| `Skeleton` | `skeleton.tsx` | Loading placeholder |

## The two DataTables — read this first

The name `DataTable` is used twice, deliberately, and they are not
interchangeable:

| | `primitives/data-table.tsx` | `patterns/data-table.tsx` |
|---|---|---|
| Owns | client-side sorting, filtering, row selection, bulk actions, column visibility, and its own pager | the page furniture: card, toolbar slot, column set, loading / error / empty states, footer slot |
| Data | the whole set is already in memory | one page of a server-paginated query |
| Paging | internal, `pageSize` | external, via the `footer` slot (`PaginationBar`) |
| Use when | a static or fully-loaded list on a showcase or settings page | a real list page whose query owns `page` / `per_page` |

`features/users/UsersPage.tsx` is the reference for the **pattern**: the
page owns the query, passes `rows`, `loading`, `error`, `empty` and a
`PaginationBar` footer, and the component renders the shell. The
`/components` showcase exercises the **primitive**.

Do not put the primitive inside the pattern, or vice versa. If a page
needs server paging, use the pattern; if it needs multi-column sorting
over an in-memory array, use the primitive.

## Using the interactive DataTable

`DataTable` is generic over the row type and needs no extra
dependency. Describe your columns and pass the rows:

```tsx
import { DataTable, type DataTableColumn } from '@/design-system/primitives/data-table'

const columns: DataTableColumn<User>[] = [
  { id: 'name', header: 'Name', accessor: (u) => u.name, sortable: true,
    cell: (u) => <span className="font-medium">{u.name}</span> },
  { id: 'role', header: 'Role', accessor: (u) => u.role,
    cell: (u) => <Badge>{u.role}</Badge> },
]

<DataTable
  columns={columns}
  data={users}
  getRowId={(u) => u.id}
  enableSelection
  onSelectionChange={setSelected}
  pageSize={10}
  isLoading={query.isPending}
  bulkActions={() => <Button>Delete</Button>}
/>
```

- `accessor` powers both sorting and the filter box. Omit it for an
  actions column (it then sorts and filters out automatically).
- `defaultVisible: false` starts a column hidden; `hideable: false`
  keeps it out of the visibility menu.
- Filtering and sorting are derived with `useMemo`, so they stay correct
  after a mutation invalidates the query.

## Conventions

- **Tailwind v4 needs literal class names.** Class names are detected
  statically, so a dynamic `\`col-span-${n}\`` produces no CSS. That is
  why `grid.tsx` maps spans through a `Record<Span, string>` of full
  class strings instead of interpolating.
- **Semantic tokens, not raw colours.** Use `bg-surface-raised`,
  `text-text-muted`, `border-border-strong`, `bg-accent-fill` — they resolve
  to the custom properties and follow the light/dark switch. The shadcn
  aliases (`bg-background`, `text-muted-foreground`, `bg-primary`) work too
  and are what the existing primitives use. A raw palette utility
  (`bg-emerald-100`) is never correct: it does not follow the theme and it
  bypasses the status triples.
- **No `dark:` utilities.** Every token has a `.dark` value, so a component
  that needs one is either missing a token or has a value that belongs in
  the brand block. `grep -rn "dark:" web/src --include=*.tsx` returns 0.
- **`cn()` for merging.** Import from `@/lib/utils` so callers can
  override styles via `className`. It wraps `tailwind-merge`, extended to
  know this project's type scale (`text-display`, `text-h1` … `text-stat`)
  as **font sizes**. Without that extension `tailwind-merge` reads
  `text-body` as a text *colour* and drops either it or the colour beside
  it, so `cn('text-caption', 'text-text-muted')` silently loses one. If
  you add a new `text-*` size token, add its name to the `font-size`
  group in `web/src/lib/utils.ts` as well as to `@theme inline`.
- **Icons are `lucide-react`**, sized `size-4` inside buttons and
  alerts. Icon-bearing `Alert`s need their text wrapped in a `<div>` so
  the flex row has exactly two children and the icon stays vertically
  centred regardless of how many lines the text takes.

## Patterns

Each pattern is a composition with a narrow, fixed contract. None of
them fetch data; the page passes state in.

| Pattern | File | Contract |
|---|---|---|
| `PageHeader` | `page-header.tsx` | `h1` title, optional subtitle, optional right-aligned `actions`. The `h1` is how every E2E spec finds its page. |
| `DataTable` | `data-table.tsx` | Page-level table: `toolbar`, `columns`, `rows`, `getRowId`, `loading`, `error`, `empty`, `footer`. Real `<table>` markup. |
| `PaginationBar` | `pagination-bar.tsx` | "Page N of M" plus Previous / Next. The wording is asserted by E2E. |
| `StatTile` | `stat-tile.tsx` | `micro` label, `stat` value, optional `hint` and `icon`, optional status `tone`. |
| `Panel` | `panel.tsx` | Four degradation states: `loaded`, `stale` (value + `stale 12m`), `unavailable` (`—`, reason, Retry) and `loading` (skeleton in the final layout's shape). An unavailable panel renders no form and no empty state. |
| `FormField` | `form-field.tsx` | Label + control + hint/error, wiring `id`, `aria-invalid`, `aria-required` and `aria-describedby` onto the control. |
| `FormSection` | `form-section.tsx` | A titled group inside a form: top divider, 3px accent edge on the title, `--field-gap` between fields. No card of its own. |
| `HelpTooltip` | `help-tooltip.tsx` | A focusable `?` beside a card title; hover or keyboard focus reveals the sentence. Never inline truncated text. |
| `FileField` | `file-field.tsx` | Empty, chosen, error and disabled states. A real button opens the picker; the chosen name and size render beside it; `maxBytes` refuses an oversized file before the request. |
| `Toolbar`, `ToolbarField` | `toolbar.tsx` | The filter bar: one row of equal-height controls, actions at the end, shrinking instead of wrapping, two columns below 576px. |
| `PaneBar` | `pane-bar.tsx` | The scope line above or below a table: where you are, how many, one switch. |
| `ConfirmDialog` | `confirm-dialog.tsx` | `role="alertdialog"` confirm. Either `trigger` (uncontrolled, e.g. inside a row menu) or `open`/`onOpenChange` (controlled). A destructive confirm renders a tinted "What will change" block with an icon; `confirmPhrase` keeps the button disabled until the operator types it. |
| `ReauthDialog` | `reauth-dialog.tsx` | Current-password confirmation for an action that changes how you sign in. It states why it asks and never says "session expired". |
| `Chart` | `chart.tsx` | One series: bars for counts, a line past 14 points, one baseline, the value as text, inline SVG. The same data is in a visually hidden table. |
| `StatusPill` | `status-pill.tsx` | Maps a backend status string to a status triple; always renders the label, never colour alone. |

`ConfirmDialog` used to live in `primitives/dialog.tsx`. It moved here
because it composes the dialog primitive, a button and page copy — the
primitive stays a single modal. The export name and props are
backwards compatible; `pending` and `confirmPhrase` are new.

## Utility guard

`scripts/check-utilities.mjs` (`npm run check:utilities`) fails the build when
a Tailwind utility used in `web/src` produces no CSS. It exists for the
failure mode above: a token that is declared in `:root` but never re-exported
in `@theme inline` yields a class that compiles to nothing, silently.

**It reads the built stylesheet**, so it must run after a build:

```bash
npm --prefix web run build && npm run check:utilities
```

It is deliberately *not* part of `npm run build`. A rebuild during iteration
stays fast and stays usable even while a class is temporarily wrong; CI runs
the guard as its own step right after the SPA build, so nothing merges with a
dead utility. Run it locally before you commit a token or primitive change.

### When it fires

```
check-utilities: 1 utility class emits no CSS (37 occurrences)

  text-text-muted  (37 occurrences)
    web/src/design-system/patterns/page-header.tsx:31
    ...
    hint: `--text-muted` is declared in `:root` but `--color-text-muted` is missing from
          `@theme inline` in web/src/index.css, so this class emits no CSS.
          Add:  --color-text-muted: var(--text-muted);
```

Fix it by adding the missing `--color-*` re-export to `@theme inline`, not by
renaming the class or deleting the usage. If the hint says the token *is*
mapped, the class is misspelled or the build is stale — rebuild and retry.

### The second failure mode: an undefined custom property

A class can emit a rule and still do nothing, if the variable inside it does
not exist. Tailwind compiles `duration-[var(--dur-bsae)]` into a real rule
whether or not `--dur-bsae` is defined — so a misspelled variable name is
invisible to a check that only looks for the class in the stylesheet.

The guard checks this too:

```
check-utilities: 1 CSS custom property is referenced but never defined (1 occurrence)

  --dur-bsae  (1 occurrence)
    web/src/design-system/primitives/dialog.tsx:52
    in: duration-[var(--dur-bsae)]
    hint: `--dur-bsae` has no definition in web/src/index.css or an inline style,
          so the rule resolves to nothing. Check the spelling, or declare it.
```

A referenced property counts as defined when it is declared in
`web/src/index.css` (in any block — `:root`, `.dark` or `@theme inline`) or
when a component sets it inline (`style={{ '--x': ... }}`). The built
stylesheet is deliberately not the source here: `@theme inline` substitutes
its variables at build time, so a valid `--color-*` never appears in the
output as a declaration.

`var(--x, fallback)` is not reported — it has a value even when `--x` is
missing. Properties a library sets at runtime are listed in `RUNTIME_VARS`
at the top of the script — currently the two Radix Select trigger sizes and
the Radix Accordion content height. Keep that list as short as the class
allowlist.

### What it checks, and what it does not

It parses the source with the TypeScript compiler API, so it only looks at
strings in a class position: `className` and `*ClassName` props, `className`
keys in objects, `const *ClassName`, arguments to `cn`/`clsx`/`twMerge`, and
the strings inside a `cva()` variant map. A token is reported only when its
namespace (`text`, `bg`, `border`, …) is one Tailwind actually emitted in
this build — so stray words such as variant keys are never flagged.

Blind spots, reported by the run so they are not silent:

- **Computed class strings** (`className={someVariable}`, template literals
  with `${}`) are counted and listed with `--verbose`, never guessed at.
- **A misspelled namespace** (`bgx-red-500`) is not detected. The guard
  targets the token-mapping defect, not general typos.
- **A wrong variable with a fallback** (`var(--dur-bse, 200ms)`) resolves to
  the fallback and is not reported — correct at runtime, but not the value
  the token layer intended.

The only allowlisted classes are `group` and `peer`, which are marker classes
that emit no CSS by design. If that list ever needs to grow past a couple of
entries, the heuristic is wrong — fix the heuristic, not the allowlist.

## Adding a component

1. **Primitive** — create `web/src/design-system/primitives/<name>.tsx`
   following the pattern of a neighbour (headless primitive → `cn()` →
   CVA variants → named exports). Add a section to `pages/components.tsx`
   rendering every variant, a Playwright case in `e2e/components.spec.ts`,
   and the section title to its `renders every section` list.
2. **Pattern** — create `web/src/design-system/patterns/<name>.tsx`,
   compose primitives, and make its first real use a page so it is
   exercised end to end. Keep it free of queries.
3. **Shell** — only for a new frame (a second layout, an admin-only
   sidebar). These are routed from `main.tsx`.
