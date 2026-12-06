import { CircleAlert, Upload, X } from 'lucide-react'
import * as React from 'react'

import { Button } from '@/design-system/primitives/button'
import { Label } from '@/design-system/primitives/label'
import { cn } from '@/lib/utils'

/**
 * FileField — Design-System.md §7.17 (composed primitives).
 *
 * A file input is the one control a browser will not restyle: the native
 * widget is a button plus its own text, and `height` on it does nothing
 * useful. So the real input is visually hidden, a real button opens the
 * picker, and the chosen file's name is rendered beside it. The input stays
 * in the DOM, labelled and programmatically clickable, so submit still
 * carries the file and a screen reader still finds it by its label.
 *
 * States: empty, chosen, error, disabled. The chosen file can be cleared
 * without opening the picker again. `maxBytes` refuses an oversized file
 * before the request is sent, because the server may not be able to answer
 * it at all.
 */
function FileField({
  id,
  name,
  label = 'File',
  hint,
  accept,
  disabled = false,
  error,
  maxBytes,
  onFileChange,
  className,
}: {
  id?: string
  name: string
  label?: React.ReactNode
  hint?: React.ReactNode
  accept?: string
  disabled?: boolean
  /** A caller-owned error; a local `maxBytes` failure is added to it. */
  error?: string
  maxBytes?: number
  onFileChange?: (file: File | null) => void
  className?: string
}) {
  const generatedId = React.useId()
  const fieldId = id ?? generatedId
  const inputRef = React.useRef<HTMLInputElement>(null)
  const [file, setFile] = React.useState<File | null>(null)
  const [localError, setLocalError] = React.useState<string | null>(null)

  const shownError = error ?? localError
  const hintId = hint ? `${fieldId}-hint` : undefined
  const errorId = shownError ? `${fieldId}-error` : undefined
  const describedBy = [errorId, hintId].filter(Boolean).join(' ') || undefined

  const choose = (next: File | null) => {
    setFile(next)
    setLocalError(null)
    onFileChange?.(next)
  }

  const handleChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const next = event.target.files?.[0] ?? null
    if (next && maxBytes !== undefined && next.size > maxBytes) {
      setFile(null)
      setLocalError(`That file is larger than ${formatBytes(maxBytes)}. Choose a smaller one.`)
      event.target.value = ''
      onFileChange?.(null)
      return
    }
    choose(next)
  }

  const clear = () => {
    if (inputRef.current) inputRef.current.value = ''
    choose(null)
  }

  return (
    <div className={cn('space-y-2', className)}>
      <Label htmlFor={fieldId}>{label}</Label>

      <div className="flex flex-wrap items-center gap-3">
        <input
          ref={inputRef}
          id={fieldId}
          name={name}
          type="file"
          accept={accept}
          disabled={disabled}
          onChange={handleChange}
          aria-invalid={shownError ? true : undefined}
          aria-describedby={describedBy}
          tabIndex={-1}
          className="sr-only"
        />

        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={disabled}
          onClick={() => inputRef.current?.click()}
        >
          <Upload className="size-4" aria-hidden="true" />
          Choose file
        </Button>

        <span className="text-text-muted min-w-0 truncate text-sm" aria-live="polite">
          {file ? (
            <>
              {file.name}
              <span className="text-caption ml-2 whitespace-nowrap">{formatBytes(file.size)}</span>
            </>
          ) : (
            'No file chosen'
          )}
        </span>

        {file && !disabled && (
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label="Clear the chosen file"
            onClick={clear}
          >
            <X className="size-4" aria-hidden="true" />
          </Button>
        )}
      </div>

      {shownError ? (
        <p id={errorId} role="alert" className="text-destructive flex items-center gap-1.5 text-sm">
          <CircleAlert className="size-3.5 shrink-0" aria-hidden="true" />
          {shownError}
        </p>
      ) : hint ? (
        <p id={hintId} className="text-caption text-text-muted">
          {hint}
        </p>
      ) : null}
    </div>
  )
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} kB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

export { FileField }
