import { preview } from 'vite'
const server = await preview({ preview: { host: '127.0.0.1', port: 5196, strictPort: true } })
process.env.GAME_URL = 'http://127.0.0.1:5196/'
try {
  await import('./smoke.mjs')
} finally {
  server.httpServer.close()
}
