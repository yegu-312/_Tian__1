/* ==========================================================================
   AquaGuard · 数据大屏（演示数据，不连后端）
   ========================================================================== */
(function () {
  'use strict';

  const C = {
    cyan: '#38bdf8',
    cyan2: '#22d3ee',
    good: '#34d399',
    warn: '#fbbf24',
    bad: '#f87171',
    violet: '#a78bfa',
    text: '#dbeafe',
    muted: '#7d9bc4',
    grid: 'rgba(56,189,248,0.10)'
  };

  /* ---------------- 假数据 ---------------- */
  const SEED = 20261124;

  function rng(seed) {
    let s = seed % 2147483647;
    if (s <= 0) s += 2147483646;
    return function () {
      s = (s * 16807) % 2147483647;
      return (s - 1) / 2147483646;
    };
  }

  const POND_DEFS = [
    { name: '一号塘', area: 12.5, depth: 2.0, species: '草鱼', count: 8000, date: '2026-06-12', mode: '土塘', source: '河水', manager: '张建国', status: '在养', do: 5.9, temp: 23.4, ph: 7.50, nh3: 0.34, x: 18, y: 26 },
    { name: '二号塘', area: 8.0, depth: 1.8, species: '鲫鱼', count: 6000, date: '2026-07-03', mode: '土塘', source: '河水', manager: '李水生', status: '在养', do: 4.7, temp: 24.1, ph: 7.42, nh3: 0.52, x: 42, y: 18 },
    { name: '三号塘', area: 15.2, depth: 2.4, species: '南美白对虾', count: 120000, date: '2026-05-28', mode: '高位池', source: '水库', manager: '王海涛', status: '在养', do: 6.4, temp: 25.8, ph: 8.10, nh3: 0.18, x: 68, y: 30 },
    { name: '四号塘', area: 6.4, depth: 1.6, species: '黄颡鱼', count: 4200, date: '2026-08-09', mode: '土塘', source: '井水', manager: '陈志强', status: '在养', do: 2.6, temp: 26.3, ph: 7.18, nh3: 0.86, x: 86, y: 16 },
    { name: '五号塘', area: 9.8, depth: 2.2, species: '鳙鱼', count: 5200, date: '2026-04-18', mode: '土塘', source: '水库', manager: '刘丰收', status: '在养', do: 5.2, temp: 22.7, ph: 7.61, nh3: 0.41, x: 26, y: 62 },
    { name: '六号塘', area: 11.0, depth: 2.0, species: '鲤鱼', count: 7400, date: '2026-06-30', mode: '土塘', source: '河水', manager: '赵国庆', status: '在养', do: 5.5, temp: 23.9, ph: 7.55, nh3: 0.39, x: 54, y: 54 },
    { name: '七号塘', area: 4.6, depth: 1.5, species: '罗非鱼', count: 3800, date: '2026-09-02', mode: '土塘', source: '井水', manager: '孙立军', status: '在养', do: 3.4, temp: 27.1, ph: 7.88, nh3: 0.63, x: 78, y: 66 },
    { name: '八号塘', area: 18.5, depth: 2.6, species: '鲈鱼', count: 15000, date: '2026-03-21', mode: '工厂化', source: '混合', manager: '周文斌', status: '在养', do: 6.8, temp: 21.6, ph: 7.30, nh3: 0.15, x: 40, y: 84 },
    { name: '九号塘', area: 7.2, depth: 1.9, species: '泥鳅', count: 9000, date: '2026-07-25', mode: '土塘', source: '河水', manager: '吴春生', status: '在养', do: 4.2, temp: 24.8, ph: 7.05, nh3: 0.58, x: 66, y: 88 },
    { name: '十号塘', area: 5.0, depth: 1.7, species: '鳜鱼', count: 2600, date: '2026-08-15', mode: '土塘', source: '水库', manager: '郑小龙', status: '在养', do: 5.7, temp: 25.2, ph: 7.72, nh3: 0.31, x: 12, y: 44 },
    { name: '十一号塘', area: 13.8, depth: 2.3, species: '草鱼', count: 9600, date: '2026-05-06', mode: '高位池', source: '河水', manager: '冯远航', status: '在养', do: 6.1, temp: 23.1, ph: 7.58, nh3: 0.27, x: 90, y: 44 },
    { name: '十二号塘', area: 3.2, depth: 1.4, species: '观赏鱼', count: 1500, date: '2026-10-01', mode: '网箱', source: '自来水', manager: '许静', status: '停养', do: 7.2, temp: 20.4, ph: 7.20, nh3: 0.09, x: 34, y: 40 }
  ];

  function doLevel(v) {
    if (v < 3) return 'bad';
    if (v < 5) return 'warn';
    return 'good';
  }

  function buildSeries(base, seed) {
    const rand = rng(seed);
    const out = [];
    for (let i = 0; i < 24; i++) {
      const wave = Math.sin((i - 6) / 24 * Math.PI * 2) * 1.4;
      const v = base + wave + (rand() - 0.5) * 0.6;
      out.push(Math.max(0.8, Number(v.toFixed(2))));
    }
    return out;
  }

  // 把示意坐标(x,y)映射到南昌市域经纬度范围，真实上线后应改用塘口档案里的经纬度
  const GEO_BOX = { lngMin: 115.62, lngMax: 116.25, latMin: 28.35, latMax: 28.95 };

  const PONDS = POND_DEFS.map(function (p, i) {
    return Object.assign({}, p, {
      id: i + 1,
      code: 'POND ' + String(i + 1).padStart(2, '0'),
      lng: GEO_BOX.lngMin + (p.x / 100) * (GEO_BOX.lngMax - GEO_BOX.lngMin),
      lat: GEO_BOX.latMax - (p.y / 100) * (GEO_BOX.latMax - GEO_BOX.latMin),
      series: buildSeries(p.do, SEED + i * 37)
    });
  });

  let selectedId = PONDS[0].id;
  const charts = {};
  let alertTimer = null;

  function pondById(id) {
    return PONDS.filter(function (p) { return p.id === Number(id); })[0];
  }

  /* ---------------- 左侧列表 ---------------- */
  let pondKeyword = '';

  function visiblePonds() {
    const kw = pondKeyword.trim().toLowerCase();
    if (!kw) return PONDS;
    return PONDS.filter(function (p) {
      return (p.name || '').toLowerCase().indexOf(kw) >= 0
        || (p.species || '').toLowerCase().indexOf(kw) >= 0
        || (p.manager || '').toLowerCase().indexOf(kw) >= 0;
    });
  }

  function renderPonds() {
    const box = document.getElementById('pondList');
    const list = visiblePonds();
    if (!list.length) {
      box.innerHTML = '<div class="pond-empty">没有匹配的塘口</div>';
      document.getElementById('pondCount').textContent = '0 / ' + PONDS.length + ' 口';
      return;
    }
    box.innerHTML = list.map(function (p) {
      const level = doLevel(p.do);
      return '<div class="pond-item' + (p.id === selectedId ? ' active' : '') + '" data-pond="' + p.id + '">' +
          '<div class="pond-name"><i class="status-dot ' + (p.status === '停养' ? 'idle' : level) + '"></i>' + p.name + '</div>' +
          '<div class="pond-do ' + level + '">' + p.do.toFixed(2) + '</div>' +
          '<div class="pond-meta">' + p.area.toFixed(1) + ' 亩 · ' + p.species + ' · ' + p.status + '</div>' +
        '</div>';
    }).join('');
    document.getElementById('pondCount').textContent = (pondKeyword.trim() ? list.length + ' / ' + PONDS.length : PONDS.length) + ' 口';

    box.onclick = function (event) {
      const item = event.target.closest('[data-pond]');
      if (!item) return;
      selectPond(Number(item.dataset.pond), false);
    };
  }

  function renderKpis() {
    const active = PONDS.filter(function (p) { return p.status === '在养'; });
    const area = active.reduce(function (sum, p) { return sum + p.area; }, 0);
    const totalDo = active.reduce(function (sum, p) { return sum + p.do; }, 0);
    const avgDo = active.length ? totalDo / active.length : 0;
    const lowCount = PONDS.filter(function (p) { return p.do < 5; }).length;

    const cards = [
      { label: '在养塘口', value: active.length, unit: '口', tone: '' },
      { label: '养殖水面', value: area.toFixed(1), unit: '亩', tone: '' },
      { label: '平均溶氧', value: avgDo.toFixed(2), unit: 'mg/L', tone: avgDo < 5 ? 'warn' : 'good' },
      { label: '低氧塘口', value: lowCount, unit: '口', tone: lowCount > 2 ? 'bad' : 'warn' }
    ];

    document.getElementById('kpis').innerHTML = cards.map(function (c) {
      return '<div class="kpi ' + c.tone + '"><label>' + c.label + '</label>' +
        '<strong>' + c.value + '<small>' + c.unit + '</small></strong></div>';
    }).join('');
  }

  /* ---------------- 选中逻辑 ---------------- */
  function selectPond(id, openDrawer) {
    selectedId = Number(id);
    renderPonds();
    updateDoChart();
    updateMapHighlight();
    if (openDrawer) openProfile(selectedId);
  }

  /* ---------------- 图表 ---------------- */
  function initCharts() {
    charts.map = echarts.init(document.getElementById('chartMap'));
    charts.do = echarts.init(document.getElementById('chartDo'));

    charts.device = echarts.init(document.getElementById('chartDevice'));
    charts.stock = echarts.init(document.getElementById('chartStock'));

    drawMap();
    initTMap();
    updateDoChart();
    renderTodo();
    setInterval(renderTodo, 60000);
    drawDevice();
    drawStock();

    const search = document.getElementById('pondSearch');
    if (search) {
      search.addEventListener('input', function () {
        pondKeyword = search.value || '';
        renderPonds();
      });
    }

    document.querySelectorAll('[data-zoom]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        const action = btn.dataset.zoom;
        if (tmap && tmapReady) {
          const next = action === 'in' ? tmap.getZoom() + 1 : action === 'out' ? tmap.getZoom() - 1 : 10;
          tmap.setZoom(next);
          return;
        }
        applyMapZoom(action === 'in' ? mapZoom + 0.5 : action === 'out' ? mapZoom - 0.5 : 1);
      });
    });

    charts.map.on('click', function (params) {
      if (params && params.data && params.data.id) selectPond(params.data.id, true);
    });

    window.addEventListener('resize', function () {
      Object.keys(charts).forEach(function (k) { charts[k] && charts[k].resize(); });
    });
  }

  let mapReady = false;

  function loadGeo() {
    return fetch('assets/geo/360000.json')
      .then(function (r) { return r.json(); })
      .then(function (json) {
        echarts.registerMap('jiangxi', json);
        mapReady = true;
        return json;
      })
      .catch(function () { return null; });
  }

  function pondPoints() {
    return PONDS.map(function (p) {
      const level = doLevel(p.status === '停养' ? 7 : p.do);
      return {
        id: p.id,
        name: p.name,
        value: [p.lng, p.lat],
        size: 9 + Math.sqrt(p.area) * 2.2,
        do: p.do,
        area: p.area,
        species: p.species,
        manager: p.manager,
        status: p.status,
        itemStyle: {
          color: p.status === '停养' ? '#5b7a8c' : (level === 'good' ? C.good : level === 'warn' ? C.warn : C.bad),
          shadowBlur: 12,
          shadowColor: p.status === '停养' ? 'rgba(91,122,140,.5)'
            : (level === 'good' ? 'rgba(52,211,153,.75)' : level === 'warn' ? 'rgba(251,191,36,.75)' : 'rgba(248,113,113,.75)')
        }
      };
    });
  }

  function drawMap() {
    // 地图边界还没注册好就先加载，避免 echarts 报 regions 未定义
    if (!mapReady) {
      loadGeo().then(function (json) { if (json) drawMap(); });
      return;
    }
    const data = pondPoints();

    charts.map.setOption({
      backgroundColor: 'transparent',
      tooltip: {
        trigger: 'item',
        backgroundColor: 'rgba(8,22,43,0.94)',
        borderColor: 'rgba(56,189,248,0.35)',
        textStyle: { color: '#dbeafe', fontSize: 11 },
        formatter: function (params) {
          const d = params.data;
          if (!d) return params.name || '';
          return '<b>' + d.name + '</b>　' + d.status + '<br/>溶氧 ' + d.do.toFixed(2) + ' mg/L<br/>' +
            d.area.toFixed(1) + ' 亩 · ' + d.species + '<br/>' + (d.manager || '');
        }
      },
      geo: {
        map: 'jiangxi',
        roam: true,
        zoom: 1.02,
        layoutCenter: ['50%', '52%'],
        layoutSize: '140%',
        itemStyle: {
          areaColor: 'rgba(12, 42, 70, 0.92)',
          borderColor: 'rgba(56, 189, 248, 0.75)',
          borderWidth: 1.2,
          shadowColor: 'rgba(56, 189, 248, 0.55)',
          shadowBlur: 16
        },
        emphasis: {
          itemStyle: { areaColor: 'rgba(20, 66, 104, 0.95)' },
          label: { color: '#fff' }
        },
        label: {
          show: true,
          color: '#f6c177',
          fontSize: 10,
          textShadowColor: 'rgba(0,0,0,0.6)',
          textShadowBlur: 4
        }
      },
      series: [{
        type: 'effectScatter',
        coordinateSystem: 'geo',
        rippleEffect: { scale: 2.6, brushType: 'stroke' },
        symbolSize: function (val, params) { return params.data.size; },
        label: {
          show: false,
          position: 'right',
          distance: 4,
          color: '#dff1fb',
          fontSize: 9,
          formatter: function (params) { return params.data.name; }
        },
        emphasis: { label: { show: true } },
        data: data
      }]
    }, true);
  }

  function updateMapHighlight() {
    if (!charts.map) return;
    charts.map.setOption({
      series: [{
        data: PONDS.map(function (p) {
          const level = doLevel(p.status === '停养' ? 7 : p.do);
          const active = p.id === selectedId;
          return {
            id: p.id,
            name: p.name,
            value: [p.lng, p.lat],
            size: (12 + Math.sqrt(p.area) * 3.2) * (active ? 1.25 : 1),
            do: p.do,
            area: p.area,
            species: p.species,
            status: p.status,
            itemStyle: {
              color: p.status === '停养' ? '#475569' : (level === 'good' ? C.good : level === 'warn' ? C.warn : C.bad),
              borderColor: active ? '#e0f2fe' : 'transparent',
              borderWidth: active ? 2 : 0,
              shadowBlur: active ? 22 : 14
            }
          };
        })
      }]
    });
  }

  function updateDoChart() {
    const pond = pondById(selectedId);
    if (!pond || !charts.do) return;
    document.getElementById('doTag').textContent = pond.name + ' · ' + pond.do.toFixed(2) + ' mg/L';
    const hours = pond.series.map(function (_, i) { return String(i).padStart(2, '0') + ':00'; });

    charts.do.setOption({
      backgroundColor: 'transparent',
      grid: { left: 42, right: 16, top: 18, bottom: 26 },
      tooltip: {
        trigger: 'axis',
        backgroundColor: 'rgba(8,22,43,0.94)',
        borderColor: 'rgba(56,189,248,0.35)',
        textStyle: { color: '#dbeafe', fontSize: 11 },
        valueFormatter: function (v) { return v + ' mg/L'; }
      },
      xAxis: {
        type: 'category',
        data: hours,
        boundaryGap: false,
        axisLine: { lineStyle: { color: 'rgba(56,189,248,0.25)' } },
        axisTick: { show: false },
        axisLabel: { color: C.muted, fontSize: 9, interval: 3 }
      },
      yAxis: {
        type: 'value',
        min: 0,
        max: 9,
        splitLine: { lineStyle: { color: C.grid, type: 'dashed' } },
        axisLabel: { color: C.muted, fontSize: 9 }
      },
      series: [{
        type: 'line',
        smooth: true,
        symbol: 'none',
        data: pond.series,
        lineStyle: { width: 2, color: C.cyan },
        areaStyle: {
          color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [
            { offset: 0, color: 'rgba(56,189,248,0.42)' },
            { offset: 1, color: 'rgba(56,189,248,0.02)' }
          ])
        },
        markLine: {
          silent: true,
          symbol: 'none',
          lineStyle: { color: 'rgba(248,113,113,0.75)', type: 'dashed', width: 1 },
          label: { formatter: '缺氧 3.0', color: '#fca5a5', fontSize: 9, position: 'insideEndTop' },
          data: [{ yAxis: 3 }]
        }
      }]
    }, true);
  }

  function drawCost() {
    const days = [];
    const today = new Date();
    for (let i = 6; i >= 0; i--) {
      const d = new Date(today.getTime() - i * 86400000);
      days.push((d.getMonth() + 1) + '/' + d.getDate());
    }
    const rand = rng(SEED + 99);
    const peak = [], flat = [], valley = [];
    for (let i = 0; i < 7; i++) {
      peak.push(Number((14 + rand() * 8).toFixed(1)));
      flat.push(Number((9 + rand() * 5).toFixed(1)));
      valley.push(Number((6 + rand() * 4).toFixed(1)));
    }

    charts.cost.setOption({
      backgroundColor: 'transparent',
      grid: { left: 40, right: 14, top: 26, bottom: 24 },
      tooltip: {
        trigger: 'axis',
        backgroundColor: 'rgba(8,22,43,0.94)',
        borderColor: 'rgba(56,189,248,0.35)',
        textStyle: { color: '#dbeafe', fontSize: 11 },
        valueFormatter: function (v) { return v + ' 元'; }
      },
      legend: {
        right: 4, top: 0,
        itemWidth: 8, itemHeight: 8,
        textStyle: { color: C.muted, fontSize: 9 }
      },
      xAxis: {
        type: 'category',
        data: days,
        axisLine: { lineStyle: { color: 'rgba(56,189,248,0.25)' } },
        axisTick: { show: false },
        axisLabel: { color: C.muted, fontSize: 9 }
      },
      yAxis: {
        type: 'value',
        splitLine: { lineStyle: { color: C.grid, type: 'dashed' } },
        axisLabel: { color: C.muted, fontSize: 9 }
      },
      series: [
        { name: '峰段', type: 'bar', stack: 'cost', data: peak, barWidth: 14, itemStyle: { color: 'rgba(248,113,113,0.75)', borderRadius: [0, 0, 0, 0] } },
        { name: '平段', type: 'bar', stack: 'cost', data: flat, itemStyle: { color: 'rgba(56,189,248,0.7)' } },
        { name: '谷段', type: 'bar', stack: 'cost', data: valley, itemStyle: { color: 'rgba(52,211,153,0.7)', borderRadius: [2, 2, 0, 0] } }
      ]
    }, true);
  }

  function drawDevice() {
    const running = PONDS.filter(function (p) { return p.status === '在养' && p.do < 6; }).length;
    const idle = PONDS.filter(function (p) { return p.status === '在养' && p.do >= 6; }).length;
    const offline = PONDS.filter(function (p) { return p.status === '停养'; }).length;

    charts.device.setOption({
      backgroundColor: 'transparent',
      tooltip: {
        trigger: 'item',
        backgroundColor: 'rgba(8,22,43,0.94)',
        borderColor: 'rgba(56,189,248,0.35)',
        textStyle: { color: '#dbeafe', fontSize: 11 }
      },
      legend: {
        bottom: 0,
        left: 'center',
        itemWidth: 7,
        itemHeight: 7,
        icon: 'circle',
        itemGap: 10,
        textStyle: { color: C.muted, fontSize: 9 }
      },
      series: [{
        type: 'pie',
        radius: ['46%', '66%'],
        center: ['50%', '44%'],
        avoidLabelOverlap: true,
        itemStyle: { borderColor: '#071327', borderWidth: 2 },
        label: { show: false },
        labelLine: { show: false },
        data: [
          { name: '增氧中', value: running, itemStyle: { color: C.cyan } },
          { name: '待机', value: idle, itemStyle: { color: C.good } },
          { name: '停用', value: offline, itemStyle: { color: '#475569' } }
        ]
      }]
    }, true);
  }

  function drawStock() {
    const top = PONDS.slice().sort(function (a, b) { return b.count - a.count; }).slice(0, 6).reverse();
    charts.stock.setOption({
      backgroundColor: 'transparent',
      grid: { left: 66, right: 62, top: 12, bottom: 18 },
      tooltip: {
        trigger: 'axis',
        axisPointer: { type: 'shadow' },
        backgroundColor: 'rgba(8,22,43,0.94)',
        borderColor: 'rgba(56,189,248,0.35)',
        textStyle: { color: '#dbeafe', fontSize: 11 },
        valueFormatter: function (v) { return v.toLocaleString() + ' 尾'; }
      },
      xAxis: {
        type: 'value',
        splitLine: { lineStyle: { color: C.grid, type: 'dashed' } },
        axisLabel: { color: C.muted, fontSize: 9, formatter: function (v) { return v / 1000 + 'k'; } }
      },
      yAxis: {
        type: 'category',
        data: top.map(function (p) { return p.name; }),
        axisLine: { show: false },
        axisTick: { show: false },
        axisLabel: { color: '#9fc4e8', fontSize: 10 }
      },
      series: [{
        type: 'bar',
        data: top.map(function (p) { return p.count; }),
        barWidth: 9,
        itemStyle: {
          borderRadius: [0, 4, 4, 0],
          color: new echarts.graphic.LinearGradient(0, 0, 1, 0, [
            { offset: 0, color: 'rgba(56,189,248,0.25)' },
            { offset: 1, color: C.cyan2 }
          ])
        },
        label: { show: true, position: 'right', color: '#9fc4e8', fontSize: 9, formatter: function (p) { return p.value.toLocaleString(); } }
      }]
    }, true);
  }

  /* ---------------- 告警流 ---------------- */
  const ALERT_TPL = [
    { tag: 'bad', text: '四号塘 溶氧 2.6 mg/L，已低于安全下限，增氧机强制启动' },
    { tag: 'warn', text: '二号塘 氨氮 0.52 mg/L，接近警戒值，建议换水 10%' },
    { tag: 'info', text: '十一号塘 增氧机连续运行 4.2 小时，累计电费 11.4 元' },
    { tag: 'warn', text: '七号塘 水温 27.1 ℃，耗氧速率上升，建议提前开机' },
    { tag: 'info', text: '六号塘 完成一次自动巡检，各项指标正常' },
    { tag: 'bad', text: '九号塘 pH 7.05，偏离适宜区间，建议投放调节剂' },
    { tag: 'warn', text: '三号塘 亚硝酸盐趋势上升，已连续 3 个采样点走高' },
    { tag: 'info', text: '八号塘 谷段电价时段，系统已自动加密增氧' }
  ];

  function fmtTime(d) {
    return String(d.getHours()).padStart(2, '0') + ':' +
      String(d.getMinutes()).padStart(2, '0') + ':' +
      String(d.getSeconds()).padStart(2, '0');
  }

  function pushAlert(tpl, time) {
    const feed = document.getElementById('alertFeed');
    const row = document.createElement('div');
    row.className = 'alert-row';
    row.innerHTML = '<div class="alert-time">' + time + '</div>' +
      '<div class="alert-text"><span class="tag ' + tpl.tag + '">' +
      (tpl.tag === 'bad' ? '紧急' : tpl.tag === 'warn' ? '预警' : '提示') + '</span>' + tpl.text + '</div>';
    feed.insertBefore(row, feed.firstChild);
    while (feed.children.length > 12) feed.removeChild(feed.lastChild);
  }

  function startAlerts() {
    const now = Date.now();
    ALERT_TPL.slice(0, 6).forEach(function (tpl, i) {
      pushAlert(tpl, fmtTime(new Date(now - i * 96000)));
    });
    let idx = 0;
    alertTimer = setInterval(function () {
      pushAlert(ALERT_TPL[idx % ALERT_TPL.length], fmtTime(new Date()));
      idx++;
    }, 6000);
  }

  /* ---------------- 腾讯地图（有 Key 时启用，失败自动回落） ---------------- */
  let tmap = null;
  let tmapMarkers = null;
  let tmapReady = false;

  function markerSvg(color) {
    const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="30" height="30">'
      + '<circle cx="15" cy="15" r="12" fill="' + color + '" opacity="0.20"/>'
      + '<circle cx="15" cy="15" r="7" fill="' + color + '" opacity="0.9"/>'
      + '<circle cx="15" cy="15" r="2.6" fill="#ffffff"/></svg>';
    return 'data:image/svg+xml;charset=UTF-8,' + encodeURIComponent(svg);
  }

  function loadTMapScript(key) {
    return new Promise(function (resolve, reject) {
      if (window.TMap) { resolve(); return; }
      const script = document.createElement('script');
      script.src = 'https://map.qq.com/api/gljs?v=1.exp&key=' + encodeURIComponent(key);
      script.onload = function () { resolve(); };
      script.onerror = function () { reject(new Error('地图脚本加载失败')); };
      document.head.appendChild(script);
    });
  }

  function initTMap() {
    const key = window.TMAP_KEY;
    if (!key) {
      const tag = document.getElementById('mapModeTag');
      if (tag) { tag.textContent = '离线边界图（未配置 Key）'; }
      return Promise.resolve(false);
    }

    return loadTMapScript(key).then(function () {
      const layer = document.getElementById('tmapLayer');
      if (!layer || !window.TMap) return false;
      layer.hidden = false;
      const chartBox = document.getElementById('chartMap');
      if (chartBox) chartBox.style.visibility = 'hidden';

      tmap = new TMap.Map(layer, {
        center: new TMap.LatLng(28.682, 115.89),
        zoom: 10,
        viewMode: '2D'
      });

      const styles = {};
      PONDS.forEach(function (p, i) {
        const level = doLevel(p.status === '停养' ? 7 : p.do);
        const color = p.status === '停养' ? '#5b7a8c' : (level === 'good' ? C.good : level === 'warn' ? C.warn : C.bad);
        styles['s' + i] = new TMap.MarkerStyle({ width: 30, height: 30, src: markerSvg(color) });
      });

      tmapMarkers = new TMap.MultiMarker({
        map: tmap,
        styles: styles,
        geometries: PONDS.map(function (p, i) {
          return { id: String(p.id), styleId: 's' + i, position: new TMap.LatLng(p.lat, p.lng) };
        })
      });

      tmapMarkers.on('click', function (event) {
        const id = Number(event.geometry.id);
        if (id) selectPond(id, true);
      });

      tmap.on('zoom_changed', function () { tmapReady = true; });
      tmapReady = true;
      const tag = document.getElementById('mapModeTag');
      if (tag) { tag.textContent = '腾讯地图 · 可缩放'; }
      return true;
    }).catch(function () {
      const tag = document.getElementById('mapModeTag');
      if (tag) { tag.textContent = '离线边界图（地图未加载）'; }
      return false;
    });
  }

  /* ---------------- 待办事件（替代原电费图） ---------------- */
  function escapeHtml(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  async function fetchJson(url) {
    try {
      const res = await fetch(url, { credentials: 'same-origin', headers: { Accept: 'application/json' } });
      if (!res.ok) return null;
      const json = await res.json();
      return json && json.code === 200 ? json.data : null;
    } catch (error) {
      return null;
    }
  }

  function hoursAgo(time) {
    const t = new Date(time).getTime();
    if (isNaN(t)) return 0;
    return Math.max(0, (Date.now() - t) / 3600000);
  }

  async function renderTodo() {
    const box = document.getElementById('todoList');
    if (!box) return;
    const page = await fetchJson('/api/pond-applies/page?status=pending&page=1&size=6');
    const applies = (page && page.records) || [];
    const alerts = await fetchJson('/api/admin/alerts?page=1&size=50&level=urgent');
    const urgent = ((alerts && alerts.records) || []).filter(function (a) { return a.status === 'pending'; });
    // 用真实创建时间判断是否超时（pondTime 是鱼塘时钟，可能和现实时间差很多）
    const overdue = urgent.filter(function (a) { return hoursAgo(a.createTime || a.pondTime) >= 2; });

    showOverdueWarning(overdue, applies.length);

    const rows = [];
    applies.forEach(function (a) {
      rows.push('<div class="todo-item">' +
        '<span class="todo-tag ' + (a.applyType === 'dispose' ? 'danger' : 'info') + '">' + (a.applyTypeDesc || '申请') + '</span>' +
        '<span class="todo-text">' + escapeHtml(a.pondName || ('#' + a.pondId)) + ' · ' + escapeHtml(a.applyBy || '') + '</span>' +
        '<span class="todo-time">待审批</span></div>');
    });
    overdue.slice(0, 4).forEach(function (a) {
      rows.push('<div class="todo-item">' +
        '<span class="todo-tag danger">超时告警</span>' +
        '<span class="todo-text">塘口 #' + a.pondId + ' · ' + escapeHtml((a.message || '').slice(0, 18)) + '</span>' +
        '<span class="todo-time danger">' + hoursAgo(a.createTime || a.pondTime).toFixed(1) + ' 小时</span></div>');
    });

    box.innerHTML = rows.length ? rows.join('') : '<div class="pond-empty">暂无待办，全部处理完毕</div>';
    const tag = document.getElementById('todoTag');
    if (tag) tag.textContent = '待审批 ' + applies.length + ' · 超时告警 ' + overdue.length;
  }

  function bindWarnClick() {
    const bar = document.getElementById('screenWarn');
    if (!bar || bar.dataset.bound) return;
    bar.dataset.bound = '1';
    bar.addEventListener('click', function () {
      if (window.top !== window.self) {
        window.parent.postMessage({ aqua: 'show-applies' }, window.location.origin);
      } else {
        window.location.href = 'admin.html#applies';
      }
    });
  }

  function showOverdueWarning(overdue, pendingApplies) {
    const bar = document.getElementById('screenWarn');
    if (!bar) return;
    if (!overdue.length && !pendingApplies) {
      bar.hidden = true;
      return;
    }
    const parts = [];
    if (overdue.length) parts.push('⚠ ' + overdue.length + ' 条紧急告警超过 2 小时未处理');
    if (pendingApplies) parts.push(pendingApplies + ' 条申请等待审批');
    bar.hidden = false;
    bar.className = 'screen-warn' + (overdue.length ? ' danger' : '');
    bar.title = '点击查看待办';
    bar.textContent = parts.join('　·　') + '　›';
    bindWarnClick();
  }

  /* ---------------- 地图缩放 ---------------- */
  let mapZoom = 1;

  function applyMapZoom(next) {
    mapZoom = Math.min(3, Math.max(1, next));
    // 以塘口分布的重心为中心缩放，放大后不会缩放一片空白
    const span = 100 / mapZoom;
    const min = span, max = span;
    const minYv = span, maxYv = span;
    // 现在是 geo 地图，缩放直接改 geo.zoom
    if (charts.map) charts.map.setOption({ geo: { zoom: 1.05 * mapZoom } });
  }

  /* ---------------- 抽屉 ---------------- */
  const mask = document.getElementById('drawerMask');
  const drawer = document.getElementById('drawer');

  function openProfile(id) {
    const p = pondById(id);
    if (!p) return;
    document.getElementById('drawerCode').textContent = p.code;
    document.getElementById('drawerName').textContent = p.name;

    document.getElementById('drawerProfile').innerHTML = [
      ['开设时间', p.date],
      ['水面面积', p.area.toFixed(1) + ' 亩'],
      ['平均水深', p.depth.toFixed(1) + ' 米'],
      ['养殖模式', p.mode],
      ['水源', p.source],
      ['责任人', p.manager]
    ].map(function (row) {
      return '<div><dt>' + row[0] + '</dt><dd>' + row[1] + '</dd></div>';
    }).join('');

    const level = doLevel(p.do);
    const cells = [
      { label: '溶解氧', value: p.do.toFixed(2), unit: 'mg/L', level: level },
      { label: '水温', value: p.temp.toFixed(1), unit: '℃', level: p.temp > 28 ? 'warn' : 'good' },
      { label: 'pH', value: p.ph.toFixed(2), unit: '', level: (p.ph < 6.5 || p.ph > 8.5) ? 'warn' : 'good' },
      { label: '氨氮', value: p.nh3.toFixed(2), unit: 'mg/L', level: p.nh3 > 0.5 ? 'warn' : 'good' }
    ];
    document.getElementById('drawerWater').innerHTML = cells.map(function (c) {
      return '<div class="water-cell ' + c.level + '"><label>' + c.label + '</label>' +
        '<strong>' + c.value + '<small>' + c.unit + '</small></strong></div>';
    }).join('');

    const density = p.count / p.area;
    document.getElementById('drawerBiz').innerHTML = [
      ['养殖品种', p.species],
      ['放养数量', p.count.toLocaleString() + ' 尾'],
      ['放养密度', Math.round(density).toLocaleString() + ' 尾/亩'],
      ['当前状态', p.status],
      ['本月电费', (120 + p.area * 9.4).toFixed(0) + ' 元']
    ].map(function (row) {
      return '<div><dt>' + row[0] + '</dt><dd>' + row[1] + '</dd></div>';
    }).join('');

    mask.hidden = false;
    drawer.hidden = false;
    drawer.dataset.pond = p.id;
  }

  function closeProfile() {
    mask.hidden = true;
    drawer.hidden = true;
  }

  document.getElementById('drawerClose').addEventListener('click', closeProfile);
  document.getElementById('drawerCloseBtn').addEventListener('click', closeProfile);
  mask.addEventListener('click', closeProfile);
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') closeProfile();
  });

  // 大屏用的是演示数据，塘口不一定存在于后台，这里直接进入鱼塘管理页，
  // 避免"点了六号塘、后台却停在一号塘"的错位。
  document.getElementById('drawerGo').addEventListener('click', function () {
    // 大屏属于管理端，明细也回管理端看，不再绕到用户端
    if (new URLSearchParams(window.location.search).get('embed') === '1') {
      // 内嵌时通知父页面收起大屏并切到塘口列表
      window.parent.postMessage({ aqua: 'show-ponds' }, window.location.origin);
      return;
    }
    window.location.href = 'admin.html#ponds';
  });

  /* ---------------- 时钟 ---------------- */
  function tickClock() {
    const el = document.getElementById('clock');
    const now = new Date();
    el.textContent = now.toLocaleDateString('zh-CN') + ' ' + fmtTime(now);
    setTimeout(tickClock, 1000);
  }

  /* ---------------- 项目简介 ---------------- */
  const INTRO = [
    { k: '背景', t: '紧扣“十五五”智慧农业与数字乡村要求，立足江西水乡养殖资源。' },
    { k: '痛点', t: '散户凭经验养殖，翻塘损失高、饲料浪费、尾水管控难。' },
    { k: '方案', t: '轻量化鱼塘物联网：溶氧水质在线感知 + 缺氧预警 + 自动增氧。' },
    { k: '价值', t: '从“凭经验”转向“看数据”，降低翻塘风险，助力乡村振兴。' }
  ];

  function renderIntro() {
    const box = document.getElementById('introList');
    if (!box) return;
    box.innerHTML = INTRO.map(function (item) {
      return '<div class="intro-row"><b>' + item.k + '</b><p>' + item.t + '</p></div>';
    }).join('');
  }

  /* ---------------- 登录校验 ---------------- */
  async function currentUser() {
    try {
      const res = await fetch('/api/auth/me', {
        credentials: 'same-origin',
        headers: { 'Accept': 'application/json' }
      });
      if (!res.ok) return null;
      const json = await res.json();
      if (json && json.code === 200 && json.data) return json.data;
      return null;
    } catch (error) {
      return null;
    }
  }

  function toLogin() {
    window.location.replace('login.html?redirect=' + encodeURIComponent('screen.html'));
  }

  async function boot() {
    const user = await currentUser();
    if (!user) {
      toLogin();
      return;
    }
    // 大屏汇总的是全站数据，只对管理员开放。
    // 不再自动跳转（跳来跳去让人以为"进错系统"），直接说明并给两个出口
    if (user.role !== 'admin') {
      const who = user.displayName || user.username || '';
      document.body.innerHTML = [
        '<div style="display:grid;place-items:center;height:100vh;background:#0d2a34;color:#dbeef4;',
        'font-family:PingFang SC,Microsoft YaHei,sans-serif;text-align:center">',
        '<div style="display:grid;gap:14px;justify-items:center">',
        '<div style="font-size:20px;font-weight:600">全站数据大屏仅对管理员开放</div>',
        '<div style="font-size:13px;opacity:.75">当前账号 ' + who + ' 是养殖户，只能查看自己的塘口</div>',
        '<div style="display:flex;gap:10px;margin-top:6px">',
        '<a href="index.html" style="padding:9px 18px;border-radius:8px;background:rgba(255,255,255,.12);',
        'color:#eaf7fb;text-decoration:none;font-size:13px">回到我的塘口</a>',
        '<a href="login.html?redirect=screen.html" style="padding:9px 18px;border-radius:8px;',
        'background:#12657a;color:#fff;text-decoration:none;font-size:13px">用管理员账号登录</a>',
        '</div></div></div>'
      ].join('');
      return;
    }

    // 在管理端里内嵌时不显示"访客/进入后台"，避免在 iframe 里套娃
    const embed = new URLSearchParams(window.location.search).get('embed') === '1';
    if (embed) {
      document.querySelectorAll('.head-side.right .head-btn').forEach(function (a) { a.hidden = true; });
    }

    const chip = document.getElementById('userChip');
    if (chip) {
      // 大屏是公共展示页，不挂个人账号，只标明当前是管理员视图
      chip.hidden = false;
      chip.textContent = '管理员视图';
      chip.title = (user.displayName || user.username || '') + ' 已登录';
    }
    renderPonds();
    renderKpis();
    renderIntro();
    initCharts();
    startAlerts();
    tickClock();
  }

  boot();
})();
