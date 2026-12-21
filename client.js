window.__ModuleLoader__.load({
  id: 'dsh-deepseek-usage-hud',
  factory(require) {
    const React = require('react');
    const { createPortal } = require('react-dom');
    const h = React.createElement;
    const {
      useCallback,
      useEffect,
      useRef,
      useState,
      useSyncExternalStore,
    } = React;

    const NS = 'deepseek-usage-hud';
    const STATUS_URL = '/dsh-deepseek-usage/status';
    const REFRESH_MS = 60000;
    const STORAGE_KEY = 'dsh.deepseek-usage-hud.settings.v1';
    const OVERLAY_SLOT = 'shell.overlay';
    const ERROR_CODES = new Set([
      'no-account', 'auth', 'api-key-auth', 'network', 'timeout',
      'protocol', 'upstream', 'internal', 'local', 'unknown',
    ]);
    const DEFAULT_SETTINGS = Object.freeze({
      mode: 'cost',
      hidden: false,
    });

    const ZH = {
      'app.title': 'DeepSeek 用量',
      'bar.hint': '点击查看 DeepSeek 余额与 Token 用量',
      'bar.balance': '余额',
      'bar.today': '今日',
      'bar.month': '本月',
      'eye.hide': '隐藏数值',
      'eye.show': '显示数值',
      'eye.toggle': '切换数值显示',
      'pop.title': 'DeepSeek 用量',
      'pop.loading': '正在读取余额与用量…',
      'pop.updated': '更新于',
      'pop.refreshing': '正在刷新…',
      'pop.stale': '刷新失败，正在显示上次数据',
      'pop.auto': '每 60 秒自动刷新',
      'pop.retry': '重试',
      'pop.close': '关闭',
      'refresh': '立即刷新',
      'balance.total': '可用余额',
      'balance.recharge': '充值',
      'balance.bonus': '赠金',
      'usage.today': '今日',
      'usage.month': '本月',
      'usage.cost': '消费',
      'usage.tokens': 'Token',
      'usage.requests': '调用',
      'usage.unavailable': '暂时无法读取用量数据',
      'usage.signIn': '登录 DSH 的 DeepSeek 账号后，可查看今日和本月的 Token 用量。',
      'usage.keyOnly': '当前仅通过 API Key 读取余额，无法获取官方用量统计。',
      'spend.total': '累计消费',
      'settings.title': '显示设置',
      'settings.metric': '仪表指标',
      'settings.metric.cost': '金额',
      'settings.metric.tokens': 'Token',
      'link.usage': '用量明细',
      'link.topUp': '去充值',
      'error.no-account': '未登录 DeepSeek 账号，且未配置 API Key。',
      'error.auth': 'DeepSeek 登录已失效，请在「设置 → 账号」重新登录。',
      'error.api-key-auth': 'DeepSeek API Key 无效，请在「设置 → 模型」中检查。',
      'error.network': '无法连接 DeepSeek，请检查网络后重试。',
      'error.timeout': 'DeepSeek 响应超时，请稍后重试。',
      'error.protocol': 'DeepSeek 返回的数据格式异常，请稍后重试。',
      'error.upstream': 'DeepSeek 服务暂时不可用，请稍后重试。',
      'error.internal': '读取用量时出错，请稍后重试。',
      'error.local': '无法连接本地用量服务，请刷新页面或重试。',
      'error.unknown': '读取失败，请稍后重试。',
    };

    const EN = {
      'app.title': 'DeepSeek usage',
      'bar.hint': 'Open DeepSeek balance and token usage',
      'bar.balance': 'Balance',
      'bar.today': 'Today',
      'bar.month': 'This month',
      'eye.hide': 'Hide values',
      'eye.show': 'Show values',
      'eye.toggle': 'Toggle value visibility',
      'pop.title': 'DeepSeek usage',
      'pop.loading': 'Loading balance and usage…',
      'pop.updated': 'Updated',
      'pop.refreshing': 'Refreshing…',
      'pop.stale': 'Refresh failed; showing the last data',
      'pop.auto': 'Refreshes every 60 seconds',
      'pop.retry': 'Retry',
      'pop.close': 'Close',
      'refresh': 'Refresh now',
      'balance.total': 'Available balance',
      'balance.recharge': 'Top-up',
      'balance.bonus': 'Bonus',
      'usage.today': 'Today',
      'usage.month': 'This month',
      'usage.cost': 'Spend',
      'usage.tokens': 'Tokens',
      'usage.requests': 'Requests',
      'usage.unavailable': 'Usage is unavailable right now',
      'usage.signIn': "Sign in to your DeepSeek account in DSH to see today's and this month's token usage.",
      'usage.keyOnly': 'Balance is read with an API key; official usage statistics are unavailable.',
      'spend.total': 'Total spend',
      'settings.title': 'Display settings',
      'settings.metric': 'Bar metric',
      'settings.metric.cost': 'Spend',
      'settings.metric.tokens': 'Tokens',
      'link.usage': 'Usage details',
      'link.topUp': 'Top up',
      'error.no-account': 'Not signed in to DeepSeek and no API key is configured.',
      'error.auth': 'DeepSeek sign-in expired. Sign in again in Settings → Account.',
      'error.api-key-auth': 'The DeepSeek API key is invalid. Check it in Settings → Models.',
      'error.network': 'Could not reach DeepSeek. Check your network and try again.',
      'error.timeout': 'DeepSeek timed out. Try again in a moment.',
      'error.protocol': 'DeepSeek returned unexpected data. Try again later.',
      'error.upstream': 'DeepSeek is temporarily unavailable. Try again later.',
      'error.internal': 'Something went wrong while loading usage.',
      'error.local': 'Could not reach the local usage service. Refresh the page or try again.',
      'error.unknown': 'Loading failed. Try again later.',
    };

    const CSS = `
      .dsu-root {
        position: fixed;
        top: 0;
        right: var(--dsu-titlebar-right, 146px);
        z-index: 60;
        height: var(--dsh-windows-titlebar-height, 40px);
        max-width: calc(100vw - 24px);
        display: flex;
        align-items: center;
        color: var(--dsw-alias-label-primary);
        font-family: inherit;
        font-size: 12px;
        line-height: 1.25;
        text-align: left;
        -webkit-app-region: no-drag;
      }
      .dsu-root *, .dsu-root *::before, .dsu-root *::after { box-sizing: border-box; }
      .dsu-root button { font: inherit; }
      .dsu-root .dsu-main { height: 28px; gap: 8px; padding: 0 4px; }
      .dsu-root .dsu-label { font-size: 12.5px; }
      .dsu-root .dsu-value { font-size: 13px; }
      .dsu-root .dsu-iconbtn { width: 28px; height: 28px; }
      .dsu-root .dsu-eye { width: 28px; height: 28px; }
      html:not([data-windows-titlebar]) .dsu-root {
        top: 8px;
        right: 12px;
        height: 28px;
      }
      .dsu-dock {
        display: flex;
        align-items: center;
        height: 100%;
        min-width: 0;
        overflow: hidden;
        white-space: nowrap;
      }
      .dsu-main {
        display: flex;
        align-items: center;
        gap: 7px;
        height: 100%;
        min-width: 0;
        margin: 0;
        padding: 0 3px 0 4px;
        border: 0;
        border-radius: 999px;
        background: transparent;
        color: inherit;
        cursor: pointer;
        white-space: nowrap;
        -webkit-app-region: no-drag;
      }
      .dsu-main:hover { background: color-mix(in srgb, var(--dsw-alias-label-primary) 5%, transparent); }
      .dsu-main:focus-visible, .dsu-iconbtn:focus-visible, .dsu-retry:focus-visible,
      .dsu-link:focus-visible, .dsu-seg-btn:focus-visible {
        outline: 2px solid var(--dsw-alias-brand-primary);
        outline-offset: 1px;
      }
      .dsu-wallet { display: inline-flex; flex: none; color: var(--dsw-alias-label-secondary); }
      .dsu-main:hover .dsu-wallet { color: var(--dsw-alias-label-primary); }
      .dsu-metric { display: inline-flex; align-items: baseline; gap: 4px; min-width: 0; white-space: nowrap; }
      .dsu-label { color: var(--dsw-alias-label-secondary); font-size: 11px; font-weight: 500; }
      .dsu-value {
        color: var(--dsw-alias-label-secondary);
        font-size: 11.5px;
        font-weight: 600;
        font-variant-numeric: tabular-nums;
        letter-spacing: 0;
      }
      .dsu-balance .dsu-value { color: var(--dsw-alias-state-business-primary, var(--dsw-alias-brand-primary)); }
      .dsu-today .dsu-value { color: var(--dsw-alias-state-success-primary); }
      .dsu-month .dsu-value { color: var(--dsw-alias-state-done-primary, var(--dsw-alias-brand-primary)); }
      .dsu-value.dsu-masked, .dsu-balance-num.dsu-masked, .dsu-usage-cost.dsu-masked {
        color: var(--dsw-alias-label-secondary);
      }
      .dsu-masked { letter-spacing: 0.08em; }
      .dsu-sep {
        display: inline-block;
        flex: none;
        width: 1px;
        height: 12px;
        background: var(--dsw-alias-border-l2);
        opacity: 0.85;
      }
      .dsu-iconbtn {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        flex: none;
        width: 24px;
        height: 24px;
        padding: 0;
        border: 0;
        border-radius: 999px;
        background: transparent;
        color: var(--dsw-alias-label-secondary);
        cursor: pointer;
        -webkit-app-region: no-drag;
      }
      .dsu-iconbtn:hover { color: var(--dsw-alias-label-primary); background: color-mix(in srgb, var(--dsw-alias-label-primary) 7%, transparent); }
      .dsu-iconbtn:disabled { cursor: default; opacity: 0.55; }
      .dsu-eye { width: 22px; height: 22px; margin-left: 1px; }
      .dsu-eye[aria-pressed="true"] { color: var(--dsw-alias-brand-primary); }
      .dsu-stale-dot {
        display: inline-block;
        flex: none;
        width: 6px;
        height: 6px;
        border-radius: 50%;
        background: var(--dsw-alias-state-warn-primary);
      }
      .dsu-pop {
        position: fixed;
        right: 12px;
        z-index: 1100;
        width: 344px;
        max-width: calc(100vw - 24px);
        max-height: calc(100vh - 70px);
        max-height: calc(100dvh - 70px);
        overflow-y: auto;
        padding: 14px;
        border: 1px solid var(--dsw-alias-border-l2);
        border-radius: 16px;
        background: var(--dsw-alias-bg-overlay);
        color: var(--dsw-alias-label-primary);
        box-shadow: 0 16px 44px color-mix(in srgb, var(--dsw-alias-label-primary) 16%, transparent);
        font-family: inherit;
        font-size: 12px;
        -webkit-app-region: no-drag;
        scrollbar-width: thin;
      }
      .dsu-pop *, .dsu-pop *::before, .dsu-pop *::after { box-sizing: border-box; }
      .dsu-pop button { font: inherit; }
      .dsu-pop:focus { outline: none; }
      .dsu-pop-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 8px; margin-bottom: 10px; }
      .dsu-pop-heading { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
      .dsu-pop-title { font-size: 13px; font-weight: 600; line-height: 1.35; }
      .dsu-pop-sub { color: var(--dsw-alias-label-secondary); font-size: 11px; line-height: 1.4; font-variant-numeric: tabular-nums; }
      .dsu-pop-actions { display: flex; align-items: center; gap: 1px; flex: none; margin: -4px -4px 0 0; }
      .dsu-spin { animation: dsu-spin 0.9s linear infinite; }
      @keyframes dsu-spin { to { transform: rotate(360deg); } }
      .dsu-loading {
        display: flex;
        align-items: center;
        justify-content: center;
        gap: 8px;
        padding: 24px 8px;
        color: var(--dsw-alias-label-secondary);
        font-size: 12px;
      }
      .dsu-error, .dsu-stale {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
        padding: 10px 12px;
        border: 1px solid color-mix(in srgb, var(--dsw-alias-state-error-primary) 25%, transparent);
        border-radius: 10px;
        background: color-mix(in srgb, var(--dsw-alias-state-error-primary) 9%, transparent);
        color: var(--dsw-alias-label-primary);
        font-size: 12px;
        line-height: 1.5;
      }
      .dsu-error { margin-top: 2px; }
      .dsu-stale {
        margin-bottom: 9px;
        border-color: color-mix(in srgb, var(--dsw-alias-state-warn-primary) 28%, transparent);
        background: color-mix(in srgb, var(--dsw-alias-state-warn-primary) 10%, transparent);
        font-size: 11.5px;
      }
      .dsu-error-text { min-width: 0; overflow-wrap: anywhere; }
      .dsu-retry {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: 4px;
        flex: none;
        padding: 4px 10px;
        border: 1px solid var(--dsw-alias-border-l2);
        border-radius: 999px;
        background: var(--dsw-alias-bg-layer-1);
        color: inherit;
        font-size: 11px;
        line-height: 1.4;
        cursor: pointer;
      }
      .dsu-retry:hover { background: color-mix(in srgb, var(--dsw-alias-label-primary) 6%, var(--dsw-alias-bg-layer-1)); }
      .dsu-retry:disabled { cursor: default; opacity: 0.55; }
      .dsu-card {
        min-width: 0;
        padding: 11px 12px;
        border: 1px solid var(--dsw-alias-border-l1);
        border-radius: 12px;
        background: var(--dsw-alias-bg-layer-2);
      }
      .dsu-balance-card { margin-bottom: 9px; }
      .dsu-card-label { color: var(--dsw-alias-label-secondary); font-size: 11px; font-weight: 500; line-height: 1.4; }
      .dsu-balance-num {
        margin-top: 2px;
        color: var(--dsw-alias-state-business-primary, var(--dsw-alias-brand-primary));
        font-size: 27px;
        font-weight: 600;
        line-height: 1.15;
        letter-spacing: -0.025em;
        font-variant-numeric: tabular-nums;
        white-space: nowrap;
      }
      .dsu-balance-meta {
        display: flex;
        flex-wrap: wrap;
        gap: 3px 12px;
        margin-top: 6px;
        color: var(--dsw-alias-label-secondary);
        font-size: 11.5px;
        line-height: 1.4;
        font-variant-numeric: tabular-nums;
      }
      .dsu-usage-grid { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 8px; margin-bottom: 9px; }
      .dsu-usage-head { display: flex; align-items: baseline; justify-content: space-between; gap: 4px; margin-bottom: 3px; }
      .dsu-usage-title { color: var(--dsw-alias-label-primary); font-size: 11.5px; font-weight: 600; line-height: 1.4; white-space: nowrap; }
      .dsu-usage-period { color: var(--dsw-alias-label-secondary); font-size: 10.5px; line-height: 1.4; font-variant-numeric: tabular-nums; white-space: nowrap; }
      .dsu-usage-cost {
        margin-top: 3px;
        color: var(--dsw-alias-label-primary);
        font-size: 17px;
        font-weight: 600;
        line-height: 1.2;
        letter-spacing: -0.015em;
        font-variant-numeric: tabular-nums;
        white-space: nowrap;
      }
      .dsu-usage-card--month .dsu-usage-cost { color: var(--dsw-alias-state-done-primary, var(--dsw-alias-brand-primary)); }
      .dsu-usage-card--today .dsu-usage-cost { color: var(--dsw-alias-state-success-primary); }
      .dsu-usage-cost-label { margin-top: 1px; color: var(--dsw-alias-label-secondary); font-size: 11px; line-height: 1.4; }
      .dsu-usage-facts {
        display: flex;
        flex-direction: column;
        gap: 1px;
        margin-top: 6px;
        color: var(--dsw-alias-label-secondary);
        font-size: 11px;
        line-height: 1.45;
        font-variant-numeric: tabular-nums;
      }
      .dsu-note {
        margin-bottom: 9px;
        padding: 10px 12px;
        border: 1px solid var(--dsw-alias-border-l1);
        border-radius: 10px;
        background: var(--dsw-alias-bg-layer-2);
        color: var(--dsw-alias-label-secondary);
        font-size: 12px;
        line-height: 1.5;
      }
      .dsu-total-row {
        display: flex;
        align-items: baseline;
        justify-content: space-between;
        gap: 8px;
        padding: 2px 2px 9px;
        color: var(--dsw-alias-label-secondary);
        font-size: 12px;
        line-height: 1.4;
      }
      .dsu-total-row strong { color: var(--dsw-alias-label-primary); font-size: 12.5px; font-weight: 600; font-variant-numeric: tabular-nums; }
      .dsu-settings {
        display: flex;
        flex-direction: column;
        gap: 8px;
        margin-top: 2px;
        padding: 10px 12px;
        border: 1px solid var(--dsw-alias-border-l1);
        border-radius: 12px;
        background: var(--dsw-alias-bg-layer-1);
      }
      .dsu-settings-title { color: var(--dsw-alias-label-secondary); font-size: 11px; font-weight: 600; line-height: 1.4; }
      .dsu-field { display: flex; align-items: center; justify-content: space-between; gap: 10px; }
      .dsu-field-label { color: var(--dsw-alias-label-primary); font-size: 11.5px; line-height: 1.4; white-space: nowrap; }
      .dsu-seg {
        display: inline-flex;
        gap: 2px;
        padding: 2px;
        border: 1px solid var(--dsw-alias-border-l1);
        border-radius: 9px;
        background: var(--dsw-alias-bg-layer-2);
      }
      .dsu-seg-btn {
        padding: 3px 8px;
        border: 0;
        border-radius: 7px;
        background: transparent;
        color: var(--dsw-alias-label-secondary);
        font-size: 11px;
        line-height: 1.4;
        white-space: nowrap;
        cursor: pointer;
      }
      .dsu-seg-btn:hover { color: var(--dsw-alias-label-primary); }
      .dsu-seg-btn--on {
        background: var(--dsw-alias-bg-layer-1);
        color: var(--dsw-alias-label-primary);
        font-weight: 600;
        box-shadow: 0 1px 2px color-mix(in srgb, var(--dsw-alias-label-primary) 12%, transparent);
      }
      .dsu-foot {
        display: flex;
        flex-direction: column;
        gap: 6px;
        margin-top: 10px;
        padding-top: 10px;
        border-top: 1px solid var(--dsw-alias-border-l1);
        color: var(--dsw-alias-label-secondary);
        font-size: 11px;
        line-height: 1.4;
      }
      .dsu-foot-row { display: flex; justify-content: space-between; gap: 8px; flex-wrap: wrap; }
      .dsu-links { display: flex; align-items: center; gap: 14px; flex-wrap: wrap; }
      .dsu-link {
        display: inline-flex;
        align-items: center;
        gap: 2px;
        border-radius: 4px;
        color: var(--dsw-alias-brand-primary);
        font-size: 12px;
        font-weight: 500;
        line-height: 1.4;
        text-decoration: none;
        cursor: pointer;
      }
      .dsu-link:hover { text-decoration: underline; }
      @media (max-width: 1180px) {
        .dsu-root .dsu-month, .dsu-root .dsu-sep-month { display: none; }
      }
      @media (max-width: 1000px) {
        .dsu-root .dsu-today, .dsu-root .dsu-sep-today { display: none; }
      }
      @media (prefers-reduced-motion: reduce) {
        .dsu-spin { animation: none; }
        .dsu-main, .dsu-iconbtn, .dsu-link, .dsu-seg-btn { transition: none; }
      }
    `;

    function readLang(locale) {
      try {
        const snapshot = locale.getSnapshot ? locale.getSnapshot() : locale.getLocale();
        const active = snapshot && typeof snapshot.active === 'string' ? snapshot.active : 'zh';
        return active.toLowerCase().startsWith('zh') ? 'zh' : 'en';
      } catch {
        return 'zh';
      }
    }

    function readTitlebarRightInset() {
      if (typeof document === 'undefined' || typeof window === 'undefined') return 138;
      if (!document.documentElement.hasAttribute('data-windows-titlebar')) return 12;
      try {
        const overlay = navigator.windowControlsOverlay;
        if (overlay && overlay.visible && typeof overlay.getTitlebarAreaRect === 'function') {
          const rect = overlay.getTitlebarAreaRect();
          const inset = window.innerWidth - (rect.x + rect.width);
          if (Number.isFinite(inset) && inset >= 80 && inset <= 400) return Math.round(inset);
        }
      } catch {
        // Fall through to the standard Windows caption-button reserve.
      }
      return 138;
    }

    function sanitizeSettings(raw) {
      const value = raw && typeof raw === 'object' ? raw : {};
      return {
        mode: value.mode === 'tokens' ? 'tokens' : 'cost',
        hidden: value.hidden === true,
      };
    }

    function readSettings() {
      try {
        const raw = window.localStorage.getItem(STORAGE_KEY);
        return raw ? sanitizeSettings(JSON.parse(raw)) : { ...DEFAULT_SETTINGS };
      } catch {
        return { ...DEFAULT_SETTINGS };
      }
    }

    let settingsSnapshot = readSettings();
    const settingsListeners = new Set();

    function subscribeSettings(listener) {
      settingsListeners.add(listener);
      return function () { settingsListeners.delete(listener); };
    }

    function getSettingsSnapshot() {
      return settingsSnapshot;
    }

    function changeSettings(patch) {
      settingsSnapshot = sanitizeSettings({ ...settingsSnapshot, ...patch });
      try {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(settingsSnapshot));
      } catch {
        // The preference still applies for this page view when storage is unavailable.
      }
      for (const listener of Array.from(settingsListeners)) listener();
    }

    function useSettings() {
      return useSyncExternalStore(subscribeSettings, getSettingsSnapshot, getSettingsSnapshot);
    }

    function formatMoney(amount, currency, hidden) {
      if (hidden) return '••••';
      if (amount === null || amount === undefined) return '—';
      const value = Number(amount);
      if (!Number.isFinite(value)) return '—';
      const code = String(currency || 'CNY').toUpperCase();
      const symbol = code === 'USD' ? '$' : code === 'CNY' ? '¥' : code + ' ';
      const absolute = Math.abs(value);
      if (absolute > 0 && absolute < 0.01) return '<' + (value < 0 ? '-' : '') + symbol + '0.01';
      let text;
      try {
        text = new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(absolute);
      } catch {
        text = absolute.toFixed(2);
      }
      return (value < 0 ? '-' : '') + symbol + text;
    }

    function trimZero(text) {
      return text.replace(/\.0$/, '');
    }

    function formatCompact(value, lang, hidden) {
      if (hidden) return '••••';
      if (value === null || value === undefined) return '—';
      const number = Number(value);
      if (!Number.isFinite(number)) return '—';
      const absolute = Math.abs(number);
      const sign = number < 0 ? '-' : '';
      try {
        if (lang === 'zh') {
          if (absolute >= 1e8) return sign + trimZero((absolute / 1e8).toFixed(absolute >= 1e10 ? 0 : 1)) + '亿';
          if (absolute >= 1e4) return sign + trimZero((absolute / 1e4).toFixed(absolute >= 1e6 ? 0 : 1)) + '万';
          return sign + new Intl.NumberFormat('zh-CN').format(Math.round(absolute));
        }
        if (absolute >= 1e9) return sign + trimZero((absolute / 1e9).toFixed(1)) + 'B';
        if (absolute >= 1e6) return sign + trimZero((absolute / 1e6).toFixed(1)) + 'M';
        if (absolute >= 1e3) return sign + trimZero((absolute / 1e3).toFixed(1)) + 'K';
        return sign + new Intl.NumberFormat('en-US').format(Math.round(absolute));
      } catch {
        return sign + String(Math.round(absolute));
      }
    }

    function formatTokens(value, lang, hidden) {
      return formatCompact(value, lang, hidden);
    }

    function formatCount(value, lang, hidden) {
      return formatCompact(value, lang, hidden);
    }

    function formatExact(value, lang) {
      if (value === null || value === undefined) return '';
      const number = Number(value);
      if (!Number.isFinite(number)) return '';
      try {
        return new Intl.NumberFormat(lang === 'zh' ? 'zh-CN' : 'en-US').format(Math.round(number));
      } catch {
        return String(Math.round(number));
      }
    }

    function formatTime(iso, lang) {
      const date = new Date(iso);
      if (!Number.isFinite(date.getTime())) return '—';
      try {
        return new Intl.DateTimeFormat(lang === 'zh' ? 'zh-CN' : 'en-US', {
          hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false,
        }).format(date);
      } catch {
        return date.toLocaleTimeString();
      }
    }

    function formatMonth(monthKey, lang) {
      const match = /^(\d{4})-(\d{2})$/.exec(String(monthKey || ''));
      if (!match) return monthKey || '';
      const year = Number(match[1]);
      const month = Number(match[2]);
      if (lang === 'zh') return year + '年' + month + '月';
      try {
        return new Intl.DateTimeFormat('en-US', {
          month: 'short', year: 'numeric', timeZone: 'UTC',
        }).format(new Date(Date.UTC(year, month - 1, 1)));
      } catch {
        return match[0];
      }
    }

    function isHttpLink(value) {
      return typeof value === 'string' && /^https?:\/\//i.test(value);
    }

    function WalletIcon(props) {
      return h('svg', {
        width: props.size || 15, height: props.size || 15, viewBox: '0 0 24 24',
        fill: 'none', stroke: 'currentColor', strokeWidth: 1.8,
        strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true, focusable: 'false',
      },
        h('rect', { x: 3, y: 6, width: 18, height: 13, rx: 3.5 }),
        h('path', { d: 'M3 10.5h18' }),
        h('circle', { cx: 17, cy: 14.6, r: 1.05, fill: 'currentColor', stroke: 'none' })
      );
    }

    function EyeIcon(props) {
      return h('svg', {
        width: props.size || 15, height: props.size || 15, viewBox: '0 0 24 24',
        fill: 'none', stroke: 'currentColor', strokeWidth: 1.8,
        strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true, focusable: 'false',
        className: props.className,
      },
        h('path', { d: 'M2.6 12S6.1 5.6 12 5.6 21.4 12 21.4 12 17.9 18.4 12 18.4 2.6 12 2.6 12Z' }),
        h('circle', { cx: 12, cy: 12, r: 3.1 })
      );
    }

    function EyeOffIcon(props) {
      return h('svg', {
        width: props.size || 15, height: props.size || 15, viewBox: '0 0 24 24',
        fill: 'none', stroke: 'currentColor', strokeWidth: 1.8,
        strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true, focusable: 'false',
        className: props.className,
      },
        h('path', { d: 'M3.2 3.2 20.8 20.8' }),
        h('path', { d: 'M10.2 6.1A10.8 10.8 0 0 1 12 5.9c5.9 0 9.4 6.1 9.4 6.1a17.4 17.4 0 0 1-2.5 3.3' }),
        h('path', { d: 'M6.4 7A17.6 17.6 0 0 0 2.6 12s3.5 6.1 9.4 6.1c1.3 0 2.5-.3 3.6-.7' }),
        h('path', { d: 'M9.9 9.9a3 3 0 0 0 4.2 4.2' })
      );
    }

    function RefreshIcon(props) {
      return h('svg', {
        width: props.size || 15, height: props.size || 15, viewBox: '0 0 24 24',
        fill: 'none', stroke: 'currentColor', strokeWidth: 1.8,
        strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true, focusable: 'false',
        className: props.className,
      },
        h('path', { d: 'M20 11.2a8 8 0 0 0-14.3-4.1L4 8.8' }),
        h('path', { d: 'M4 4.5v4.3h4.3' }),
        h('path', { d: 'M4 12.8a8 8 0 0 0 14.3 4.1L20 15.2' }),
        h('path', { d: 'M20 19.5v-4.3h-4.3' })
      );
    }

    function CloseIcon(props) {
      return h('svg', {
        width: props.size || 15, height: props.size || 15, viewBox: '0 0 24 24',
        fill: 'none', stroke: 'currentColor', strokeWidth: 1.9,
        strokeLinecap: 'round', 'aria-hidden': true, focusable: 'false',
        className: props.className,
      },
        h('path', { d: 'M6 6 18 18M18 6 6 18' })
      );
    }

    function IconButton(props) {
      const buttonProps = {
        type: 'button',
        className: 'dsu-iconbtn' + (props.className ? ' ' + props.className : ''),
        onClick: props.onClick,
        title: props.label,
        'aria-label': props.ariaLabel || props.label,
        disabled: props.disabled,
      };
      if (props.pressed !== undefined) buttonProps['aria-pressed'] = props.pressed;
      if (props.busy) buttonProps['aria-busy'] = true;
      return h('button', buttonProps, h(props.icon, { size: props.size || 15, className: props.iconClass }));
    }

    function Segmented(props) {
      return h('div', { className: 'dsu-field' },
        h('span', { className: 'dsu-field-label' }, props.label),
        h('div', { className: 'dsu-seg', role: 'group', 'aria-label': props.label },
          props.options.map(function (option) {
            const active = option.value === props.value;
            return h('button', {
              key: option.value,
              type: 'button',
              className: 'dsu-seg-btn' + (active ? ' dsu-seg-btn--on' : ''),
              'aria-pressed': active,
              onClick: function () { if (!active) props.onChange(option.value); },
            }, option.label);
          })
        )
      );
    }

    function UsageCard(props) {
      const t = props.t;
      return h('div', { className: 'dsu-card dsu-usage-card dsu-usage-card--' + props.tone },
        h('div', { className: 'dsu-usage-head' },
          h('span', { className: 'dsu-usage-title' }, props.title),
          props.period ? h('span', { className: 'dsu-usage-period' }, props.period) : null
        ),
        h('div', { className: 'dsu-usage-cost' + (props.hidden ? ' dsu-masked' : '') },
          formatMoney(props.cost, props.currency, props.hidden)
        ),
        h('div', { className: 'dsu-usage-cost-label' }, t('usage.cost')),
        h('div', { className: 'dsu-usage-facts' },
          h('span', {
            title: props.hidden ? undefined : formatExact(props.tokens, props.lang) + ' ' + t('usage.tokens'),
          }, t('usage.tokens') + ' ' + formatTokens(props.tokens, props.lang, props.hidden)),
          h('span', null, t('usage.requests') + ' ' + formatCount(props.requests, props.lang, props.hidden))
        )
      );
    }

    function HudRoot(props) {
      const settings = useSettings();
      return h(UsageWidget, {
        settings: settings,
        locale: props.locale,
        t: props.t,
      });
    }

    function UsageWidget(props) {
      const settings = props.settings;
      const locale = props.locale;
      const t = props.t;
      const hidden = settings.hidden;
      const [lang, setLang] = useState(function () { return readLang(locale); });
      const [open, setOpen] = useState(false);
      const [snapshot, setSnapshot] = useState({ data: null, error: null, loading: true, refreshing: false });
      const [portalStyle, setPortalStyle] = useState(null);
      const [titlebarRight, setTitlebarRight] = useState(readTitlebarRightInset);
      const rootRef = useRef(null);
      const triggerRef = useRef(null);
      const popoverRef = useRef(null);
      const mountedRef = useRef(true);
      const requestRef = useRef(null);
      const lastAttemptRef = useRef(0);

      useEffect(function () {
        setLang(readLang(locale));
        return locale.subscribe(function () { setLang(readLang(locale)); });
      }, [locale]);

      useEffect(function () {
        const update = function () { setTitlebarRight(readTitlebarRightInset()); };
        update();
        window.addEventListener('resize', update);
        const controls = typeof navigator !== 'undefined' ? navigator.windowControlsOverlay : undefined;
        if (controls && typeof controls.addEventListener === 'function') {
          controls.addEventListener('geometrychange', update);
        }
        return function () {
          window.removeEventListener('resize', update);
          if (controls && typeof controls.removeEventListener === 'function') {
            controls.removeEventListener('geometrychange', update);
          }
        };
      }, []);

      const refresh = useCallback(function (force) {
        if (requestRef.current) return;
        lastAttemptRef.current = Date.now();
        setSnapshot(function (previous) {
          return {
            data: previous.data,
            error: previous.error,
            loading: previous.data === null,
            refreshing: true,
          };
        });
        const controller = new AbortController();
        let timedOut = false;
        const timeoutId = window.setTimeout(function () {
          timedOut = true;
          controller.abort();
        }, 20000);
        const handle = { controller: controller };
        requestRef.current = handle;
        const url = STATUS_URL + (force ? '?refresh=1' : '');
        window.fetch(url, {
          method: 'GET',
          cache: 'no-store',
          credentials: 'same-origin',
          signal: controller.signal,
        }).then(function (response) {
          return response.json().catch(function () { return null; }).then(function (body) {
            return { response: response, body: body };
          });
        }).then(function (result) {
          const body = result.body;
          if (!body || typeof body !== 'object') {
            const error = new Error('invalid response');
            error.code = result.response.status === 401 || result.response.status === 403 ? 'auth' : 'local';
            throw error;
          }
          if (!result.response.ok || body.ok !== true) {
            const error = new Error('request failed');
            error.code = body.error && typeof body.error.code === 'string' ? body.error.code : 'local';
            throw error;
          }
          if (!mountedRef.current) return;
          setSnapshot({ data: body, error: null, loading: false, refreshing: false });
        }).catch(function (error) {
          if (error && error.name === 'AbortError' && !timedOut) return;
          if (!mountedRef.current) return;
          const code = timedOut ? 'timeout' : error && typeof error.code === 'string' ? error.code : 'local';
          setSnapshot(function (previous) {
            return {
              data: previous.data,
              error: code,
              loading: false,
              refreshing: false,
            };
          });
        }).then(function () {
          window.clearTimeout(timeoutId);
          if (requestRef.current === handle) requestRef.current = null;
        });
      }, []);

      useEffect(function () {
        mountedRef.current = true;
        refresh(true);
        const maybeRefresh = function () {
          if (document.visibilityState === 'visible' && Date.now() - lastAttemptRef.current >= REFRESH_MS) {
            refresh(false);
          }
        };
        const timer = window.setInterval(maybeRefresh, REFRESH_MS);
        document.addEventListener('visibilitychange', maybeRefresh);
        window.addEventListener('focus', maybeRefresh);
        return function () {
          window.clearInterval(timer);
          document.removeEventListener('visibilitychange', maybeRefresh);
          window.removeEventListener('focus', maybeRefresh);
          mountedRef.current = false;
          const handle = requestRef.current;
          requestRef.current = null;
          if (handle) handle.controller.abort();
        };
      }, [refresh]);

      const portalVisible = open && portalStyle !== null;

      useEffect(function () {
        if (!open) return undefined;
        const update = function () {
          const trigger = triggerRef.current;
          if (!trigger) return;
          const rect = trigger.getBoundingClientRect();
          const right = Math.max(12, window.innerWidth - rect.right);
          const top = Math.max(8, rect.bottom + 6);
          setPortalStyle({
            right: right,
            top: top,
            maxHeight: Math.max(140, window.innerHeight - top - 12),
          });
        };
        update();
        const timer = window.setInterval(update, 750);
        window.addEventListener('resize', update);
        window.addEventListener('scroll', update, true);
        return function () {
          window.clearInterval(timer);
          window.removeEventListener('resize', update);
          window.removeEventListener('scroll', update, true);
        };
      }, [open]);

      useEffect(function () {
        if (!portalVisible) return undefined;
        const dialog = popoverRef.current;
        if (dialog) {
          try { dialog.focus({ preventScroll: true }); } catch { dialog.focus(); }
        }
        return undefined;
      }, [portalVisible]);

      useEffect(function () {
        if (!open) return undefined;
        const onPointerDown = function (event) {
          const root = rootRef.current;
          const popover = popoverRef.current;
          if (event.target instanceof Node
            && ((root && root.contains(event.target)) || (popover && popover.contains(event.target)))) {
            return;
          }
          setOpen(false);
        };
        const onKeyDown = function (event) {
          if (event.key !== 'Escape') return;
          event.preventDefault();
          event.stopPropagation();
          setOpen(false);
          if (triggerRef.current) triggerRef.current.focus();
        };
        document.addEventListener('pointerdown', onPointerDown, true);
        document.addEventListener('keydown', onKeyDown, true);
        return function () {
          document.removeEventListener('pointerdown', onPointerDown, true);
          document.removeEventListener('keydown', onKeyDown, true);
        };
      }, [open]);

      function toggleHidden() {
        changeSettings({ hidden: !hidden });
      }

      function toggleOpen() {
        const next = !open;
        setOpen(next);
        if (next && Date.now() - lastAttemptRef.current >= REFRESH_MS) refresh(false);
      }

      function closePopover() {
        setOpen(false);
        if (triggerRef.current) triggerRef.current.focus();
      }

      function errorMessage(code) {
        const key = 'error.' + (ERROR_CODES.has(code) ? code : 'unknown');
        const message = t(key);
        return message === key ? t('error.unknown') : message;
      }

      function usageMessage(data) {
        const code = data.usageError;
        if (!code) return t('usage.unavailable');
        if (code === 'no-account') return data.source === 'api-key' ? t('usage.keyOnly') : t('usage.signIn');
        return errorMessage(code);
      }

      const data = snapshot.data;
      const balance = data && data.balance ? data.balance : null;
      const spend = data && data.spend ? data.spend : null;
      const usage = data && data.usage ? data.usage : null;
      const partialIssue = data && data.usageError
        ? (data.source === 'api-key' ? t('usage.keyOnly') : usageMessage(data))
        : '';
      const issueTitle = snapshot.error
        ? t('pop.stale') + (partialIssue ? ' · ' + partialIssue : '')
        : partialIssue;
      const balanceCurrency = balance && balance.currency ? balance.currency : 'CNY';
      const spendCurrency = spend && spend.currency ? spend.currency : balanceCurrency;
      const balanceText = balance
        ? formatMoney(balance.total, balanceCurrency, hidden)
        : snapshot.loading ? '…' : '—';
      let todayText;
      let monthText;
      if (settings.mode === 'tokens') {
        todayText = usage
          ? formatTokens(usage.today.tokens, lang, hidden)
          : snapshot.loading ? '…' : '—';
        monthText = usage
          ? formatTokens(usage.month.tokens, lang, hidden)
          : snapshot.loading ? '…' : '—';
      } else {
        todayText = spend && spend.today !== null && spend.today !== undefined
          ? formatMoney(spend.today, spendCurrency, hidden)
          : snapshot.loading ? '…' : '—';
        monthText = spend && spend.month !== null && spend.month !== undefined
          ? formatMoney(spend.month, spendCurrency, hidden)
          : snapshot.loading ? '…' : '—';
      }

      const eyeAction = hidden ? t('eye.show') : t('eye.hide');
      const eyeToggle = t('eye.toggle');
      const eyeButton = h(IconButton, {
        icon: hidden ? EyeOffIcon : EyeIcon,
        label: eyeAction,
        ariaLabel: eyeToggle,
        className: 'dsu-eye',
        pressed: hidden,
        onClick: toggleHidden,
      });

      function retryButton() {
        return h('button', {
          type: 'button',
          className: 'dsu-retry',
          disabled: snapshot.refreshing,
          onClick: function () { refresh(true); },
        },
          snapshot.refreshing ? h(RefreshIcon, { size: 12, className: 'dsu-spin' }) : null,
          h('span', null, t('pop.retry'))
        );
      }

      let popover = null;
      if (open) {
        let content = null;
        if (!data && snapshot.loading && !snapshot.error) {
          content = h('div', { className: 'dsu-loading', role: 'status' },
            h(RefreshIcon, { size: 15, className: 'dsu-spin' }),
            h('span', null, t('pop.loading'))
          );
        } else if (!data) {
          content = h('div', { className: 'dsu-error', role: 'alert' },
            h('span', { className: 'dsu-error-text' }, errorMessage(snapshot.error)),
            retryButton()
          );
        } else {
          const nodes = [];
          if (snapshot.error) {
            nodes.push(h('div', { className: 'dsu-stale', role: 'status', key: 'stale' },
              h('span', { className: 'dsu-error-text' }, t('pop.stale') + ' · ' + errorMessage(snapshot.error)),
              retryButton()
            ));
          }
          nodes.push(h('div', { className: 'dsu-card dsu-balance-card', key: 'balance' },
            h('div', { className: 'dsu-card-label' }, t('balance.total')),
            h('div', { className: 'dsu-balance-num' + (hidden ? ' dsu-masked' : '') },
              formatMoney(balance ? balance.total : null, balanceCurrency, hidden)
            ),
            h('div', { className: 'dsu-balance-meta' },
              h('span', null, t('balance.recharge') + ' ' + formatMoney(balance ? balance.toppedUp : null, balanceCurrency, hidden)),
              h('span', null, t('balance.bonus') + ' ' + formatMoney(balance ? balance.bonus : null, balanceCurrency, hidden))
            )
          ));
          if (usage) {
            nodes.push(h('div', { className: 'dsu-usage-grid', key: 'usage' },
              h(UsageCard, {
                key: 'today',
                tone: 'today',
                title: t('usage.today'),
                period: '',
                cost: spend ? spend.today : null,
                currency: spendCurrency,
                tokens: usage.today.tokens,
                requests: usage.today.requests,
                hidden: hidden,
                lang: lang,
                t: t,
              }),
              h(UsageCard, {
                key: 'month',
                tone: 'month',
                title: t('usage.month'),
                period: formatMonth(data.month, lang),
                cost: spend ? spend.month : null,
                currency: spendCurrency,
                tokens: usage.month.tokens,
                requests: usage.month.requests,
                hidden: hidden,
                lang: lang,
                t: t,
              })
            ));
          } else {
            nodes.push(h('div', { className: 'dsu-note', key: 'usage-note' }, usageMessage(data)));
          }
          if (spend && spend.total !== null && spend.total !== undefined) {
            nodes.push(h('div', { className: 'dsu-total-row', key: 'total' },
              h('span', null, t('spend.total')),
              h('strong', { className: hidden ? 'dsu-masked' : undefined },
                formatMoney(spend.total, spendCurrency, hidden)
              )
            ));
          }
          content = h(React.Fragment, null, nodes);
        }

        const links = data && data.links ? data.links : {};
        const hasLinks = isHttpLink(links.usage) || isHttpLink(links.topUp);
        const settingsSection = h('div', { className: 'dsu-settings', key: 'settings' },
          h('div', { className: 'dsu-settings-title' }, t('settings.title')),
          h(Segmented, {
            label: t('settings.metric'),
            value: settings.mode,
            options: [
              { value: 'cost', label: t('settings.metric.cost') },
              { value: 'tokens', label: t('settings.metric.tokens') },
            ],
            onChange: function (mode) { changeSettings({ mode: mode }); },
          })
        );

        const footer = h('div', { className: 'dsu-foot', key: 'foot' },
          h('div', { className: 'dsu-foot-row' }, h('span', null, t('pop.auto'))),
          hasLinks
            ? h('div', { className: 'dsu-links' },
                isHttpLink(links.usage)
                  ? h('a', {
                      className: 'dsu-link', href: links.usage, target: '_blank', rel: 'noopener noreferrer',
                    }, t('link.usage'), h('span', { 'aria-hidden': true }, '↗'))
                  : null,
                isHttpLink(links.topUp)
                  ? h('a', {
                      className: 'dsu-link', href: links.topUp, target: '_blank', rel: 'noopener noreferrer',
                    }, t('link.topUp'), h('span', { 'aria-hidden': true }, '↗'))
                  : null
              )
            : null
        );

        const currentHeadline = snapshot.refreshing
          ? t('pop.refreshing')
          : data
            ? t('pop.updated') + ' ' + formatTime(data.updatedAt, lang)
            : '';

        const popoverNode = h('div', {
          className: 'dsu-pop',
          id: 'dsu-popover',
          role: 'dialog',
          'aria-label': t('pop.title'),
          tabIndex: -1,
          ref: popoverRef,
          style: portalStyle || undefined,
        },
          h('div', { className: 'dsu-pop-head' },
            h('div', { className: 'dsu-pop-heading' },
              h('span', { className: 'dsu-pop-title' }, t('pop.title')),
              h('span', { className: 'dsu-pop-sub', role: 'status', 'aria-live': 'polite' }, currentHeadline)
            ),
            h('div', { className: 'dsu-pop-actions' },
              eyeButton,
              h(IconButton, {
                icon: RefreshIcon,
                label: t('refresh'),
                disabled: snapshot.refreshing,
                busy: snapshot.refreshing,
                iconClass: snapshot.refreshing ? 'dsu-spin' : '',
                onClick: function () { refresh(true); },
              }),
              h(IconButton, {
                icon: CloseIcon,
                label: t('pop.close'),
                onClick: closePopover,
              })
            )
          ),
          content,
          settingsSection,
          footer
        );
        popover = portalStyle ? createPortal(popoverNode, document.body) : null;
      }

      return h('div', {
        className: 'dsu-root',
        ref: rootRef,
        style: { '--dsu-titlebar-right': (titlebarRight + 8) + 'px' },
      },
        h('style', null, CSS),
        h('div', { className: 'dsu-dock' },
          h('button', {
            type: 'button',
            className: 'dsu-main',
            ref: triggerRef,
            onClick: toggleOpen,
            'aria-haspopup': 'dialog',
            'aria-expanded': open,
            'aria-controls': open ? 'dsu-popover' : undefined,
            title: issueTitle
              ? t('bar.hint') + ' · ' + issueTitle
              : t('bar.hint'),
          },
            h('span', { className: 'dsu-wallet' }, h(WalletIcon, { size: 15 })),
            issueTitle
              ? h('span', { className: 'dsu-stale-dot', 'aria-hidden': true })
              : null,
            h('span', { className: 'dsu-metric dsu-balance' },
              h('span', { className: 'dsu-label' }, t('bar.balance')),
              h('span', { className: 'dsu-value' + (hidden && balance ? ' dsu-masked' : '') }, balanceText)
            ),
            h('span', { className: 'dsu-sep dsu-sep-today', 'aria-hidden': true }),
            h('span', { className: 'dsu-metric dsu-today' },
              h('span', { className: 'dsu-label' }, t('bar.today')),
              h('span', {
                className: 'dsu-value' + (hidden && ((settings.mode === 'tokens' && usage) || (settings.mode === 'cost' && spend)) ? ' dsu-masked' : ''),
              }, todayText)
            ),
            h('span', { className: 'dsu-sep dsu-sep-month', 'aria-hidden': true }),
            h('span', { className: 'dsu-metric dsu-month' },
              h('span', { className: 'dsu-label' }, t('bar.month')),
              h('span', {
                className: 'dsu-value' + (hidden && ((settings.mode === 'tokens' && usage) || (settings.mode === 'cost' && spend)) ? ' dsu-masked' : ''),
              }, monthText)
            )
          ),
          h(IconButton, {
            icon: RefreshIcon,
            label: t('refresh'),
            disabled: snapshot.refreshing,
            busy: snapshot.refreshing,
            iconClass: snapshot.refreshing ? 'dsu-spin' : '',
            onClick: function () { refresh(true); },
          }),
          h('button', {
            type: 'button',
            className: 'dsu-iconbtn dsu-eye',
            onClick: toggleHidden,
            title: eyeAction,
            'aria-label': eyeToggle,
            'aria-pressed': hidden,
          }, h(hidden ? EyeOffIcon : EyeIcon, { size: 15 }))
        ),
        popover
      );
    }

    return {
      inject: ['slots', 'locale'],
      apply(ctx) {
        const locale = ctx.locale;
        ctx.effect(function () {
          const removeZh = locale.register(NS, 'zh', ZH);
          const removeEn = locale.register(NS, 'en', EN);
          return function () {
            removeZh();
            removeEn();
          };
        });
        const t = locale.bind(NS);

        ctx.slots.inject(OVERLAY_SLOT, function () {
          return ctx.slots.register({
            name: OVERLAY_SLOT,
            id: 'deepseek-usage-hud',
            order: 6,
            label: function () { return t('app.title'); },
          }, function (slotProps) {
            return h(HudRoot, Object.assign({}, slotProps, { locale: locale, t: t }));
          });
        });
      },
    };
  },
});
