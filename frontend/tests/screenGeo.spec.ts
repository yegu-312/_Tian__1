import { describe, expect, it } from 'vitest'
import type { DemGrid, GeoCollection, GeoFeature } from '@/assets/geo'
import {
  buildRegionShapes,
  collectBoundarySegments,
  createProjection,
  rasterizeRegions,
  regionAnchor,
  sampleDem,
  scaleBarLength,
  type MapBounds,
} from '@/utils/screenGeo'

function square(adcode: number, name: string, minLon: number): GeoFeature {
  return {
    type: 'Feature',
    properties: {
      adcode,
      name,
      level: 'city',
      center: [minLon + 0.5, 0.5],
    },
    geometry: {
      type: 'Polygon',
      coordinates: [
        [
          [minLon, 0],
          [minLon + 1, 0],
          [minLon + 1, 1],
          [minLon, 1],
          [minLon, 0],
        ],
      ],
    },
  }
}

function collection(features: GeoFeature[]): GeoCollection {
  return { type: 'FeatureCollection', features }
}

describe('screenGeo', () => {
  it('normalizes the longest side to 2 and keeps the aspect ratio', () => {
    const projection = createProjection(collection([square(1, '甲市', 0)]))

    expect(projection.bounds.height).toBeCloseTo(2)
    expect(projection.bounds.width).toBeCloseTo(2 * Math.cos((27.6 * Math.PI) / 180))
    expect(projection.project(0.5, 0.5)[0]).toBeCloseTo(0)
    expect(projection.project(0.5, 0.5)[1]).toBeCloseTo(0)
    expect(projection.project(0, 0)[1]).toBeCloseTo(-1)
    expect(projection.project(0, 1)[1]).toBeCloseTo(1)
  })

  it('builds polygons and keeps the declared center as the label anchor', () => {
    const feature = square(1, '甲市', 0)
    const projection = createProjection(collection([feature]))
    const [shape] = buildRegionShapes([feature], projection)

    expect(shape.polygons).toHaveLength(1)
    expect(shape.polygons[0].outer).toHaveLength(4)
    const anchor = regionAnchor(shape, projection)
    expect(anchor[0]).toBeCloseTo(0)
    expect(anchor[1]).toBeCloseTo(0)
  })

  it('treats shared edges as inner boundaries and lone edges as outline', () => {
    const features = [square(1, '甲市', 0), square(2, '乙市', 1)]
    const projection = createProjection(collection(features))
    const shapes = buildRegionShapes(features, projection)
    const { all, outer } = collectBoundarySegments(shapes)

    expect(all).toHaveLength(7)
    expect(outer).toHaveLength(6)
  })

  it('unprojects back to the original longitude and latitude', () => {
    const projection = createProjection(collection([square(1, '甲市', 115)]))
    const [lon, lat] = projection.unproject(...projection.project(115.3, 0.7))

    expect(lon).toBeCloseTo(115.3, 9)
    expect(lat).toBeCloseTo(0.7, 9)
  })

  it('rasterizes adjacent regions into an id map with 0 outside', () => {
    const features = [square(1, '甲市', 0), square(2, '乙市', 1)]
    const projection = createProjection(collection(features))
    const shapes = buildRegionShapes(features, projection)
    const { minX, minY, width, height } = projection.bounds
    // 外扩一个像素：6×4 网格里中间 4×2 为两个区域，四周一圈为区域外
    const padded: MapBounds = {
      ...projection.bounds,
      minX: minX - width / 4,
      maxX: minX + (width * 5) / 4,
      minY: minY - height / 2,
      maxY: minY + (height * 3) / 2,
      width: (width * 3) / 2,
      height: height * 2,
    }

    expect(Array.from(rasterizeRegions(shapes, padded, 6, 4))).toEqual([
      0, 0, 0, 0, 0, 0,
      0, 1, 1, 2, 2, 0,
      0, 1, 1, 2, 2, 0,
      0, 0, 0, 0, 0, 0,
    ])
  })

  it('samples the DEM bilinearly with row 0 at the north and clamps at the edges', () => {
    const dem: DemGrid = {
      bounds: [0, 0, 2, 2],
      width: 2,
      height: 2,
      // 西北 10、东北 20、西南 30、东南 40
      elevation: Float32Array.from([10, 20, 30, 40]),
    }

    expect(sampleDem(dem, 0.5, 1.5)).toBeCloseTo(10)
    expect(sampleDem(dem, 1, 1)).toBeCloseTo(25)
    expect(sampleDem(dem, 1.5, 1)).toBeCloseTo(30)
    expect(sampleDem(dem, -5, 10)).toBeCloseTo(10)
    expect(sampleDem(dem, 9, -9)).toBeCloseTo(40)
  })

  it('picks the longest 1/2/5 scale bar that fits', () => {
    expect(scaleBarLength(0.6, 120)).toEqual({ km: 50, pixels: 50 / 0.6 })
    expect(scaleBarLength(0.2, 120)).toEqual({ km: 20, pixels: 100 })
    expect(scaleBarLength(0.1, 120)).toEqual({ km: 10, pixels: 100 })
    expect(scaleBarLength(1, 100)).toEqual({ km: 100, pixels: 100 })
  })
})
