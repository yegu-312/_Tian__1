/**
 * ECharts 按需注册：只引入实际用到的图表与组件，避免整包体积。
 * 新增图表类型时在这里补充注册，不要在业务组件里直接 import 'echarts'。
 */
import { use } from 'echarts/core'
import {
  BarChart,
  EffectScatterChart,
  GaugeChart,
  LineChart,
  MapChart,
  PieChart,
  ScatterChart,
} from 'echarts/charts'
import {
  DataZoomComponent,
  GeoComponent,
  GridComponent,
  LegendComponent,
  MarkAreaComponent,
  MarkLineComponent,
  TitleComponent,
  TooltipComponent,
  VisualMapComponent,
} from 'echarts/components'
import { LabelLayout, UniversalTransition } from 'echarts/features'
import { CanvasRenderer } from 'echarts/renderers'
import { init, registerMap, type ECharts } from 'echarts/core'

use([
  LineChart,
  BarChart,
  ScatterChart,
  EffectScatterChart,
  PieChart,
  GaugeChart,
  MapChart,
  GridComponent,
  GeoComponent,
  TooltipComponent,
  LegendComponent,
  DataZoomComponent,
  MarkLineComponent,
  MarkAreaComponent,
  TitleComponent,
  VisualMapComponent,
  LabelLayout,
  UniversalTransition,
  CanvasRenderer,
])

export { init, registerMap }
export type { ECharts }

/** 统一主题常量，避免每个图表各写一套颜色 */
export const chartColors = {
  history: '#0b91cd',
  prediction: '#6b8fe8',
  floor: '#d94a45',
  on: '#d98a10',
  off: '#17a673',
  temperature: '#e07a2f',
  ph: '#6b6fd8',
  ammonia: '#2b7fd4',
  grid: '#e6f0f6',
  axis: '#7d9db2',
  ink: '#123c56',
  muted: '#7795ab',
}

export const baseGrid = { left: 46, right: 18, top: 28, bottom: 34 }
