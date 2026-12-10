// Draws the app icons with no dependencies. Run again after changing colors: npm run icons
import { deflateSync, crc32 } from 'node:zlib'
import { mkdirSync, writeFileSync } from 'node:fs'
function png(n) {
  const raw = Buffer.alloc(n * (n * 4 + 1))
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      let r = 0,
        g = 0,
        b = 0
      for (let k = 0; k < 4; k++) {
        const u = (x + (k % 2) / 2 + 0.25) / n - 0.5,
          v = (y + (k >> 1) / 2 + 0.25) / n - 0.5,
          d = Math.hypot(u, v)
        const ring = d > 0.27 && d < 0.335,
          on = ring && !(u < 0 && v < 0),
          tri = u > -0.075 && u < 0.13 && Math.abs(v) < (0.13 - u) * 0.62
        const c = on ? [79, 140, 255] : ring ? [43, 49, 60] : tri ? [238, 241, 245] : [14, 16, 20]
        r += c[0] / 4
        g += c[1] / 4
        b += c[2] / 4
      }
      raw.set([r, g, b, 255], y * (n * 4 + 1) + 1 + x * 4)
    }
  const chunk = (t, d) => {
    const o = Buffer.alloc(d.length + 12)
    o.writeUInt32BE(d.length)
    o.write(t, 4)
    d.copy(o, 8)
    o.writeUInt32BE(crc32(o.subarray(4, d.length + 8)), d.length + 8)
    return o
  }
  const h = Buffer.alloc(13)
  h.writeUInt32BE(n)
  h.writeUInt32BE(n, 4)
  h.set([8, 6], 8)
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', h),
    chunk('IDAT', deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0)),
  ])
}
mkdirSync('build', { recursive: true })
writeFileSync('public/icon-192.png', png(192))
writeFileSync('public/icon-512.png', png(512))
writeFileSync('build/icon.png', png(512))
