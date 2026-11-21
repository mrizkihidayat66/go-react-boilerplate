import { expect, test } from '@playwright/test'

// Frontend hardening: the error-handling and accessibility defects the
// audit found. Server responses that are hard to provoke through the UI
// (a legacy lowercased validation key, a 500 on the session check, a 401
// on a protected request) are produced with `page.route`, which is
// exactly the condition the app has to survive.

test.describe('server validation errors reach the user', () => {
  test('a legacy lowercased field key still lands on its input', async ({ page }) => {
    await signIn(page)
    await page.goto('/profile')

    // The server used to key this map by the lowercased Go field name
    // (`newpassword`), which matched no rendered field: the user saw
    // neither an inline error nor a toast.
    await page.route('**/api/v1/me/password', (route) =>
      route.fulfill({
        status: 422,
        contentType: 'application/json',
        body: JSON.stringify({
          message: 'Validation failed.',
          errors: { newpassword: ['Must be at least 12 characters.'] },
        }),
      }),
    )

    await page.getByLabel('Current password').fill('password123')
    await page.getByLabel('New password').fill('newpassword456')
    await page.getByRole('button', { name: 'Update password' }).click()

    await expect(page.getByText('Must be at least 12 characters.')).toBeVisible()
  })

  test('a server error naming no visible field becomes a toast', async ({ page }) => {
    await signIn(page)
    await page.goto('/profile')

    await page.route('**/api/v1/me/password', (route) =>
      route.fulfill({
        status: 422,
        contentType: 'application/json',
        body: JSON.stringify({
          message: 'Validation failed.',
          errors: { password_policy: ['The password does not meet the policy.'] },
        }),
      }),
    )

    await page.getByLabel('Current password').fill('password123')
    await page.getByLabel('New password').fill('newpassword456')
    await page.getByRole('button', { name: 'Update password' }).click()

    await expect(page.getByText('The password does not meet the policy.')).toBeVisible()
  })
})

test.describe('session handling', () => {
  test('a transient failure keeps the session and offers a retry', async ({ page }) => {
    await signIn(page)

    // A 500 is not "not signed in": the user must not be signed out.
    await page.route('**/api/v1/me', (route) =>
      route.fulfill({
        status: 500,
        contentType: 'application/json',
        body: JSON.stringify({ message: 'Something went wrong.' }),
      }),
    )
    await page.reload()

    await expect(page.getByRole('heading', { name: 'Could not reach the server' })).toBeVisible()
    await expect(page).not.toHaveURL(/\/login/)

    // Once the fault is gone, retrying restores the session in place.
    await page.unroute('**/api/v1/me')
    await page.getByRole('button', { name: 'Try again' }).click()
    await expect(page.getByRole('heading', { name: 'Dashboard' })).toBeVisible()
  })

  test('an expired session on a protected request returns to the login page', async ({ page }) => {
    await signIn(page)

    // The SPA believes it is signed in, but a protected request comes
    // back 401 — the session expired server-side.
    await page.route('**/api/v1/users**', (route) =>
      route.fulfill({
        status: 401,
        contentType: 'application/json',
        body: JSON.stringify({ message: 'Unauthorized.' }),
      }),
    )
    await page.goto('/users')

    await expect(page).toHaveURL(/\/login/)
    // More than one in-flight request can fail at once, so only the
    // toast's presence is asserted, not how many there are.
    await expect(
      page.getByText('Your session has expired. Please sign in again.').first(),
    ).toBeVisible()
  })
})

test.describe('create-user dialog state', () => {
  test('reopening after a successful create shows empty fields', async ({ page }) => {
    await signIn(page)
    await page.goto('/users')

    const stamp = Date.now()
    await page.getByRole('button', { name: 'New user' }).click()
    await page.getByLabel('Name', { exact: true }).fill('Fresh User')
    await page.getByLabel('Email', { exact: true }).fill(`fresh-${stamp}@e2e.test`)
    await page.getByLabel('Password').fill('password123')
    await page.getByRole('button', { name: 'Create', exact: true }).click()
    await expect(page.getByText('User created.')).toBeVisible()

    await page.getByRole('button', { name: 'New user' }).click()
    await expect(page.getByLabel('Name', { exact: true })).toHaveValue('')
    await expect(page.getByLabel('Email', { exact: true })).toHaveValue('')
  })

  test('cancelling discards what was typed', async ({ page }) => {
    await signIn(page)
    await page.goto('/users')

    await page.getByRole('button', { name: 'New user' }).click()
    await page.getByLabel('Name', { exact: true }).fill('Abandoned Draft')
    await page.getByLabel('Email', { exact: true }).fill('abandoned@e2e.test')
    await page.getByRole('button', { name: 'Cancel' }).click()

    await page.getByRole('button', { name: 'New user' }).click()
    await expect(page.getByLabel('Name', { exact: true })).toHaveValue('')
    await expect(page.getByLabel('Email', { exact: true })).toHaveValue('')
  })
})

test.describe('mobile navigation drawer', () => {
  test('the closed drawer is inert and its links are unreachable', async ({ page }) => {
    await signIn(page)
    await page.setViewportSize({ width: 375, height: 800 })
    await page.goto('/')

    const drawer = page.locator('#app-sidebar')

    // Closed: hidden from assistive technology and inert, so its links
    // cannot be focused or clicked.
    await expect(drawer).toHaveAttribute('inert', '')
    await expect(drawer).toHaveAttribute('aria-hidden', 'true')
    await expect(page.getByRole('link', { name: 'Dashboard' })).toHaveCount(0)

    // Opening it exposes the links again.
    await page.getByRole('button', { name: 'Open navigation' }).click()
    await expect(drawer).not.toHaveAttribute('inert', '')
    await expect(page.getByRole('link', { name: 'Dashboard' })).toBeVisible()

    // Closing it puts them out of reach again.
    await page.getByRole('button', { name: 'Close navigation' }).click()
    await expect(drawer).toHaveAttribute('inert', '')
    await expect(page.getByRole('link', { name: 'Dashboard' })).toHaveCount(0)
  })

  test('the drawer is not inert at desktop width', async ({ page }) => {
    await signIn(page)
    await page.setViewportSize({ width: 1280, height: 800 })
    await page.goto('/')

    await expect(page.locator('#app-sidebar')).not.toHaveAttribute('inert', '')
    await expect(page.getByRole('link', { name: 'Dashboard' })).toBeVisible()
  })
})

// ---- helpers ----

async function signIn(page: import('@playwright/test').Page) {
  // Ensure the admin exists (the auth suite may not have run first —
  // e.g. when running this file alone), then sign in.
  const resp = await page.request.post('/api/v1/auth/register', {
    data: { name: 'E2E Admin', email: 'admin@e2e.test', password: 'password123' },
  })
  // 201 on first creation, 409 when the auth suite already made it.
  if (!resp.ok() && resp.status() !== 409) {
    throw new Error(`seeding admin failed: ${resp.status()}`)
  }
  // The API request shares the browser context's cookie jar; a 201
  // registers a session there, which would bounce /login to /.
  await page.context().clearCookies()

  await page.goto('/login')
  await page.getByLabel('Email').fill('admin@e2e.test')
  await page.getByLabel('Password').fill('password123')
  await page.getByRole('button', { name: 'Sign in' }).click()
  await expect(page).toHaveURL(/\/$/)
}
