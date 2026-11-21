// The authenticated application shell — Design-System.md §7.7.
//
// A sidebar for navigation, a header with the user menu and theme toggle,
// and a scrollable main area. Below `lg` the sidebar becomes an overlay
// drawer. It renders the router's `<Outlet />`, so it is a layout route in
// `main.tsx`, not a page component.

import { Menu, Moon, Palette, Puzzle, ShieldCheck, Sun, UserCircle, Users, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router'

import { useAuth } from '@/auth/auth-context'
import { Badge } from '@/design-system/primitives/badge'
import { Button } from '@/design-system/primitives/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/design-system/primitives/dropdown-menu'
import { useMediaQuery } from '@/lib/use-media-query'
import { cn } from '@/lib/utils'
import { useTheme } from '@/lib/use-theme'

const navItems = [
  { to: '/', label: 'Dashboard', icon: UserCircle, adminOnly: false },
  { to: '/users', label: 'Users', icon: Users, adminOnly: true },
  { to: '/components', label: 'Components', icon: Palette, adminOnly: false },
  { to: '/patterns', label: 'Patterns', icon: Puzzle, adminOnly: false },
]

/** The Tailwind `lg` breakpoint, where the sidebar becomes permanent. */
const DESKTOP_QUERY = '(min-width: 64rem)'

export function AppShell() {
  const { user, logout } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const { theme, toggle } = useTheme()

  const isDesktop = useMediaQuery(DESKTOP_QUERY)

  // Below `lg` the drawer is an overlay: when it is closed its links must
  // be unreachable, so the aside is made `inert` (no focus, no click, no
  // screen-reader navigation). At `lg` and up it is always visible, so it
  // must never be inert — the CSS `lg:translate-x-0` is not something the
  // `inert` attribute knows about.
  const drawerHidden = !isDesktop && !sidebarOpen

  const closeButtonRef = useRef<HTMLButtonElement>(null)
  const menuButtonRef = useRef<HTMLButtonElement>(null)

  const closeSidebar = () => {
    setSidebarOpen(false)
    // Return focus to the control that opened it: focus must not be left
    // inside an element that just became inert. On desktop the drawer is
    // permanent (and the menu button is hidden), so there is nothing to
    // restore.
    if (!isDesktop) {
      menuButtonRef.current?.focus()
    }
  }

  // Opening the drawer moves focus into it; closing it by any route
  // (a link, Escape, the overlay) hands focus back to the menu button.
  useEffect(() => {
    if (sidebarOpen) {
      closeButtonRef.current?.focus()
    }
  }, [sidebarOpen])

  // A route change closes the drawer (its links already do this, but a
  // programmatic navigation should too).
  useEffect(() => {
    setSidebarOpen(false)
  }, [location.pathname])

  const handleLogout = async () => {
    await logout()
    navigate('/login')
  }

  const visibleNav = navItems.filter((item) => !item.adminOnly || user?.role === 'admin')

  return (
    <div className="bg-background min-h-screen">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[100] focus:rounded focus:bg-primary focus:px-4 focus:py-2 focus:text-primary-foreground"
      >
        Skip to content
      </a>

      {/* Mobile sidebar overlay */}
      {sidebarOpen && (
        <div className="fixed inset-0 z-40 bg-black/50 lg:hidden" onClick={closeSidebar} />
      )}

      {/* Sidebar. Below `lg` it is a drawer: closed, it is `inert` and
          hidden from assistive tech, so its links cannot be tabbed to. */}
      <aside
        id="app-sidebar"
        aria-label="Main navigation"
        aria-hidden={drawerHidden || undefined}
        inert={drawerHidden || undefined}
        className={cn(
          'bg-card fixed inset-y-0 left-0 z-50 flex w-64 flex-col border-r transition-transform lg:translate-x-0',
          sidebarOpen ? 'translate-x-0' : '-translate-x-full',
        )}
      >
        <div className="flex h-14 items-center justify-between border-b px-4">
          <span className="font-semibold">Go React Starter</span>
          <Button
            ref={closeButtonRef}
            variant="ghost"
            size="icon"
            className="lg:hidden"
            aria-label="Close navigation"
            onClick={closeSidebar}
          >
            <X className="size-4" />
          </Button>
        </div>

        <nav className="flex-1 space-y-1 p-3">
          {visibleNav.map(({ to, label, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              end={to === '/'}
              onClick={closeSidebar}
              className={({ isActive }) =>
                cn(
                  'flex items-center gap-3 rounded-md px-3 py-2 text-sm font-medium transition-colors',
                  isActive
                    ? 'bg-primary text-primary-foreground'
                    : 'text-muted-foreground hover:bg-accent hover:text-accent-foreground',
                )
              }
            >
              <Icon className="size-4" />
              {label}
            </NavLink>
          ))}
        </nav>

        <div className="border-t p-4 text-xs text-muted-foreground">
          <p>go-react-boilerplate</p>
        </div>
      </aside>

      {/* Main column */}
      <div className="flex min-h-screen flex-col lg:pl-64">
        {/* Header */}
        <header className="bg-background/95 sticky top-0 z-30 flex h-14 items-center gap-4 border-b px-4 backdrop-blur">
          <Button
            ref={menuButtonRef}
            variant="ghost"
            size="icon"
            className="lg:hidden"
            aria-label="Open navigation"
            aria-expanded={sidebarOpen}
            aria-controls="app-sidebar"
            onClick={() => setSidebarOpen(true)}
          >
            <Menu className="size-5" />
          </Button>
          <div className="ml-auto flex items-center gap-3">
            <Button
              variant="ghost"
              size="icon"
              onClick={toggle}
              aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
            >
              {theme === 'dark' ? <Sun className="size-4" /> : <Moon className="size-4" />}
            </Button>
            {user?.role === 'admin' && (
              <Badge variant="secondary" className="gap-1">
                <ShieldCheck className="size-3" />
                Admin
              </Badge>
            )}
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" className="gap-2">
                  <span className="bg-primary text-primary-foreground flex size-6 items-center justify-center rounded-full text-xs font-semibold uppercase">
                    {user?.name.charAt(0)}
                  </span>
                  <span className="hidden sm:inline">{user?.name}</span>
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-48">
                <DropdownMenuLabel className="font-normal">
                  <div className="text-sm font-medium">{user?.name}</div>
                  <div className="text-muted-foreground truncate text-xs">{user?.email}</div>
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={() => navigate('/profile')}>Profile</DropdownMenuItem>
                <DropdownMenuItem variant="destructive" onClick={() => void handleLogout()}>
                  Log out
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </header>

        {/* Page content */}
        <main id="main-content" className="flex-1 p-4 sm:p-6 lg:p-8">
          <div className="mx-auto max-w-6xl">
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  )
}
