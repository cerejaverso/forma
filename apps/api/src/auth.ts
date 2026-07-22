import { createHmac, randomBytes, randomUUID, timingSafeEqual } from 'node:crypto'
import bcrypt from 'bcryptjs'
import type { Database } from './database.js'
import { rowNumber, rowString } from './database.js'

export const SESSION_COOKIE = 'forma_session'
export const DEFAULT_SESSION_TTL_SECONDS = 7 * 24 * 60 * 60
export const DEFAULT_BCRYPT_COST = 12

export type UserRole = 'user' | 'admin'

export type AuthUser = {
  id: string
  email: string
  name: string
  role: UserRole
  createdAt: string
}

export type SessionClaims = {
  sub: string
  sid: string
  iat: number
  exp: number
}

export type AuthenticatedSession = {
  user: AuthUser
  sessionId: string
  expiresAt: number
}

export class AuthServiceError extends Error {
  readonly status: 400 | 401 | 404 | 409
  readonly code: string

  constructor(status: 400 | 401 | 404 | 409, code: string, message: string) {
    super(message)
    this.name = 'AuthServiceError'
    this.status = status
    this.code = code
  }
}

export function parseUserRole(value: string): UserRole {
  return value === 'admin' ? 'admin' : 'user'
}

function jsonBase64Url(value: unknown) {
  return Buffer.from(JSON.stringify(value), 'utf8').toString('base64url')
}

function parseBase64UrlJson(value: string): unknown {
  if (!/^[A-Za-z0-9_-]+$/.test(value)) throw new Error('invalid base64url')
  return JSON.parse(Buffer.from(value, 'base64url').toString('utf8')) as unknown
}

function signature(input: string, secret: string) {
  return createHmac('sha256', secret).update(input).digest()
}

function isClaims(value: unknown): value is SessionClaims {
  if (!value || typeof value !== 'object') return false
  const claims = value as Record<string, unknown>
  return typeof claims.sub === 'string' && claims.sub.length > 0 &&
    typeof claims.sid === 'string' && claims.sid.length > 0 &&
    typeof claims.iat === 'number' && Number.isInteger(claims.iat) &&
    typeof claims.exp === 'number' && Number.isInteger(claims.exp)
}

export function signSessionJwt(claims: SessionClaims, secret: string) {
  const encodedHeader = jsonBase64Url({ alg: 'HS256', typ: 'JWT' })
  const encodedPayload = jsonBase64Url(claims)
  const signingInput = `${encodedHeader}.${encodedPayload}`
  const encodedSignature = signature(signingInput, secret).toString('base64url')
  return `${signingInput}.${encodedSignature}`
}

export function verifySessionJwt(
  token: string,
  secret: string,
  nowSeconds = Math.floor(Date.now() / 1000),
): SessionClaims {
  const parts = token.split('.')
  if (parts.length !== 3) throw new Error('JWT inválido.')
  const [encodedHeader, encodedPayload, encodedSignature] = parts
  if (!encodedHeader || !encodedPayload || !encodedSignature) throw new Error('JWT inválido.')

  const header = parseBase64UrlJson(encodedHeader)
  if (
    !header ||
    typeof header !== 'object' ||
    (header as Record<string, unknown>).alg !== 'HS256' ||
    (header as Record<string, unknown>).typ !== 'JWT'
  ) {
    throw new Error('Algoritmo JWT inválido.')
  }

  const received = Buffer.from(encodedSignature, 'base64url')
  const expected = signature(`${encodedHeader}.${encodedPayload}`, secret)
  if (received.length !== expected.length || !timingSafeEqual(received, expected)) {
    throw new Error('Assinatura JWT inválida.')
  }

  const claims = parseBase64UrlJson(encodedPayload)
  if (!isClaims(claims)) throw new Error('Payload JWT inválido.')
  if (claims.iat > nowSeconds + 60) throw new Error('JWT emitido no futuro.')
  if (claims.exp <= nowSeconds) throw new Error('JWT expirado.')
  return claims
}

export function normalizeEmail(email: string) {
  return email.trim().toLocaleLowerCase('en-US')
}

export function validatePasswordBytes(password: string) {
  const bytes = Buffer.byteLength(password, 'utf8')
  return bytes >= 8 && bytes <= 72
}

export function resolveAuthSecret(options: {
  configuredSecret?: string
  nodeEnv?: string
  logger?: Pick<Console, 'warn'>
}) {
  const configured = options.configuredSecret?.trim()
  const production = options.nodeEnv === 'production'

  if (configured) {
    if (production && Buffer.byteLength(configured, 'utf8') < 32) {
      throw new Error('AUTH_SECRET deve ter ao menos 32 bytes em produção.')
    }
    return configured
  }

  if (production) {
    throw new Error('AUTH_SECRET é obrigatório em produção.')
  }

  const ephemeral = randomBytes(32).toString('base64url')
  ;(options.logger ?? console).warn(
    'AUTH_SECRET não configurado; usando um segredo efêmero. Sessões serão invalidadas ao reiniciar.',
  )
  return ephemeral
}

function userFromRow(row: Parameters<typeof rowString>[0]): AuthUser {
  return {
    id: rowString(row, 'id'),
    email: rowString(row, 'email'),
    name: rowString(row, 'name'),
    role: parseUserRole(rowString(row, 'role')),
    createdAt: rowString(row, 'created_at'),
  }
}

export class AuthService {
  readonly #database: Database
  readonly #secret: string
  readonly #bcryptCost: number
  readonly #sessionTtlSeconds: number
  readonly #now: () => Date
  readonly #dummyPasswordHash: Promise<string>

  constructor(options: {
    database: Database
    secret: string
    bcryptCost?: number
    sessionTtlSeconds?: number
    now?: () => Date
  }) {
    this.#database = options.database
    this.#secret = options.secret
    this.#bcryptCost = options.bcryptCost ?? DEFAULT_BCRYPT_COST
    this.#sessionTtlSeconds = options.sessionTtlSeconds ?? DEFAULT_SESSION_TTL_SECONDS
    this.#now = options.now ?? (() => new Date())
    this.#dummyPasswordHash = bcrypt.hash('forma-invalid-password-sentinel', this.#bcryptCost)
  }

  async register(input: { name: string; email: string; password: string }) {
    if (!validatePasswordBytes(input.password)) {
      throw new AuthServiceError(
        400,
        'INVALID_PASSWORD',
        'A senha precisa ter entre 8 e 72 bytes.',
      )
    }

    const email = normalizeEmail(input.email)
    const name = input.name.trim()
    const existing = await this.#database.execute({
      sql: 'SELECT id FROM users WHERE email = ? LIMIT 1',
      args: [email],
    })
    if (existing.rows.length > 0) {
      throw new AuthServiceError(409, 'EMAIL_ALREADY_EXISTS', 'Já existe uma conta com este e-mail.')
    }

    const now = this.#now().toISOString()
    const user: AuthUser = {
      id: randomUUID(),
      email,
      name,
      role: 'user',
      createdAt: now,
    }
    const passwordHash = await bcrypt.hash(input.password, this.#bcryptCost)

    try {
      await this.#database.execute({
        sql: `INSERT INTO users(id, email, name, password_hash, role, created_at, updated_at)
          VALUES (?, ?, ?, ?, ?, ?, ?)`,
        args: [user.id, user.email, user.name, passwordHash, user.role, now, now],
      })
    } catch (error) {
      if (error instanceof Error && /unique|constraint/i.test(error.message)) {
        throw new AuthServiceError(409, 'EMAIL_ALREADY_EXISTS', 'Já existe uma conta com este e-mail.')
      }
      throw error
    }

    return this.#createSession(user)
  }

  async login(input: { email: string; password: string }) {
    const email = normalizeEmail(input.email)
    const result = await this.#database.execute({
      sql: `SELECT id, email, name, role, password_hash, created_at
        FROM users WHERE email = ? LIMIT 1`,
      args: [email],
    })
    const row = result.rows[0]
    const passwordHash = row ? rowString(row, 'password_hash') : await this.#dummyPasswordHash
    const valid = validatePasswordBytes(input.password) && await bcrypt.compare(input.password, passwordHash)
    if (!row || !valid) {
      throw new AuthServiceError(401, 'INVALID_CREDENTIALS', 'E-mail ou senha inválidos.')
    }

    return this.#createSession(userFromRow(row))
  }

  async authenticate(token?: string): Promise<AuthenticatedSession | null> {
    if (!token) return null

    let claims: SessionClaims
    try {
      claims = verifySessionJwt(token, this.#secret, Math.floor(this.#now().getTime() / 1000))
    } catch {
      return null
    }

    const result = await this.#database.execute({
      sql: `SELECT u.id, u.email, u.name, u.role, u.created_at, s.expires_at
        FROM sessions s
        JOIN users u ON u.id = s.user_id
        WHERE s.id = ? AND s.user_id = ? AND s.revoked_at IS NULL AND s.expires_at > ?
        LIMIT 1`,
      args: [claims.sid, claims.sub, Math.floor(this.#now().getTime() / 1000)],
    })
    const row = result.rows[0]
    if (!row) return null

    return {
      user: userFromRow(row),
      sessionId: claims.sid,
      expiresAt: rowNumber(row, 'expires_at'),
    }
  }

  async revoke(sessionId: string, userId: string) {
    await this.#database.execute({
      sql: `UPDATE sessions SET revoked_at = ?
        WHERE id = ? AND user_id = ? AND revoked_at IS NULL`,
      args: [Math.floor(this.#now().getTime() / 1000), sessionId, userId],
    })
  }

  async findByEmail(email: string): Promise<AuthUser | null> {
    const result = await this.#database.execute({
      sql: `SELECT id, email, name, role, created_at
        FROM users WHERE email = ? LIMIT 1`,
      args: [normalizeEmail(email)],
    })
    const row = result.rows[0]
    return row ? userFromRow(row) : null
  }

  async setRole(userId: string, role: UserRole): Promise<AuthUser> {
    const existing = await this.#database.execute({
      sql: `SELECT id, email, name, role, created_at FROM users WHERE id = ? LIMIT 1`,
      args: [userId],
    })
    const row = existing.rows[0]
    if (!row) {
      throw new AuthServiceError(404, 'USER_NOT_FOUND', 'Usuário não encontrado.')
    }

    const current = userFromRow(row)
    if (current.role === 'admin' && role === 'user') {
      const adminCount = await this.#database.execute({
        sql: `SELECT COUNT(*) AS count FROM users WHERE role = 'admin'`,
        args: [],
      })
      if (rowNumber(adminCount.rows[0]!, 'count') <= 1) {
        throw new AuthServiceError(
          400,
          'LAST_ADMIN',
          'Não é possível remover o último administrador.',
        )
      }
    }

    const now = this.#now().toISOString()
    await this.#database.execute({
      sql: `UPDATE users SET role = ?, updated_at = ? WHERE id = ?`,
      args: [role, now, userId],
    })

    return { ...current, role }
  }

  async promoteByEmail(email: string): Promise<AuthUser> {
    const user = await this.findByEmail(email)
    if (!user) {
      throw new AuthServiceError(404, 'USER_NOT_FOUND', 'Usuário não encontrado.')
    }
    return this.setRole(user.id, 'admin')
  }

  async setPasswordByEmail(email: string, password: string): Promise<AuthUser> {
    if (!validatePasswordBytes(password)) {
      throw new AuthServiceError(
        400,
        'INVALID_PASSWORD',
        'A senha precisa ter entre 8 e 72 bytes.',
      )
    }

    const user = await this.findByEmail(email)
    if (!user) {
      throw new AuthServiceError(404, 'USER_NOT_FOUND', 'Usuário não encontrado.')
    }

    const now = this.#now().toISOString()
    const passwordHash = await bcrypt.hash(password, this.#bcryptCost)
    await this.#database.execute({
      sql: `UPDATE users SET password_hash = ?, updated_at = ? WHERE id = ?`,
      args: [passwordHash, now, user.id],
    })

    return user
  }

  async #createSession(user: AuthUser) {
    const issuedAt = Math.floor(this.#now().getTime() / 1000)
    const expiresAt = issuedAt + this.#sessionTtlSeconds
    const sessionId = randomUUID()
    await this.#database.execute({
      sql: `INSERT INTO sessions(id, user_id, issued_at, expires_at, created_at)
        VALUES (?, ?, ?, ?, ?)`,
      args: [sessionId, user.id, issuedAt, expiresAt, this.#now().toISOString()],
    })

    return {
      user,
      token: signSessionJwt({ sub: user.id, sid: sessionId, iat: issuedAt, exp: expiresAt }, this.#secret),
      expiresAt,
      sessionId,
    }
  }
}
