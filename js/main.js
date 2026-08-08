/* ============================================
   Main — 应用入口（ES Modules）
   组装各模块并执行初始化：
   - 数据模块：js/data/qqq-data.js, js/data/events.js
   - 核心模块：store / geometry / chart / markers / interaction / modal / table / backtest / rules
   纯静态，无构建工具；直接用浏览器打开或任意静态服务器即可运行。
   ============================================ */
import { totalLen, state } from './core/store.js';
import { fillQuoteStrip, resize, draw } from './core/chart.js';
import { placeEventMarkers } from './core/markers.js';
import { renderStats, renderTable } from './core/table.js';
import { runBacktest, initBacktest, initPageNav } from './core/backtest.js';
import { renderRules } from './core/rules.js';

// interaction 模块为副作用导入（自动绑定 canvas 事件与工具栏按钮）
import './core/interaction.js';

// ---- 初始化 ----
window.addEventListener('resize', resize);
fillQuoteStrip();
renderStats();
renderTable();
renderRules();
initBacktest();
initPageNav();

// 默认显示最后120个交易日，让日线清晰可辨
state.viewStart = Math.max(0, totalLen - 120);
state.viewEnd = totalLen - 1;
resize();
placeEventMarkers();
