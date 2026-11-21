import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation } from '@tanstack/react-query'
import { Loader2 } from 'lucide-react'
import { useForm } from 'react-hook-form'
import { Link, useLocation, useNavigate } from 'react-router'
import { z } from 'zod'

import { useAuth } from '@/auth/auth-context'
import { FormField } from '@/design-system/patterns/form-field'
import { Button } from '@/design-system/primitives/button'
import { Input } from '@/design-system/primitives/input'
import { AuthShell } from '@/design-system/shell/auth-shell'
import { applyFieldErrors } from '@/lib/form-errors'
import { ApiError } from '@/lib/http'
import { useDocumentTitle } from '@/lib/use-document-title'

const loginSchema = z.object({
  email: z.string().email('Must be a valid email address.'),
  password: z.string().min(1, 'This field is required.'),
})

type LoginForm = z.infer<typeof loginSchema>

const LOGIN_FIELDS = ['email', 'password'] as const

export function LoginPage() {
  useDocumentTitle('Login')
  const { login } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const from = (location.state as { from?: string } | null)?.from ?? '/'

  const form = useForm<LoginForm>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: '', password: '' },
  })

  const mutation = useMutation({
    mutationFn: (values: LoginForm) => login(values.email, values.password),
    onSuccess: () => navigate(from, { replace: true }),
    onError: (err) => {
      if (err instanceof ApiError && err.isValidation) {
        applyFieldErrors(err.fieldErrors, LOGIN_FIELDS, form.setError)
      } else {
        form.setError('root', {
          message: err instanceof ApiError ? err.message : 'Something went wrong.',
        })
      }
    },
  })

  return (
    <AuthShell
      title="Welcome back"
      description="Sign in to your account."
      footer={
        <>
          No account?{' '}
          <Link to="/register" className="text-accent-text underline-offset-4 hover:underline">
            Register
          </Link>
        </>
      }
    >
      <form onSubmit={form.handleSubmit((v) => mutation.mutate(v))} className="space-y-4" noValidate>
        <FormField id="email" label="Email" error={form.formState.errors.email?.message}>
          <Input type="email" autoComplete="email" {...form.register('email')} />
        </FormField>
        <FormField id="password" label="Password" error={form.formState.errors.password?.message}>
          <Input type="password" autoComplete="current-password" {...form.register('password')} />
        </FormField>

        {form.formState.errors.root && (
          <p className="bg-destructive/10 text-destructive rounded-md px-3 py-2 text-sm">
            {form.formState.errors.root.message}
          </p>
        )}

        <Button type="submit" className="w-full" disabled={mutation.isPending}>
          {mutation.isPending && <Loader2 className="size-4 animate-spin" />}
          Sign in
        </Button>
      </form>
    </AuthShell>
  )
}
