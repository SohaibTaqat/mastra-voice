import { loadEnvFile } from 'node:process'

try {
  loadEnvFile()
} catch {
  // .env not found — env may come from the shell instead
}

const { serve } = await import('@hono/node-server')
const { app, injectWebSocket } = await import('./app')

export type { AppType } from './app'

const port = Number(process.env.PORT ?? 3000)

const server = serve({ fetch: app.fetch, port }, (info) => {
  // eslint-disable-next-line no-console
  console.log(`api listening on http://localhost:${info.port}`)
})

injectWebSocket(server)
