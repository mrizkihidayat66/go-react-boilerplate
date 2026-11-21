import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation } from '@tanstack/react-query'
import { Loader2 } from 'lucide-react'
import { useForm } from 'react-hook-form'
import { Link, useNavigate } from 'react-router'
import { z } from 'zod'

import { useAuth } from '@/auth/auth-context'
import { FormField } from '@/design-system/patterns/form-field'
import { Button } from '@/design-system/primitives/button'
import { Input } from '@/design-system/primitives/input'
import { AuthShell } from '@/design-system/shell/auth-shell'
import { applyFieldErrors } from '@/lib/form-errors'
import { ApiError } from '@/lib/http'
import { useDocumentTitle } from '@/lib/use-document-title'

const registerSchema = z.object({
  name: z.string().min(2, 'Must be at least 2 characters.').max(255, 'Must be at most 255 characters.'),
  email: z.string().email('Must be a valid email address.').max(255),
  password: z
    .string()
    .min(8, 'Must be at least 8 characters.')
    .max(72, 'Must be at most 72 characters.'),
})

type RegisterForm = z.infer<typeof registerSchema>

const REGISTER_FIELDS = ['name', 'email', 'password'] as const

export function RegisterPage() {
  useDocumentTitle('Register')
  const { register: registerUser } = useAuth()
  const navigate = useNavigate()

  const form = useForm<RegisterForm>({
    resolver: zodResolver(registerSchema),
    defaultValues: { name: '', email: '', password: '' },
  })

  const mutation = useMutation({
    mutationFn: (values: RegisterForm) => registerUser(values.name, values.email, values.password),
    onSuccess: () => navigate('/', { replace: true }),
    onError: (err) => {
      if (err instanceof ApiError && err.isValidation) {
        applyFieldErrors(err.fieldErrors, REGISTER_FIELDS, form.setError)
      } else if (err instanceof ApiError && err.status === 409) {
        form.setError('email', { message: 'This email is already taken.' })
      } else {
        form.setError('root', {
          message: err instanceof ApiError ? err.message : 'Something went wrong.',
        })
      }
    },
  })

  return (
    <AuthShell
      title="Create an account"
      description="The first account created becomes the administrator."
      footer={
        <>
          Already have an account?{' '}
          <Link to="/login" className="text-accent-text underline-offset-4 hover:underline">
            Sign in
          </Link>
        </>
      }
    >
      <form onSubmit={form.handleSubmit((v) => mutation.mutate(v))} className="space-y-4" noValidate>
        <FormField id="name" label="Name" error={form.formState.errors.name?.message}>
          <Input autoComplete="name" {...form.register('name')} />
        </FormField>
        <FormField id="email" label="Email" error={form.formState.errors.email?.message}>
          <Input type="email" autoComplete="email" {...form.register('email')} />
        </FormField>
        <FormField id="password" label="Password" error={form.formState.errors.password?.message}>
          <Input type="password" autoComplete="new-password" {...form.register('password')} />
        </FormField>

        {form.formState.errors.root && (
          <p className="bg-destructive/10 text-destructive rounded-md px-3 py-2 text-sm">
            {form.formState.errors.root.message}
          </p>
        )}

        <Button type="submit" className="w-full" disabled={mutation.isPending}>
          {mutation.isPending && <Loader2 className="size-4 animate-spin" />}
          Create account
        </Button>
      </form>
    </AuthShell>
  )
}
