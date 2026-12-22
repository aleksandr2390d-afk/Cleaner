import { createServer } from 'vite'
import { randomBytes } from 'node:crypto'

export async function startVite() {
  const nonce = randomBytes(18).toString('base64')
  const server = await createServer({
    html: { cspNonce: nonce },
    plugins: [
      {
        name: 'local-dev-policy',
        transformIndexHtml: (html) =>
          html
            .replace("script-src 'self'", "script-src 'self' 'nonce-" + nonce + "'")
            .replace("connect-src 'none'", "connect-src 'self' ws://127.0.0.1:5173"),
      },
    ],
  })
  await server.listen()
  server.printUrls()
  return server
}
