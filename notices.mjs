import { readFile, writeFile } from 'node:fs/promises'
const notices = []
for (const name of [
  'react',
  'react-dom',
  'scheduler',
  '@fontsource-variable/inter',
  'lucide-react',
  'tailwindcss',
]) {
  const license = await readFile('node_modules/' + name + '/LICENSE', 'utf8')
  notices.push(name + '\n\n' + license.trim())
}
await writeFile('dist/NOTICE.txt', notices.join('\n\n------------------------\n\n') + '\n')
