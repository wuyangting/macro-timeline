/* ============================================
   Main — 应用入口（ES Modules）
   组装各模块并执行初始化：
   - 数据模块：js/data/qqq-data.js, js/data/events.js, js/data/era-2020.js
   - 核心模块：store / geometry / chart / markers / interaction / modal / table / backtest / rules
   纯静态，无构建工具；直接用浏览器打开或任意静态服务器即可运行。
   ============================================ */
import { ERAS, DEFAULT_ERA, setEra, dates, state } from './core/store.js?v=20261128d';
import { fillQuoteStrip, resize, draw } from './core/chart.js?v=20261128d';
import { placeEventMarkers } from './core/markers.js?v=20261128d';
import { renderStats, renderTable } from './core/table.js?v=20261128d';
import { runBacktest, initBacktest, initPageNav, resetBacktestEra } from './core/backtest.js?v=20261128d';
import { renderRules } from './core/rules.js?v=20261128d';

// interaction 模块为副作用导入（自动绑定 canvas 事件与工具栏按钮）
import './core/interaction.js?v=20261128d';

// ---- 初始化 ----
window.addEventListener('resize', resize);
fillQuoteStrip();
renderStats();
renderTable();
renderRules();
initBacktest();
initPageNav();

// 视图窗口已由 setEra 初始化（最后 120 个交易日），此处触发首屏渲染
resize();
placeEventMarkers();

// ---- 时代切换 ----
// 六大交易规律（rules.js）固定基于近三年事件整理，非默认时代下隐藏并给出提示。
function applyEra(key) {
  if (state.era === key || !ERAS[key]) return;
  setEra(key);
  document.querySelectorAll('#pageNav .era-btn').forEach(b => {
    b.classList.toggle('active', b.dataset.era === key);
  });
  fillQuoteStrip();
  renderStats();
  renderTable();
  // 时代区间标题 + 规律卡可见性（仅默认时代展示规律）
  document.getElementById('eraRange').textContent =
    dates[0].slice(0, 7) + ' ~ ' + dates[dates.length - 1].slice(0, 7);
  document.getElementById('rulesBox').style.display = key === DEFAULT_ERA ? '' : 'none';
  document.getElementById('rulesHint').style.display = key === DEFAULT_ERA ? 'none' : '';
  // 重绘图表与事件标注（setEra 已把视图重置为时代最后 120 根）
  resize();
  placeEventMarkers();
  // 回测页：输入重置为新时代范围并自动重算
  resetBacktestEra();
}
document.getElementById('pageNav').addEventListener('click', (e) => {
  const btn = e.target.closest('.era-btn');
  if (btn) applyEra(btn.dataset.era);
});
