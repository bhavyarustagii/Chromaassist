import { createApp } from './app.js'
import { loadConfig } from './config.js'
import { openDb } from './db.js'

// Load .env if present (Node 20.12+). Missing file is fine: real environment variables still apply.
try {
  process.loadEnvFile()
} catch {
  /* no .env file */
}

const config = loadConfig()
const db = openDb(config.databasePath)
const app = createApp({ db, config })

const server = app.listen(config.port, () => {
  console.log(`ChromaAssist API listening on http://localhost:${config.port} (database: ${config.databasePath})`)
})

function shutdown(): void {
  server.close(() => {
    db.close()
    process.exit(0)
  })
}
process.on('SIGINT', shutdown)
process.on('SIGTERM', shutdown)
