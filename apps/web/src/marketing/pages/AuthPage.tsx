import { ArrowRight, Eye, EyeOff, Image, Megaphone } from 'lucide-react'
import { useEffect, useState, type FormEvent, type InvalidEvent } from 'react'
import { marketingApi, toMessage } from '../api'
import { navigate, Link } from '../routes'
import type { User } from '../types'
import { Button, Field, Input } from '../ui'

function portugueseValidity(event: InvalidEvent<HTMLInputElement>, tooShort?: string) {
  const el = event.currentTarget
  if (el.validity.valueMissing) el.setCustomValidity('Preencha este campo.')
  else if (el.validity.typeMismatch) el.setCustomValidity('Informe um e-mail válido.')
  else if (el.validity.tooShort) el.setCustomValidity(tooShort || 'O texto é curto demais.')
  else el.setCustomValidity('')
}

function clearCustomValidity(event: FormEvent<HTMLInputElement>) {
  event.currentTarget.setCustomValidity('')
}

function authError(raw: string, isRegister: boolean) {
  if (raw.includes('Já existe uma conta')) {
    return {
      message: 'Já existe uma conta com este e-mail.',
      href: '/login' as const,
      action: 'Entrar',
    }
  }
  if (raw.includes('inválidos')) {
    return { message: 'E-mail ou senha não conferem. Confira e tente de novo.' }
  }
  if (raw.includes('72 bytes') || raw.includes('pelo menos 8') || raw.includes('8 e 72')) {
    return { message: 'A senha precisa ter pelo menos 8 caracteres.' }
  }
  if (!raw || raw === 'Algo saiu do ritmo. Tente novamente.') {
    return { message: isRegister ? 'Não foi possível criar a conta. Tente de novo.' : 'Não foi possível entrar. Tente de novo.' }
  }
  return { message: raw }
}

export function AuthPage({ mode, onAuthenticated }: {
  mode: 'login' | 'register'
  onAuthenticated: (user: User) => void
}) {
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [passwordError, setPasswordError] = useState('')
  const isRegister = mode === 'register'
  const shownError = error ? authError(error, isRegister) : null

  useEffect(() => {
    document.title = isRegister ? 'Criar conta · Forma' : 'Entrar · Forma'
    return () => {
      document.title = 'Forma'
    }
  }, [isRegister])

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    setLoading(true)
    setError('')
    setPasswordError('')
    if (isRegister && password.trim().length < 8) {
      setPasswordError('Use pelo menos 8 caracteres.')
      setLoading(false)
      return
    }
    try {
      const user = isRegister
        ? await marketingApi.register({ name, email, password })
        : await marketingApi.login({ email, password })
      onAuthenticated(user)
      navigate('/app', true)
    } catch (submitError) {
      setError(toMessage(submitError))
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="mk-auth">
      <section className="mk-auth__story">
        <p className="mk-logo mk-logo--auth">
          <span className="mk-logo__mark"><img src="/forma-mark.svg" alt="" /></span>
          <span><strong>forma</strong><small>campaign studio</small></span>
        </p>

        <div className="mk-auth__headline mk-reveal">
          <h1>Da marca à campanha, no mesmo fluxo.</h1>
          <p>Pesquisa, plano e criativos com a voz da sua marca — sem pular de ferramenta.</p>
        </div>

        <div className="mk-auth__composition" aria-hidden="true">
          <div className="mk-auth__poster mk-auth__poster--one"><strong>marca</strong><small>voz · cor · intenção</small></div>
          <div className="mk-auth__poster mk-auth__poster--two"><Image /><strong>criativo</strong><small>9:16</small></div>
          <div className="mk-auth__poster mk-auth__poster--three"><Megaphone /><strong>campanha</strong><small>12 publicações</small></div>
          <span className="mk-auth__line" />
        </div>
      </section>

      <section className="mk-auth__form-panel">
        <div className="mk-auth__form-wrap mk-reveal mk-reveal--delay">
          <div className="mk-auth__form-title">
            <h2>{isRegister ? 'Criar conta' : 'Entrar'}</h2>
            <p>{isRegister ? 'A primeira campanha começa pela sua marca.' : 'Continue de onde parou.'}</p>
          </div>

          <form onSubmit={submit} className="mk-auth__form">
            {isRegister ? (
              <Field label="Seu nome" required>
                <Input
                  name="name"
                  autoComplete="name"
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  onInvalid={(event) => portugueseValidity(event)}
                  onInput={clearCustomValidity}
                  required
                />
              </Field>
            ) : null}
            <Field label="E-mail" required>
              <Input
                type="email"
                name="email"
                autoComplete="email"
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                autoFocus={!isRegister}
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                onInvalid={(event) => portugueseValidity(event)}
                onInput={clearCustomValidity}
                placeholder="voce@marca.com"
                required
              />
            </Field>
            <Field
              label="Senha"
              hint={isRegister ? 'Pelo menos 8 caracteres.' : undefined}
              error={passwordError || undefined}
              required
            >
              <span className="mk-password-field">
                <Input
                  type={showPassword ? 'text' : 'password'}
                  name="password"
                  autoComplete={isRegister ? 'new-password' : 'current-password'}
                  minLength={isRegister ? 8 : undefined}
                  value={password}
                  onChange={(event) => {
                    setPassword(event.target.value)
                    if (passwordError) setPasswordError('')
                  }}
                  onInvalid={(event) => portugueseValidity(event, 'Use pelo menos 8 caracteres.')}
                  onInput={clearCustomValidity}
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((value) => !value)}
                  aria-label={showPassword ? 'Ocultar senha' : 'Mostrar senha'}
                  aria-pressed={showPassword}
                >
                  {showPassword ? <EyeOff /> : <Eye />}
                </button>
              </span>
            </Field>

            {shownError ? (
              <p className="mk-form-error" role="alert">
                {shownError.message}
                {'href' in shownError && shownError.href ? (
                  <>
                    {' '}
                    <Link href={shownError.href}>{shownError.action}</Link>
                  </>
                ) : null}
              </p>
            ) : null}

            <Button type="submit" loading={loading} className="mk-auth__submit">
              {isRegister ? 'Criar conta' : 'Entrar'} <ArrowRight />
            </Button>
          </form>

          <p className="mk-auth__switch">
            {isRegister ? 'Já tem conta?' : 'Primeira vez?'}{' '}
            <Link href={isRegister ? '/login' : '/register'}>{isRegister ? 'Entrar' : 'Criar conta'}</Link>
          </p>
        </div>
      </section>
    </div>
  )
}
