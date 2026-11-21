#!/usr/bin/env node
/**
 * check-utilities.mjs — fail when a Tailwind utility used in the source
 * produces no CSS at all.
 *
 * WHY THIS EXISTS
 * ---------------
 * `web/src/index.css` declares design tokens in `:root` and re-exports the
 * ones Tailwind should know about through `@theme inline`. A token that is
 * declared but *not* re-exported produces no utility: with `--text-muted`
 * defined and `--color-text-muted` missing, every `text-text-muted` in a
 * component compiles to nothing. There is no build error and no visual
 * error — the class silently does nothing and the element inherits whatever
 * colour it already had. This guard turns that silent failure into a build
 * failure.
 *
 * It reads the *built* stylesheet, so it must run after the SPA build.
 * Vite empties `internal/webui/dist` on every build, so there is nothing to
 * check before one has run.
 *
 * WHERE CLASS STRINGS COME FROM
 * -----------------------------
 * The source is parsed with the TypeScript compiler API (the same parser
 * `tsc` uses), not with a regex, so only strings that are genuinely in a
 * class position are considered:
 *
 *   - JSX `className="..."` and `className={...}`, plus any prop whose name
 *     ends in `ClassName` (`headClassName`, `cellClassName`, `rowClassName`,
 *     `overlayClassName`);
 *   - object properties named `className`, `*ClassName` or `class`
 *     (`{ headClassName: 'w-10' }`);
 *   - `const *ClassName = '...'` declarations;
 *   - arguments to `cn()`, `clsx()`, `twMerge()`, including inside
 *     conditionals, `&&`/`||` chains and arrays;
 *   - `cva()`: the base string, every `variants` value and every
 *     `compoundVariants[].class`. `defaultVariants` is deliberately not read
 *     — its values are variant *keys* (`'right'`), not classes.
 *
 * Only literals are checked. Anything computed at runtime is counted and, with
 * `--verbose`, listed with its location and the reason it was skipped.
 *
 * THE "IS THIS A TAILWIND UTILITY?" HEURISTIC
 * -------------------------------------------
 * A guard that cries wolf gets switched off, so the rule is deliberately
 * narrow. A token is reported only when both of these hold:
 *
 *   1. It sits in a class position (see above). A random string elsewhere in
 *      the file is never considered.
 *
 *   2. Its *namespace* is one Tailwind demonstrably emitted in this build.
 *      The namespace is the leading word of the utility once variants
 *      (`sm:`, `dark:`, `hover:`, `data-[state=open]:`, `group-hover:`) and
 *      the `-`/`!` prefixes are stripped: `text-text-muted` -> `text`,
 *      `bg-destructive-fill/90` -> `bg`, `-translate-x-1/2` -> `translate`.
 *      The set of namespaces is derived from the tokens in this very source
 *      tree that *are* present in the built CSS — so it is exact for this
 *      Tailwind version and needs no hand-maintained list of utility names.
 *
 * The consequence is precise by construction: `text-text-muted` is reported
 * (other `text-*` utilities are in the build), while a stray word such as a
 * variant key or an object key is not. The trade-off is that a misspelled
 * *namespace* (`bgx-red-500`) is not reported — only a misspelling or a
 * missing token mapping *after* a namespace that does exist. That is the
 * defect class this guard exists for.
 *
 * Matching against the stylesheet uses Tailwind's escaped selector form
 * (`.duration-\[var\(--dur-base\)\]`), with a boundary check so `bg-red-500`
 * is not considered present merely because `bg-red-500/50` is.
 *
 * UNDEFINED CUSTOM PROPERTIES
 * ---------------------------
 * The presence check above cannot see inside an arbitrary value. Tailwind
 * emits a rule for `duration-[var(--dur-bsae)]` whether or not `--dur-bsae`
 * exists, so a misspelled variable name produces a rule that resolves to
 * nothing — the same silent failure, one level down. A second pass therefore
 * collects every `var(--name)` referenced in a class string and requires the
 * name to have a static definition: a declaration in `web/src/index.css`
 * (any block) or a `'--name':` key in a TSX inline-style object.
 *
 * The built stylesheet is deliberately *not* the source for this: `@theme
 * inline` substitutes its variables at build time, so a valid `--color-*`
 * entry never appears in the output as a declaration and would be reported
 * as undefined.
 *
 * A reference with a fallback (`var(--x, 10px)`) is not reported — it has a
 * value even when the variable is missing. Variables that a component
 * library sets at runtime are listed in RUNTIME_VARS.
 *
 * ALLOWLIST
 * ---------
 * Classes that legitimately emit no CSS of their own. Keep this tiny: if it
 * grows past a handful of entries, the heuristic is wrong and should be
 * fixed rather than papered over.
 *
 * USAGE
 * -----
 *   npm run check:utilities                 # check
 *   npm run check:utilities -- --verbose    # also list skipped expressions
 *
 * Exit codes: 0 clean, 1 dead utilities found, 2 the guard could not run
 * (usually: no build yet).
 */

import { readdirSync, readFileSync, statSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join, relative, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const SRC_DIR = join(root, 'web', 'src')
const DIST_ASSETS = join(root, 'internal', 'webui', 'dist', 'assets')
const INDEX_CSS = join(root, 'web', 'src', 'index.css')

const VERBOSE = process.argv.includes('--verbose')
const MAX_LOCATIONS = 10

/** Classes that are expected to emit no CSS. Each entry needs a reason. */
const ALLOWLIST = new Map([
  // Tailwind marker classes: they exist only so `group-*` and `peer-*`
  // variants have something to hook onto. They emit no rule themselves.
  ['group', 'marker class for group-* variants; emits no CSS by design'],
  ['peer', 'marker class for peer-* variants; emits no CSS by design'],
])

/**
 * Custom properties that a component library sets at runtime (as an inline
 * style on an element), so they are legitimately absent from the built
 * stylesheet. Keep this tiny and give every entry a reason.
 */
const RUNTIME_VARS = new Map([
  ['--radix-select-trigger-width', 'set inline by Radix Select on the trigger element'],
  ['--radix-select-trigger-height', 'set inline by Radix Select on the trigger element'],
  ['--radix-accordion-content-height', 'set inline by Radix Accordion while it animates'],
])

/** Calls whose arguments are a class list. */
const CLASS_CALLS = new Set(['cn', 'clsx', 'classNames', 'twMerge'])
/** Calls that declare a variant map (class-variance-authority). */
const CVA_CALLS = new Set(['cva'])

/** Colour-ish utility prefixes, used only to build a precise hint. */
const COLOR_PREFIXES = [
  'text',
  'bg',
  'border',
  'ring',
  'outline',
  'divide',
  'fill',
  'stroke',
  'from',
  'via',
  'to',
  'decoration',
  'caret',
  'accent',
  'shadow',
]

// ---------------------------------------------------------------------------
// Small helpers
// ---------------------------------------------------------------------------

function die(message) {
  console.error(`check-utilities: ${message}`)
  process.exit(2)
}

function rel(p) {
  return relative(root, p).split(sep).join('/')
}

/** Escape a class name the way Tailwind writes it into a selector. */
function escapeClass(token) {
  return token.replace(/[^A-Za-z0-9_-]/g, (c) => `\\${c}`)
}

/**
 * True when the built CSS contains a rule for `token`.
 *
 * The match must end where the class name ends. A following character that
 * continues a class name — a name character, or a backslash starting an
 * escape such as `\/` in `.bg-red-500\/50` — means the rule belongs to a
 * longer class. This keeps `bg-red-500` from being satisfied by
 * `.bg-red-500\/50`, and `text-text-muted` by `.text-text-muted-foreground`.
 */
function cssHasClass(css, token) {
  const needle = `.${escapeClass(token)}`
  let from = 0
  for (;;) {
    const at = css.indexOf(needle, from)
    if (at === -1) return false
    const next = css[at + needle.length]
    const continuesClassName = next !== undefined && /[A-Za-z0-9_-]/.test(next)
    if (!continuesClassName && next !== '\\') return true
    from = at + 1
  }
}

function walkSources(dir, out = []) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, entry.name)
    if (entry.isDirectory()) walkSources(p, out)
    else if (/\.(ts|tsx)$/.test(entry.name)) out.push(p)
  }
  return out
}

// ---------------------------------------------------------------------------
// Built stylesheet
// ---------------------------------------------------------------------------

function readBuiltCss() {
  let files
  try {
    files = readdirSync(DIST_ASSETS).filter((f) => f.endsWith('.css'))
  } catch {
    die(
      `no built CSS in ${rel(DIST_ASSETS)}.\n` +
        '  This guard reads the compiled stylesheet, so build first:\n' +
        '    npm --prefix web run build    (or: npm run build)',
    )
  }
  if (files.length === 0) {
    die(`no .css file in ${rel(DIST_ASSETS)}. Run \`npm --prefix web run build\` first.`)
  }
  const paths = files.map((f) => join(DIST_ASSETS, f))
  return { css: paths.map((p) => readFileSync(p, 'utf8')).join('\n'), paths }
}

// ---------------------------------------------------------------------------
// Token layer (for hints only — never used to decide pass/fail)
// ---------------------------------------------------------------------------

/**
 * Read a custom-property set from the first block whose selector matches.
 * Comments are stripped first: `:root` and `@theme inline` are both named in
 * this file's prose, so the block must be located in code, not in a comment.
 */
function propsFromBlock(src, selectorPattern) {
  const code = src.replace(/\/\*[\s\S]*?\*\//g, '')
  const m = selectorPattern.exec(code)
  if (!m) return new Set()
  let depth = 0
  for (let i = m.index + m[0].length - 1; i < code.length; i++) {
    if (code[i] === '{') depth++
    else if (code[i] === '}' && --depth === 0) return declaredProps(code.slice(m.index, i))
  }
  return new Set()
}

function declaredProps(block) {
  const out = new Set()
  for (const m of block.matchAll(/(--[A-Za-z0-9-]+)\s*:/g)) out.add(m[1])
  return out
}

function readTokenLayer() {
  let src
  try {
    src = readFileSync(INDEX_CSS, 'utf8')
  } catch {
    return { root: new Set(), theme: new Set() }
  }
  return {
    root: propsFromBlock(src, /(^|\n)\s*:root\s*\{/),
    theme: propsFromBlock(src, /(^|\n)\s*@theme\s+inline\s*\{/),
  }
}

/**
 * Every custom property that has a static definition somewhere: a
 * declaration in `web/src/index.css` (in any block — `:root`, `.dark`, or
 * `@theme inline`) or a `'--name': value` key in a TSX inline-style object.
 *
 * This is read from the *source*, not the built stylesheet, on purpose:
 * `@theme inline` substitutes its variables at build time, so a perfectly
 * valid `--color-*` entry never appears as a declaration in the output.
 * Checking the built CSS here would report every one of them as undefined.
 */
function readDefinedVars(sourceFiles) {
  const defined = new Set()
  try {
    const css = readFileSync(INDEX_CSS, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')
    for (const m of css.matchAll(/(--[A-Za-z0-9-]+)\s*:/g)) defined.add(m[1])
  } catch {
    // No index.css: nothing is defined there.
  }
  for (const file of sourceFiles) {
    const src = readFileSync(file, 'utf8')
    // `style={{ '--chart-height': `${h}px` }}` — the key is the definition.
    for (const m of src.matchAll(/['"](--[A-Za-z0-9-]+)['"]\s*:/g)) defined.add(m[1])
  }
  return defined
}

/**
 * `var(--name)` references written in `web/src/index.css` itself — the
 * `@theme inline` mapping block and the `@layer base` rules. A typo there is
 * just as silent as one in a className, and no class string contains it, so
 * the className pass never sees it.
 */
function varRefsInStylesheet() {
  let src
  try {
    src = readFileSync(INDEX_CSS, 'utf8')
  } catch {
    return []
  }
  // Line numbers are reported, so strip comments per line rather than
  // removing them outright (which would shift the count).
  const out = []
  src.split('\n').forEach((line, i) => {
    const code = line.replace(/\/\*[\s\S]*?\*\//g, '')
    for (const m of code.matchAll(/var\(\s*(--[A-Za-z0-9-]+)\s*(,)?/g)) {
      if (!m[2]) out.push({ name: m[1], line: i + 1, token: line.trim() })
    }
  })
  return out
}

/**
 * Every `var(--name)` reference inside a class string that has no fallback.
 * `var(--x, 10px)` resolves to 10px when `--x` is missing, so it is not a
 * defect and is skipped here.
 */
function varRefsIn(text) {
  const out = []
  for (const m of text.matchAll(/var\(\s*(--[A-Za-z0-9-]+)(\s*,)?/g)) {
    if (!m[2]) out.push(m[1])
  }
  return out
}

// ---------------------------------------------------------------------------
// Token parsing
// ---------------------------------------------------------------------------

/** Split a class list. Tailwind forbids spaces inside arbitrary values. */
function splitTokens(text) {
  return text.split(/\s+/).filter(Boolean)
}

/** Split `variants:base` at the last top-level `:` (bracket-aware). */
function splitVariants(token) {
  let depth = 0
  let cut = -1
  for (let i = 0; i < token.length; i++) {
    const c = token[i]
    if (c === '[') depth++
    else if (c === ']') depth--
    else if (c === ':' && depth === 0) cut = i
  }
  return cut === -1 ? { variants: '', base: token } : { variants: token.slice(0, cut + 1), base: token.slice(cut + 1) }
}

/**
 * Drop the modifiers Tailwind allows around a utility: a leading `-`
 * (negative), and `!` for `!important` — accepted both leading (v3 style)
 * and trailing (the v4 spelling, `bg-red-500!`).
 */
function stripModifiers(base) {
  let b = base
  for (;;) {
    if (b.startsWith('!')) b = b.slice(1)
    else if (b.endsWith('!')) b = b.slice(0, -1)
    else if (b.startsWith('-')) b = b.slice(1)
    else return b
  }
}

/**
 * The utility namespace: the leading lowercase word of the base utility.
 * `text-text-muted` -> `text`, `bg-destructive-fill/90` -> `bg`,
 * `[&_svg]:size-4` -> `size` (variants already removed).
 * Returns null for a bare arbitrary property (`[mask-type:luminance]`).
 */
function namespaceOf(token) {
  const { base } = splitVariants(token)
  const b = stripModifiers(base)
  if (b.startsWith('[')) return null
  const m = /^[a-z][a-z0-9]*/.exec(b)
  return m ? m[0] : null
}

/** A short reason string for a token that is not checked, or null to check it. */
function notCheckedReason(token) {
  if (token === '') return 'empty'
  if (token.startsWith('group/') || token.startsWith('peer/')) return 'marker class (named group/peer)'
  if (token.includes('${')) return 'dynamic fragment'
  return null
}

// ---------------------------------------------------------------------------
// Source -> class strings (TypeScript AST)
// ---------------------------------------------------------------------------

function loadTypeScript() {
  try {
    return createRequire(join(root, 'web', 'package.json'))('typescript')
  } catch {
    die('TypeScript is not installed in web/node_modules. Run `npm --prefix web ci` first.')
  }
}

const ts = loadTypeScript()

function isClassNameProp(name) {
  return name === 'className' || /ClassName$/.test(name) || name === 'class'
}

/**
 * Walk one source file and return:
 *   strings: [{ text, line, column }]  — literal class lists
 *   skipped: [{ line, reason }]        — class positions resolved at runtime
 */
function collectClassStrings(file) {
  const text = readFileSync(file, 'utf8')
  const kind = file.endsWith('.tsx') ? ts.ScriptKind.TSX : ts.ScriptKind.TS
  const sf = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, kind)

  const strings = []
  const skipped = []
  const seen = new Set()

  const positionOf = (node) => sf.getLineAndCharacterOfPosition(node.getStart(sf))

  const emit = (node, literal) => {
    const key = `${node.getStart(sf)}:${literal.length}`
    if (seen.has(key)) return
    seen.add(key)
    const { line, character } = positionOf(node)
    strings.push({ text: literal, line: line + 1, column: character + 1 })
  }

  const skipKeys = new Set()
  const skip = (node, reason) => {
    const { line } = positionOf(node)
    // One entry per (line, reason): a call reached twice (e.g. via the outer
    // visitor and again through a `cn()` argument) is still one decision.
    const key = `${line}:${reason}`
    if (skipKeys.has(key)) return
    skipKeys.add(key)
    skipped.push({ line: line + 1, reason })
  }

  /** Resolve an expression that should be a class list. */
  const collect = (expr) => {
    if (!expr) return
    let e = expr
    while (
      ts.isParenthesizedExpression(e) ||
      ts.isAsExpression(e) ||
      ts.isSatisfiesExpression(e) ||
      ts.isNonNullExpression(e)
    ) {
      e = e.expression
    }

    if (ts.isStringLiteral(e) || ts.isNoSubstitutionTemplateLiteral(e)) {
      emit(e, e.text)
      return
    }

    if (ts.isTemplateExpression(e)) {
      // A template with `${...}` is composed at runtime. Checking the static
      // fragments alone would report fragments as dead classes.
      skip(e, 'template literal with interpolation')
      return
    }

    if (ts.isConditionalExpression(e)) {
      collect(e.whenTrue)
      collect(e.whenFalse)
      return
    }

    if (ts.isBinaryExpression(e)) {
      const op = e.operatorToken.kind
      if (op === ts.SyntaxKind.AmpersandAmpersandToken || op === ts.SyntaxKind.BarBarToken) {
        collect(e.right) // `cond && 'classes'` — the left side is not classes
        return
      }
      if (op === ts.SyntaxKind.PlusToken) {
        if (
          ts.isStringLiteralLike(e.left) &&
          ts.isStringLiteralLike(e.right)
        ) {
          emit(e, e.left.text + e.right.text)
        } else {
          skip(e, 'string concatenation')
        }
        return
      }
      skip(e, 'binary expression')
      return
    }

    if (ts.isArrayLiteralExpression(e)) {
      for (const el of e.elements) collect(el)
      return
    }

    if (ts.isObjectLiteralExpression(e)) {
      // `clsx({ 'bg-red-500': active })` — the keys are the class names.
      for (const p of e.properties) {
        if (ts.isPropertyAssignment(p) && ts.isStringLiteral(p.name)) emit(p.name, p.name.text)
        else if (ts.isSpreadAssignment(p)) skip(p, 'object spread')
      }
      return
    }

    if (ts.isCallExpression(e)) {
      const callee = ts.isIdentifier(e.expression)
        ? e.expression.text
        : ts.isPropertyAccessExpression(e.expression)
          ? e.expression.name.text
          : null
      if (callee && CLASS_CALLS.has(callee)) {
        for (const arg of e.arguments) collect(arg)
        return
      }
      if (callee && CVA_CALLS.has(callee)) {
        collectCva(e)
        return
      }
      skip(e, `call to ${callee ?? 'a computed callee'}`)
      return
    }

    if (ts.isIdentifier(e) || ts.isPropertyAccessExpression(e)) {
      skip(e, `value from \`${e.getText(sf)}\``)
      return
    }

    skip(e, 'computed expression')
  }

  /** Every string literal under a `variants` tree is a class list. */
  const collectVariantValues = (node) => {
    if (ts.isObjectLiteralExpression(node)) {
      for (const p of node.properties) {
        if (ts.isPropertyAssignment(p)) collectVariantValues(p.initializer)
        else if (ts.isSpreadAssignment(p)) skip(p, 'object spread in variants')
      }
      return
    }
    if (ts.isArrayLiteralExpression(node)) {
      for (const el of node.elements) collectVariantValues(el)
      return
    }
    collect(node)
  }

  /** cva(base, { variants, compoundVariants }) — `defaultVariants` is not classes. */
  const collectCva = (call) => {
    const [base, config] = call.arguments
    if (base) collect(base)
    if (!config || !ts.isObjectLiteralExpression(config)) return
    for (const p of config.properties) {
      if (!ts.isPropertyAssignment(p)) continue
      const key = ts.isIdentifier(p.name) || ts.isStringLiteral(p.name) ? p.name.text : ''
      if (key === 'variants') {
        collectVariantValues(p.initializer)
      } else if (key === 'compoundVariants' && ts.isArrayLiteralExpression(p.initializer)) {
        for (const entry of p.initializer.elements) {
          if (!ts.isObjectLiteralExpression(entry)) continue
          for (const q of entry.properties) {
            if (ts.isPropertyAssignment(q) && ts.isIdentifier(q.name) && q.name.text === 'class') {
              collect(q.initializer)
            }
          }
        }
      }
    }
  }

  const visit = (node) => {
    // JSX: className="..." / className={...} / headClassName=...
    if (ts.isJsxAttribute(node) && node.initializer && isClassNameProp(node.name.getText(sf))) {
      if (ts.isStringLiteral(node.initializer)) emit(node.initializer, node.initializer.text)
      else if (ts.isJsxExpression(node.initializer)) collect(node.initializer.expression)
    }

    // Object literal: { className: '...', headClassName: '...', class: '...' }
    if (ts.isPropertyAssignment(node) && node.initializer) {
      const key =
        ts.isIdentifier(node.name) || ts.isStringLiteral(node.name) ? node.name.text : null
      if (key && isClassNameProp(key)) collect(node.initializer)
    }

    // const overlayClassName = '...'
    if (
      ts.isVariableDeclaration(node) &&
      ts.isIdentifier(node.name) &&
      node.initializer &&
      /ClassName$/.test(node.name.text)
    ) {
      collect(node.initializer)
    }

    // cn(...) / clsx(...) / twMerge(...) / cva(...)
    if (ts.isCallExpression(node)) {
      const callee = ts.isIdentifier(node.expression)
        ? node.expression.text
        : ts.isPropertyAccessExpression(node.expression)
          ? node.expression.name.text
          : null
      if (callee && CLASS_CALLS.has(callee)) {
        for (const arg of node.arguments) collect(arg)
      } else if (callee && CVA_CALLS.has(callee)) {
        collectCva(node)
      }
    }

    ts.forEachChild(node, visit)
  }

  visit(sf)
  return { strings, skipped }
}

// ---------------------------------------------------------------------------
// Reporting
// ---------------------------------------------------------------------------

function hintFor(token, layer) {
  const { base } = splitVariants(token)
  const b = stripModifiers(base).split('/')[0]

  for (const prefix of COLOR_PREFIXES) {
    if (!b.startsWith(`${prefix}-`)) continue
    const name = b.slice(prefix.length + 1)
    if (name.includes('[')) continue
    const variable = `--${name}`
    const exported = `--color-${name}`
    if (layer.root.has(variable) && !layer.theme.has(exported)) {
      return (
        `\`${variable}\` is declared in \`:root\` but \`${exported}\` is missing from\n` +
        `          \`@theme inline\` in web/src/index.css, so this class emits no CSS.\n` +
        `          Add:  ${exported}: var(${variable});`
      )
    }
    if (layer.theme.has(exported)) {
      return (
        `\`${exported}\` is mapped in \`@theme inline\`, so this looks like a typo\n` +
        '          or a stale build — rebuild and check the spelling.'
      )
    }
  }
  return (
    'no CSS was emitted for this class. If it is a design-token utility,\n' +
    '          check that the token is declared in `:root` AND re-exported in\n' +
    '          `@theme inline` in web/src/index.css.'
  )
}

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------

function main() {
  if (process.argv.includes('--help') || process.argv.includes('-h')) {
    console.log('Usage: node scripts/check-utilities.mjs [--verbose]')
    console.log('Fails when a Tailwind utility used in web/src emits no CSS.')
    console.log('Build the SPA first: npm --prefix web run build')
    return
  }

  const { css, paths: cssPaths } = readBuiltCss()
  const sourceFiles = walkSources(SRC_DIR)

  // A stale build turns into false findings, so say so rather than guess.
  const cssMtime = Math.min(...cssPaths.map((p) => statSync(p).mtimeMs))
  const newestSource = sourceFiles.reduce((acc, f) => Math.max(acc, statSync(f).mtimeMs), 0)
  if (newestSource > cssMtime) {
    console.warn(
      'check-utilities: warning — source is newer than the built CSS; the build may be stale.',
    )
  }

  // 1. Gather every token from every class position.
  const tokens = [] // { token, file, line, column }
  const varRefs = [] // { name, token, file, line }
  const skipped = [] // { file, line, reason }
  for (const file of sourceFiles) {
    const { strings, skipped: skippedHere } = collectClassStrings(file)
    for (const { text, line, column } of strings) {
      let offset = 0
      for (const token of splitTokens(text)) {
        const at = text.indexOf(token, offset)
        offset = at + token.length
        const tokenLine = line + (text.slice(0, at).match(/\n/g)?.length ?? 0)
        tokens.push({ token, file: rel(file), line: tokenLine, column })
        for (const name of varRefsIn(token)) {
          varRefs.push({ name, token, file: rel(file), line: tokenLine })
        }
      }
    }
    for (const s of skippedHere) skipped.push({ file: rel(file), line: s.line, reason: s.reason })
  }

  // 1b. A `var(--x)` whose name is never defined emits a rule that resolves
  //     to nothing. The class passes the presence check above — the CSS rule
  //     exists — so this needs its own pass.
  const definedVars = readDefinedVars(sourceFiles)
  const undefinedVars = new Map() // name -> { token, locations: [{file,line}] }
  const allVarRefs = [
    ...varRefs,
    ...varRefsInStylesheet().map((r) => ({ ...r, file: rel(INDEX_CSS) })),
  ]
  for (const ref of allVarRefs) {
    if (definedVars.has(ref.name) || RUNTIME_VARS.has(ref.name)) continue
    if (!undefinedVars.has(ref.name)) undefinedVars.set(ref.name, { token: ref.token, locations: [] })
    const entry = undefinedVars.get(ref.name)
    if (!entry.locations.some((l) => l.file === ref.file && l.line === ref.line)) {
      entry.locations.push({ file: ref.file, line: ref.line })
    }
  }

  // 2. Presence in the build. Two passes: what exists, then the namespace set
  //    that exists — the latter is the plausibility gate for what is missing.
  const present = new Set()
  const missing = []
  for (const t of tokens) {
    if (cssHasClass(css, t.token)) present.add(t.token)
    else missing.push(t)
  }

  const namespaces = new Set()
  for (const token of present) {
    const ns = namespaceOf(token)
    if (ns) namespaces.add(ns)
  }

  // 3. Decide which missing tokens to report.
  const findings = new Map() // token -> { locations: [{file,line}], allowlisted }
  const ignored = new Map() // token -> { reason, location }
  let allowlistedCount = 0

  for (const t of missing) {
    const { token, file, line } = t

    const marker = notCheckedReason(token)
    if (marker) {
      if (!ignored.has(token)) ignored.set(token, { reason: marker, location: `${file}:${line}` })
      continue
    }

    if (ALLOWLIST.has(token)) {
      allowlistedCount++
      continue
    }

    const ns = namespaceOf(token)
    if (ns === null) {
      // A bare arbitrary property such as `[mask-type:luminance]` — plausible
      // only if it declares something.
      if (!/^\[[^[\]]+:[^[\]]+\]$/.test(stripModifiers(splitVariants(token).base))) {
        if (!ignored.has(token)) {
          ignored.set(token, { reason: 'not a utility', location: `${file}:${line}` })
        }
        continue
      }
    } else if (!namespaces.has(ns)) {
      if (!ignored.has(token)) {
        ignored.set(token, { reason: `unknown namespace \`${ns}\``, location: `${file}:${line}` })
      }
      continue
    }

    if (!findings.has(token)) findings.set(token, { locations: [] })
    const entry = findings.get(token)
    if (!entry.locations.some((l) => l.file === file && l.line === line)) {
      entry.locations.push({ file, line })
    }
  }

  const summary =
    `${sourceFiles.length} source files · ${tokens.length} utility tokens ` +
    `(${present.size} distinct present) · ${allVarRefs.length} var() reference(s) ` +
    `(${definedVars.size} defined) · ${cssPaths.map(rel).join(', ')}`

  if (findings.size === 0 && undefinedVars.size === 0) {
    console.log('check-utilities: OK — every utility class used in web/src emits CSS.')
    console.log(`  ${summary}`)
    if (allowlistedCount > 0) {
      console.log(`  ${allowlistedCount} allowlisted marker class occurrence(s)`)
    }
    if (ignored.size > 0) {
      console.log(
        `  ${ignored.size} token(s) not treated as utilities` +
          (VERBOSE ? '' : ' (--verbose to list)'),
      )
      if (VERBOSE) {
        for (const [token, info] of [...ignored].sort(([a], [b]) => a.localeCompare(b))) {
          console.log(`    - ${token}  ${info.location}  (${info.reason})`)
        }
      }
    }
    if (skipped.length > 0) {
      console.log(
        `  ${skipped.length} class expression(s) resolved at runtime, not checked` +
          (VERBOSE ? '' : ' (--verbose to list)'),
      )
      if (VERBOSE) for (const s of skipped) console.log(`    - ${s.file}:${s.line}  ${s.reason}`)
    }
    return
  }

  const layer = readTokenLayer()

  if (findings.size > 0) {
    const totalLocations = [...findings.values()].reduce((n, f) => n + f.locations.length, 0)
    console.error(
      `check-utilities: ${findings.size} utility ` +
        `${findings.size === 1 ? 'class emits' : 'classes emit'} no CSS ` +
        `(${totalLocations} occurrence${totalLocations === 1 ? '' : 's'})\n`,
    )

    for (const [token, { locations }] of [...findings].sort(([a], [b]) => a.localeCompare(b))) {
      console.error(`  ${token}  (${locations.length} occurrence${locations.length === 1 ? '' : 's'})`)
      for (const loc of locations.slice(0, MAX_LOCATIONS)) console.error(`    ${loc.file}:${loc.line}`)
      if (locations.length > MAX_LOCATIONS) {
        console.error(`    ... and ${locations.length - MAX_LOCATIONS} more`)
      }
      console.error(`    hint: ${hintFor(token, layer)}`)
      console.error('')
    }
  }

  if (undefinedVars.size > 0) {
    const totalLocations = [...undefinedVars.values()].reduce((n, f) => n + f.locations.length, 0)
    console.error(
      `check-utilities: ${undefinedVars.size} CSS custom ` +
        `${undefinedVars.size === 1 ? 'property is' : 'properties are'} referenced but never defined ` +
        `(${totalLocations} occurrence${totalLocations === 1 ? '' : 's'})\n`,
    )
    for (const [name, { token, locations }] of [...undefinedVars].sort(([a], [b]) => a.localeCompare(b))) {
      console.error(`  ${name}  (${locations.length} occurrence${locations.length === 1 ? '' : 's'})`)
      for (const loc of locations.slice(0, MAX_LOCATIONS)) console.error(`    ${loc.file}:${loc.line}`)
      if (locations.length > MAX_LOCATIONS) {
        console.error(`    ... and ${locations.length - MAX_LOCATIONS} more`)
      }
      console.error(`    in: ${token}`)
      console.error(
        `    hint: \`${name}\` has no definition in web/src/index.css or an inline style,\n` +
          '          so the rule resolves to nothing. Check the spelling, or declare it.',
      )
      console.error('')
    }
  }

  console.error('See docs/components.md ("Utility guard") for what to do.')
  process.exitCode = 1
}

main()
