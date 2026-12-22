import { Resvg } from '@resvg/resvg-js'
import { readFile, writeFile } from 'node:fs/promises'

const mark = await readFile('build/mark.svg', 'utf8')
const source =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect width="100" height="100" rx="23" fill="#141624"/><g transform="translate(12 12) scale(1.1875)">' +
  mark.slice(mark.indexOf('>') + 1, mark.indexOf('</svg>')) +
  '</g></svg>'
const render = (width) => new Resvg(source, { fitTo: { mode: 'width', value: width } }).render().asPng()
await writeFile('build/icon.png', render(1024))
const sizes = [16, 24, 32, 48, 64, 128, 256]
const header = Buffer.alloc(6 + sizes.length * 16)
header.writeUInt16LE(1, 2)
header.writeUInt16LE(sizes.length, 4)
let offset = header.length
const images = sizes.map((size, i) => {
  const img = render(size)
  const pos = 6 + i * 16
  header[pos] = header[pos + 1] = size % 256
  header.writeUInt16LE(1, pos + 4)
  header.writeUInt16LE(32, pos + 6)
  header.writeUInt32LE(img.length, pos + 8)
  header.writeUInt32LE(offset, pos + 12)
  offset += img.length
  return img
})
await writeFile('build/icon.ico', Buffer.concat([header, ...images]))
