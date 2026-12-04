import type { DemGrid, GeoCollection, GeoFeature } from '@/assets/geo'

export type XY = [number, number]

export interface MapBounds {
  minX: number
  maxX: number
  minY: number
  maxY: number
  width: number
  height: number
  centerX: number
  centerY: number
}

export interface RegionPolygon {
  outer: XY[]
  holes: XY[][]
}

export interface RegionShape {
  feature: GeoFeature
  polygons: RegionPolygon[]
}

export interface MapProjection {
  bounds: MapBounds
  /** 每 1 个投影单位对应的纬度度数，用于把高程坡度换算到同一尺度 */
  degreesPerUnit: number
  project: (lon: number, lat: number) => XY
  unproject: (x: number, y: number) => XY
}

export type Segment = [XY, XY]

const CENTER_LAT = 27.6
const LON_SCALE = Math.cos((CENTER_LAT * Math.PI) / 180)
const MAP_SIZE = 2

interface RawGeometry {
  type?: string
  coordinates?: unknown
}

type Ring = number[][]

/** 遍历 Polygon / MultiPolygon 的每个环，避免每处重复判类型 */
export function forEachRing(geometry: unknown, visit: (ring: Ring) => void) {
  const geo = geometry as RawGeometry | null
  if (!geo?.coordinates) return
  if (geo.type === 'Polygon') {
    ;(geo.coordinates as Ring[]).forEach(visit)
    return
  }
  if (geo.type !== 'MultiPolygon') return
  ;(geo.coordinates as Ring[][]).forEach((polygon) => polygon.forEach(visit))
}

/** 江西全域做等距圆柱投影，再等比缩放到最长边为 2，保证省市两级共用一套视觉尺度 */
export function createProjection(geo: GeoCollection): MapProjection {
  let minLon = Infinity
  let maxLon = -Infinity
  let minLat = Infinity
  let maxLat = -Infinity

  for (const feature of geo.features) {
    forEachRing(feature.geometry, (ring) => {
      for (const [lon, lat] of ring) {
        const x = lon * LON_SCALE
        if (x < minLon) minLon = x
        if (x > maxLon) maxLon = x
        if (lat < minLat) minLat = lat
        if (lat > maxLat) maxLat = lat
      }
    })
  }

  const centerLon = (minLon + maxLon) / 2
  const centerLat = (minLat + maxLat) / 2
  const scale = MAP_SIZE / Math.max(maxLon - minLon, maxLat - minLat)

  const project = (lon: number, lat: number): XY => [
    (lon * LON_SCALE - centerLon) * scale,
    (lat - centerLat) * scale,
  ]
  const unproject = (x: number, y: number): XY => [
    (x / scale + centerLon) / LON_SCALE,
    y / scale + centerLat,
  ]

  return {
    bounds: {
      minX: (minLon - centerLon) * scale,
      maxX: (maxLon - centerLon) * scale,
      minY: (minLat - centerLat) * scale,
      maxY: (maxLat - centerLat) * scale,
      width: (maxLon - minLon) * scale,
      height: (maxLat - minLat) * scale,
      centerX: 0,
      centerY: 0,
    },
    degreesPerUnit: 1 / scale,
    project,
    unproject,
  }
}

function toRing(ring: Ring, projection: MapProjection): XY[] {
  const points = ring.map(([lon, lat]) => projection.project(lon, lat))
  const first = points[0]
  const last = points[points.length - 1]
  if (points.length > 1 && first[0] === last[0] && first[1] === last[1]) points.pop()
  return points
}

export function buildRegionShapes(
  features: GeoFeature[],
  projection: MapProjection,
): RegionShape[] {
  return features.map((feature) => {
    const polygons: RegionPolygon[] = []
    const geo = feature.geometry as RawGeometry | null
    if (geo?.coordinates) {
      const groups: Ring[][] =
        geo.type === 'Polygon'
          ? [geo.coordinates as Ring[]]
          : geo.type === 'MultiPolygon'
            ? (geo.coordinates as Ring[][])
            : []
      for (const rings of groups) {
        const [outer, ...holes] = rings.map((ring) => toRing(ring, projection))
        if (outer?.length) polygons.push({ outer, holes })
      }
    }
    return { feature, polygons }
  })
}

/** 标签锚点优先用数据自带的 center，避免重心落在多边形外 */
export function regionAnchor(shape: RegionShape, projection: MapProjection): XY {
  const { center, centroid } = shape.feature.properties
  const source = center ?? centroid
  if (source) return projection.project(source[0], source[1])

  const outer = shape.polygons[0]?.outer ?? []
  let minX = Infinity
  let maxX = -Infinity
  let minY = Infinity
  let maxY = -Infinity
  for (const [x, y] of outer) {
    if (x < minX) minX = x
    if (x > maxX) maxX = x
    if (y < minY) minY = y
    if (y > maxY) maxY = y
  }
  return [(minX + maxX) / 2, (minY + maxY) / 2]
}

function segmentKey(a: XY, b: XY): string {
  const q = (value: number) => value.toFixed(5)
  const first = `${q(a[0])},${q(a[1])}`
  const second = `${q(b[0])},${q(b[1])}`
  return first < second ? `${first}|${second}` : `${second}|${first}`
}

export function shapeSegments(shape: RegionShape): Segment[] {
  const segments: Segment[] = []
  for (const polygon of shape.polygons) {
    for (const ring of [polygon.outer, ...polygon.holes]) {
      for (let index = 0; index < ring.length; index += 1) {
        segments.push([ring[index], ring[(index + 1) % ring.length]])
      }
    }
  }
  return segments
}

/**
 * 相邻市/县共享的边界点完全一致，出现两次的线段即内部界线，
 * 只出现一次的线段拼出外轮廓，用于省界/市界的分级发光。
 */
export function collectBoundarySegments(shapes: RegionShape[]) {
  const counts = new Map<string, { segment: Segment; count: number }>()

  for (const shape of shapes) {
    for (const segment of shapeSegments(shape)) {
      const key = segmentKey(segment[0], segment[1])
      const found = counts.get(key)
      if (found) found.count += 1
      else counts.set(key, { segment, count: 1 })
    }
  }

  const all: Segment[] = []
  const outer: Segment[] = []
  for (const { segment, count } of counts.values()) {
    all.push(segment)
    if (count === 1) outer.push(segment)
  }
  return { all, outer }
}

/**
 * 按行扫描把各区域栅格化为编号图：值为区域序号 + 1，0 表示区域外；第 0 行在最南端。
 * 用奇偶规则处理飞地与内环，像素中心落在哪个多边形内就归属哪个区域，结果无抗锯齿混色。
 */
export function rasterizeRegions(
  shapes: RegionShape[],
  bounds: MapBounds,
  cols: number,
  rows: number,
): Uint8Array {
  if (shapes.length > 255) throw new Error('区域数量超过编号图上限 255')
  const ids = new Uint8Array(cols * rows)
  const cellWidth = bounds.width / cols
  const cellHeight = bounds.height / rows
  const crossings: number[] = []

  for (let row = 0; row < rows; row += 1) {
    const y = bounds.minY + (row + 0.5) * cellHeight
    shapes.forEach((shape, index) => {
      crossings.length = 0
      for (const polygon of shape.polygons) {
        for (const ring of [polygon.outer, ...polygon.holes]) {
          for (let point = 0; point < ring.length; point += 1) {
            const [ax, ay] = ring[point]
            const [bx, by] = ring[(point + 1) % ring.length]
            if (ay > y === by > y) continue
            crossings.push(ax + ((y - ay) / (by - ay)) * (bx - ax))
          }
        }
      }
      crossings.sort((a, b) => a - b)
      for (let pair = 0; pair + 1 < crossings.length; pair += 2) {
        const start = Math.max(0, Math.ceil((crossings[pair] - bounds.minX) / cellWidth - 0.5))
        const end = Math.min(cols - 1, Math.floor((crossings[pair + 1] - bounds.minX) / cellWidth - 0.5))
        if (end >= start) ids.fill(index + 1, row * cols + start, row * cols + end + 1)
      }
    })
  }

  return ids
}

/** 比例尺取 1/2/5×10ⁿ 千米中不超过 maxPixels 的最长刻度 */
export function scaleBarLength(kmPerPixel: number, maxPixels: number) {
  const limit = kmPerPixel * maxPixels
  const magnitude = 10 ** Math.floor(Math.log10(limit))
  const ratio = limit / magnitude
  const km = (ratio >= 5 ? 5 : ratio >= 2 ? 2 : 1) * magnitude
  return { km, pixels: km / kmPerPixel }
}

/** 在经纬度网格高程上做双线性采样，超出范围时取最近边缘 */
export function sampleDem(dem: DemGrid, lon: number, lat: number): number {
  const [lon0, lat0, lon1, lat1] = dem.bounds
  const fx = ((lon - lon0) / (lon1 - lon0)) * dem.width - 0.5
  const fy = ((lat1 - lat) / (lat1 - lat0)) * dem.height - 0.5
  const x0 = Math.max(0, Math.min(dem.width - 1, Math.floor(fx)))
  const y0 = Math.max(0, Math.min(dem.height - 1, Math.floor(fy)))
  const x1 = Math.min(dem.width - 1, x0 + 1)
  const y1 = Math.min(dem.height - 1, y0 + 1)
  const u = Math.max(0, Math.min(1, fx - x0))
  const v = Math.max(0, Math.min(1, fy - y0))
  const { elevation, width } = dem
  const top = elevation[y0 * width + x0] * (1 - u) + elevation[y0 * width + x1] * u
  const bottom = elevation[y1 * width + x0] * (1 - u) + elevation[y1 * width + x1] * u
  return top * (1 - v) + bottom * v
}
