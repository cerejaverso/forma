import { ArrowRight, Eye, EyeOff, Image, Megaphone, Sparkles } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { marketingApi, toMessage } from '../api'
import { navigate, Link } from '../routes'
import type { User } from '../types'
import { Button, Field, Input } from '../ui'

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
  const isRegister = mode === 'register'

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    setLoading(true)
    setError('')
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
        <Link href="/login" className="mk-logo mk-logo--auth">
          <span className="mk-logo__mark"><img src="/forma-mark.svg" alt="" /></span>
          <span><strong>forma</strong><small>campaign studio</small></span>
        </Link>

        <div className="mk-auth__headline mk-reveal">
          <p className="mk-eyebrow"><Sparkles /> Uma ideia. Uma campanha inteira.</p>
          <h1>Da linguagem da marca ao próximo post.</h1>
          <p>Organize seus ativos, planeje uma narrativa e transforme referências em criativos consistentes — no mesmo fluxo.</p>
        </div>

        <div className="mk-auth__composition" aria-hidden="true">
          <div className="mk-auth__poster mk-auth__poster--one"><span>01</span><strong>marca</strong><small>voz · cor · intenção</small></div>
          <div className="mk-auth__poster mk-auth__poster--two"><Image /><strong>criativo</strong><small>9:16</small></div>
          <div className="mk-auth__poster mk-auth__poster--three"><Megaphone /><strong>campanha</strong><small>12 publicações</small></div>
          <span className="mk-auth__line" />
        </div>
      </section>

      <section className="mk-auth__form-panel">
        <div className="mk-auth__form-wrap mk-reveal mk-reveal--delay">
          <div className="mk-auth__form-title">
            <p className="mk-eyebrow">{isRegister ? 'Seu novo estúdio' : 'Bom ter você de volta'}</p>
            <h2>{isRegister ? 'Crie sua conta' : 'Entre na Forma'}</h2>
            <p>{isRegister ? 'A primeira campanha começa pela sua marca.' : 'Seus ativos e planos estão esperando.'}</p>
          </div>

          <form onSubmit={submit} className="mk-auth__form">
            {isRegister ? (
              <Field label="Como podemos chamar você?" required>
                <Input autoComplete="name" value={name} onChange={(event) => setName(event.target.value)} placeholder="Seu nome" required />
              </Field>
            ) : null}
            <Field label="E-mail" required>
              <Input type="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="voce@marca.com" required />
            </Field>
            <Field label="Senha" hint={isRegister ? 'Use pelo menos 8 caracteres.' : undefined} required>
              <span className="mk-password-field">
                <Input
                  type={showPassword ? 'text' : 'password'}
                  autoComplete={isRegister ? 'new-password' : 'current-password'}
                  minLength={8}
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  placeholder="••••••••"
                  required
                />
                <button type="button" onClick={() => setShowPassword((value) => !value)} aria-label={showPassword ? 'Ocultar senha' : 'Mostrar senha'}>
                  {showPassword ? <EyeOff /> : <Eye />}
                </button>
              </span>
            </Field>

            {error ? <p className="mk-form-error" role="alert">{error}</p> : null}

            <Button type="submit" loading={loading} className="mk-auth__submit">
              {isRegister ? 'Criar meu espaço' : 'Entrar'} <ArrowRight />
            </Button>
          </form>

          <p className="mk-auth__switch">
            {isRegister ? 'Já tem uma conta?' : 'Primeira vez por aqui?'}{' '}
            <Link href={isRegister ? '/login' : '/register'}>{isRegister ? 'Entrar' : 'Criar conta'}</Link>
          </p>
        </div>
      </section>
    </div>
  )
}
