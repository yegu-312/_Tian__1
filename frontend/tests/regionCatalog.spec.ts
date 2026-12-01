import { describe, expect, it } from 'vitest'
import { cityOptions, countiesOf } from '@/utils/regionCatalog'

describe('regionCatalog', () => {
  it('覆盖江西 11 个地级市', () => {
    expect(cityOptions).toHaveLength(11)
    expect(cityOptions.map((item) => item.value)).toContain('赣州市')
  })

  it('赣州市下辖县区可级联查询', () => {
    const counties = countiesOf('赣州市')
    expect(counties.length).toBeGreaterThan(10)
    expect(counties.map((item) => item.value)).toContain('章贡区')
  })

  it('未选择城市时县区列表为空', () => {
    expect(countiesOf('')).toEqual([])
  })
})
