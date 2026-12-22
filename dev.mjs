import { spawn } from 'node:child_process'
import electron from 'electron'
import { startVite } from './server.mjs'

const server = await startVite()
const child = spawn(electron, ['.'], { stdio: 'inherit', env: { ...process.env, CLEANER_DEV: '1' } })
child.once('exit', async (code) => {
  await server.close()
  process.exitCode = code ?? 1
})
