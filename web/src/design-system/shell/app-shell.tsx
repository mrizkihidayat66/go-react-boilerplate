// The authenticated application shell — Design-System.md §7.7.
//
// A sidebar for navigation, a header with the user menu and theme toggle,
// and a scrollable main area. The sidebar has three states, and the same
// toggle drives all of them:
//
//   * below 768px (md) — an off-canvas drawer over the page;
//   * at md/lg — a 72px icon rail;
//   * at xl — the full 240px sidebar.
//
// The rail is a state the operator can leave, not a media query they are
// stuck in: the toggle opens the drawer on a phone and expands/collapses
// the sidebar on a tablet or desktop. Rail labels stay accessible — each
// link keeps its text for assistive technology and gains a tooltip on
// hover and focus, so no control is icon-only without a name.
//
// It renders the router's `<Outlet />`, so it is a layout route in
// `main.tsx`, not a page component.

import {
  LayoutDashboard,
  Menu,
  Moon,
  Palette,
  Puzzle,
  ShieldCheck,
  Sun,
  Users,
  X,
} from 'lucide-react'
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
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/design-system/primitives/tooltip'
import { useMediaQuery } from '@/lib/use-media-query'
import { cn } from '@/lib/utils'
import { useTheme } from '@/lib/use-theme'

const navItems = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard, adminOnly: false },
  { to: '/users', label: 'Users', icon: Users, adminOnly: true },
  { to: '/components', label: 'Components', icon: Palette, adminOnly: false },
  { to: '/patterns', label: 'Patterns', icon: Puzzle, adminOnly: false },
]

/** Tailwind `md` — below this the sidebar is a drawer. */
const PHONE_QUERY = '(min-width: 48rem)'
/** Tailwind `xl` — at and above this the sidebar defaults to full width. */
const WIDE_QUERY = '(min-width: 80rem)'

export function AppShell() {
  const { user, logout } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const { theme, toggle } = useTheme()

  const isPhone = !useMediaQuery(PHONE_QUERY)
  const isWide = useMediaQuery(WIDE_QUERY)

  // At xl the sidebar starts expanded; at md/lg it starts as the rail.
  // Once the operator toggles it, their choice wins until the page is
  // reloaded — the rail is a state they leave, not a media query.
  const [expanded, setExpanded] = useState(isWide)
  const choseExpanded = useRef(false)

  useEffect(() => {
    if (!choseExpanded.current) setExpanded(isWide)
  }, [isWide])

  const collapsed = !isPhone && !expanded

  // Below md the drawer is an overlay: when it is closed its links must be
  // unreachable, so the aside is made `inert` (no focus, no click, no
  // screen-reader navigation). At md and up it is always visible, so it
  // must never be inert — the CSS translate is not something the `inert`
  // attribute knows about.
  const drawerHidden = isPhone && !sidebarOpen

  const closeButtonRef = useRef<HTMLButtonElement>(null)
  const menuButtonRef = useRef<HTMLButtonElement>(null)

  const closeSidebar = () => {
    setSidebarOpen(false)
    // Return focus to the control that opened it: focus must not be left
    // inside an element that just became inert. On desktop the drawer is
    // permanent (and the close button is absent), so there is nothing to
    // restore.
    if (isPhone) {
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

  const handleMenu = () => {
    if (isPhone) {
      setSidebarOpen(true)
      return
    }
    choseExpanded.current = true
    setExpanded((value) => !value)
  }

  const handleLogout = async () => {
    await logout()
    navigate('/login')
  }

  const visibleNav = navItems.filter((item) => !item.adminOnly || user?.role === 'admin')

  const menuLabel = isPhone
    ? 'Open navigation'
    : expanded
      ? 'Collapse navigation'
      : 'Expand navigation'

  return (
    <TooltipProvider delayDuration={150}>
      <div className="bg-background min-h-screen">
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[100] focus:rounded focus:bg-primary focus:px-4 focus:py-2 focus:text-primary-foreground"
        >
          Skip to content
        </a>

        {/* Mobile sidebar overlay */}
        {sidebarOpen && (
          <div className="bg-overlay fixed inset-0 z-40 md:hidden" onClick={closeSidebar} />
        )}

        {/* Sidebar. Below md it is a drawer: closed, it is `inert` and
            hidden from assistive tech, so its links cannot be tabbed to.
            At md and up it is the rail or the full column, and never
            inert. */}
        <aside
          id="app-sidebar"
          aria-label="Main navigation"
          aria-hidden={drawerHidden || undefined}
          inert={drawerHidden || undefined}
          className={cn(
            'bg-card fixed inset-y-0 left-0 z-50 flex flex-col border-r transition-transform md:translate-x-0',
            isPhone ? 'w-[var(--sidebar-width)]' : collapsed ? 'w-[var(--sidebar-width-collapsed)]' : 'w-[var(--sidebar-width)]',
            sidebarOpen ? 'translate-x-0' : '-translate-x-full',
          )}
        >
          <div
            className={cn(
              'flex h-[var(--topbar-height)] items-center border-b',
              collapsed ? 'justify-center px-2' : 'justify-between px-4',
            )}
          >
            <span className={cn('font-semibold', collapsed && 'sr-only')}>Go React Starter</span>
            {collapsed && (
              <span aria-hidden="true" className="font-semibold">
                GR
              </span>
            )}
            {isPhone && (
              <Button
                ref={closeButtonRef}
                variant="ghost"
                size="icon"
                aria-label="Close navigation"
                onClick={closeSidebar}
              >
                <X className="size-4" />
              </Button>
            )}
          </div>

          <nav className="flex-1 space-y-1 p-3">
            {visibleNav.map(({ to, label, icon: Icon }) => {
              // A plain className string, not NavLink's function form: in
              // rail mode the link is wrapped in a Radix TooltipTrigger
              // `asChild`, and the Slot merges `className` by
              // concatenation — a function would be stringified into the
              // attribute and every rail item would lose its padding, its
              // hit area and its active fill. The active state is computed
              // here instead; NavLink still sets `aria-current="page"`.
              const active =
                to === '/'
                  ? location.pathname === '/'
                  : location.pathname === to || location.pathname.startsWith(`${to}/`)

              const link = (
                <NavLink
                  key={to}
                  to={to}
                  end={to === '/'}
                  onClick={closeSidebar}
                  className={cn(
                    'flex items-center gap-3 rounded-md text-sm font-medium transition-colors',
                    collapsed ? 'justify-center px-0 py-2.5' : 'px-3 py-2',
                    active
                      ? 'bg-primary text-primary-foreground'
                      : 'text-muted-foreground hover:bg-accent hover:text-accent-foreground',
                  )}
                >
                  <Icon className="size-[18px] shrink-0" aria-hidden="true" />
                  <span className={cn('truncate', collapsed && 'sr-only')}>{label}</span>
                </NavLink>
              )

              return collapsed ? (
                <Tooltip key={to}>
                  <TooltipTrigger asChild>{link}</TooltipTrigger>
                  <TooltipContent side="right">{label}</TooltipContent>
                </Tooltip>
              ) : (
                link
              )
            })}
          </nav>

          <div className={cn('border-t text-xs text-muted-foreground', collapsed ? 'p-3' : 'p-4')}>
            {collapsed ? (
              <span className="sr-only">go-react-boilerplate</span>
            ) : (
              <p>go-react-boilerplate</p>
            )}
          </div>
        </aside>

        {/* Main column */}
        <div
          className={cn(
            'flex min-h-screen flex-col',
            !isPhone && (expanded ? 'md:pl-[var(--sidebar-width)]' : 'md:pl-[var(--sidebar-width-collapsed)]'),
          )}
        >
          {/* Header */}
          <header className="bg-background/95 sticky top-0 z-30 flex h-[var(--topbar-height)] items-center gap-4 border-b px-4 backdrop-blur">
            <Button
              ref={menuButtonRef}
              variant="ghost"
              size="icon"
              aria-label={menuLabel}
              aria-expanded={isPhone ? sidebarOpen : expanded}
              aria-controls="app-sidebar"
              onClick={handleMenu}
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
    </TooltipProvider>
  )
}
