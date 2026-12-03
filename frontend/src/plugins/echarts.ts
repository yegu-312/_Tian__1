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
  history: '#2fd8c2',
  prediction: '#6b9bff',
  floor: '#ff6b6b',
  on: '#f5b544',
  off: '#2fd39b',
  temperature: '#ff9f5a',
  ph: '#a78bfa',
  ammonia: '#4aa8ff',
  grid: 'rgba(255, 255, 255, 0.08)',
  axis: '#6f8f99',
  ink: '#e6f5f6',
  muted: '#6f8f99',
}

export const baseGrid = { left: 46, right: 18, top: 28, bottom: 34 }
