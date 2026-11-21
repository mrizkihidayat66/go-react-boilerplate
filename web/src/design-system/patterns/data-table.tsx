import * as React from 'react'

import { Card, CardContent, CardHeader } from '@/design-system/primitives/card'
import { Skeleton } from '@/design-system/primitives/skeleton'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/design-system/primitives/table'
import { cn } from '@/lib/utils'

/**
 * A page-level table composition — Design-System.md §7.5.
 *
 * This is deliberately NOT the interactive `DataTable` from
 * `primitives/data-table.tsx`. That one owns client-side sorting,
 * filtering, row selection, column visibility and its own pagination. This
 * one owns the *page furniture* around a server-paginated table: the card,
 * an optional toolbar header, the column set, the loading / error / empty
 * states and an optional footer (normally a `PaginationBar`).
 *
 * Use this when the server does the paging and the page owns the query.
 * Use the primitive when the whole data set is already in memory.
 *
 * Semantics that must survive any edit: the markup is a real `<table>`
 * with `<thead>` / `<tbody>` / `<td>`, because the E2E suite addresses
 * cells and rows by role.
 */
export type DataTableColumn<T> = {
  /** Stable key for React and for the skeleton cells. */
  id: string
  header: React.ReactNode
  cell: (row: T) => React.ReactNode
  /** Right-align numbers and use tabular figures. */
  numeric?: boolean
  /** Hide the column below the given breakpoint. */
  hideBelow?: 'sm' | 'md' | 'lg'
  headClassName?: string
  cellClassName?: string
}

const hideClass: Record<NonNullable<DataTableColumn<unknown>['hideBelow']>, string> = {
  sm: 'hidden sm:table-cell',
  md: 'hidden md:table-cell',
  lg: 'hidden lg:table-cell',
}

function DataTable<T>({
  toolbar,
  columns,
  rows,
  getRowId,
  loading = false,
  error,
  empty,
  skeletonRows = 5,
  footer,
  rowClassName,
  className,
}: {
  /** Rendered in the card header — search, filters, bulk actions. */
  toolbar?: React.ReactNode
  columns: DataTableColumn<T>[]
  rows: T[]
  getRowId: (row: T) => React.Key
  loading?: boolean
  /** Replaces the body; the header stays visible. */
  error?: React.ReactNode
  /** Replaces the body when there are no rows; the header stays visible. */
  empty: React.ReactNode
  skeletonRows?: number
  /** Rendered under the table — normally a `PaginationBar`. */
  footer?: React.ReactNode
  /** Per-row class, e.g. to dim rows while the next page loads. */
  rowClassName?: (row: T) => string | undefined
  className?: string
}) {
  const columnCount = columns.length

  return (
    <Card className={className}>
      {toolbar && <CardHeader>{toolbar}</CardHeader>}
      <CardContent>
        <Table>
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              {columns.map((col) => (
                <TableHead
                  key={col.id}
                  className={cn(
                    col.numeric && 'text-right',
                    col.hideBelow && hideClass[col.hideBelow],
                    col.headClassName,
                  )}
                >
                  {col.header}
                </TableHead>
              ))}
            </TableRow>
          </TableHeader>

          {loading ? (
            <TableBody>
              {Array.from({ length: skeletonRows }).map((_, rowIndex) => (
                <TableRow key={rowIndex} className="hover:bg-transparent">
                  {columns.map((col) => (
                    <TableCell
                      key={col.id}
                      className={cn(col.hideBelow && hideClass[col.hideBelow])}
                    >
                      <Skeleton className="h-4 w-full max-w-40" />
                    </TableCell>
                  ))}
                </TableRow>
              ))}
            </TableBody>
          ) : error ? (
            <TableBody>
              <TableRow className="hover:bg-transparent">
                <TableCell colSpan={columnCount} className="p-0">
                  {error}
                </TableCell>
              </TableRow>
            </TableBody>
          ) : rows.length === 0 ? (
            <TableBody>
              <TableRow className="hover:bg-transparent">
                <TableCell colSpan={columnCount} className="p-0">
                  {empty}
                </TableCell>
              </TableRow>
            </TableBody>
          ) : (
            <TableBody>
              {rows.map((row) => (
                <TableRow key={getRowId(row)} className={rowClassName?.(row)}>
                  {columns.map((col) => (
                    <TableCell
                      key={col.id}
                      className={cn(
                        col.numeric && 'tabular text-right',
                        col.hideBelow && hideClass[col.hideBelow],
                        col.cellClassName,
                      )}
                    >
                      {col.cell(row)}
                    </TableCell>
                  ))}
                </TableRow>
              ))}
            </TableBody>
          )}
        </Table>

        {footer}
      </CardContent>
    </Card>
  )
}

export { DataTable }
