/* ==========================================================================
   AquaGuard · 登录 / 注册页逻辑
   ========================================================================== */
(function () {
  'use strict';

  const Aqua = window.Aqua;
  const api = Aqua.api;
  const ui = Aqua.ui;
  const REMEMBER_KEY = 'aquaguard.rememberedUser';
  const USERNAME_PATTERN = /^[A-Za-z0-9][A-Za-z0-9_.-]{2,31}$/;

  const form = document.getElementById('loginForm');
  const usernameInput = document.getElementById('username');
  const passwordInput = document.getElementById('password');
  const rememberInput = document.getElementById('rememberUser');
  const submitBtn = document.getElementById('loginBtn');
  const pwdToggle = document.getElementById('pwdToggle');

  const registerForm = document.getElementById('registerForm');
  const regUsernameInput = document.getElementById('regUsername');
  const regDisplayNameInput = document.getElementById('regDisplayName');
  const regPasswordInput = document.getElementById('regPassword');
  const regConfirmInput = document.getElementById('regConfirm');
  const registerBtn = document.getElementById('registerBtn');
  const regPwdToggle = document.getElementById('regPwdToggle');
  const regConfirmToggle = document.getElementById('regConfirmToggle');

  const cardTitle = document.getElementById('loginCardTitle');
  const cardSubtitle = document.getElementById('loginCardSubtitle');
  const switchHint = document.getElementById('switchHint');
  const switchModeBtn = document.getElementById('switchModeBtn');

  const alertBox = document.getElementById('loginAlert');
  const alertText = document.getElementById('loginAlertText');
  const themeBtn = document.getElementById('themeBtn');

  const ARROW_SVG =
    '<svg class="icon login-submit-arrow" aria-hidden="true"><use href="#i-arrow-right"></use></svg>';

  ui.initTheme();
  if (themeBtn) {
    themeBtn.addEventListener('click', ui.toggleTheme);
  }

  /* ----------------------------- 登录入口（用户端 / 管理端） ----------------------------- */

  const PORTAL_KEY = 'aquaguard.portal';

  const PORTAL_META = {
    user: {
      title: '欢迎回来',
      subtitle: '登录后进入鱼塘溶氧监控台',
      submit: '登录养殖端',
      home: '/index.html'
    },
    admin: {
      title: '管理员登录',
      subtitle: '登录后进入运营管理后台',
      submit: '登录管理端',
      home: '/admin.html'
    }
  };

  let portal = 'user';
  try {
    const stored = window.localStorage.getItem(PORTAL_KEY);
    if (stored === 'admin' || stored === 'user') portal = stored;
  } catch (e) { /* ignore */ }

  // 从 admin.html 被挡回来时，自动选中管理端
  try {
    const redirect = new URLSearchParams(window.location.search).get('redirect') || '';
    // 管理端和全站大屏都需要管理员，其余走用户端
    if (/^(admin|screen)\.html/.test(redirect)) portal = 'admin';
    else if (/^index\.html/.test(redirect)) portal = 'user';
  } catch (e) { /* ignore */ }

  function applyPortal(next, remember) {
    const target = next === 'admin' ? 'admin' : 'user';
    // 两个入口是两套账号，切换时把已填内容清掉，避免拿 A 的账号登 B
    if (target !== portal) {
      usernameInput.value = '';
      passwordInput.value = '';
    }
    portal = target;
    if (remember) {
      try { window.localStorage.setItem(PORTAL_KEY, portal); } catch (e) { /* ignore */ }
    }
    const meta = PORTAL_META[portal];
    const titleEl = document.getElementById('loginCardTitle');
    const subEl = document.getElementById('loginCardSubtitle');
    const btnText = document.querySelector('.login-submit-text');
    if (titleEl) titleEl.textContent = meta.title;
    if (subEl) subEl.textContent = meta.subtitle;
    if (btnText) btnText.textContent = meta.submit;

    document.querySelectorAll('.portal-tab').forEach(function (tab) {
      const active = tab.dataset.portal === portal;
      tab.classList.toggle('active', active);
      tab.setAttribute('aria-selected', active ? 'true' : 'false');
    });

    // 管理端没有自助注册
    // 管理端不提供自助注册，整行隐藏（只留一个按钮会显得突兀）
    const switchRow = document.querySelector('.login-switch');
    if (switchRow) switchRow.hidden = portal === 'admin';
    hideAlert();
  }

  document.querySelectorAll('.portal-tab').forEach(function (tab) {
    tab.addEventListener('click', function () { applyPortal(tab.dataset.portal, true); });
  });

  // 演示账号一键填入，避免输入法/自动填充把账号密码弄脏
  const fillDemoBtn = document.getElementById('fillDemoBtn');
  if (fillDemoBtn) {
    fillDemoBtn.addEventListener('click', function () {
      const demo = portal === 'admin' ? ['admin', '123456'] : ['farmer', '123456'];
      usernameInput.value = demo[0];
      passwordInput.value = demo[1];
      hideAlert();
    });
  }
  applyPortal(portal, false);

  /* ----------------------------- 登录后去向 ----------------------------- */
  // 登录后去哪：管理员进管理端，养殖户进用户端；
  // ?redirect= 优先，但只放行白名单页面，避免开放重定向
  function targetAfterLogin(user) {
    try {
      const raw = new URLSearchParams(window.location.search).get('redirect') || '';
      if (/^(index|screen|admin)\.html(\?[^#]*)?$/.test(raw)) return '/' + raw;
    } catch (e) { /* ignore */ }
    // 入口已经决定了去哪，不再根据角色猜
    return PORTAL_META[portal].home;
  }

  /* ----------------------------- 已有会话检查 ----------------------------- */

  // 刚点过退出（?logout=1）就不要再自动跳回去，避免"退不掉"的错觉
  const justLoggedOut = /(^|[?&])logout=1(&|$)/.test(window.location.search);

  if (!justLoggedOut) {
    api.auth.me().then(function (user) {
      if (!user) return;
      // 当前登录的是养殖户，却要访问管理端页面（含大屏）：
      // 停在登录页让他换账号，否则会和 screen.html 互相弹来弹去
      const redirect = new URLSearchParams(window.location.search).get('redirect') || '';
      const needAdmin = /^(admin|screen)\.html/.test(redirect);
      if (needAdmin && user.role !== 'admin') {
        applyPortal('admin', true);
        showAlert('当前登录的是养殖户账号，请用管理员账号登录');
        return;
      }
      window.location.replace(targetAfterLogin(user));
    }).catch(function () {
      /* 未登录 / 后端未启动：留在登录页 */
    });
  }

  /* ------------------------------- 表单状态 ------------------------------- */

  function showAlert(message) {
    if (!alertBox || !alertText) return;
    alertText.textContent = message || '操作失败，请稍后重试';
    alertBox.hidden = false;
  }

  function hideAlert() {
    if (alertBox) alertBox.hidden = true;
  }

  function setBusy(button, busy, label) {
    if (!button) return;
    if (busy) {
      button.disabled = true;
      button.innerHTML =
        '<span class="spinner" aria-hidden="true"></span><span>处理中…</span>';
    } else {
      button.disabled = false;
      button.innerHTML = '<span class="login-submit-text">' + label + '</span>' + ARROW_SVG;
    }
  }

  /* ------------------------------- 登录 / 注册切换 ------------------------------- */

  const TEXT = {
    loginTitle: '欢迎回来',
    loginSubtitle: '登录后进入鱼塘溶氧监控台',
    registerTitle: '创建账号',
    registerSubtitle: '注册后自动登录，立即进入监控台'
  };

  function setMode(next) {
    const isRegister = next === 'register';
    if (form) form.hidden = isRegister;
    if (registerForm) registerForm.hidden = !isRegister;
    if (cardTitle) cardTitle.textContent = isRegister ? TEXT.registerTitle : TEXT.loginTitle;
    if (cardSubtitle) cardSubtitle.textContent = isRegister ? TEXT.registerSubtitle : TEXT.loginSubtitle;
    if (switchHint) switchHint.textContent = isRegister ? '已经有账号了？' : '还没有账号？';
    if (switchModeBtn) switchModeBtn.textContent = isRegister ? '返回登录' : '立即注册';
    hideAlert();
    const focusInput = isRegister ? regUsernameInput : usernameInput;
    if (focusInput) focusInput.focus();
  }

  if (switchModeBtn) {
    switchModeBtn.addEventListener('click', function () {
      setMode(registerForm && registerForm.hidden ? 'register' : 'login');
    });
  }

  /* ------------------------------- 记住用户名 ------------------------------ */

  let remembered = null;
  try { remembered = window.localStorage.getItem(REMEMBER_KEY); } catch (e) { /* ignore */ }

  if (remembered) {
    usernameInput.value = remembered;
    rememberInput.checked = true;
    passwordInput.focus();
  } else {
    usernameInput.focus();
  }

  [usernameInput, passwordInput, regUsernameInput, regDisplayNameInput,
    regPasswordInput, regConfirmInput].forEach(function (input) {
    if (!input) return;
    input.addEventListener('input', hideAlert);
  });

  /* ------------------------------- 密码显隐 ------------------------------- */

  function bindPasswordToggle(button, input) {
    if (!button || !input) return;
    button.addEventListener('click', function () {
      const show = input.type === 'password';
      input.type = show ? 'text' : 'password';
      button.setAttribute('aria-pressed', show ? 'true' : 'false');
      button.setAttribute('aria-label', show ? '隐藏密码' : '显示密码');
      button.setAttribute('title', show ? '隐藏密码' : '显示密码');
      button.innerHTML = '<svg class="icon"><use href="#i-' +
        (show ? 'eye-off' : 'eye') + '"></use></svg>';
      input.focus();
    });
  }

  bindPasswordToggle(pwdToggle, passwordInput);
  bindPasswordToggle(regPwdToggle, regPasswordInput);
  bindPasswordToggle(regConfirmToggle, regConfirmInput);

  /* -------------------------------- 登录 / 注册成功 -------------------------------- */

  function completeLogin(user, fallbackUsername) {
    Aqua.setOperator(user && user.username ? user.username : fallbackUsername);
    try {
      if (user && user.displayName) {
        window.localStorage.setItem('aquaguard.displayName', user.displayName);
      }
    } catch (e) { /* 隐私模式下忽略 */ }
    window.location.replace(targetAfterLogin(user));
  }

  /* -------------------------------- 登录提交 -------------------------------- */

  let submitting = false;

  form.addEventListener('submit', async function (event) {
    event.preventDefault();
    if (submitting) return;

    const username = usernameInput.value.trim();
    const password = passwordInput.value;

    if (!username) {
      showAlert('请输入用户名');
      usernameInput.focus();
      return;
    }
    if (!password) {
      showAlert('请输入密码');
      passwordInput.focus();
      return;
    }

    hideAlert();
    submitting = true;
    setBusy(submitBtn, true);

    try {
      const user = await api.auth.login(username, password, portal);

      try {
        if (rememberInput.checked) {
          window.localStorage.setItem(REMEMBER_KEY, username);
        } else {
          window.localStorage.removeItem(REMEMBER_KEY);
        }
      } catch (e) { /* 隐私模式下忽略 */ }

      completeLogin(user, username);
    } catch (error) {
      setBusy(submitBtn, false, PORTAL_META[portal].submit);
      submitting = false;
      const message = error && error.message ? error.message : '登录失败，请稍后重试';
      // 自动填充很容易把旧密码带进来，这里给个针对性提示
      const hint = message.indexOf('用户名或密码错误') >= 0
        ? '。可点密码框右侧的眼睛图标核对实际输入，浏览器自动填充可能带了旧密码'
        : '';
      showAlert(message + hint);
      passwordInput.focus();
      passwordInput.select();
    }
  });

  /* -------------------------------- 注册提交 -------------------------------- */

  let registering = false;

  if (registerForm) {
    registerForm.addEventListener('submit', async function (event) {
      event.preventDefault();
      if (registering) return;

      const username = regUsernameInput.value.trim();
      const displayName = regDisplayNameInput.value.trim();
      const password = regPasswordInput.value;
      const confirmPassword = regConfirmInput.value;

      if (!username) {
        showAlert('请输入用户名');
        regUsernameInput.focus();
        return;
      }
      if (!USERNAME_PATTERN.test(username)) {
        showAlert('用户名需为 3-32 位，以字母或数字开头，可包含字母、数字、下划线、点或中划线');
        regUsernameInput.focus();
        return;
      }
      if (displayName.length > 32) {
        showAlert('显示名称最多 32 个字符');
        regDisplayNameInput.focus();
        return;
      }
      if (password.length < 6 || password.length > 64) {
        showAlert('密码长度需为 6-64 位');
        regPasswordInput.focus();
        return;
      }
      if (password !== confirmPassword) {
        showAlert('两次输入的密码不一致');
        regConfirmInput.focus();
        regConfirmInput.select();
        return;
      }

      hideAlert();
      registering = true;
      setBusy(registerBtn, true);

      try {
        const user = await api.auth.register({
          username: username,
          displayName: displayName,
          password: password,
          confirmPassword: confirmPassword
        });
        completeLogin(user, username);
      } catch (error) {
        setBusy(registerBtn, false, '注册并进入');
        registering = false;
        showAlert(error && error.message ? error.message : '注册失败，请稍后重试');
        regPasswordInput.focus();
        regPasswordInput.select();
      }
    });
  }
})();
