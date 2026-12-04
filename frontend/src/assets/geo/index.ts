import demMeta from './jiangxi-dem.json'
import demUrl from './jiangxi-dem.png'
import jiangxiSource from './jiangxi.json'
import regionIndexSource from './region-index.json'

export interface GeoProperties {
  adcode: number
  name: string
  level?: string
  parent?: { adcode: number }
  center?: [number, number]
  centroid?: [number, number]
}

export interface GeoFeature {
  type: 'Feature'
  properties: GeoProperties
  geometry: unknown
}

export interface GeoCollection {
  type: 'FeatureCollection'
  features: GeoFeature[]
}

/** 江西省经纬度网格高程（米），第 0 行在最北端；由 scripts/build-jiangxi-dem.mjs 生成 */
export interface DemGrid {
  bounds: [lon0: number, lat0: number, lon1: number, lat1: number]
  width: number
  height: number
  elevation: Float32Array
}

let demRequest: Promise<DemGrid> | null = null

async function decodeDem(): Promise<DemGrid> {
  const response = await fetch(demUrl)
  if (!response.ok) throw new Error(`地形高程数据加载失败：HTTP ${response.status}`)
  const bitmap = await createImageBitmap(await response.blob(), {
    colorSpaceConversion: 'none',
    premultiplyAlpha: 'none',
  })

  const canvas = document.createElement('canvas')
  canvas.width = bitmap.width
  canvas.height = bitmap.height
  const context = canvas.getContext('2d', { willReadFrequently: true })
  if (!context) throw new Error('当前浏览器不支持 Canvas 2D，无法解码地形高程')
  context.drawImage(bitmap, 0, 0)
  bitmap.close()

  const pixels = context.getImageData(0, 0, canvas.width, canvas.height).data
  const elevation = new Float32Array(canvas.width * canvas.height)
  for (let index = 0; index < elevation.length; index += 1) {
    elevation[index] = (pixels[index * 4] / 255) ** 2 * demMeta.maxElevation
  }

  return {
    bounds: demMeta.bounds as DemGrid['bounds'],
    width: canvas.width,
    height: canvas.height,
    elevation,
  }
}

/** 高程图只解码一次；失败时清空缓存，下次进入大屏可重试 */
export function loadJiangxiDem() {
  demRequest ??= decodeDem().catch((error: unknown) => {
    demRequest = null
    throw error
  })
  return demRequest
}

const cityLoaders = import.meta.glob<{ default: GeoCollection }>('./city-*.json')

export async function loadCityGeo(code: string) {
  const loader = cityLoaders[`./city-${code}.json`]
  if (!loader) return jiangxiGeo
  return (await loader()).default as unknown as GeoCollection
}

export const jiangxiGeo = jiangxiSource as unknown as GeoCollection
export const allRegionFeatures: GeoFeature[] = [
  ...jiangxiGeo.features,
  ...(regionIndexSource as unknown as GeoProperties[]).map((properties) => ({
    type: 'Feature' as const,
    properties,
    geometry: null,
  })),
]
