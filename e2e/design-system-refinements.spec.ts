import { expect, test } from '@playwright/test'

// The refinements ported from the console design system: four-state
// panels, a real filter bar, help tooltips, file fields, re-authentication,
// dependency-free charts and the three-state sidebar.
//
// Selectors stay semantic — role, label and text. The repo uses zero
// test-id attributes and this file does not add one.

async function signIn(page: import('@playwright/test').Page) {
  const resp = await page.request.post('/api/v1/auth/register', {
    data: { name: 'E2E Admin', email: 'admin@e2e.test', password: 'password123' },
  })
  if (!resp.ok() && resp.status() !== 409) {
    throw new Error(`seeding admin failed: ${resp.status()}`)
  }
  await page.context().clearCookies()

  await page.goto('/login')
  await page.getByLabel('Email').fill('admin@e2e.test')
  await page.getByLabel('Password').fill('password123')
  await page.getByRole('button', { name: 'Sign in' }).click()
  await expect(page).toHaveURL(/\/$/)
}

test.describe('design-system refinements', () => {
  test('density tokens govern the table and the controls', async ({ page }) => {
    await signIn(page)
    await page.setViewportSize({ width: 1280, height: 900 })
    await page.goto('/components')

    // A body row is 44px tall and a cell pads 12/16 — the density tokens,
    // not Tailwind's own scale.
    const cell = page.locator('table tbody td').first()
    const cellBox = (await cell.boundingBox())!
    expect(cellBox.height).toBeGreaterThanOrEqual(44)
    const padding = await cell.evaluate((el) => {
      const s = getComputedStyle(el)
      return [s.paddingTop, s.paddingRight, s.paddingBottom, s.paddingLeft]
    })
    expect(padding).toEqual(['12px', '16px', '12px', '16px'])

    // A default control is 44px tall.
    const button = page.getByRole('button', { name: 'Submit demo form' })
    expect((await button.boundingBox())!.height).toBe(44)

    // A card pads 24px.
    const cardPadding = await page
      .getByText('Monthly users', { exact: true })
      .locator('xpath=../..')
      .evaluate((el) => getComputedStyle(el).paddingTop)
    expect(cardPadding).toBe('24px')
  })

  test('an unavailable panel retries into a loaded value', async ({ page }) => {
    await signIn(page)
    await page.goto('/components')

    // Unavailable is an em dash, one sentence of reason and Retry — never
    // a zero, and never an empty state.
    const unavailable = page.getByRole('group', { name: 'Unavailable panel' })
    await expect(unavailable.getByText('—')).toBeVisible()
    await expect(
      unavailable.getByText('The billing service did not answer within 5 seconds.'),
    ).toBeVisible()
    await expect(unavailable.getByText('0', { exact: true })).toHaveCount(0)

    const panel = page.getByRole('group', { name: 'Retryable panel' })
    await expect(panel.getByText('The read timed out before the service answered.')).toBeVisible()
    await panel.getByRole('button', { name: 'Retry Retryable panel' }).click()

    // The loading state is announced and uses a skeleton, not a spinner.
    await expect(panel).toHaveAttribute('aria-busy', 'true')
    await expect(panel.getByText('1,181')).toBeVisible()
    await expect(panel).not.toHaveAttribute('aria-busy', 'true')
  })

  test('the filter bar is one row on desktop and two columns on a phone', async ({ page }) => {
    await signIn(page)
    await page.setViewportSize({ width: 1280, height: 900 })
    await page.goto('/components')

    const toolbar = page.getByRole('group', { name: 'Filter people' })
    const search = toolbar.getByLabel('Search people')
    const role = toolbar.getByLabel('Filter role')
    const status = toolbar.getByLabel('Filter status')

    await expect(search).toBeVisible()

    // Desktop: a flex row, so every control sits on one baseline.
    expect(await toolbar.evaluate((el) => getComputedStyle(el).display)).toBe('flex')
    const desktopTops = await Promise.all(
      [search, role, status].map(async (locator) => (await locator.boundingBox())!.y),
    )
    expect(Math.max(...desktopTops) - Math.min(...desktopTops)).toBeLessThan(2)

    // It filters: Admin narrows four people to two.
    await role.click()
    await page.getByRole('option', { name: 'Admin' }).click()
    await expect(page.getByText('2 of 4 people shown')).toBeVisible()

    await status.click()
    await page.getByRole('option', { name: 'Disabled' }).click()
    await expect(page.getByText('0 of 4 people shown')).toBeVisible()

    await page.getByRole('button', { name: 'Reset' }).click()
    await expect(page.getByText('4 of 4 people shown')).toBeVisible()

    // Phone: a two-column grid. The search field, the wide select and the
    // actions span both columns; a default field takes one of the two.
    await page.setViewportSize({ width: 375, height: 800 })
    expect(await toolbar.evaluate((el) => getComputedStyle(el).display)).toBe('grid')
    expect(
      await toolbar.evaluate((el) => getComputedStyle(el).gridTemplateColumns.split(' ').length),
    ).toBe(2)

    const toolbarBox = (await toolbar.boundingBox())!
    const searchBox = (await search.boundingBox())!
    const roleBox = (await role.boundingBox())!
    const statusBox = (await status.boundingBox())!
    const actionsBox = (await toolbar.locator(':scope > div').last().boundingBox())!

    expect(searchBox.width).toBeGreaterThan(toolbarBox.width * 0.9)
    expect(roleBox.width).toBeGreaterThan(toolbarBox.width * 0.9)
    expect(statusBox.width).toBeLessThan(toolbarBox.width * 0.6)
    expect(actionsBox.width).toBeGreaterThan(toolbarBox.width * 0.9)
  })

  test('the help tooltip opens on keyboard focus and closes on Escape', async ({ page }) => {
    await signIn(page)
    await page.goto('/components')

    const help = page.getByRole('button', { name: /Sum of payments received/ })
    await help.focus()

    const tooltip = page.getByRole('tooltip')
    await expect(tooltip).toBeVisible()
    await expect(tooltip).toContainText('excluding refunds and tax')

    await page.keyboard.press('Escape')
    await expect(tooltip).not.toBeVisible()
  })

  test('the file field shows the chosen file and clears it', async ({ page }) => {
    await signIn(page)
    await page.goto('/components')

    const input = page.getByLabel('Attachment')
    const field = input.locator('xpath=../..')

    await expect(field.getByText('No file chosen')).toBeVisible()
    await input.setInputFiles({
      name: 'contract.pdf',
      mimeType: 'application/pdf',
      buffer: Buffer.from('demo'),
    })
    await expect(field.getByText('contract.pdf')).toBeVisible()

    await field.getByRole('button', { name: 'Clear the chosen file' }).click()
    await expect(field.getByText('No file chosen')).toBeVisible()

    // The error and disabled examples render their states.
    await expect(page.getByText('Choose a file before continuing.')).toBeVisible()
    await expect(page.getByLabel('Disabled example')).toBeDisabled()
  })

  test('re-authentication states why it asks and rejects a wrong password', async ({ page }) => {
    await signIn(page)
    await page.goto('/components')

    await page.getByRole('button', { name: 'Change sign-in email' }).click()
    const dialog = page.getByRole('dialog')
    await expect(dialog).toBeVisible()

    await expect(
      dialog.getByText(/Changing the sign-in email changes how you log in/),
    ).toBeVisible()
    // The session is fine; the action needs a second proof. Never "expired".
    await expect(dialog.getByText(/session expired/i)).toHaveCount(0)

    const confirm = dialog.getByRole('button', { name: 'Change email' })
    await expect(confirm).toBeDisabled()

    await dialog.getByLabel('Current password').fill('wrong-password')
    await expect(confirm).toBeEnabled()
    await confirm.click()
    await expect(
      dialog.getByText('That password is not correct. Check it and try again.'),
    ).toBeVisible()

    await dialog.getByLabel('Current password').fill('password123')
    await confirm.click()
    await expect(dialog).not.toBeVisible()
    await expect(page.getByText('Email change confirmed (demo).')).toBeVisible()
  })

  test('a typed confirmation keeps the button disabled until the phrase matches', async ({ page }) => {
    await signIn(page)
    await page.goto('/components')

    await page.getByRole('button', { name: 'Revert release' }).click()
    const dialog = page.getByRole('alertdialog')
    await expect(dialog).toBeVisible()

    // The consequence is stated before the button can be pressed, and the
    // button does not enable until the operator types the phrase.
    await expect(dialog.getByText('What will change')).toBeVisible()
    const confirm = dialog.getByRole('button', { name: 'Revert release' })
    await expect(confirm).toBeDisabled()

    const phrase = dialog.getByLabel('Type REVERT to confirm')
    await phrase.fill('REVER')
    await expect(confirm).toBeDisabled()

    await phrase.fill('REVERT')
    await expect(confirm).toBeEnabled()
    await confirm.click()

    await expect(dialog).not.toBeVisible()
    await expect(page.getByText('Release reverted (demo).')).toBeVisible()
  })

  test('the sidebar collapses to an icon rail and keeps its labels accessible', async ({ page }) => {
    await signIn(page)
    await page.setViewportSize({ width: 1280, height: 900 })
    await page.goto('/')

    const sidebar = page.locator('#app-sidebar')
    await expect(sidebar).toBeVisible()
    expect((await sidebar.boundingBox())!.width).toBeGreaterThan(200)

    // Collapse to the 72px rail. The link keeps its accessible name and
    // gains a tooltip, so it is never an unlabelled icon.
    await page.getByRole('button', { name: 'Collapse navigation' }).click()
    expect((await sidebar.boundingBox())!.width).toBeLessThan(100)
    await expect(page.getByRole('link', { name: 'Dashboard' })).toBeVisible()

    // Regression: a function `className` on a NavLink wrapped in a Radix
    // `asChild` trigger is stringified into the attribute, which silently
    // drops every class. The rail item must keep its height and its
    // active fill.
    const activeLink = page.getByRole('link', { name: 'Dashboard' })
    const linkBox = (await activeLink.boundingBox())!
    expect(linkBox.height).toBeGreaterThan(30)
    const activeBackground = await activeLink.evaluate(
      (el) => getComputedStyle(el).backgroundColor,
    )
    expect(activeBackground).not.toBe('rgba(0, 0, 0, 0)')

    await activeLink.hover()
    await expect(page.getByRole('tooltip')).toContainText('Dashboard')

    await page.getByRole('button', { name: 'Expand navigation' }).click()
    expect((await sidebar.boundingBox())!.width).toBeGreaterThan(200)

    // At the md verification width the rail is the default, and the same
    // toggle leaves it rather than the operator being stuck in a media
    // query.
    await page.setViewportSize({ width: 768, height: 900 })
    await page.reload()
    await expect(page.locator('#app-sidebar')).toBeVisible()
    expect((await page.locator('#app-sidebar').boundingBox())!.width).toBeLessThan(100)
    await page.getByRole('button', { name: 'Expand navigation' }).click()
    expect((await page.locator('#app-sidebar').boundingBox())!.width).toBeGreaterThan(200)

    // At the xl verification width the full column is the default again.
    await page.setViewportSize({ width: 1440, height: 900 })
    await page.reload()
    await expect(page.locator('#app-sidebar')).toBeVisible()
    expect((await page.locator('#app-sidebar').boundingBox())!.width).toBeGreaterThan(200)
  })

  test('charts render bars with values and a line past 14 points', async ({ page }) => {
    await signIn(page)
    await page.setViewportSize({ width: 1280, height: 900 })
    await page.goto('/components')

    const bars = page.getByRole('figure', { name: 'Sign-ups per day' })
    await expect(bars).toBeVisible()
    // Seven bars, each a block whose height is the value's share of the
    // peak. The value is text above the bar, not a colour-only signal.
    const barHeights = await bars
      .locator('div[aria-hidden="true"] > div > div > div')
      .evaluateAll((els) => els.map((el) => el.getBoundingClientRect().height))
    expect(barHeights).toHaveLength(7)
    expect(barHeights[3]).toBeGreaterThan(barHeights[0])
    await expect(bars.locator('div[aria-hidden="true"]').getByText('42')).toBeVisible()

    const line = page.getByRole('figure', { name: 'Sign-ups per week' })
    await expect(line.locator('polyline')).toHaveCount(1)
    await expect(line.getByText(/Peak/)).toHaveCount(1)
  })
})
