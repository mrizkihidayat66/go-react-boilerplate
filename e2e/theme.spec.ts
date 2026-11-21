import { expect, test, type Locator, type Page } from '@playwright/test'

// The app toggles a `.dark` class on <html> (see web/src/lib/use-theme.ts and
// web/public/theme-init.js), so every `dark:` utility must follow that class
// and not the operating system. The two combinations that break when the two
// disagree are the ones covered here:
//
//   OS dark  + app light -> must render the app's LIGHT colours
//   OS light + app dark  -> must render the app's DARK colours
//
// Assertions are on computed colour, never on class names: the defect is that
// the wrong rule wins, so a class assertion would pass either way.

type Theme = 'light' | 'dark'

async function signIn(page: Page) {
  const resp = await page.request.post('/api/v1/auth/register', {
    data: { name: 'E2E Admin', email: 'admin@e2e.test', password: 'password123' },
  })
  // 201 on first creation, 409 when another spec already made it.
  if (!resp.ok() && resp.status() !== 409) {
    throw new Error(`seeding admin failed: ${resp.status()}`)
  }
  // The API request shares the cookie jar; a 201 would bounce /login to /.
  await page.context().clearCookies()

  await page.goto('/login')
  await page.getByLabel('Email').fill('admin@e2e.test')
  await page.getByLabel('Password').fill('password123')
  await page.getByRole('button', { name: 'Sign in' }).click()
  await expect(page).toHaveURL(/\/$/)
}

// The four components that render a "success" status on the showcase page,
// located semantically (the repo uses no test-id attributes and does not add
// any for tests).
function statusNodes(page: Page) {
  const simpleTable = page.locator('table').first()
  return {
    badge: simpleTable.getByRole('row', { name: /Ada Lovelace/ }).getByText('Active', { exact: true }),
    alert: page.getByRole('alert').filter({ hasText: 'Your changes were stored successfully.' }),
    stat: page.getByText('+12%', { exact: true }),
    timelineDot: page
      .locator('li')
      .filter({ hasText: 'Deployment succeeded' })
      .locator('span')
      .first(),
  }
}

type Colors = { color: string; background: string; border: string }

async function colorsOf(locator: Locator): Promise<Colors> {
  await expect(locator).toBeVisible()
  return locator.evaluate((el) => {
    const s = getComputedStyle(el)
    return { color: s.color, background: s.backgroundColor, border: s.borderColor }
  })
}

async function readStatusColors(page: Page) {
  const nodes = statusNodes(page)
  return {
    badge: await colorsOf(nodes.badge),
    alert: await colorsOf(nodes.alert),
    stat: await colorsOf(nodes.stat),
    timelineDot: await colorsOf(nodes.timelineDot),
  }
}

// Opens /components with the app theme pinned through the same localStorage
// key the app itself uses, and the OS preference emulated to `osScheme`.
async function openWith(page: Page, appTheme: Theme, osScheme: Theme) {
  await page.emulateMedia({ colorScheme: osScheme })
  await page.evaluate((t) => localStorage.setItem('theme', t), appTheme)
  await page.goto('/components')
  await expect(page.getByRole('heading', { name: 'Components' })).toBeVisible()

  // Sanity check: the app really is in the theme we asked for, regardless of
  // what the OS preference says.
  const isDark = await page.locator('html').evaluate((el) => el.classList.contains('dark'))
  expect(isDark).toBe(appTheme === 'dark')

  return readStatusColors(page)
}

test.describe('theme follows the .dark class, not the OS preference', () => {
  test.beforeEach(async ({ page }) => {
    await signIn(page)
  })

  for (const appTheme of ['light', 'dark'] as const) {
    const opposite: Theme = appTheme === 'light' ? 'dark' : 'light'

    test(`status colours match the ${appTheme} theme when the OS disagrees`, async ({ page }) => {
      // Reference: OS preference agrees with the app.
      const matching = await openWith(page, appTheme, appTheme)
      // The combination that used to render the other theme's colours.
      const mismatched = await openWith(page, appTheme, opposite)

      expect(mismatched).toEqual(matching)
    })
  }

  test('the two app themes resolve to different colours', async ({ page }) => {
    // Guards against the comparison above passing trivially (for example if
    // the status styling stopped applying altogether).
    const light = await openWith(page, 'light', 'light')
    const dark = await openWith(page, 'dark', 'dark')

    expect(light.badge.background).not.toBe(dark.badge.background)
    expect(light.badge.color).not.toBe(dark.badge.color)
    expect(light.alert.color).not.toBe(dark.alert.color)
  })

  test('success looks the same in Alert, Badge, Stat and Timeline', async ({ page }) => {
    // One definition per token: the same status must not drift between
    // components, in either theme.
    for (const theme of ['light', 'dark'] as const) {
      const c = await openWith(page, theme, theme)

      // A single foreground token drives the text of all three.
      expect(c.badge.color).toBe(c.alert.color)
      expect(c.badge.color).toBe(c.stat.color)
      // The timeline dot is filled with that same foreground.
      expect(c.timelineDot.background).toBe(c.badge.color)
      // A single surface token drives the tinted backgrounds.
      expect(c.badge.background).toBe(c.alert.background)
      // A single border token drives the outlines.
      expect(c.badge.border).toBe(c.alert.border)
    }
  })
})

test.describe('reduced motion', () => {
  test('stops animations but keeps the loading skeleton visible', async ({ page }) => {
    await signIn(page)
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.goto('/components')
    await expect(page.getByRole('heading', { name: 'Components' })).toBeVisible()

    const skeleton = page
      .getByText('Loading (skeleton)')
      .locator('..')
      .locator('div.animate-pulse')
      .first()
    await expect(skeleton).toBeVisible()

    const styles = await skeleton.evaluate((el) => {
      const s = getComputedStyle(el)
      return { animationName: s.animationName, background: s.backgroundColor }
    })

    // The pulse is gone...
    expect(styles.animationName).toBe('none')
    // ...but the fill survives, so the loading state is still communicated.
    expect(styles.background).not.toBe('rgba(0, 0, 0, 0)')
    expect(styles.background).not.toBe('transparent')
  })
})
