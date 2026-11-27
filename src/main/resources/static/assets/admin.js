/* ==========================================================================
   AquaGuard 管理端
   ========================================================================== */
(function () {
  'use strict';

  let me = null;
  let currentView = 'overview';
  let monitorTimer = null;
  let currentStatus = 'pending';
  let rejectApplyId = null;

  const $ = function (id) { return document.getElementById(id); };

  async function api(path, options) {
    const opts = Object.assign({ credentials: 'same-origin', headers: {} }, options || {});
    if (opts.body !== undefined && typeof opts.body !== 'string') {
      opts.headers['Content-Type'] = 'application/json';
      opts.body = JSON.stringify(opts.body);
    }
    const res = await fetch('/api' + path, opts);
    if (res.status === 401) {
      window.location.replace('login.html?redirect=admin.html');
      throw new Error('未登录');
    }
    const json = await res.json().catch(function () { return null; });
    if (!res.ok || !json || json.code !== 200) {
      const msg = (json && json.message) || ('请求失败 ' + res.status);
      throw new Error(msg);
    }
    return json.data;
  }

  function toast(text, tone) {
    const wrap = $('toastWrap');
    const el = document.createElement('div');
    el.className = 'toast ' + (tone || '');
    el.textContent = text;
    wrap.appendChild(el);
    setTimeout(function () { el.remove(); }, 2600);
  }

  function esc(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function fmtTime(value) {
    if (!value) return '--';
    const d = new Date(value);
    if (isNaN(d.getTime())) return String(value);
    const pad = function (n) { return String(n).padStart(2, '0'); };
    return (d.getMonth() + 1) + '-' + pad(d.getDate()) + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes());
  }

  /* ---------------- 视图切换 ---------------- */
  const VIEW_META = {
    overview: ['运营概览', '全站塘口、审批与用户情况'],
    monitor: ['全站监控', '所有塘口的实时溶氧、水温与运行状态'],
    alerts: ['告警汇总', '全站告警记录，可按等级筛选'],
    notices: ['公告通知', '发布给所有养殖户的公告'],
    settings: ['系统设置', '注册开关、数据保留策略'],
    logs: ['操作日志', '谁在什么时候改了什么'],
    applies: ['审批中心', '建塘申请与弃置申请都在这里处理'],
    ponds: ['全部塘口', '所有养殖户名下的塘口与当前状态'],
    users: ['用户管理', '账号角色与启用状态']
  };

  function switchView(view) {
    currentView = view;
    if (monitorTimer) {
      clearTimeout(monitorTimer);
      monitorTimer = null;
    }
    document.querySelectorAll('.menu-item').forEach(function (btn) {
      if (!btn.dataset.view) return;
      btn.classList.toggle('active', btn.dataset.view === view);
    });
    document.querySelectorAll('.view').forEach(function (sec) {
      sec.classList.toggle('active', sec.id === 'view-' + view);
    });
    const meta = VIEW_META[view] || VIEW_META.overview;
    $('pageTitle').textContent = meta[0];
    $('pageSub').textContent = meta[1];

    if (view === 'overview') loadOverview();
    if (view === 'monitor') loadMonitor();
    if (view === 'alerts') loadAlerts(currentAlertLevel);
    if (view === 'notices') loadNotices();
    if (view === 'settings') loadSettings();
    if (view === 'logs') loadLogs();
    if (view === 'applies') loadApplies(currentStatus);
    if (view === 'ponds') loadPonds();
    if (view === 'users') loadUsers();
  }

  /* ---------------- 概览 ---------------- */
  async function loadOverview() {
    try {
      const stats = await api('/admin/stats');
      $('stats').innerHTML = [
        { label: '塘口总数', value: stats.pondTotal, unit: '口', tone: '' },
        { label: '在养塘口', value: stats.pondActive, unit: '口', tone: 'good' },
        { label: '待审申请', value: stats.pending, unit: '条', tone: stats.pending > 0 ? 'warn' : '' },
        { label: '用户账号', value: stats.userTotal, unit: '个', tone: '' }
      ].map(function (item) {
        return '<div class="stat ' + item.tone + '"><label>' + item.label + '</label>' +
          '<strong>' + item.value + '<small>' + item.unit + '</small></strong></div>';
      }).join('');

      const page = await api('/pond-applies/page?page=1&size=10');
      renderApplyList($('recentApplies'), page.records || [], true);

      // 审批统计：通过率、平均审批时长
      const all = await api('/pond-applies/page?page=1&size=200');
      const handled = (all.records || []).filter(function (a) { return a.status !== 'pending'; });
      const approved = handled.filter(function (a) { return a.status === 'approved'; });
      const durations = handled
        .filter(function (a) { return a.applyTime && a.reviewTime; })
        .map(function (a) { return (new Date(a.reviewTime) - new Date(a.applyTime)) / 3600000; })
        .filter(function (h) { return h >= 0 && h < 720; });
      const avgHours = durations.length
        ? (durations.reduce(function (x, y) { return x + y; }, 0) / durations.length)
        : 0;
      const rate = handled.length ? Math.round(approved.length * 100 / handled.length) : 0;
      const sub = $('applySub');
      if (sub) {
        sub.textContent = '已处理 ' + handled.length + ' 条 · 通过率 ' + rate + '% · 平均 ' +
          (avgHours ? avgHours.toFixed(1) + ' 小时' : '--');
      }
    } catch (error) {
      $('stats').innerHTML = '<div class="empty">' + esc(error.message) + '</div>';
    }
  }

  /* ---------------- 审批 ---------------- */
  async function loadApplies(status) {
    currentStatus = status;
    document.querySelectorAll('#applyTabs .tab').forEach(function (tab) {
      tab.classList.toggle('active', tab.dataset.status === status);
    });
    const box = $('applyList');
    box.innerHTML = '<div class="empty">加载中…</div>';
    try {
      const page = await api('/pond-applies/page?page=1&size=50&status=' + encodeURIComponent(status));
      renderApplyList(box, page.records || [], false);
      refreshDot();
    } catch (error) {
      box.innerHTML = '<div class="empty">' + esc(error.message) + '</div>';
    }
  }

  function renderApplyList(box, records, compact) {
    if (!records.length) {
      box.innerHTML = '<div class="empty">暂无记录</div>';
      return;
    }
    box.innerHTML = records.map(function (item) {
      const actions = item.status === 'pending'
        ? '<div class="apply-actions">' +
            '<button class="btn primary sm" data-approve="' + item.id + '">通过</button>' +
            '<button class="btn ghost sm" data-reject="' + item.id + '">驳回</button>' +
          '</div>'
        : '';

      const archive = [
        item.addressRegion ? '地区 <b>' + esc(item.addressRegion) + '</b>' : '',
        item.areaMu ? '面积 <b>' + item.areaMu + ' 亩</b>' : '',
        item.species ? '品种 <b>' + esc(item.species) + '</b>' : '',
        item.cultureMode ? '模式 <b>' + esc(item.cultureMode) + '</b>' : ''
      ].filter(Boolean).join('　');

      return '<article class="apply-card ' + esc(item.status) + '">' +
          '<div>' +
            '<div class="apply-title">' +
              '<span class="tag ' + esc(item.applyType) + '">' + esc(item.applyTypeDesc) + '</span>' +
              esc(item.pondName || ('塘口#' + item.pondId)) +
              (compact ? '<span class="tag ' + esc(item.status) + '">' + esc(item.statusDesc) + '</span>' : '') +
            '</div>' +
            '<div class="apply-meta">' +
              '申请人 <b>' + esc(item.applyBy || '--') + '</b>　' +
              '提交于 <b>' + fmtTime(item.applyTime) + '</b>' +
              (item.reviewBy ? '　审批人 <b>' + esc(item.reviewBy) + '</b>（' + fmtTime(item.reviewTime) + '）' : '') +
              (archive ? '<br>' + archive : '') +
            '</div>' +
          '</div>' +
          actions +
          (item.reason ? '<div class="apply-reason">申请说明：' + esc(item.reason) + '</div>' : '') +
          (item.reviewNote ? '<div class="apply-reason">审批意见：' + esc(item.reviewNote) + '</div>' : '') +
        '</article>';
    }).join('');

    box.querySelectorAll('[data-approve]').forEach(function (btn) {
      btn.addEventListener('click', function () { approve(Number(btn.dataset.approve), btn); });
    });
    box.querySelectorAll('[data-reject]').forEach(function (btn) {
      btn.addEventListener('click', function () { openReject(Number(btn.dataset.reject), btn); });
    });
  }

  async function approve(id, btn) {
    btn.disabled = true;
    try {
      await api('/pond-applies/' + id + '/approve', { method: 'POST', body: {} });
      toast('已通过，塘口状态已更新', 'success');
      loadApplies(currentStatus);
      refreshDot();
    } catch (error) {
      toast(error.message, 'error');
      btn.disabled = false;
    }
  }

  let rejectTargetText = '';
  function openReject(id, btn) {
    rejectApplyId = id;
    const card = btn.closest('.apply-card');
    rejectTargetText = card ? card.querySelector('.apply-title').textContent.trim() : ('申请 #' + id);
    $('rejectTarget').textContent = rejectTargetText;
    $('rejectNote').value = '';
    $('rejectMask').hidden = false;
    $('rejectNote').focus();
  }

  async function confirmReject() {
    const note = $('rejectNote').value.trim();
    if (!note) {
      toast('请填写驳回原因', 'warn');
      return;
    }
    try {
      await api('/pond-applies/' + rejectApplyId + '/reject', { method: 'POST', body: { note: note } });
      $('rejectMask').hidden = true;
      toast('已驳回，申请人可修改后重新提交', 'success');
      loadApplies(currentStatus);
      refreshDot();
    } catch (error) {
      toast(error.message, 'error');
    }
  }

  async function refreshDot() {
    try {
      const data = await api('/pond-applies/pending-count');
      const dot = $('applyDot');
      dot.hidden = !data || !data.count;
      dot.textContent = data && data.count ? String(data.count) : '';
      if (dot.textContent) {
        dot.style.width = 'auto';
        dot.style.height = '18px';
        dot.style.padding = '0 6px';
        dot.style.borderRadius = '9px';
        dot.style.fontSize = '10px';
        dot.style.display = 'grid';
        dot.style.placeItems = 'center';
        dot.style.color = '#3a2600';
      }
    } catch (e) { /* 忽略 */ }
  }

  /* ---------------- 全站监控 ---------------- */
  async function loadMonitor() {
    const box = $('monitorTable');
    box.innerHTML = '<div class="empty">加载中…</div>';
    try {
      const list = await api('/ponds');
      const ponds = Array.isArray(list) ? list : [];
      const running = ponds.filter(function (p) { return (p.lifecycle || 'active') === 'active'; });
      $('monitorSub').textContent = '共 ' + ponds.length + ' 口，运行中 ' + running.length + ' 口 · 每 5 秒刷新';
      if (!ponds.length) {
        box.innerHTML = '<div class="empty">还没有塘口</div>';
        return;
      }
      box.innerHTML = '<div class="table-wrap"><table><thead><tr>' +
        '<th>塘口</th><th>面积</th><th>溶氧</th><th>水温</th><th>pH</th><th>增氧机</th><th>运行状态</th><th>操作</th>' +
        '</tr></thead><tbody>' +
        ponds.map(function (p) {
          const active = (p.lifecycle || 'active') === 'active';
          const doText = active ? Number(p.currentDo || 0).toFixed(2) : '--';
          const doTone = !active ? '' : (p.currentDo < 3 ? 'val-bad' : p.currentDo < 5 ? 'val-warn' : 'val-good');
          const aerator = active ? (p.aeratorOn ? '运行' : '停机') : '--';
          return '<tr>' +
            '<td>' + esc(p.pondName) + '</td>' +
            '<td>' + (p.areaMu ? p.areaMu + ' 亩' : '--') + '</td>' +
            '<td class="' + doTone + '">' + doText + '</td>' +
            '<td>' + (active ? Number(p.temperature || 0).toFixed(1) + ' ℃' : '--') + '</td>' +
            '<td>' + (active ? Number(p.ph || 0).toFixed(2) : '--') + '</td>' +
            '<td>' + aerator + '</td>' +
            '<td>' + lifecycleBadge(p.lifecycle) + '</td>' +
            '<td><button class="btn ghost sm" data-pondview="' + p.id + '">详情</button></td>' +
            '</tr>';
        }).join('') + '</tbody></table></div>';

      box.querySelectorAll('[data-pondview]').forEach(function (btn) {
        btn.addEventListener('click', function () { openPondDetail(Number(btn.dataset.pondview)); });
      });
    } catch (error) {
      box.innerHTML = '<div class="empty">' + esc(error.message) + '</div>';
    } finally {
      if (monitorTimer) clearTimeout(monitorTimer);
      monitorTimer = setTimeout(function () {
        if (currentView === 'monitor') loadMonitor();
      }, 5000);
    }
  }

  /* ---------------- 告警汇总 ---------------- */
  let currentAlertLevel = '';

  async function loadAlerts(level) {
    currentAlertLevel = level || '';
    document.querySelectorAll('#alertTabs .tab').forEach(function (tab) {
      tab.classList.toggle('active', tab.dataset.level === currentAlertLevel);
    });
    const box = $('alertTable');
    box.innerHTML = '<div class="empty">加载中…</div>';
    try {
      const query = '/admin/alerts?page=1&size=30' + (currentAlertLevel ? '&level=' + encodeURIComponent(currentAlertLevel) : '');
      const page = await api(query);
      const rows = page.records || [];
      $('alertSub').textContent = '共 ' + page.total + ' 条';
      if (!rows.length) {
        const label = currentAlertLevel === 'urgent' ? '紧急' : currentAlertLevel === 'warn' ? '警告' : '';
        box.innerHTML = '<div class="empty">没有' + label + '告警记录</div>';
        return;
      }
      box.innerHTML = '<div class="table-wrap"><table><thead><tr>' +
        '<th>鱼塘时间</th><th>塘口</th><th>等级</th><th>类型</th><th>内容</th><th>状态</th><th>操作</th>' +
        '</tr></thead><tbody>' +
        rows.map(function (a) {
          return '<tr>' +
            '<td>' + fmtTime(a.pondTime) + '</td>' +
            '<td>#' + a.pondId + '</td>' +
            '<td>' + levelTag(a.level) + '</td>' +
            '<td>' + esc(a.alertTypeDesc || a.alertType) + '</td>' +
            '<td class="wrap">' + esc(a.message || '') + '</td>' +
            '<td>' + esc(a.statusDesc || a.status) + '</td>' +
            '<td><div class="row-actions">' +
              (a.status === 'pending'
                ? '<button class="btn primary sm" data-ack="' + a.id + '" data-pond="' + a.pondId + '">确认</button>'
                : '') +
              '<button class="btn ghost sm" data-pondview="' + a.pondId + '">查看塘口</button>' +
            '</div></td>' +
            '</tr>';
        }).join('') + '</tbody></table></div>';

      box.querySelectorAll('[data-ack]').forEach(function (btn) {
        btn.addEventListener('click', function () { ackAlert(Number(btn.dataset.ack), Number(btn.dataset.pond), btn); });
      });
      box.querySelectorAll('[data-pondview]').forEach(function (btn) {
        btn.addEventListener('click', function () { openPondDetail(Number(btn.dataset.pondview)); });
      });
    } catch (error) {
      box.innerHTML = '<div class="empty">' + esc(error.message) + '</div>';
    }
  }

  /** 后端等级编码：info / warn / urgent */
  function levelTag(level) {
    if (level === 'urgent') return '<span class="tag rejected">紧急</span>';
    if (level === 'warn') return '<span class="tag pending">警告</span>';
    return '<span class="tag create">提示</span>';
  }

  /* ---------------- 操作日志 ---------------- */
  async function loadLogs() {
    const box = $('logTable');
    box.innerHTML = '<div class="empty">加载中…</div>';
    try {
      const page = await api('/admin/logs?page=1&size=30');
      const rows = page.records || [];
      $('logSub').textContent = '共 ' + page.total + ' 条';
      if (!rows.length) {
        box.innerHTML = '<div class="empty">还没有操作记录</div>';
        return;
      }
      box.innerHTML = '<div class="table-wrap"><table><thead><tr>' +
        '<th>时间</th><th>模块</th><th>动作</th><th>操作人</th><th>详情</th>' +
        '</tr></thead><tbody>' +
        rows.map(function (log) {
          return '<tr>' +
            '<td>' + fmtTime(log.createTime || log.pondTime) + '</td>' +
            '<td>' + esc(log.moduleDesc || log.module) + '</td>' +
            '<td>' + esc(log.actionDesc || log.action) + '</td>' +
            '<td>' + esc(log.operator || '--') + '</td>' +
            '<td class="wrap">' + esc(log.detail || '') + '</td>' +
            '</tr>';
        }).join('') + '</tbody></table></div>';
    } catch (error) {
      box.innerHTML = '<div class="empty">' + esc(error.message) + '</div>';
    }
  }

  /* ---------------- 塘口 ---------------- */
  async function loadPonds() {
    const box = $('pondTable');
    try {
      const ponds = await api('/admin/ponds');
      $('pondSub').textContent = '共 ' + ponds.length + ' 口塘';
      if (!ponds.length) {
        box.innerHTML = '<div class="empty">还没有塘口</div>';
        return;
      }
      box.innerHTML = '<div class="table-wrap"><table><thead><tr>' +
        '<th>编号</th><th>塘口名称</th><th>归属</th><th>地区</th><th>面积</th><th>品种</th><th>状态</th><th>操作</th>' +
        '</tr></thead><tbody>' +
        ponds.map(function (p) {
          return '<tr>' +
            '<td>' + p.id + '</td>' +
            '<td>' + esc(p.pondName) + '</td>' +
            '<td>' + esc(p.ownerName || '--') + '</td>' +
            '<td>' + esc(p.addressRegion || '--') + '</td>' +
            '<td>' + (p.areaMu ? p.areaMu + ' 亩' : '--') + '</td>' +
            '<td>' + esc(p.species || '--') + '</td>' +
            '<td>' + lifecycleBadge(p.lifecycle) + '</td>' +
            '<td><button class="btn ghost sm" data-pondview="' + p.id + '">详情</button></td>' +
            '</tr>';
        }).join('') +
        '</tbody></table></div>';

      box.querySelectorAll('[data-pondview]').forEach(function (btn) {
        btn.addEventListener('click', function () { openPondDetail(Number(btn.dataset.pondview)); });
      });
    } catch (error) {
      box.innerHTML = '<div class="empty">' + esc(error.message) + '</div>';
    }
  }

  function lifecycleBadge(code) {
    const map = {
      draft: ['审核中', 'pending'],
      active: ['在养', 'approved'],
      dispose_pending: ['弃置审核中', 'pending'],
      rejected: ['已驳回', 'rejected'],
      closed: ['已弃置', 'rejected']
    };
    const item = map[code] || ['在养', 'approved'];
    return '<span class="tag ' + item[1] + '">' + item[0] + '</span>';
  }

  /* ---------------- 用户 ---------------- */
  async function loadUsers() {
    const box = $('userTable');
    try {
      const users = await api('/admin/users');
      $('userSub').textContent = '共 ' + users.length + ' 个账号';
      box.innerHTML = '<div class="table-wrap"><table><thead><tr>' +
        '<th>账号</th><th>姓名</th><th>角色</th><th>塘口数</th><th>状态</th><th>操作</th>' +
        '</tr></thead><tbody>' +
        users.map(function (u) {
          const enabled = u.enabled === 1;
          return '<tr>' +
            '<td>' + esc(u.username) + '</td>' +
            '<td>' + esc(u.displayName || '--') + '</td>' +
            '<td>' + (u.role === 'admin' ? '<span class="tag create">管理员</span>' : '养殖户') + '</td>' +
            '<td>' + u.pondCount + '</td>' +
            '<td>' + (enabled ? '<span class="tag approved">启用</span>' : '<span class="tag rejected">停用</span>') + '</td>' +
            '<td>' +
              '<button class="btn ghost sm" data-detail="' + u.id + '" style="margin-right:6px">详情</button>' +
              (u.role === 'admin' ? '' : '<button class="btn ghost sm" data-user="' + u.id + '">' + (enabled ? '停用' : '启用') + '</button>') +
            '</td>' +
            '</tr>';
        }).join('') +
        '</tbody></table></div>';

      box.querySelectorAll('[data-detail]').forEach(function (btn) {
        btn.addEventListener('click', function () { openUserDetail(Number(btn.dataset.detail)); });
      });

      box.querySelectorAll('[data-user]').forEach(function (btn) {
        btn.addEventListener('click', async function () {
          btn.disabled = true;
          try {
            await api('/admin/users/' + btn.dataset.user + '/toggle', { method: 'POST', body: {} });
            toast('账号状态已更新', 'success');
            loadUsers();
          } catch (error) {
            toast(error.message, 'error');
            btn.disabled = false;
          }
        });
      });
    } catch (error) {
      box.innerHTML = '<div class="empty">' + esc(error.message) + '</div>';
    }
  }

  /** 关闭内嵌大屏：一定回到有数据的概览页 */
  function closeScreen() {
    $('screenOverlay').hidden = true;
    $('screenFrame').src = 'about:blank';
    switchView('overview');
  }

  /* ---------------- 告警确认 ---------------- */
  let ackPondId = null;

  async function ackAlert(id, pondId, btn) {
    btn.disabled = true;
    try {
      await api('/admin/alerts/' + id + '/ack', { method: 'POST', body: {} });
      ackPondId = pondId;
      $('ackText').textContent = '要继续查看这条告警对应的塘口吗？';
      $('ackMask').hidden = false;
      loadAlerts(currentAlertLevel);
    } catch (error) {
      toast(error.message, 'error');
      btn.disabled = false;
    }
  }

  /* ---------------- 塘口详情 ---------------- */
  let currentPondId = null;

  async function openPondDetail(pondId) {
    currentPondId = pondId;
    try {
      const d = await api('/admin/ponds/' + pondId);
      $('pondDetailName').textContent = d.pondName;
      $('pondDetailMeta').textContent = [
        '归属 ' + (d.ownerName || '--'),
        d.addressRegion || '地址未填',
        d.areaMu ? d.areaMu + ' 亩' : null,
        d.species || null,
        lifecycleText(d.lifecycle)
      ].filter(Boolean).join(' · ');

      const rt = d.runtime;
      const cells = rt
        ? [
            { label: '当前溶氧', value: Number(rt.doValue || 0).toFixed(2), unit: 'mg/L' },
            { label: '水温', value: Number(rt.temperature || 0).toFixed(1), unit: '℃' },
            { label: 'pH', value: Number(rt.ph || 0).toFixed(2), unit: '' },
            { label: '增氧机', value: rt.aeratorOn ? '运行中' : '停机', unit: '' }
          ]
        : [{ label: '运行状态', value: '未启用', unit: '' }];

      const lines = [
        ['养殖模式', d.cultureMode], ['水源', d.waterSource],
        ['平均水深', d.avgDepth ? d.avgDepth + ' 米' : null],
        ['放养数量', d.fryCount ? d.fryCount + ' 尾' : null],
        ['放养日期', d.stockingDate], ['责任人', d.manager],
        ['详细地址', d.addressDetail], ['账号', d.ownerUsername]
      ].map(function (x) { return [x[0], x[1] || '--']; });

      const alerts = d.alerts || [];
      $('pondDetailBody').innerHTML =
        '<div class="detail-grid">' + cells.map(function (c) {
          return '<div class="detail-cell"><label>' + c.label + '</label><strong>' + c.value +
            (c.unit ? '<small>' + c.unit + '</small>' : '') + '</strong></div>';
        }).join('') + '</div>' +
        '<div class="detail-lines">' + lines.map(function (l) {
          return '<div class="detail-line"><span>' + l[0] + '</span><span>' + esc(String(l[1])) + '</span></div>';
        }).join('') + '</div>' +
        '<h4 class="mini-title">最近告警</h4>' +
        '<div class="mini-body">' + (alerts.length
          ? alerts.map(function (a) {
              return '<div class="mini-row"><span>' + fmtTime(a.pondTime) + ' · ' + esc(a.message || '') + '</span>' +
                levelTag(a.level) + '</div>';
            }).join('')
          : '<div class="muted">没有告警记录</div>') + '</div>';

      $('pondMask').hidden = false;
    } catch (error) {
      toast(error.message, 'error');
    }
  }

  /* ---------------- 用户详情 ---------------- */
  async function openUserDetail(id) {
    try {
      const detail = await api('/admin/users/' + id);
      $('userDetailName').textContent = detail.displayName || detail.username;
      $('userDetailMeta').textContent = '账号 ' + detail.username + ' · ' +
        (detail.role === 'admin' ? '管理员' : '养殖户') + ' · ' +
        (detail.enabled === 1 ? '启用中' : '已停用');

      const ponds = detail.ponds || [];
      $('userDetailPonds').innerHTML = ponds.length
        ? ponds.map(function (p) {
            return '<div class="mini-row"><span>' + esc(p.pondName) + '</span>' +
              '<span class="muted">' + (p.areaMu ? p.areaMu + ' 亩' : '--') + ' · ' + lifecycleText(p.lifecycle) +
              ' <button class="btn ghost sm" data-pondview="' + p.id + '">查看</button></span></div>';
          }).join('')
        : '<div class="muted">还没有塘口</div>';

      const applies = detail.applies || [];
      $('userDetailApplies').innerHTML = applies.length
        ? applies.map(function (a) {
            return '<div class="mini-row"><span>' + esc(a.pondName || ('#' + a.pondId)) + ' · ' + esc(a.applyTypeDesc) + '</span>' +
              '<span class="tag ' + esc(a.status) + '">' + esc(a.statusDesc) + '</span></div>';
          }).join('')
        : '<div class="muted">没有申请记录</div>';

      $('userDetailPonds').querySelectorAll('[data-pondview]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          $('userMask').hidden = true;
          openPondDetail(Number(btn.dataset.pondview));
        });
      });

      $('userMask').hidden = false;
    } catch (error) {
      toast(error.message, 'error');
    }
  }

  function lifecycleText(code) {
    const map = { draft: '审核中', active: '在养', dispose_pending: '弃置审核中', rejected: '已驳回', closed: '已弃置' };
    return map[code] || '在养';
  }

  /* ---------------- 公告 ---------------- */
  async function loadNotices() {
    const box = $('noticeTable');
    try {
      const list = await api('/admin/notices');
      $('noticeSub').textContent = '共 ' + list.length + ' 条';
      if (!list.length) {
        box.innerHTML = '<div class="empty">还没有发布过公告</div>';
        return;
      }
      box.innerHTML = '<div class="table-wrap"><table><thead><tr>' +
        '<th>标题</th><th>内容</th><th>标记</th><th>发布人</th><th>时间</th><th>状态</th><th>操作</th>' +
        '</tr></thead><tbody>' +
        list.map(function (n) {
          return '<tr>' +
            '<td>' + esc(n.title) + '</td>' +
            '<td class="wrap">' + esc(n.content || '--') + '</td>' +
            '<td>' + (n.level === 'warn' ? '<span class="tag rejected">重要</span>' : '<span class="tag create">普通</span>') + '</td>' +
            '<td>' + esc(n.publishBy || '--') + '</td>' +
            '<td>' + fmtTime(n.publishTime) + '</td>' +
            '<td>' + (n.published === 1 ? '<span class="tag approved">已发布</span>' : '<span class="tag rejected">已下架</span>') + '</td>' +
            '<td><button class="btn ghost sm" data-notice="' + n.id + '">' + (n.published === 1 ? '下架' : '重新发布') + '</button></td>' +
            '</tr>';
        }).join('') + '</tbody></table></div>';

      box.querySelectorAll('[data-notice]').forEach(function (btn) {
        btn.addEventListener('click', async function () {
          btn.disabled = true;
          try {
            await api('/admin/notices/' + btn.dataset.notice + '/toggle', { method: 'POST', body: {} });
            toast('公告状态已更新', 'success');
            loadNotices();
          } catch (error) {
            toast(error.message, 'error');
            btn.disabled = false;
          }
        });
      });
    } catch (error) {
      box.innerHTML = '<div class="empty">' + esc(error.message) + '</div>';
    }
  }

  async function publishNotice() {
    const title = $('noticeTitle').value.trim();
    if (!title) {
      toast('请填写公告标题', 'warn');
      return;
    }
    try {
      await api('/admin/notices', {
        method: 'POST',
        body: { title: title, content: $('noticeContent').value.trim(), level: $('noticeWarn').checked ? 'warn' : 'info' }
      });
      $('noticeTitle').value = '';
      $('noticeContent').value = '';
      $('noticeWarn').checked = false;
      toast('公告已发布，养殖户下次打开就能看到', 'success');
      loadNotices();
    } catch (error) {
      toast(error.message, 'error');
    }
  }

  /* ---------------- 系统设置 ---------------- */
  async function loadSettings() {
    try {
      const data = await api('/admin/settings');
      $('setRegistration').checked = !!data.registrationEnabled;
      $('setRetention').value = data.retentionDays || 31;
      $('settingsHint').textContent = '';
    } catch (error) {
      $('settingsHint').textContent = error.message;
    }
  }

  async function saveSettings() {
    try {
      await api('/admin/settings', {
        method: 'PUT',
        body: {
          registrationEnabled: $('setRegistration').checked,
          retentionDays: $('setRetention').value
        }
      });
      $('settingsHint').textContent = '已保存 ' + new Date().toLocaleTimeString('zh-CN');
      toast('设置已保存', 'success');
    } catch (error) {
      toast(error.message, 'error');
    }
  }

  /* ---------------- 启动 ---------------- */
  async function boot() {
    try {
      me = await api('/auth/me');
    } catch (error) {
      window.location.replace('login.html?redirect=admin.html');
      return;
    }
    if (!me || me.role !== 'admin') {
      // 非管理员不允许进管理端
      window.location.replace('index.html');
      return;
    }
    $('whoName').textContent = me.displayName || me.username;

    document.querySelectorAll('.menu-item').forEach(function (btn) {
      // 数据大屏 / 养殖端 这两项不是视图，不能走 switchView，否则会把所有视图隐藏掉
      if (!btn.dataset.view) return;
      btn.addEventListener('click', function () { switchView(btn.dataset.view); });
    });

    $('applyTabs').addEventListener('click', function (event) {
      const tab = event.target.closest('.tab');
      if (tab) loadApplies(tab.dataset.status);
    });

    $('alertTabs').addEventListener('click', function (event) {
      const tab = event.target.closest('.tab');
      if (tab) loadAlerts(tab.dataset.level);
    });

    $('rejectCancel').addEventListener('click', function () { $('rejectMask').hidden = true; });
    $('rejectConfirm').addEventListener('click', confirmReject);
    $('rejectMask').addEventListener('click', function (event) {
      if (event.target === $('rejectMask')) $('rejectMask').hidden = true;
    });

    document.querySelector('[data-screen]').addEventListener('click', function () {
      $('screenFrame').src = 'screen.html?embed=1';
      $('screenOverlay').hidden = false;
    });
    $('screenClose').addEventListener('click', function () {
      closeScreen();
    });
    $('screenOpenTab').addEventListener('click', function () {
      window.open('screen.html', '_blank', 'noopener');
    });
    document.querySelector('[data-visitor]').addEventListener('click', function () {
      window.location.href = 'index.html';
    });

    $('publishNoticeBtn').addEventListener('click', publishNotice);
    $('saveSettingsBtn').addEventListener('click', saveSettings);
    $('userDetailClose').addEventListener('click', function () { $('userMask').hidden = true; });
    $('pondDetailClose').addEventListener('click', function () { $('pondMask').hidden = true; });
    $('pondDetailOpen').addEventListener('click', function () {
      if (currentPondId) window.open('index.html?pondId=' + currentPondId, '_blank', 'noopener');
    });
    $('pondMask').addEventListener('click', function (event) {
      if (event.target === $('pondMask')) $('pondMask').hidden = true;
    });
    $('ackLater').addEventListener('click', function () { $('ackMask').hidden = true; });
    $('ackView').addEventListener('click', function () {
      $('ackMask').hidden = true;
      if (ackPondId) openPondDetail(ackPondId);
    });
    $('userMask').addEventListener('click', function (event) {
      if (event.target === $('userMask')) $('userMask').hidden = true;
    });

    window.addEventListener('message', function (event) {
      if (event.origin !== window.location.origin) return;
      if (event.data && event.data.aqua === 'show-applies') {
        $('screenOverlay').hidden = true;
        $('screenFrame').src = 'about:blank';
        switchView('applies');
        return;
      }
      if (event.data && event.data.aqua === 'show-ponds') {
        $('screenOverlay').hidden = true;
        $('screenFrame').src = 'about:blank';
        switchView('ponds');
      }
    });

    document.addEventListener('keydown', function (event) {
      if (event.key === 'Escape' && !$('screenOverlay').hidden) {
        closeScreen();
      }
    });

    $('logoutBtn').addEventListener('click', async function () {
      try {
        await api('/auth/logout', { method: 'POST', body: {} });
        const still = await api('/auth/me').catch(function () { return null; });
        if (still) await api('/auth/logout', { method: 'POST', body: {} });
      } catch (e) { /* 忽略 */ }
      try {
        window.localStorage.removeItem('aquaguard.operator');
        window.localStorage.removeItem('aquaguard.displayName');
      } catch (e) { /* ignore */ }
      window.location.replace('/login.html?logout=1');
    });

    refreshDot();
    // 支持 admin.html#ponds 这种直达（大屏抽屉跳过来用）
    const hash = (window.location.hash || '').replace('#', '');
    switchView(VIEW_META[hash] ? hash : 'overview');
  }

  boot();
})();
