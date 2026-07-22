import 'dotenv/config'
import { AuthService, AuthServiceError } from './auth.js'
import { createDatabase, migrateDatabase } from './database.js'

async function main() {
  const email = process.argv[2]?.trim()
  if (!email) {
    console.error('Uso: npm run promote-admin -- <email>')
    process.exitCode = 1
    return
  }

  const production = process.env.NODE_ENV === 'production'
  const databaseUrl = process.env.TURSO_URL?.trim() || (production ? '' : ':memory:')
  if (!databaseUrl) {
    throw new Error('TURSO_URL é obrigatório em produção.')
  }
  if (databaseUrl === ':memory:') {
    throw new Error('TURSO_URL não configurado. Defina o banco antes de promover um admin.')
  }

  const database = createDatabase({
    url: databaseUrl,
    authToken: process.env.TURSO_TOKEN,
  })

  try {
    await migrateDatabase(database)
    const authService = new AuthService({
      database,
      // Promote only touches the DB; secret is unused but required by the constructor.
      secret: process.env.AUTH_SECRET?.trim() || 'promote-admin-unused-secret-32chars!!',
    })
    const user = await authService.promoteByEmail(email)
    console.log(`Admin promovido: ${user.email} (${user.name}) · role=${user.role}`)
  } finally {
    database.close()
  }
}

void main().catch((error) => {
  if (error instanceof AuthServiceError) {
    console.error(error.message)
  } else {
    console.error('Não foi possível promover o admin.', error)
  }
  process.exitCode = 1
})
