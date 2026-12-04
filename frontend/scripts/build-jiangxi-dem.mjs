// 生成数据大屏三维地图使用的江西省真实高程图（DEM）。
// 数据来源：AWS Open Data「Terrain Tiles」Terrarium 编码瓦片（SRTM、GMTED 等公开高程数据汇编）。
// 输出：src/assets/geo/jiangxi-dem.png（8 位灰度，开方编码）与 jiangxi-dem.json（范围与编码说明）。
// 用法：node scripts/build-jiangxi-dem.mjs
import { existsSync } from 'node:fs'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import zlib from 'node:zlib'

const ZOOM = 9
const TILE_SIZE = 256
const PIXEL_DEGREES = 0.003
const BOUNDS_MARGIN = 0.02
const MASK_MARGIN_PX = 8
const MAX_ELEVATION = 2200
const TILE_URL = 'https://s3.amazonaws.com/elevation-tiles-prod/terrarium'

const root = dirname(dirname(fileURLToPath(import.meta.url)))
const geoDir = join(root, 'src/assets/geo')
const cacheDir = join(tmpdir(), 'aquaguard-terrarium')

const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n
  for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
  return c >>> 0
})

function crc32(buffer) {
  let crc = 0xffffffff
  for (const byte of buffer) crc = CRC_TABLE[(crc ^ byte) & 0xff] ^ (crc >>> 8)
  return (crc ^ 0xffffffff) >>> 0
}

function paeth(a, b, c) {
  const p = a + b - c
  const pa = Math.abs(p - a)
  const pb = Math.abs(p - b)
  const pc = Math.abs(p - c)
  if (pa <= pb && pa <= pc) return a
  return pb <= pc ? b : c
}

/** 只解码 Terrarium 瓦片用到的 8 位 RGB / RGBA 非隔行 PNG */
function decodePng(buffer) {
  let offset = 8
  let width = 0
  let height = 0
  let channels = 0
  const chunks = []

  while (offset < buffer.length) {
    const length = buffer.readUInt32BE(offset)
    const type = buffer.toString('ascii', offset + 4, offset + 8)
    const data = buffer.subarray(offset + 8, offset + 8 + length)
    if (type === 'IHDR') {
      width = data.readUInt32BE(0)
      height = data.readUInt32BE(4)
      const bitDepth = data[8]
      const colorType = data[9]
      const interlace = data[12]
      if (bitDepth !== 8 || interlace !== 0 || (colorType !== 2 && colorType !== 6)) {
        throw new Error(`不支持的瓦片格式：bitDepth=${bitDepth} colorType=${colorType} interlace=${interlace}`)
      }
      channels = colorType === 2 ? 3 : 4
    } else if (type === 'IDAT') {
      chunks.push(data)
    } else if (type === 'IEND') {
      break
    }
    offset += 12 + length
  }

  const raw = zlib.inflateSync(Buffer.concat(chunks))
  const stride = width * channels
  const pixels = new Uint8Array(width * height * channels)

  for (let y = 0; y < height; y += 1) {
    const filter = raw[y * (stride + 1)]
    const source = y * (stride + 1) + 1
    const target = y * stride
    for (let x = 0; x < stride; x += 1) {
      const value = raw[source + x]
      const left = x >= channels ? pixels[target + x - channels] : 0
      const up = y > 0 ? pixels[target - stride + x] : 0
      const upLeft = y > 0 && x >= channels ? pixels[target - stride + x - channels] : 0
      let result = value
      if (filter === 1) result = value + left
      else if (filter === 2) result = value + up
      else if (filter === 3) result = value + ((left + up) >> 1)
      else if (filter === 4) result = value + paeth(left, up, upLeft)
      pixels[target + x] = result & 0xff
    }
  }

  const elevation = new Float32Array(width * height)
  for (let index = 0; index < elevation.length; index += 1) {
    const offsetPixel = index * channels
    elevation[index] =
      pixels[offsetPixel] * 256 + pixels[offsetPixel + 1] + pixels[offsetPixel + 2] / 256 - 32768
  }
  return { width, height, elevation }
}

function chunk(type, data) {
  const length = Buffer.alloc(4)
  length.writeUInt32BE(data.length)
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data])
  const crc = Buffer.alloc(4)
  crc.writeUInt32BE(crc32(body))
  return Buffer.concat([length, body, crc])
}

/** 8 位灰度 PNG；逐行挑选残差最小的滤波器，压缩体积 */
function encodeGrayPng(width, height, values) {
  const raw = Buffer.alloc((width + 1) * height)
  const candidate = Buffer.alloc(width)

  for (let y = 0; y < height; y += 1) {
    const row = y * width
    let bestFilter = 0
    let bestScore = Infinity
    let best = null
    for (const filter of [0, 1, 2, 4]) {
      let score = 0
      for (let x = 0; x < width; x += 1) {
        const value = values[row + x]
        const left = x > 0 ? values[row + x - 1] : 0
        const up = y > 0 ? values[row - width + x] : 0
        const upLeft = x > 0 && y > 0 ? values[row - width + x - 1] : 0
        let encoded = value
        if (filter === 1) encoded = value - left
        else if (filter === 2) encoded = value - up
        else if (filter === 4) encoded = value - paeth(left, up, upLeft)
        encoded &= 0xff
        candidate[x] = encoded
        score += encoded < 128 ? encoded : 256 - encoded
      }
      if (score < bestScore) {
        bestScore = score
        bestFilter = filter
        best = Buffer.from(candidate)
      }
    }
    raw[y * (width + 1)] = bestFilter
    best.copy(raw, y * (width + 1) + 1)
  }

  const header = Buffer.alloc(13)
  header.writeUInt32BE(width, 0)
  header.writeUInt32BE(height, 4)
  header[8] = 8
  header[9] = 0
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', header),
    chunk('IDAT', zlib.deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ])
}

function forEachPolygon(geometry, visit) {
  if (geometry.type === 'Polygon') visit(geometry.coordinates)
  else if (geometry.type === 'MultiPolygon') geometry.coordinates.forEach(visit)
}

function mercatorPixel(lon, lat) {
  const scale = TILE_SIZE * 2 ** ZOOM
  const rad = (lat * Math.PI) / 180
  return [
    ((lon + 180) / 360) * scale,
    ((1 - Math.log(Math.tan(rad) + 1 / Math.cos(rad)) / Math.PI) / 2) * scale,
  ]
}

async function loadTile(x, y) {
  const file = join(cacheDir, `${ZOOM}-${x}-${y}.png`)
  if (!existsSync(file)) {
    const response = await fetch(`${TILE_URL}/${ZOOM}/${x}/${y}.png`)
    if (!response.ok) throw new Error(`瓦片 ${ZOOM}/${x}/${y} 下载失败：HTTP ${response.status}`)
    await writeFile(file, Buffer.from(await response.arrayBuffer()))
  }
  const tile = decodePng(await readFile(file))
  if (tile.width !== TILE_SIZE || tile.height !== TILE_SIZE) {
    throw new Error(`瓦片 ${ZOOM}/${x}/${y} 尺寸异常：${tile.width}×${tile.height}`)
  }
  return tile.elevation
}

/** 按行扫描各市多边形（奇偶规则），再膨胀几个像素，保留边缘双线性插值所需的邻域 */
function rasterizeMask(features, grid) {
  const { width, height, lon0, lat1 } = grid
  const mask = new Uint8Array(width * height)

  for (let y = 0; y < height; y += 1) {
    const lat = lat1 - (y + 0.5) * PIXEL_DEGREES
    for (const feature of features) {
      const crossings = []
      forEachPolygon(feature.geometry, (rings) => {
        for (const ring of rings) {
          for (let index = 0; index < ring.length - 1; index += 1) {
            const [ax, ay] = ring[index]
            const [bx, by] = ring[index + 1]
            if (ay > lat === by > lat) continue
            crossings.push(ax + ((lat - ay) / (by - ay)) * (bx - ax))
          }
        }
      })
      crossings.sort((a, b) => a - b)
      for (let index = 0; index + 1 < crossings.length; index += 2) {
        const start = Math.max(0, Math.ceil((crossings[index] - lon0) / PIXEL_DEGREES - 0.5))
        const end = Math.min(width - 1, Math.floor((crossings[index + 1] - lon0) / PIXEL_DEGREES - 0.5))
        mask.fill(1, y * width + start, y * width + end + 1)
      }
    }
  }

  const horizontal = new Uint8Array(mask.length)
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      let value = 0
      for (let k = -MASK_MARGIN_PX; k <= MASK_MARGIN_PX && !value; k += 1) {
        const sx = x + k
        if (sx >= 0 && sx < width) value = mask[y * width + sx]
      }
      horizontal[y * width + x] = value
    }
  }
  const dilated = new Uint8Array(mask.length)
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      let value = 0
      for (let k = -MASK_MARGIN_PX; k <= MASK_MARGIN_PX && !value; k += 1) {
        const sy = y + k
        if (sy >= 0 && sy < height) value = horizontal[sy * width + x]
      }
      dilated[y * width + x] = value
    }
  }
  return dilated
}

async function main() {
  await mkdir(cacheDir, { recursive: true })
  const geo = JSON.parse(await readFile(join(geoDir, 'jiangxi.json'), 'utf8'))

  let minLon = Infinity
  let maxLon = -Infinity
  let minLat = Infinity
  let maxLat = -Infinity
  for (const feature of geo.features) {
    forEachPolygon(feature.geometry, (rings) => {
      for (const [lon, lat] of rings[0]) {
        minLon = Math.min(minLon, lon)
        maxLon = Math.max(maxLon, lon)
        minLat = Math.min(minLat, lat)
        maxLat = Math.max(maxLat, lat)
      }
    })
  }

  const lon0 = Number((minLon - BOUNDS_MARGIN).toFixed(3))
  const lat1 = Number((maxLat + BOUNDS_MARGIN).toFixed(3))
  const width = Math.ceil((maxLon + BOUNDS_MARGIN - lon0) / PIXEL_DEGREES)
  const height = Math.ceil((lat1 - (minLat - BOUNDS_MARGIN)) / PIXEL_DEGREES)
  const lon1 = Number((lon0 + width * PIXEL_DEGREES).toFixed(3))
  const lat0 = Number((lat1 - height * PIXEL_DEGREES).toFixed(3))

  const [px0, py0] = mercatorPixel(lon0, lat1)
  const [px1, py1] = mercatorPixel(lon1, lat0)
  const tileX0 = Math.floor(px0 / TILE_SIZE)
  const tileY0 = Math.floor(py0 / TILE_SIZE)
  const tileX1 = Math.floor(px1 / TILE_SIZE)
  const tileY1 = Math.floor(py1 / TILE_SIZE)

  const tiles = new Map()
  for (let ty = tileY0; ty <= tileY1; ty += 1) {
    for (let tx = tileX0; tx <= tileX1; tx += 1) {
      tiles.set(`${tx}/${ty}`, await loadTile(tx, ty))
    }
  }
  console.log(`已载入 ${tiles.size} 张 z${ZOOM} 瓦片`)

  const sample = (gx, gy) => {
    const tx = Math.floor(gx / TILE_SIZE)
    const ty = Math.floor(gy / TILE_SIZE)
    const tile = tiles.get(`${tx}/${ty}`)
    return tile[(Math.floor(gy) - ty * TILE_SIZE) * TILE_SIZE + (Math.floor(gx) - tx * TILE_SIZE)]
  }

  const mask = rasterizeMask(geo.features, { width, height, lon0, lat1 })
  const values = new Uint8Array(width * height)
  let peak = 0

  for (let y = 0; y < height; y += 1) {
    const lat = lat1 - (y + 0.5) * PIXEL_DEGREES
    for (let x = 0; x < width; x += 1) {
      const index = y * width + x
      if (!mask[index]) continue
      const [gx, gy] = mercatorPixel(lon0 + (x + 0.5) * PIXEL_DEGREES, lat)
      const fx = gx - 0.5
      const fy = gy - 0.5
      const ix = Math.floor(fx)
      const iy = Math.floor(fy)
      const u = fx - ix
      const v = fy - iy
      const top = sample(ix, iy) * (1 - u) + sample(ix + 1, iy) * u
      const bottom = sample(ix, iy + 1) * (1 - u) + sample(ix + 1, iy + 1) * u
      const elevation = Math.max(0, Math.min(MAX_ELEVATION, top * (1 - v) + bottom * v))
      peak = Math.max(peak, elevation)
      values[index] = Math.round(Math.sqrt(elevation / MAX_ELEVATION) * 255)
    }
  }

  const png = encodeGrayPng(width, height, values)
  await writeFile(join(geoDir, 'jiangxi-dem.png'), png)
  await writeFile(
    join(geoDir, 'jiangxi-dem.json'),
    `${JSON.stringify(
      {
        source: 'AWS Open Data Terrain Tiles (Terrarium), z9',
        bounds: [lon0, lat0, lon1, lat1],
        width,
        height,
        maxElevation: MAX_ELEVATION,
        encoding: 'elevation = (value / 255)^2 * maxElevation',
      },
      null,
      2,
    )}\n`,
  )
  console.log(`DEM ${width}×${height}，峰值 ${peak.toFixed(0)} m，PNG ${(png.length / 1024).toFixed(0)} KB`)
}

await main()
