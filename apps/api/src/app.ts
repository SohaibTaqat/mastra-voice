import { Hono } from 'hono'
import { zValidator } from '@hono/zod-validator'
import { z } from 'zod'
import { createNodeWebSocket } from '@hono/node-ws'
import { pipelineRoute } from './voice/pipeline'
import { createRealtimeHandler } from './voice/realtime'

export const app = new Hono()

const { upgradeWebSocket, injectWebSocket } = createNodeWebSocket({ app })

const routes = app
  .get('/hello', (c) => c.json({ message: 'hello from hono' }))
  .post(
    '/echo',
    zValidator('json', z.object({ message: z.string().min(1) })),
    (c) => {
      const { message } = c.req.valid('json')
      return c.json({ echo: message }, 200)
    },
  )
  .route('/voice/pipeline', pipelineRoute)
  .get(
    '/voice/realtime',
    upgradeWebSocket(() => createRealtimeHandler()),
  )

export type AppType = typeof routes
export { injectWebSocket }
