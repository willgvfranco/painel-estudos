// Desenha os ícones do app. Rode de novo se mudar as cores: node scripts/icons.mjs
import { deflateSync, crc32 } from 'node:zlib'
import { mkdirSync, writeFileSync } from 'node:fs'
function png(n) {
  const raw = Buffer.alloc(n * (n * 4 + 1))
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    let r = 0, g = 0, b = 0
    for (let k = 0; k < 4; k++) {
      const u = (x + (k % 2) / 2 + .25) / n - .5, v = (y + (k >> 1) / 2 + .25) / n - .5, d = Math.hypot(u, v)
      const ring = d > .27 && d < .335, on = ring && !(u < 0 && v < 0), tri = u > -.075 && u < .13 && Math.abs(v) < (.13 - u) * .62
      const c = on ? [51, 140, 237] : ring ? [60, 70, 84] : tri ? [242, 242, 242] : [18, 18, 18]
      r += c[0] / 4; g += c[1] / 4; b += c[2] / 4
    }
    raw.set([r, g, b, 255], y * (n * 4 + 1) + 1 + x * 4)
  }
  const chunk = (t, d) => { const o = Buffer.alloc(d.length + 12); o.writeUInt32BE(d.length); o.write(t, 4); d.copy(o, 8); o.writeUInt32BE(crc32(o.subarray(4, d.length + 8)), d.length + 8); return o }
  const h = Buffer.alloc(13); h.writeUInt32BE(n); h.writeUInt32BE(n, 4); h.set([8, 6], 8)
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', h), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))])
}
mkdirSync('build', { recursive: true })
writeFileSync('public/icon-192.png', png(192)); writeFileSync('public/icon-512.png', png(512)); writeFileSync('build/icon.png', png(512))
