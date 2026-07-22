import 'dotenv/config'
import { AuthService, AuthServiceError } from './auth.js'
import { createDatabase, migrateDatabase } from './database.js'

async function main() {
  const email = process.argv[2]?.trim()
  const password = process.argv[3]
  if (!email || password === undefined || password === '') {
    console.error('Uso: npm run reset-password -- <email> <nova-senha>')
    process.exitCode = 1
    return
  }

  const production = process.env.NODE_ENV === 'production'
  const databaseUrl = process.env.TURSO_URL?.trim() || (production ? '' : ':memory:')
  if (!databaseUrl) {
    throw new Error('TURSO_URL é obrigatório em produção.')
  }
  if (databaseUrl === ':memory:') {
    throw new Error('TURSO_URL não configurado. Defina o banco antes de resetar a senha.')
  }

  const database = createDatabase({
    url: databaseUrl,
    authToken: process.env.TURSO_TOKEN,
  })

  try {
    await migrateDatabase(database)
    const authService = new AuthService({
      database,
      // Reset only touches the DB; secret is unused but required by the constructor.
      secret: process.env.AUTH_SECRET?.trim() || 'reset-password-unused-secret-32chars!',
    })
    const user = await authService.setPasswordByEmail(email, password)
    console.log(`Senha atualizada: ${user.email} (${user.name})`)
  } finally {
    database.close()
  }
}

void main().catch((error) => {
  if (error instanceof AuthServiceError) {
    console.error(error.message)
  } else {
    console.error('Não foi possível atualizar a senha.', error)
  }
  process.exitCode = 1
})
