// Component showcase — the starter's living style guide. Every UI
// primitive is rendered here with its variants, so restyling the design
// system has an immediate visual reference (like Bootstrap's component
// gallery). Route: /components (any authenticated user).

import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation } from '@tanstack/react-query'
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  AlertCircle,
  AlertTriangle,
  Ban,
  BarChart3,
  Bell,
  Bold,
  BookOpen,
  CalendarDays,
  CheckCircle2,
  ChevronDown,
  Coins,
  Copy,
  Gift,
  History,
  Info,
  Italic,
  KeyRound,
  LayoutDashboard,
  Loader2,
  Mail,
  Menu,
  Package,
  Palette,
  Pencil,
  Puzzle,
  RefreshCw,
  Search,
  Settings,
  ShieldCheck,
  Star,
  Target,
  Ticket,
  Trash2,
  TriangleAlert,
  Underline,
  Unplug,
  User,
  Users,
} from 'lucide-react'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { toast } from 'sonner'
import { z } from 'zod'

import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@/design-system/primitives/accordion'
import { Alert, AlertDescription, AlertTitle } from '@/design-system/primitives/alert'
import { AspectRatio } from '@/design-system/primitives/aspect-ratio'
import { Avatar, AvatarFallback } from '@/design-system/primitives/avatar'
import { Badge } from '@/design-system/primitives/badge'
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from '@/design-system/primitives/breadcrumb'
import { Button } from '@/design-system/primitives/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/design-system/primitives/card'
import { Checkbox } from '@/design-system/primitives/checkbox'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/design-system/primitives/collapsible'
import { Combobox } from '@/design-system/primitives/combobox'
import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandShortcut,
} from '@/design-system/primitives/command'
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuLabel,
  ContextMenuSeparator,
  ContextMenuShortcut,
  ContextMenuTrigger,
} from '@/design-system/primitives/context-menu'
import { DataTable, type DataTableColumn } from '@/design-system/primitives/data-table'
import { DatePicker } from '@/design-system/primitives/date-picker'
import { DescriptionDetail, DescriptionItem, Descriptions, DescriptionTerm } from '@/design-system/primitives/descriptions'
import { EmptyState } from '@/design-system/primitives/empty-state'
import { HoverCard, HoverCardContent, HoverCardTrigger } from '@/design-system/primitives/hover-card'
import { List, ListItem, ListItemContent, ListItemDescription, ListItemLeading, ListItemTitle, ListItemTrailing } from '@/design-system/primitives/list'
import { Stat, StatGroup } from '@/design-system/primitives/stat'
import { Stepper } from '@/design-system/primitives/stepper'
import { Timeline, TimelineDescription, TimelineItem, TimelineTime, TimelineTitle } from '@/design-system/primitives/timeline'
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/design-system/primitives/dialog'
import { ConfirmDialog } from '@/design-system/patterns/confirm-dialog'
import { Chart, type ChartPoint } from '@/design-system/patterns/chart'
import { FileField } from '@/design-system/patterns/file-field'
import { FormSection } from '@/design-system/patterns/form-section'
import { HelpTooltip } from '@/design-system/patterns/help-tooltip'
import { PageHeader } from '@/design-system/patterns/page-header'
import { Panel, type PanelState } from '@/design-system/patterns/panel'
import { PaneBar } from '@/design-system/patterns/pane-bar'
import { ReauthDialog } from '@/design-system/patterns/reauth-dialog'
import { Toolbar, ToolbarField } from '@/design-system/patterns/toolbar'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/design-system/primitives/dropdown-menu'
import { Grid, GridItem } from '@/design-system/primitives/grid'
import { Input } from '@/design-system/primitives/input'
import { Label } from '@/design-system/primitives/label'
import {
  Pagination,
  PaginationContent,
  PaginationEllipsis,
  PaginationItem,
  PaginationLink,
  PaginationNext,
  PaginationPrevious,
} from '@/design-system/primitives/pagination'
import { Popover, PopoverContent, PopoverTrigger } from '@/design-system/primitives/popover'
import { Progress } from '@/design-system/primitives/progress'
import { RadioGroup, RadioGroupItem } from '@/design-system/primitives/radio-group'
import { ScrollArea, ScrollBar } from '@/design-system/primitives/scroll-area'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/design-system/primitives/select'
import { Separator } from '@/design-system/primitives/separator'
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from '@/design-system/primitives/sheet'
import { Skeleton } from '@/design-system/primitives/skeleton'
import { Slider } from '@/design-system/primitives/slider'
import { Spinner } from '@/design-system/primitives/spinner'
import { Switch } from '@/design-system/primitives/switch'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/design-system/primitives/table'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/design-system/primitives/tabs'
import { Textarea } from '@/design-system/primitives/textarea'
import { Toggle } from '@/design-system/primitives/toggle'
import { ToggleGroup, ToggleGroupItem } from '@/design-system/primitives/toggle-group'
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/design-system/primitives/tooltip'
import { useDocumentTitle } from '@/lib/use-document-title'
import { cn } from '@/lib/utils'

function Section({
  title,
  description,
  children,
}: {
  title: string
  description?: string
  children: React.ReactNode
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-lg">{title}</CardTitle>
        {description && <CardDescription>{description}</CardDescription>}
      </CardHeader>
      <CardContent>{children}</CardContent>
    </Card>
  )
}

function Row({ label, children }: { label?: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-center gap-3">
      {label && <span className="text-text-muted w-28 shrink-0 text-body">{label}</span>}
      {children}
    </div>
  )
}

/** A token chip: a filled square plus the token's name and its job. */
function Swatch({ className, label, note }: { className: string; label: string; note?: string }) {
  return (
    <div className="flex items-center gap-3">
      <div className={cn('border-border-strong size-10 shrink-0 rounded-md border', className)} />
      <div className="min-w-0">
        <p className="text-body text-text">{label}</p>
        {note && <p className="text-caption text-text-muted">{note}</p>}
      </div>
    </div>
  )
}

/** A small label for the sub-groups inside the token section. */
function Eyebrow({ children }: { children: React.ReactNode }) {
  return <p className="text-micro text-text-muted uppercase">{children}</p>
}

const demoSchema = z.object({
  name: z.string().min(2, 'Must be at least 2 characters.'),
  email: z.string().email('Must be a valid email address.'),
})

type DemoForm = z.infer<typeof demoSchema>

interface DemoUser {
  id: number
  name: string
  role: 'admin' | 'user'
  active: boolean
}

const initialRows: DemoUser[] = [
  { id: 1, name: 'Ada Lovelace', role: 'admin', active: true },
  { id: 2, name: 'Grace Hopper', role: 'user', active: false },
  { id: 3, name: 'Alan Turing', role: 'user', active: true },
]

/** A table whose Edit action opens a working, pre-filled dialog. */
function EditableTable() {
  const [rows, setRows] = useState<DemoUser[]>(initialRows)
  const [editing, setEditing] = useState<DemoUser | null>(null)
  const [draft, setDraft] = useState<DemoUser | null>(null)

  const openEdit = (row: DemoUser) => {
    setEditing(row)
    setDraft({ ...row })
  }

  const save = () => {
    if (!draft) return
    setRows((prev) => prev.map((r) => (r.id === draft.id ? draft : r)))
    toast.success(`Updated “${draft.name}”.`)
    setEditing(null)
  }

  return (
    <>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Name</TableHead>
            <TableHead>Role</TableHead>
            <TableHead>Status</TableHead>
            <TableHead className="text-right">Actions</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((row) => (
            <TableRow key={row.id}>
              <TableCell className="font-medium">{row.name}</TableCell>
              <TableCell>
                <Badge variant={row.role === 'admin' ? 'default' : 'secondary'}>{row.role}</Badge>
              </TableCell>
              <TableCell>
                <Badge variant={row.active ? 'success' : 'destructive'}>
                  {row.active ? 'Active' : 'Disabled'}
                </Badge>
              </TableCell>
              <TableCell className="text-right">
                <Button variant="outline" size="sm" onClick={() => openEdit(row)}>
                  <Pencil className="size-3.5" />
                  Edit
                </Button>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>

      {/* Controlled dialog: `open` follows `editing`, so Cancel and the
          backdrop both clear the selection. */}
      <Dialog open={editing !== null} onOpenChange={(open) => !open && setEditing(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Edit user</DialogTitle>
            <DialogDescription>Change the values and confirm to apply them to the row.</DialogDescription>
          </DialogHeader>
          {draft && (
            <div className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="edit-name">Name</Label>
                <Input
                  id="edit-name"
                  value={draft.name}
                  onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="edit-role">Role</Label>
                <Select
                  value={draft.role}
                  onValueChange={(v) => setDraft({ ...draft, role: v as DemoUser['role'] })}
                >
                  <SelectTrigger id="edit-role">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="user">User</SelectItem>
                    <SelectItem value="admin">Admin</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="flex items-center justify-between rounded-md border p-3">
                <Label htmlFor="edit-active" className="cursor-pointer">
                  Active
                </Label>
                <Switch
                  id="edit-active"
                  checked={draft.active}
                  onCheckedChange={(v) => setDraft({ ...draft, active: v })}
                />
              </div>
            </div>
          )}
          <DialogFooter>
            <DialogClose asChild>
              <Button variant="outline">Cancel</Button>
            </DialogClose>
            <Button onClick={save} disabled={!draft?.name.trim()}>
              Save changes
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}

interface DemoRecord {
  id: number
  name: string
  email: string
  role: 'admin' | 'user'
  status: 'active' | 'invited' | 'disabled'
  lastSeen: string
}

const demoRecords: DemoRecord[] = [
  { id: 1, name: 'Ada Lovelace', email: 'ada@example.com', role: 'admin', status: 'active', lastSeen: '2026-10-09' },
  { id: 2, name: 'Grace Hopper', email: 'grace@example.com', role: 'admin', status: 'active', lastSeen: '2026-10-11' },
  { id: 3, name: 'Alan Turing', email: 'alan@example.com', role: 'user', status: 'disabled', lastSeen: '2026-08-02' },
  { id: 4, name: 'Katherine Johnson', email: 'katherine@example.com', role: 'user', status: 'active', lastSeen: '2026-10-10' },
  { id: 5, name: 'Margaret Hamilton', email: 'margaret@example.com', role: 'user', status: 'invited', lastSeen: '—' },
  { id: 6, name: 'Barbara Liskov', email: 'barbara@example.com', role: 'user', status: 'active', lastSeen: '2026-09-28' },
  { id: 7, name: 'Donald Knuth', email: 'donald@example.com', role: 'user', status: 'invited', lastSeen: '—' },
  { id: 8, name: 'Barbara McClintock', email: 'bmc@example.com', role: 'user', status: 'active', lastSeen: '2026-10-01' },
  { id: 9, name: 'Edsger Dijkstra', email: 'edsger@example.com', role: 'admin', status: 'active', lastSeen: '2026-07-14' },
  { id: 10, name: 'Radia Perlman', email: 'radia@example.com', role: 'user', status: 'disabled', lastSeen: '2026-05-30' },
  { id: 11, name: 'Shafi Goldwasser', email: 'shafi@example.com', role: 'user', status: 'active', lastSeen: '2026-10-08' },
  { id: 12, name: 'Frances Allen', email: 'frances@example.com', role: 'user', status: 'invited', lastSeen: '—' },
]

/** A full data table: sort, filter, select, hide columns, paginate. */
function DataTableDemo() {
  const [selected, setSelected] = useState<DemoRecord[]>([])

  const columns: DataTableColumn<DemoRecord>[] = [
    { id: 'name', header: 'Name', accessor: (r) => r.name, sortable: true, cell: (r) => <span className="font-medium">{r.name}</span> },
    { id: 'email', header: 'Email', accessor: (r) => r.email, sortable: true, cell: (r) => <span className="text-muted-foreground">{r.email}</span> },
    {
      id: 'role',
      header: 'Role',
      accessor: (r) => r.role,
      sortable: true,
      cell: (r) => <Badge variant={r.role === 'admin' ? 'default' : 'secondary'}>{r.role}</Badge>,
    },
    {
      id: 'status',
      header: 'Status',
      accessor: (r) => r.status,
      sortable: true,
      cell: (r) => (
        <Badge variant={r.status === 'active' ? 'success' : r.status === 'invited' ? 'outline' : 'destructive'}>
          {r.status}
        </Badge>
      ),
    },
    { id: 'lastSeen', header: 'Last seen', accessor: (r) => r.lastSeen, sortable: true, cell: (r) => r.lastSeen },
    {
      id: 'actions',
      header: '',
      align: 'right',
      hideable: false,
      cell: (r) => (
        <Button variant="ghost" size="sm" onClick={() => toast.info(`Edit ${r.name} (demo).`)}>
          <Pencil className="size-3.5" />
          Edit
        </Button>
      ),
    },
  ]

  return (
    <DataTable
      columns={columns}
      data={demoRecords}
      getRowId={(r) => r.id}
      enableSelection
      onSelectionChange={setSelected}
      pageSize={5}
      bulkActions={() => (
        <Button
          variant="outline"
          size="sm"
          onClick={() => toast.success(`Acting on ${selected.length} row(s) (demo).`)}
        >
          <Trash2 className="size-3.5" />
          Delete
        </Button>
      )}
      emptyMessage="No users match the current filter."
    />
  )
}

// ---------------------------------------------------------------------
// Design-system refinements ported from the console design system:
// four-state panels, a real toolbar, form sections, help tooltips,
// file fields, pane bars, re-authentication and dependency-free charts.
// ---------------------------------------------------------------------

function PanelStatesDemo() {
  const [state, setState] = useState<PanelState>('unavailable')
  const [retries, setRetries] = useState(0)

  const retry = () => {
    setState('loading')
    window.setTimeout(() => {
      setRetries((value) => value + 1)
      setState('loaded')
    }, 500)
  }

  return (
    <div className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Panel label="Total users" value="1,204" hint="Across all roles" icon={<Users />} />
        <Panel label="Active sessions" value="318" state="stale" age="12m" icon={<RefreshCw />} />
        <Panel
          label="Unavailable panel"
          state="unavailable"
          reason="The billing service did not answer within 5 seconds."
          onRetry={() => toast.info('Retry requested (demo).')}
        />
        <Panel label="Loading panel" state="loading" />
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Panel
          label="Retryable panel"
          value={(1_180 + retries).toLocaleString()}
          state={state}
          reason="The read timed out before the service answered."
          hint="Loaded after the retry"
          icon={<BarChart3 />}
          onRetry={retry}
        />
        <Panel label="No known value" value="—" state="unavailable" reason="This player has no wallet row yet." />
        <Panel label="Fresh value" value="99.98%" hint="Measured over the last 30 days" icon={<ShieldCheck />} />
        <Panel label="Never zero for unknown" value="0" hint="Zero is a real value" />
      </div>

      <p className="text-caption text-text-muted">
        Unavailable shows <span className="text-text">—</span>, one sentence of reason and a Retry control. It
        never renders a form or an empty state: “no data” and “could not be read” are different facts.
      </p>
    </div>
  )
}

const people = [
  { id: 1, name: 'Ada Lovelace', email: 'ada@example.com', role: 'admin', active: true },
  { id: 2, name: 'Grace Hopper', email: 'grace@example.com', role: 'admin', active: true },
  { id: 3, name: 'Alan Turing', email: 'alan@example.com', role: 'user', active: false },
  { id: 4, name: 'Katherine Johnson', email: 'katherine@example.com', role: 'user', active: true },
]

function ToolbarDemo() {
  const [query, setQuery] = useState('')
  const [role, setRole] = useState('all')
  const [status, setStatus] = useState('all')

  const visible = people.filter((person) => {
    const matchesQuery =
      !query.trim() ||
      `${person.name} ${person.email}`.toLowerCase().includes(query.trim().toLowerCase())
    const matchesRole = role === 'all' || person.role === role
    const matchesStatus =
      status === 'all' || (status === 'active' ? person.active : !person.active)
    return matchesQuery && matchesRole && matchesStatus
  })

  const reset = () => {
    setQuery('')
    setRole('all')
    setStatus('all')
  }

  return (
    <div className="space-y-4">
      <Toolbar
        ariaLabel="Filter people"
        actions={
          <>
            <Button variant="outline" size="sm" onClick={reset}>
              Reset
            </Button>
            <Button size="sm" onClick={() => toast.info(`Showing ${visible.length} people (demo).`)}>
              <Search className="size-4" />
              Search
            </Button>
          </>
        }
      >
        <ToolbarField grow="search">
          <div className="space-y-2">
            <Label htmlFor="toolbar-search">Search people</Label>
            <Input
              id="toolbar-search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Name or email"
            />
          </div>
        </ToolbarField>
        <ToolbarField grow="wide">
          <div className="space-y-2">
            <Label htmlFor="toolbar-role">Filter role</Label>
            <Select value={role} onValueChange={setRole}>
              <SelectTrigger id="toolbar-role">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Any role</SelectItem>
                <SelectItem value="admin">Admin</SelectItem>
                <SelectItem value="user">User</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </ToolbarField>
        <ToolbarField>
          <div className="space-y-2">
            <Label htmlFor="toolbar-status">Filter status</Label>
            <Select value={status} onValueChange={setStatus}>
              <SelectTrigger id="toolbar-status">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Any status</SelectItem>
                <SelectItem value="active">Active</SelectItem>
                <SelectItem value="disabled">Disabled</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </ToolbarField>
      </Toolbar>

      <p className="text-body text-text-muted">
        {visible.length} of {people.length} people shown
      </p>

      <ul className="divide-y rounded-md border">
        {visible.length === 0 ? (
          <li className="text-text-muted p-3 text-body">No people match these filters.</li>
        ) : (
          visible.map((person) => (
            <li key={person.id} className="flex flex-wrap items-center gap-3 p-3">
              <span className="text-body text-text min-w-0 flex-1 truncate font-medium">{person.name}</span>
              <span className="text-caption text-text-muted">{person.email}</span>
              <Badge variant={person.role === 'admin' ? 'default' : 'secondary'}>{person.role}</Badge>
              <Badge variant={person.active ? 'success' : 'destructive'}>
                {person.active ? 'Active' : 'Disabled'}
              </Badge>
            </li>
          ))
        )}
      </ul>
    </div>
  )
}

function FormSectionDemo() {
  return (
    <form
      className="max-w-2xl space-y-6"
      onSubmit={(event) => {
        event.preventDefault()
        toast.success('Profile saved (demo).')
      }}
    >
      <FormSection title="Identity" description="How this person appears in the console.">
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor="section-name">Display name</Label>
            <Input id="section-name" placeholder="Ada Lovelace" />
          </div>
          <div className="space-y-2">
            <Label htmlFor="section-email">Work email</Label>
            <Input id="section-email" type="email" placeholder="ada@example.com" />
          </div>
        </div>
        <div className="space-y-2">
          <Label htmlFor="section-bio">Bio</Label>
          <Textarea id="section-bio" rows={3} placeholder="A sentence about this person." />
        </div>
      </FormSection>

      <FormSection title="Attachment" description="The states a file control can be in.">
        <FileField
          id="section-file"
          name="attachment"
          label="Attachment"
          hint="PDF or PNG, up to 2 MB."
          accept=".pdf,.png"
          maxBytes={2 * 1024 * 1024}
        />
        <FileField
          name="disabled-attachment"
          label="Disabled example"
          hint="This field is read-only in this example."
          disabled
        />
        <FileField
          name="error-attachment"
          label="Error example"
          error="Choose a file before continuing."
        />
      </FormSection>

      <div className="flex justify-end gap-2">
        <Button type="button" variant="outline">
          Cancel
        </Button>
        <Button type="submit">Save profile</Button>
      </div>
    </form>
  )
}

function HelpTooltipDemo() {
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <Card>
        <CardHeader>
          <div className="flex items-center gap-2">
            <CardTitle className="text-h3">Monthly revenue</CardTitle>
            <HelpTooltip hint="Sum of payments received this calendar month, excluding refunds and tax." />
          </div>
          <CardDescription>Updated every 15 minutes.</CardDescription>
        </CardHeader>
        <CardContent>
          <p className="text-stat text-text tabular">$48,210</p>
          <p className="text-caption text-status-warning mt-1">stale 12m</p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <div className="flex items-center gap-2">
            <CardTitle className="text-h3">Conversion rate</CardTitle>
            <HelpTooltip
              hint="Completed checkouts divided by sessions that reached the checkout page."
              label="How conversion rate is calculated"
            />
          </div>
          <CardDescription>Last 7 days.</CardDescription>
        </CardHeader>
        <CardContent>
          <p className="text-stat text-text tabular">3.8%</p>
          <p className="text-caption text-text-muted mt-1">Peak 4.2% on 3 Nov</p>
        </CardContent>
      </Card>
    </div>
  )
}

function PaneBarDemo() {
  const [onlyActive, setOnlyActive] = useState(true)
  const members = [
    { id: 1, name: 'Ada Lovelace', active: true },
    { id: 2, name: 'Grace Hopper', active: true },
    { id: 3, name: 'Alan Turing', active: false },
  ]
  const shown = onlyActive ? members.filter((member) => member.active) : members

  return (
    <div className="overflow-hidden rounded-lg border">
      <div className="px-4">
        <PaneBar scope="Workspace members" count={`${shown.length} shown`}>
          <Label htmlFor="pane-only-active" className="text-body text-text-secondary">
            Only active
          </Label>
          <Switch id="pane-only-active" checked={onlyActive} onCheckedChange={setOnlyActive} />
        </PaneBar>
      </div>

      <ul className="divide-y">
        {shown.map((member) => (
          <li key={member.id} className="flex items-center justify-between gap-3 px-4 py-3">
            <span className="text-body text-text">{member.name}</span>
            <Badge variant={member.active ? 'success' : 'secondary'}>
              {member.active ? 'Active' : 'Inactive'}
            </Badge>
          </li>
        ))}
      </ul>

      <div className="px-4">
        <PaneBar placement="bottom" scope="Last synced" count="2 minutes ago" />
      </div>
    </div>
  )
}

function ReauthDemo() {
  const [open, setOpen] = useState(false)

  return (
    <>
      <Button variant="outline" onClick={() => setOpen(true)}>
        Change sign-in email
      </Button>
      <ReauthDialog
        open={open}
        onOpenChange={setOpen}
        reason="Changing the sign-in email changes how you log in. Enter your current password to continue."
        actionLabel="Change email"
        onConfirm={async (password) => {
          await new Promise((resolve) => setTimeout(resolve, 250))
          if (password !== 'password123') {
            throw new Error('That password is not correct. Check it and try again.')
          }
          toast.success('Email change confirmed (demo).')
        }}
      />
    </>
  )
}

const weeklySignups: ChartPoint[] = [
  { label: 'Mon', value: 24 },
  { label: 'Tue', value: 31 },
  { label: 'Wed', value: 28 },
  { label: 'Thu', value: 42 },
  { label: 'Fri', value: 38 },
  { label: 'Sat', value: 19 },
  { label: 'Sun', value: 22 },
]

const trendSignups: ChartPoint[] = Array.from({ length: 20 }, (_, index) => ({
  label: `W${index + 1}`,
  value: 180 + Math.round(Math.sin(index / 3) * 55) + index * 4,
}))

function ChartDemo() {
  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <div className="min-w-0 space-y-2">
        <p className="text-body text-text">Sign-ups per day</p>
        <Chart data={weeklySignups} label="Sign-ups per day" />
      </div>
      <div className="min-w-0 space-y-2">
        <p className="text-body text-text">Sign-ups per week — 20 points, so a line</p>
        <Chart data={trendSignups} label="Sign-ups per week" />
      </div>
    </div>
  )
}

const iconVocabulary = [
  { concept: 'Dashboard', icon: LayoutDashboard },
  { concept: 'Player / user', icon: User },
  { concept: 'Users', icon: Users },
  { concept: 'Ban', icon: Ban },
  { concept: 'Currency', icon: Coins },
  { concept: 'Inventory', icon: Package },
  { concept: 'Story', icon: BookOpen },
  { concept: 'Mission', icon: Target },
  { concept: 'Battlepass', icon: Ticket },
  { concept: 'Event', icon: CalendarDays },
  { concept: 'Present', icon: Gift },
  { concept: 'Audit', icon: History },
  { concept: 'Access key', icon: KeyRound },
  { concept: 'Settings', icon: Settings },
  { concept: 'Stale / warning', icon: TriangleAlert },
  { concept: 'Unavailable', icon: Unplug },
  { concept: 'Admin', icon: ShieldCheck },
  { concept: 'Components', icon: Palette },
  { concept: 'Patterns', icon: Puzzle },
]

function IconsDemo() {
  return (
    <div className="space-y-6">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {iconVocabulary.map(({ concept, icon: Icon }) => (
          <div key={concept} className="flex items-center gap-3 rounded-md border p-3">
            <Icon className="text-text-secondary size-5 shrink-0" aria-hidden="true" />
            <div className="min-w-0">
              <p className="text-body text-text">{concept}</p>
              <p className="text-caption text-text-muted">lucide-react</p>
            </div>
          </div>
        ))}
      </div>

      <Row label="Sizes">
        <span className="text-text-secondary flex items-center gap-2">
          <User className="size-4" aria-hidden="true" />
          16px
        </span>
        <span className="text-text-secondary flex items-center gap-2">
          <User className="size-[18px]" aria-hidden="true" />
          18px
        </span>
        <span className="text-text-secondary flex items-center gap-2">
          <User className="size-5" aria-hidden="true" />
          20px
        </span>
      </Row>

      <p className="text-caption text-text-muted">
        An icon is never the only label. Every icon above sits beside a word; an icon-only control carries an
        <code> aria-label</code> and, in the rail, a tooltip.
      </p>
    </div>
  )
}

export function ComponentsPage() {
  useDocumentTitle('Components')
  const form = useForm<DemoForm>({
    resolver: zodResolver(demoSchema),
    defaultValues: { name: '', email: '' },
  })

  const [date, setDate] = useState<string>('')
  const [accepted, setAccepted] = useState(false)
  const [plan, setPlan] = useState('pro')
  const [notifications, setNotifications] = useState(true)
  const [align, setAlign] = useState('left')
  const [volume, setVolume] = useState([40])
  const [priceRange, setPriceRange] = useState([20, 80])
  const [page, setPage] = useState(2)
  const [collapsibleOpen, setCollapsibleOpen] = useState(false)
  const [commandOpen, setCommandOpen] = useState(false)
  const [framework, setFramework] = useState('')
  const [step, setStep] = useState(1)

  const submit = useMutation({
    mutationFn: async (values: DemoForm) => {
      // Simulated save so the demo needs no backend.
      await new Promise((r) => setTimeout(r, 600))
      return values
    },
    onSuccess: (values) => toast.success(`Saved “${values.name}”.`),
  })

  return (
    <TooltipProvider delayDuration={200}>
      <div className="space-y-6">
        <PageHeader
          title="Components"
          subtitle={
            <>
              The starter's design tokens, UI primitives and states — a living style guide. The contract
              behind it is <code>docs/Design-System.md</code>.
            </>
          }
        />

        {/* Typography */}
        <Section
          title="Typography"
          description="The token scale, display down to micro. Body is 14/22 — this is a data-dense console, not prose."
        >
          <div className="space-y-3">
            <p className="text-display text-text">Display / text-display</p>
            <p className="text-h1 text-text">Page title / text-h1</p>
            <p className="text-h2 text-text">Section title / text-h2</p>
            <p className="text-h3 text-text">Card title / text-h3</p>
            <p className="text-h4 text-text">Subsection / text-h4</p>
            <p className="text-body-lg text-text">Prose / text-body-lg</p>
            <p className="text-body text-text">Body / text-body — the default 14/22</p>
            <p className="text-body text-text-secondary">Secondary body / text-text-secondary</p>
            <p className="text-body text-text-muted">Muted body / text-text-muted — helper text, timestamps</p>
            <p className="text-caption text-text-muted">Caption / text-caption — table captions and metadata</p>
            <p className="text-micro text-text-muted uppercase">Micro / text-micro — eyebrows only</p>
            <p className="text-stat tabular text-text">1,204 / text-stat</p>
            <p className="text-body text-destructive">Error text / text-destructive</p>
          </div>
        </Section>

        {/* Design tokens */}
        <Section
          title="Design tokens"
          description="The layer behind every primitive: surfaces, text, borders, accent roles, status and elevation. Change a value in web/src/index.css and this whole page follows — no component edits."
        >
          <div className="space-y-8">
            <div className="space-y-3">
              <Eyebrow>Surfaces</Eyebrow>
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <Swatch className="bg-surface" label="bg-surface" note="Page background" />
                <Swatch className="bg-surface-raised" label="bg-surface-raised" note="Cards, sidebar, topbar" />
                <Swatch className="bg-surface-sunken" label="bg-surface-sunken" note="Wells, table header" />
                <Swatch className="bg-surface-hover" label="bg-surface-hover" note="Row and item hover" />
              </div>
            </div>

            <div className="space-y-3">
              <Eyebrow>Text</Eyebrow>
              <div className="grid gap-4 sm:grid-cols-3">
                <div className="border-border bg-surface-raised rounded-md border p-3">
                  <p className="text-body text-text">text-text</p>
                  <p className="text-caption text-text-muted">Headings and primary content</p>
                </div>
                <div className="border-border bg-surface-raised rounded-md border p-3">
                  <p className="text-body text-text-secondary">text-text-secondary</p>
                  <p className="text-caption text-text-muted">Labels and secondary metadata</p>
                </div>
                <div className="border-border bg-surface-raised rounded-md border p-3">
                  <p className="text-body text-text-muted">text-text-muted</p>
                  <p className="text-caption text-text-muted">Placeholders and timestamps</p>
                </div>
              </div>
            </div>

            <div className="space-y-3">
              <Eyebrow>Borders</Eyebrow>
              <div className="grid gap-4 sm:grid-cols-3">
                <div className="border-border rounded-md border-2 p-3">
                  <p className="text-caption text-text-muted">border-border — cards, panels</p>
                </div>
                <div className="border-border-strong rounded-md border-2 p-3">
                  <p className="text-caption text-text-muted">border-border-strong — inputs, controls</p>
                </div>
                <div className="border-divider rounded-md border-2 p-3">
                  <p className="text-caption text-text-muted">border-divider — table rows, rules</p>
                </div>
              </div>
            </div>

            <div className="space-y-3">
              <Eyebrow>Accent — three roles, one hue</Eyebrow>
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <div className="border-border bg-surface-raised rounded-md border p-3">
                  <div className="bg-accent-decor mb-2 h-6 rounded-sm" />
                  <p className="text-body text-text">bg-accent-decor</p>
                  <p className="text-caption text-text-muted">Decorative only — never text</p>
                </div>
                <div className="border-border bg-surface-raised rounded-md border p-3">
                  <div className="bg-accent-fill text-on-accent mb-2 grid h-6 place-items-center rounded-sm text-caption">
                    Aa
                  </div>
                  <p className="text-body text-text">bg-accent-fill</p>
                  <p className="text-caption text-text-muted">Filled surface, text-on-accent</p>
                </div>
                <div className="border-border bg-surface-raised rounded-md border p-3">
                  <div className="bg-surface mb-2 flex h-6 items-center rounded-sm">
                    <span className="text-accent-text text-body">Aa</span>
                  </div>
                  <p className="text-body text-text">text-accent-text</p>
                  <p className="text-caption text-text-muted">Links and accent text</p>
                </div>
                <div className="border-border bg-surface-raised rounded-md border p-3">
                  <div className="border-accent-border bg-accent-subtle mb-2 h-6 rounded-sm border" />
                  <p className="text-body text-text">bg-accent-subtle</p>
                  <p className="text-caption text-text-muted">Selected rows, active nav</p>
                </div>
              </div>
              <p className="text-caption text-text-muted">
                All brand values live in one block at the top of <code>web/src/index.css</code>, headed
                “swap these values for your brand”.
              </p>
            </div>

            <div className="space-y-3">
              <Eyebrow>Status triples</Eyebrow>
              <div className="flex flex-wrap gap-2">
                <span className="border-status-success-border bg-status-success-surface text-status-success rounded-pill border px-2.5 py-0.5 text-caption">
                  success
                </span>
                <span className="border-status-warning-border bg-status-warning-surface text-status-warning rounded-pill border px-2.5 py-0.5 text-caption">
                  warning
                </span>
                <span className="border-status-info-border bg-status-info-surface text-status-info rounded-pill border px-2.5 py-0.5 text-caption">
                  info
                </span>
                <span className="border-status-danger-border bg-status-danger-surface text-status-danger rounded-pill border px-2.5 py-0.5 text-caption">
                  danger
                </span>
                <span className="bg-destructive-fill text-destructive-foreground rounded-pill px-2.5 py-0.5 text-caption">
                  danger-fill
                </span>
              </div>
              <p className="text-caption text-text-muted">
                Each status is a triple — foreground, tinted surface, outline. The danger pill uses the
                text role; the solid chip uses the separate fill role, because no single red clears AA in
                both jobs.
              </p>
            </div>

            <div className="space-y-3">
              <Eyebrow>Elevation — two levels</Eyebrow>
              <div className="grid gap-4 sm:grid-cols-3">
                <div className="border-border bg-surface-raised shadow-raised-sm rounded-lg border p-4">
                  <p className="text-body text-text">shadow-raised-sm</p>
                  <p className="text-caption text-text-muted">Topbar, inline controls</p>
                </div>
                <div className="border-border bg-surface-raised shadow-raised rounded-lg border p-4">
                  <p className="text-body text-text">shadow-raised</p>
                  <p className="text-caption text-text-muted">Cards, tiles, sidebar</p>
                </div>
                <div className="border-border bg-surface-raised shadow-float rounded-lg border p-4">
                  <p className="text-body text-text">shadow-float</p>
                  <p className="text-caption text-text-muted">Dropdowns, modals, toasts</p>
                </div>
              </div>
              <p className="text-caption text-text-muted">
                <code>shadow-sm</code>, <code>shadow-md</code> and <code>shadow-lg</code> are re-pointed
                onto these, so existing primitives gained the system's elevation without an edit.
              </p>
            </div>

            <div className="space-y-3">
              <Eyebrow>Radius</Eyebrow>
              <div className="flex flex-wrap items-end gap-3">
                <div className="border-border bg-surface-sunken rounded-sm border px-3 py-2">
                  <span className="text-caption text-text-muted">rounded-sm · 6px</span>
                </div>
                <div className="border-border bg-surface-sunken rounded-md border px-3 py-2">
                  <span className="text-caption text-text-muted">rounded-md · 10px</span>
                </div>
                <div className="border-border bg-surface-sunken rounded-lg border px-3 py-2">
                  <span className="text-caption text-text-muted">rounded-lg · 14px</span>
                </div>
                <div className="border-border bg-surface-sunken rounded-pill border px-3 py-2">
                  <span className="text-caption text-text-muted">rounded-pill</span>
                </div>
              </div>
            </div>
          </div>
        </Section>

        {/* Buttons */}
        <Section title="Buttons" description="Variants and sizes; every state an interactive element can be in.">
          <div className="space-y-4">
            <Row label="Variants">
              <Button>Default</Button>
              <Button variant="secondary">Secondary</Button>
              <Button variant="outline">Outline</Button>
              <Button variant="ghost">Ghost</Button>
              <Button variant="destructive">Destructive</Button>
              <Button variant="link">Link</Button>
            </Row>
            <Row label="Sizes">
              <Button size="sm">Small</Button>
              <Button size="default">Default</Button>
              <Button size="lg">Large</Button>
              <Button size="icon" aria-label="Icon example">
                <Info className="size-4" />
              </Button>
            </Row>
            <Row label="States">
              <Button disabled>Disabled</Button>
              <Button disabled variant="outline">
                Disabled outline
              </Button>
              <Button>
                <Loader2 className="size-4 animate-spin" />
                Loading
              </Button>
            </Row>
            <Row label="With icon">
              <Button variant="destructive">
                <Trash2 className="size-4" />
                Delete
              </Button>
            </Row>
          </div>
        </Section>

        {/* Badges */}
        <Section title="Badges" description="Status chips used in tables and headers.">
          <Row>
            <Badge>Default</Badge>
            <Badge variant="secondary">Secondary</Badge>
            <Badge variant="outline">Outline</Badge>
            <Badge variant="success">
              <CheckCircle2 />
              Active
            </Badge>
            <Badge variant="warning">
              <AlertTriangle />
              Pending
            </Badge>
            <Badge variant="info">
              <Info />
              New
            </Badge>
            <Badge variant="destructive">Disabled</Badge>
          </Row>
        </Section>

        {/* Alerts */}
        <Section title="Alerts" description="Inline messages for information, success, warning and error.">
          <div className="space-y-3">
            <Alert>
              <Info className="size-4" />
              <div>
                <AlertTitle>Heads up</AlertTitle>
                <AlertDescription>Neutral information the user should notice but need not act on.</AlertDescription>
              </div>
            </Alert>
            <Alert variant="success">
              <CheckCircle2 className="size-4" />
              <div>
                <AlertTitle>Saved</AlertTitle>
                <AlertDescription>Your changes were stored successfully.</AlertDescription>
              </div>
            </Alert>
            <Alert variant="warning">
              <AlertTriangle className="size-4" />
              <div>
                <AlertTitle>Check your input</AlertTitle>
                <AlertDescription>Some fields look incomplete — review them before continuing.</AlertDescription>
              </div>
            </Alert>
            <Alert variant="info">
              <Info className="size-4" />
              <div>
                <AlertTitle>New version available</AlertTitle>
                <AlertDescription>Reload to pick up the latest release.</AlertDescription>
              </div>
            </Alert>
            <Alert variant="destructive">
              <AlertCircle className="size-4" />
              <div>
                <AlertTitle>Something went wrong</AlertTitle>
                <AlertDescription>We could not reach the server. Try again in a moment.</AlertDescription>
              </div>
            </Alert>
          </div>
        </Section>

        {/* Inputs & form states */}
        <Section title="Inputs & form states" description="Filled, focused, error and disabled states with helper text.">
          <form className="grid max-w-lg gap-4" onSubmit={form.handleSubmit((v) => submit.mutate(v))} noValidate>
            <div className="space-y-2">
              <Label htmlFor="demo-name">Name</Label>
              <Input id="demo-name" placeholder="Jane Doe" {...form.register('name')} />
              {form.formState.errors.name ? (
                <p className="text-destructive text-sm">{form.formState.errors.name.message}</p>
              ) : (
                <p className="text-muted-foreground text-xs">Helper text: your display name.</p>
              )}
            </div>
            <div className="space-y-2">
              <Label htmlFor="demo-email">Email</Label>
              <Input id="demo-email" type="email" placeholder="jane@example.com" {...form.register('email')} />
              {form.formState.errors.email && (
                <p className="text-destructive text-sm">{form.formState.errors.email.message}</p>
              )}
            </div>
            <div className="space-y-2">
              <Label htmlFor="demo-notes">Notes</Label>
              <Textarea id="demo-notes" placeholder="Free-form, multi-line input." rows={3} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="demo-disabled">Disabled input</Label>
              <Input id="demo-disabled" disabled placeholder="Not editable" />
            </div>
            <Button type="submit" className="w-fit" disabled={submit.isPending}>
              {submit.isPending && <Loader2 className="size-4 animate-spin" />}
              Submit demo form
            </Button>
          </form>
        </Section>

        {/* Selection controls */}
        <Section title="Checkbox, radio & switch" description="Boolean, single-choice and toggle controls.">
          <Grid gap="gap-6">
            <GridItem span={{ base: 12, md: 4 }}>
              <p className="mb-3 text-sm font-medium">Checkbox</p>
              <div className="space-y-3">
                <div className="flex items-center gap-2">
                  <Checkbox
                    id="demo-terms"
                    checked={accepted}
                    onCheckedChange={(v) => setAccepted(v === true)}
                  />
                  <Label htmlFor="demo-terms" className="cursor-pointer">
                    I accept the terms
                  </Label>
                </div>
                <div className="flex items-center gap-2">
                  <Checkbox id="demo-checked" defaultChecked />
                  <Label htmlFor="demo-checked" className="cursor-pointer">
                    Pre-checked
                  </Label>
                </div>
                <div className="flex items-center gap-2">
                  <Checkbox id="demo-check-disabled" disabled />
                  <Label htmlFor="demo-check-disabled" className="text-muted-foreground cursor-not-allowed">
                    Disabled
                  </Label>
                </div>
                <p className="text-muted-foreground text-xs">
                  State: {accepted ? 'accepted' : 'not accepted'}
                </p>
              </div>
            </GridItem>

            <GridItem span={{ base: 12, md: 4 }}>
              <p className="mb-3 text-sm font-medium">Radio group</p>
              <RadioGroup value={plan} onValueChange={setPlan}>
                <div className="flex items-center gap-2">
                  <RadioGroupItem value="free" id="plan-free" />
                  <Label htmlFor="plan-free" className="cursor-pointer">
                    Free
                  </Label>
                </div>
                <div className="flex items-center gap-2">
                  <RadioGroupItem value="pro" id="plan-pro" />
                  <Label htmlFor="plan-pro" className="cursor-pointer">
                    Pro
                  </Label>
                </div>
                <div className="flex items-center gap-2">
                  <RadioGroupItem value="team" id="plan-team" />
                  <Label htmlFor="plan-team" className="cursor-pointer">
                    Team
                  </Label>
                </div>
              </RadioGroup>
              <p className="text-muted-foreground mt-3 text-xs">Selected: {plan}</p>
            </GridItem>

            <GridItem span={{ base: 12, md: 4 }}>
              <p className="mb-3 text-sm font-medium">Switch</p>
              <div className="flex items-center justify-between rounded-md border p-3">
                <Label htmlFor="demo-notify" className="cursor-pointer">
                  Email notifications
                </Label>
                <Switch id="demo-notify" checked={notifications} onCheckedChange={setNotifications} />
              </div>
              <p className="text-muted-foreground mt-3 text-xs">
                {notifications ? 'Notifications on' : 'Notifications off'}
              </p>
            </GridItem>
          </Grid>
        </Section>

        {/* Select & date picker */}
        <Section title="Select & date picker" description="Dropdown selection and a popover-hosted date input.">
          <Grid gap="gap-4">
            <GridItem span={{ base: 12, sm: 6 }}>
              <div className="space-y-2">
                <Label htmlFor="demo-select">Role</Label>
                <Select defaultValue="user">
                  <SelectTrigger id="demo-select">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="user">User</SelectItem>
                    <SelectItem value="admin">Admin</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </GridItem>
            <GridItem span={{ base: 12, sm: 6 }}>
              <div className="space-y-2">
                <Label htmlFor="demo-select-disabled">Disabled</Label>
                <Select defaultValue="user" disabled>
                  <SelectTrigger id="demo-select-disabled">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="user">User</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </GridItem>
            <GridItem span={{ base: 12, sm: 6 }}>
              <div className="space-y-2">
                <Label>Date</Label>
                <DatePicker value={date} onChange={setDate} />
                <p className="text-muted-foreground text-xs">Selected: {date || '—'}</p>
              </div>
            </GridItem>
          </Grid>
        </Section>

        {/* Overlays */}
        <Section title="Tooltip & popover" description="Lightweight overlays for hints and small content panels.">
          <Row>
            <Tooltip>
              <TooltipTrigger asChild>
                <Button variant="outline">Hover me</Button>
              </TooltipTrigger>
              <TooltipContent>Tooltips appear on hover and focus.</TooltipContent>
            </Tooltip>

            <Tooltip>
              <TooltipTrigger asChild>
                <Button variant="ghost" size="icon" aria-label="Notifications">
                  <Bell className="size-4" />
                </Button>
              </TooltipTrigger>
              <TooltipContent side="bottom">Notifications</TooltipContent>
            </Tooltip>

            <Popover>
              <PopoverTrigger asChild>
                <Button variant="outline">Open popover</Button>
              </PopoverTrigger>
              <PopoverContent className="w-64">
                <div className="space-y-2">
                  <p className="text-sm font-medium">Popover content</p>
                  <p className="text-muted-foreground text-xs">
                    Popovers hold richer content than a tooltip and stay open until dismissed.
                  </p>
                  <Button size="sm" className="w-full" onClick={() => toast.info('Action from popover.')}>
                    Do something
                  </Button>
                </div>
              </PopoverContent>
            </Popover>
          </Row>
        </Section>

        {/* Tabs */}
        <Section title="Tabs" description="Keyboard-navigable panels for grouping related content.">
          <Tabs defaultValue="overview">
            <TabsList>
              <TabsTrigger value="overview">Overview</TabsTrigger>
              <TabsTrigger value="activity">Activity</TabsTrigger>
              <TabsTrigger value="settings">Settings</TabsTrigger>
            </TabsList>
            <TabsContent value="overview" className="text-muted-foreground text-sm">
              A summary of the record. Each panel mounts only when active.
            </TabsContent>
            <TabsContent value="activity" className="text-muted-foreground text-sm">
              A timeline of recent changes would live here.
            </TabsContent>
            <TabsContent value="settings" className="text-muted-foreground text-sm">
              Configuration options for the record.
            </TabsContent>
          </Tabs>
        </Section>

        {/* Accordion */}
        <Section title="Accordion" description="Collapsible sections, single or multiple open at once.">
          <Accordion type="single" collapsible className="w-full">
            <AccordionItem value="item-1">
              <AccordionTrigger>What is this boilerplate?</AccordionTrigger>
              <AccordionContent>
                A Go API and a React SPA shipped as one binary, with auth, users CRUD and a design system.
              </AccordionContent>
            </AccordionItem>
            <AccordionItem value="item-2">
              <AccordionTrigger>How is the SPA served?</AccordionTrigger>
              <AccordionContent>
                The Vite build is embedded with <code>go:embed</code> and served from the same origin as the API.
              </AccordionContent>
            </AccordionItem>
            <AccordionItem value="item-3">
              <AccordionTrigger>Where do I add a new page?</AccordionTrigger>
              <AccordionContent>
                Create a component under <code>src/pages</code>, then register a route in <code>main.tsx</code>.
              </AccordionContent>
            </AccordionItem>
          </Accordion>
        </Section>

        {/* Toggles */}
        <Section title="Toggle & toggle group" description="Pressable buttons for formatting-style controls.">
          <div className="space-y-4">
            <Row label="Toggle">
              <Toggle aria-label="Star">
                <Star className="size-4" />
              </Toggle>
              <Toggle variant="outline" aria-label="Bold">
                <Bold className="size-4" />
              </Toggle>
              <Toggle variant="outline" defaultPressed aria-label="Italic">
                <Italic className="size-4" />
              </Toggle>
            </Row>
            <Row label="Group">
              <ToggleGroup type="single" value={align} onValueChange={(v) => v && setAlign(v)} variant="outline">
                <ToggleGroupItem value="left" aria-label="Align left">
                  <AlignLeft className="size-4" />
                </ToggleGroupItem>
                <ToggleGroupItem value="center" aria-label="Align center">
                  <AlignCenter className="size-4" />
                </ToggleGroupItem>
                <ToggleGroupItem value="right" aria-label="Align right">
                  <AlignRight className="size-4" />
                </ToggleGroupItem>
              </ToggleGroup>
            </Row>
            <Row label="Multiple">
              <ToggleGroup type="multiple" variant="outline">
                <ToggleGroupItem value="bold" aria-label="Bold">
                  <Bold className="size-4" />
                </ToggleGroupItem>
                <ToggleGroupItem value="italic" aria-label="Italic">
                  <Italic className="size-4" />
                </ToggleGroupItem>
                <ToggleGroupItem value="underline" aria-label="Underline">
                  <Underline className="size-4" />
                </ToggleGroupItem>
              </ToggleGroup>
            </Row>
          </div>
        </Section>

        {/* Avatar, progress, separator */}
        <Section title="Avatar, progress & separator" description="Identity, completion and section dividers.">
          <div className="space-y-6">
            <Row label="Avatar">
              <Avatar>
                <AvatarFallback>AL</AvatarFallback>
              </Avatar>
              <Avatar>
                <AvatarFallback>GH</AvatarFallback>
              </Avatar>
              <Avatar className="size-12">
                <AvatarFallback>AT</AvatarFallback>
              </Avatar>
            </Row>
            <div className="space-y-2">
              <p className="text-sm font-medium">Progress</p>
              <Progress value={35} />
              <Progress value={72} />
              <Progress value={100} />
            </div>
            <div className="space-y-2">
              <p className="text-sm font-medium">Separator</p>
              <p className="text-muted-foreground text-sm">Above the rule</p>
              <Separator />
              <p className="text-muted-foreground text-sm">Below the rule</p>
            </div>
          </div>
        </Section>

        {/* Grid system */}
        <Section
          title="Responsive grid"
          description="A 12-column grid. Spans accept a number (1–12) or a per-breakpoint object: base, sm, md, lg, xl."
        >
          <div className="space-y-6">
            <div>
              <p className="text-muted-foreground mb-2 text-sm">12 equal columns — span=1</p>
              <Grid gap="gap-2">
                {Array.from({ length: 12 }).map((_, i) => (
                  <GridItem key={i} span={1}>
                    <div className="bg-muted text-muted-foreground rounded px-1 py-2 text-center text-xs">1</div>
                  </GridItem>
                ))}
              </Grid>
            </div>

            <div>
              <p className="text-muted-foreground mb-2 text-sm">
                Common layouts — 12 / 6+6 / 4+4+4 / 8+4
              </p>
              <div className="space-y-2">
                <Grid gap="gap-2">
                  <GridItem span={12}>
                    <div className="bg-accent-subtle text-accent-text text-caption rounded py-2 text-center">12</div>
                  </GridItem>
                </Grid>
                <Grid gap="gap-2">
                  <GridItem span={6}>
                    <div className="bg-accent-subtle text-accent-text text-caption rounded py-2 text-center">6</div>
                  </GridItem>
                  <GridItem span={6}>
                    <div className="bg-accent-subtle text-accent-text text-caption rounded py-2 text-center">6</div>
                  </GridItem>
                </Grid>
                <Grid gap="gap-2">
                  <GridItem span={4}>
                    <div className="bg-accent-subtle text-accent-text text-caption rounded py-2 text-center">4</div>
                  </GridItem>
                  <GridItem span={4}>
                    <div className="bg-accent-subtle text-accent-text text-caption rounded py-2 text-center">4</div>
                  </GridItem>
                  <GridItem span={4}>
                    <div className="bg-accent-subtle text-accent-text text-caption rounded py-2 text-center">4</div>
                  </GridItem>
                </Grid>
                <Grid gap="gap-2">
                  <GridItem span={8}>
                    <div className="bg-accent-subtle text-accent-text text-caption rounded py-2 text-center">8</div>
                  </GridItem>
                  <GridItem span={4}>
                    <div className="bg-accent-subtle text-accent-text text-caption rounded py-2 text-center">4</div>
                  </GridItem>
                </Grid>
              </div>
            </div>

            <div>
              <p className="text-muted-foreground mb-2 text-sm">
                Responsive — full width on mobile, halves at md, thirds at lg. Resize the window.
              </p>
              <Grid gap="gap-2">
                {['A', 'B', 'C', 'D', 'E', 'F'].map((label) => (
                  <GridItem key={label} span={{ base: 12, md: 6, lg: 4 }}>
                    <div className="bg-accent-subtle text-accent-text text-caption rounded py-4 text-center">
                      {label} · base 12 / md 6 / lg 4
                    </div>
                  </GridItem>
                ))}
              </Grid>
            </div>
          </div>
        </Section>

        {/* Cards */}
        <Section title="Cards" description="The container primitive for panels and dialog content.">
          <Grid gap="gap-4">
            <GridItem span={{ base: 12, sm: 6 }}>
              <Card>
                <CardHeader>
                  <CardDescription>Card with header</CardDescription>
                  <CardTitle className="text-base">Monthly users</CardTitle>
                </CardHeader>
                <CardContent className="text-muted-foreground text-sm">1,204 (+12% vs last month)</CardContent>
              </Card>
            </GridItem>
            <GridItem span={{ base: 12, sm: 6 }}>
              <Card>
                <CardHeader>
                  <CardDescription>Empty card</CardDescription>
                  <CardTitle className="text-base">Nothing here yet</CardTitle>
                </CardHeader>
                <CardContent className="text-muted-foreground text-sm">
                  Cards render fine with minimal content.
                </CardContent>
              </Card>
            </GridItem>
          </Grid>
        </Section>

        {/* Table with working edit */}
        <Section
          title="Table with edit dialog"
          description="The Edit action opens a controlled dialog pre-filled with the row's values."
        >
          <EditableTable />
        </Section>

        {/* Data table */}
        <Section
          title="Data table"
          description="Sortable, filterable, selectable, paginated — with a column-visibility menu and bulk actions. Click a header to sort; use the checkboxes to select."
        >
          <DataTableDemo />
        </Section>

        {/* Combobox & command palette */}
        <Section
          title="Combobox & command palette"
          description="A searchable select, plus a ⌘K-style command overlay."
        >
          <div className="space-y-4">
            <div className="max-w-sm space-y-2">
              <Label htmlFor="demo-combobox">Framework</Label>
              <Combobox
                id="demo-combobox"
                value={framework}
                onChange={setFramework}
                placeholder="Pick a framework…"
                searchPlaceholder="Search frameworks…"
                options={[
                  { value: 'react', label: 'React', keywords: 'jsx spa' },
                  { value: 'vue', label: 'Vue', keywords: 'spa' },
                  { value: 'svelte', label: 'Svelte' },
                  { value: 'angular', label: 'Angular' },
                  { value: 'solid', label: 'Solid' },
                  { value: 'qwik', label: 'Qwik' },
                ]}
              />
              <p className="text-muted-foreground text-xs">Selected: {framework || '—'}</p>
            </div>

            <Row label="Command">
              <Button variant="outline" onClick={() => setCommandOpen(true)}>
                Open command palette
              </Button>
              <span className="text-muted-foreground text-xs">
                (or press <kbd className="bg-muted rounded border px-1.5 py-0.5 text-xs">⌘K</kbd>)
              </span>
            </Row>

            <CommandDialog open={commandOpen} onOpenChange={setCommandOpen}>
              <CommandInput placeholder="Type a command or search…" />
              <CommandList>
                <CommandEmpty>No results found.</CommandEmpty>
                <CommandGroup heading="Navigation">
                  <CommandItem onSelect={() => setCommandOpen(false)}>
                    Dashboard
                    <CommandShortcut>⌘D</CommandShortcut>
                  </CommandItem>
                  <CommandItem onSelect={() => setCommandOpen(false)}>
                    Users
                    <CommandShortcut>⌘U</CommandShortcut>
                  </CommandItem>
                  <CommandItem onSelect={() => setCommandOpen(false)}>
                    Components
                  </CommandItem>
                </CommandGroup>
                <CommandGroup heading="Actions">
                  <CommandItem onSelect={() => { setCommandOpen(false); toast.success('Invite sent (demo).') }}>
                    Invite user
                  </CommandItem>
                  <CommandItem onSelect={() => { setCommandOpen(false); toast.info('Theme toggled (demo).') }}>
                    Toggle theme
                  </CommandItem>
                </CommandGroup>
              </CommandList>
            </CommandDialog>
          </div>
        </Section>

        {/* Breadcrumb & pagination */}
        <Section title="Breadcrumb & pagination" description="Wayfinding above a page, and paging below a list.">
          <div className="space-y-6">
            <div className="space-y-2">
              <p className="text-muted-foreground text-sm">Breadcrumb</p>
              <Breadcrumb>
                <BreadcrumbList>
                  <BreadcrumbItem>
                    <BreadcrumbLink href="#">Home</BreadcrumbLink>
                  </BreadcrumbItem>
                  <BreadcrumbSeparator />
                  <BreadcrumbItem>
                    <BreadcrumbLink href="#">Settings</BreadcrumbLink>
                  </BreadcrumbItem>
                  <BreadcrumbSeparator />
                  <BreadcrumbItem>
                    <BreadcrumbPage>Profile</BreadcrumbPage>
                  </BreadcrumbItem>
                </BreadcrumbList>
              </Breadcrumb>
            </div>

            <div className="space-y-2">
              <p className="text-muted-foreground text-sm">Pagination — selected page {page}</p>
              <Pagination>
                <PaginationContent>
                  <PaginationItem>
                    <PaginationPrevious onClick={() => setPage((p) => Math.max(1, p - 1))} />
                  </PaginationItem>
                  {[1, 2, 3].map((n) => (
                    <PaginationItem key={n}>
                      <PaginationLink isActive={page === n} onClick={() => setPage(n)}>
                        {n}
                      </PaginationLink>
                    </PaginationItem>
                  ))}
                  <PaginationItem>
                    <PaginationEllipsis />
                  </PaginationItem>
                  <PaginationItem>
                    <PaginationLink isActive={page === 12} onClick={() => setPage(12)}>
                      12
                    </PaginationLink>
                  </PaginationItem>
                  <PaginationItem>
                    <PaginationNext onClick={() => setPage((p) => Math.min(12, p + 1))} />
                  </PaginationItem>
                </PaginationContent>
              </Pagination>
            </div>
          </div>
        </Section>

        {/* List & descriptions */}
        <Section title="List & descriptions" description="Vertical item rows for feeds and settings, and key/value detail pairs.">
          <Grid gap="gap-6">
            <GridItem span={{ base: 12, md: 6 }}>
              <div className="space-y-3">
                <p className="text-sm font-medium">List</p>
                <List>
                  {[
                    { name: 'Ada Lovelace', email: 'ada@example.com', role: 'Owner' },
                    { name: 'Grace Hopper', email: 'grace@example.com', role: 'Admin' },
                    { name: 'Alan Turing', email: 'alan@example.com', role: 'Member' },
                  ].map((person, i) => (
                    <ListItem key={person.email} selected={i === 1}>
                      <ListItemLeading>
                        <Avatar className="size-9">
                          <AvatarFallback>{person.name.split(' ').map((w) => w[0]).join('')}</AvatarFallback>
                        </Avatar>
                      </ListItemLeading>
                      <ListItemContent>
                        <ListItemTitle>{person.name}</ListItemTitle>
                        <ListItemDescription>{person.email}</ListItemDescription>
                      </ListItemContent>
                      <ListItemTrailing>
                        <Badge variant="secondary">{person.role}</Badge>
                      </ListItemTrailing>
                    </ListItem>
                  ))}
                </List>
              </div>
            </GridItem>

            <GridItem span={{ base: 12, md: 6 }}>
              <div className="space-y-3">
                <p className="text-sm font-medium">Descriptions</p>
                <Descriptions columns={2}>
                  <DescriptionItem>
                    <DescriptionTerm>Name</DescriptionTerm>
                    <DescriptionDetail>Ada Lovelace</DescriptionDetail>
                  </DescriptionItem>
                  <DescriptionItem>
                    <DescriptionTerm>Role</DescriptionTerm>
                    <DescriptionDetail>Admin</DescriptionDetail>
                  </DescriptionItem>
                  <DescriptionItem>
                    <DescriptionTerm>Email</DescriptionTerm>
                    <DescriptionDetail>ada@example.com</DescriptionDetail>
                  </DescriptionItem>
                  <DescriptionItem>
                    <DescriptionTerm>Joined</DescriptionTerm>
                    <DescriptionDetail>2026-01-14</DescriptionDetail>
                  </DescriptionItem>
                  <DescriptionItem>
                    <DescriptionTerm>Status</DescriptionTerm>
                    <DescriptionDetail>
                      <Badge variant="success">Active</Badge>
                    </DescriptionDetail>
                  </DescriptionItem>
                  <DescriptionItem>
                    <DescriptionTerm>Last seen</DescriptionTerm>
                    <DescriptionDetail>2 hours ago</DescriptionDetail>
                  </DescriptionItem>
                </Descriptions>
              </div>
            </GridItem>
          </Grid>
        </Section>

        {/* Stats & timeline */}
        <Section title="Stats & timeline" description="Dashboard metric tiles and an activity history.">
          <div className="space-y-6">
            <StatGroup>
              <Stat label="Total users" value="1,204" delta={12} hint="vs last month" icon={Bell} />
              <Stat label="Active sessions" value="318" delta={-4.5} hint="vs last week" />
              <Stat label="Uptime" value="99.98%" hint="last 30 days" />
            </StatGroup>

            <div className="space-y-3">
              <p className="text-sm font-medium">Timeline</p>
              <Timeline>
                <TimelineItem variant="success" icon={<CheckCircle2 />}>
                  <TimelineTitle>Deployment succeeded</TimelineTitle>
                  <TimelineTime>Today at 09:41</TimelineTime>
                  <TimelineDescription>Version 1.4.0 rolled out to production.</TimelineDescription>
                </TimelineItem>
                <TimelineItem variant="primary">
                  <TimelineTitle>Grace Hopper joined</TimelineTitle>
                  <TimelineTime>Yesterday at 16:02</TimelineTime>
                </TimelineItem>
                <TimelineItem variant="warning" icon={<AlertTriangle />}>
                  <TimelineTitle>Certificate expiring</TimelineTitle>
                  <TimelineTime>Yesterday at 08:00</TimelineTime>
                  <TimelineDescription>Renew within 14 days to avoid downtime.</TimelineDescription>
                </TimelineItem>
                <TimelineItem variant="info" icon={<Info />}>
                  <TimelineTitle>Version 1.4.1 available</TimelineTitle>
                  <TimelineTime>2 days ago</TimelineTime>
                </TimelineItem>
                <TimelineItem variant="destructive" icon={<AlertCircle />}>
                  <TimelineTitle>Failed login attempt</TimelineTitle>
                  <TimelineTime>2 days ago</TimelineTime>
                  <TimelineDescription>Rate limit triggered for 203.0.113.7.</TimelineDescription>
                </TimelineItem>
                <TimelineItem last>
                  <TimelineTitle>Account created</TimelineTitle>
                  <TimelineTime>3 weeks ago</TimelineTime>
                </TimelineItem>
              </Timeline>
            </div>
          </div>
        </Section>

        {/* Stepper & empty state */}
        <Section title="Stepper & empty state" description="Wizard progress, and what a list looks like with nothing in it.">
          <div className="space-y-6">
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <p className="text-sm font-medium">Stepper — step {step + 1} of 3</p>
                <div className="flex gap-2">
                  <Button variant="outline" size="sm" onClick={() => setStep((s) => Math.max(0, s - 1))} disabled={step === 0}>
                    Back
                  </Button>
                  <Button size="sm" onClick={() => setStep((s) => Math.min(2, s + 1))} disabled={step === 2}>
                    Next
                  </Button>
                </div>
              </div>
              <Stepper
                current={step}
                steps={[
                  { title: 'Account', description: 'Your details' },
                  { title: 'Plan', description: 'Choose a tier' },
                  { title: 'Confirm', description: 'Review & finish' },
                ]}
              />
            </div>

            <div className="space-y-3">
              <p className="text-sm font-medium">Empty state</p>
              <EmptyState
                title="No users yet"
                description="Invite a teammate to get started — they'll appear here once they accept."
                action={<Button size="sm">Invite user</Button>}
              />
            </div>
          </div>
        </Section>

        {/* Hover card & context menu */}
        <Section title="Hover card & context menu" description="Rich hover previews, and right-click actions.">
          <Row label="Hover">
            <HoverCard>
              <HoverCardTrigger asChild>
                <Button variant="link" className="h-auto p-0">
                  @ada
                </Button>
              </HoverCardTrigger>
              <HoverCardContent>
                <div className="flex gap-3">
                  <Avatar className="size-10">
                    <AvatarFallback>AL</AvatarFallback>
                  </Avatar>
                  <div className="space-y-1">
                    <p className="text-sm font-medium">Ada Lovelace</p>
                    <p className="text-muted-foreground text-sm">First programmer. Writes about engines.</p>
                    <p className="text-muted-foreground text-xs">Joined January 2026</p>
                  </div>
                </div>
              </HoverCardContent>
            </HoverCard>
          </Row>

          <Row label="Right-click">
            <ContextMenu>
              <ContextMenuTrigger asChild>
                <div className="text-muted-foreground flex h-24 w-full max-w-sm cursor-context-menu items-center justify-center rounded-md border border-dashed text-sm">
                  Right-click anywhere in this box
                </div>
              </ContextMenuTrigger>
              <ContextMenuContent className="w-48">
                <ContextMenuLabel>Actions</ContextMenuLabel>
                <ContextMenuSeparator />
                <ContextMenuItem onSelect={() => toast.info('Copy (demo).')}>
                  <Copy className="size-4" />
                  Copy
                  <ContextMenuShortcut>⌘C</ContextMenuShortcut>
                </ContextMenuItem>
                <ContextMenuItem onSelect={() => toast.info('Rename (demo).')}>
                  <Pencil className="size-4" />
                  Rename
                </ContextMenuItem>
                <ContextMenuSeparator />
                <ContextMenuItem variant="destructive" onSelect={() => toast.error('Deleted (demo).')}>
                  <Trash2 className="size-4" />
                  Delete
                </ContextMenuItem>
              </ContextMenuContent>
            </ContextMenu>
          </Row>
        </Section>

        {/* Sheet, slider, collapsible, spinner, aspect ratio */}
        <Section
          title="Sheet, slider, collapsible, spinner & aspect ratio"
          description="Off-canvas drawer, range inputs, disclosure, loading indicator and media framing."
        >
          <div className="space-y-6">
            <Row label="Sheet">
              <Sheet>
                <SheetTrigger asChild>
                  <Button variant="outline">
                    <Menu className="size-4" />
                    Open sheet
                  </Button>
                </SheetTrigger>
                <SheetContent>
                  <SheetHeader>
                    <SheetTitle>Edit profile</SheetTitle>
                    <SheetDescription>Make changes here and save when you're done.</SheetDescription>
                  </SheetHeader>
                  <div className="space-y-4 py-4">
                    <div className="space-y-2">
                      <Label htmlFor="sheet-name">Name</Label>
                      <Input id="sheet-name" defaultValue="Ada Lovelace" />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="sheet-email">Email</Label>
                      <Input id="sheet-email" defaultValue="ada@example.com" />
                    </div>
                  </div>
                  <SheetFooter>
                    <SheetClose asChild>
                      <Button variant="outline">Cancel</Button>
                    </SheetClose>
                    <SheetClose asChild>
                      <Button onClick={() => toast.success('Saved (demo).')}>Save changes</Button>
                    </SheetClose>
                  </SheetFooter>
                </SheetContent>
              </Sheet>
              <span className="text-muted-foreground text-xs">Slides in from the right; drags on mobile.</span>
            </Row>

            <div className="max-w-sm space-y-4">
              <div className="space-y-2">
                <p className="text-sm font-medium">Slider — volume {volume[0]}</p>
                <Slider value={volume} onValueChange={setVolume} max={100} step={1} aria-label="Volume" />
              </div>
              <div className="space-y-2">
                <p className="text-sm font-medium">
                  Range slider — ${priceRange[0]}–${priceRange[1]}
                </p>
                <Slider value={priceRange} onValueChange={setPriceRange} max={100} step={5} aria-label="Price range" />
              </div>
            </div>

            <div className="space-y-2">
              <p className="text-sm font-medium">Collapsible</p>
              <Collapsible open={collapsibleOpen} onOpenChange={setCollapsibleOpen} className="max-w-sm space-y-2">
                <div className="flex items-center justify-between gap-4 rounded-md border px-3 py-2">
                  <span className="text-sm font-medium">3 items</span>
                  <CollapsibleTrigger asChild>
                    <Button variant="ghost" size="sm">
                      <ChevronDown className={collapsibleOpen ? 'size-4 rotate-180 transition-transform' : 'size-4 transition-transform'} />
                      {collapsibleOpen ? 'Hide' : 'Show'}
                    </Button>
                  </CollapsibleTrigger>
                </div>
                <CollapsibleContent className="space-y-2">
                  {['ada@example.com', 'grace@example.com', 'alan@example.com'].map((email) => (
                    <div key={email} className="rounded-md border px-3 py-2 text-sm">
                      {email}
                    </div>
                  ))}
                </CollapsibleContent>
              </Collapsible>
            </div>

            <Row label="Spinner">
              <Spinner size="sm" />
              <Spinner />
              <Spinner size="lg" />
              <Button disabled>
                <Spinner size="sm" />
                Loading
              </Button>
            </Row>

            <div className="space-y-2">
              <p className="text-sm font-medium">Aspect ratio — 16:9</p>
              <div className="max-w-md">
                <AspectRatio ratio={16 / 9}>
                  <div className="bg-muted text-muted-foreground flex h-full w-full items-center justify-center rounded-md border text-sm">
                    Media placeholder
                  </div>
                </AspectRatio>
              </div>
            </div>

            <div className="space-y-2">
              <p className="text-sm font-medium">Scroll area — styled scrollbar, fixed height</p>
              <ScrollArea className="h-40 max-w-sm rounded-md border">
                <div className="space-y-2 p-3">
                  {Array.from({ length: 12 }).map((_, i) => (
                    <div key={i} className="text-muted-foreground rounded border px-3 py-2 text-sm">
                      Row {i + 1} — scroll to see the custom thumb.
                    </div>
                  ))}
                </div>
                <ScrollBar />
              </ScrollArea>
            </div>
          </div>
        </Section>


        {/* Dialogs & dropdowns */}
        <Section title="Dialogs & dropdowns" description="Modal forms and confirmation prompts.">
          <Row>
            <Dialog>
              <DialogTrigger asChild>
                <Button variant="outline">Open dialog</Button>
              </DialogTrigger>
              <DialogContent className="max-w-md">
                <DialogHeader>
                  <DialogTitle>Sample dialog</DialogTitle>
                  <DialogDescription>
                    Dialogs trap focus, close on Escape and outside click.
                  </DialogDescription>
                </DialogHeader>
                <div className="space-y-2">
                  <Label htmlFor="dialog-input">Field inside a dialog</Label>
                  <Input id="dialog-input" placeholder="Focus starts here" />
                </div>
                <DialogFooter>
                  <DialogClose asChild>
                    <Button variant="outline">Cancel</Button>
                  </DialogClose>
                  <DialogClose asChild>
                    <Button onClick={() => toast.success('Confirmed (demo).')}>Confirm</Button>
                  </DialogClose>
                </DialogFooter>
              </DialogContent>
            </Dialog>

            <ConfirmDialog
              trigger={
                <span className="inline-flex">
                  <Button variant="destructive">
                    <Trash2 className="size-4" />
                    Delete something
                  </Button>
                </span>
              }
              title="Delete this record?"
              description="This permanently removes the record. This action cannot be undone."
              confirmLabel="Delete"
              onConfirm={() => {
                toast.success('Confirmed deletion (demo).')
              }}
            />

            <ConfirmDialog
              trigger={
                <span className="inline-flex">
                  <Button variant="outline">Revert release</Button>
                </span>
              }
              title="Revert release 1.4.0?"
              description="Its deployment record goes back to zero. The release cannot be put back."
              confirmLabel="Revert release"
              confirmPhrase="REVERT"
              onConfirm={() => {
                toast.success('Release reverted (demo).')
              }}
            />

            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="outline">Dropdown</Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent className="w-48">
                <DropdownMenuLabel className="font-normal">
                  <div className="text-sm font-medium">Menu label</div>
                  <div className="text-muted-foreground text-xs">user@example.com</div>
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuItem>
                  <Mail className="size-4" />
                  Profile
                </DropdownMenuItem>
                <DropdownMenuItem>Settings</DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem variant="destructive">Delete account</DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </Row>
        </Section>

        {/* Loading / empty / error states */}
        <Section
          title="Loading, empty & error states"
          description="What users see while waiting, when nothing exists, or when things break."
        >
          <Grid gap="gap-6">
            <GridItem span={{ base: 12, md: 4 }}>
              <div className="space-y-2">
                <p className="text-muted-foreground text-sm">Loading (skeleton)</p>
                <div className="space-y-2">
                  <Skeleton className="h-4 w-3/4" />
                  <Skeleton className="h-4 w-1/2" />
                  <Skeleton className="h-8 w-full" />
                </div>
              </div>
            </GridItem>
            <GridItem span={{ base: 12, md: 4 }}>
              <div className="space-y-2">
                <p className="text-muted-foreground text-sm">Empty state</p>
                <div className="text-muted-foreground flex flex-col items-center gap-2 rounded-md border border-dashed py-8 text-sm">
                  <Info className="size-5" />
                  No records yet.
                </div>
              </div>
            </GridItem>
            <GridItem span={{ base: 12, md: 4 }}>
              <div className="space-y-2">
                <p className="text-muted-foreground text-sm">Error state</p>
                <div className="text-destructive flex flex-col items-center gap-3 rounded-md border border-dashed py-6 text-sm">
                  <p>Could not load data.</p>
                  <Button variant="outline" size="sm" onClick={() => toast.error('Retry clicked (demo).')}>
                    Retry
                  </Button>
                </div>
              </div>
            </GridItem>
          </Grid>
        </Section>

        {/* Toasts */}
        <Section title="Toasts" description="Transient feedback via sonner; top-right, auto-dismiss.">
          <Row>
            <Button variant="outline" onClick={() => toast.success('Changes saved.')}>
              Success toast
            </Button>
            <Button variant="outline" onClick={() => toast.error('Something went wrong.')}>
              Error toast
            </Button>
            <Button variant="outline" onClick={() => toast.info('Heads up — this is informational.')}>
              Info toast
            </Button>
          </Row>
        </Section>

        {/* Four-state panels */}
        <Section
          title="Panel states"
          description="Loaded, stale, unavailable and loading. The loading skeleton matches the final layout; an unavailable panel is an em dash, one sentence of reason and Retry — never a zero and never an empty state."
        >
          <PanelStatesDemo />
        </Section>

        {/* Toolbar / filter bar */}
        <Section
          title="Toolbar & filter bar"
          description="One row of equal-height controls with actions at the end. The row shrinks instead of wrapping; below 576px it is two columns and the actions span the full width."
        >
          <ToolbarDemo />
        </Section>

        {/* Form sections & file field */}
        <Section
          title="Form sections & file field"
          description="Titled groups inside one form, and a file control that shows its empty, chosen, error and disabled states."
        >
          <FormSectionDemo />
        </Section>

        {/* Help tooltip */}
        <Section
          title="Help tooltip"
          description="A ? beside a card title. Hover or keyboard focus reveals the sentence, so the explanation is never inline text truncated with an ellipsis."
        >
          <HelpTooltipDemo />
        </Section>

        {/* Pane bar */}
        <Section
          title="Pane bar"
          description="The scope line above or below a table: where you are, how many there are, and one switch."
        >
          <PaneBarDemo />
        </Section>

        {/* Re-authentication */}
        <Section
          title="Re-authentication"
          description="A second proof for an action that changes how you sign in. It asks for the current password and states why — it never says the session expired, because the session is fine."
        >
          <ReauthDemo />
        </Section>

        {/* Charts */}
        <Section
          title="Charts"
          description="One series at a time: bars for counts, a line only past 14 points, a single baseline and the value as text. Inline SVG — no charting dependency in the bundle."
        >
          <ChartDemo />
        </Section>

        {/* Icons */}
        <Section
          title="Icons"
          description="A fixed vocabulary from lucide-react, at 16, 18 and 20px. An icon is never the only label."
        >
          <IconsDemo />
        </Section>
      </div>
    </TooltipProvider>
  )
}
