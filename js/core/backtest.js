/* ============================================
   Backtest — 模拟回测引擎 + 回撤分析
   逐日复利计算 / 指标统计 / 回撤级别 / 修复强度 / 资金曲线绘制
   ============================================ */
import { dates, prices, state } from './store.js?v=20261226a';

// 找到 >= dateStr 的第一个交易日（用于买入）
function findStartIdx(dateStr) {
  let i = dates.indexOf(dateStr);
  if (i >= 0) return i;
  for (let k = 0; k < dates.length; k++) if (dates[k] >= dateStr) return k;
  return -1;
}

// 找到 <= dateStr 的最后一个交易日（用于卖出）
function findEndIdx(dateStr) {
  let i = dates.indexOf(dateStr);
  if (i >= 0) return i;
  for (let k = dates.length - 1; k >= 0; k--) if (dates[k] <= dateStr) return k;
  return -1;
}

// 金额格式化
function fmtMoney(v) {
  if (v >= 1000000) return '$' + (v / 1000000).toFixed(2) + 'M';
  if (v >= 10000) return '$' + (v / 1000).toFixed(1) + 'k';
  return '$' + v.toFixed(0);
}

// 回撤级别颜色（红 → 绿，对应深度从深到浅）
const DD_COLORS = ['#ef4444', '#f97316', '#f59e0b', '#eab308', '#84cc16', '#22c55e'];

/**
 * 绘制回测资金曲线
 * @param {number} s 起始索引
 * @param {number} e 结束索引
 * @param {number[]} values 每日金额
 * @param {number[]|null} levels 回撤级别
 * @param {number[][]|null} levelSeg 各级别时段
 * @param {object[]|null} ddEvents 独立回撤事件
 * @param {string} canvasId canvas id
 * @param {boolean} showDD 是否展示回撤分析图层
 */
function drawBtChart(s, e, values, levels, levelSeg, ddEvents, canvasId, showDD) {
  const c = document.getElementById(canvasId || 'btCanvas');
  const dpr = window.devicePixelRatio || 1;
  // 从父容器读取尺寸（避免 canvas 自身的 style.width/height 自锁）
  const r = c.parentElement.getBoundingClientRect();
  const W = Math.max(10, r.width), H = Math.max(10, r.height);
  c.width = W * dpr; c.height = H * dpr;
  c.style.width = W + 'px'; c.style.height = H + 'px';
  const ctx = c.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, W, H);
  ctx.fillStyle = '#171512'; ctx.fillRect(0, 0, W, H);
  const PL = 50, PR = 16, PT = 14, PB = 24;
  const base = values[0];
  const ret = i => (values[i - s] / base - 1) * 100;
  // 收益范围（含0基准）
  let mn = 0, mx = 0;
  for (let i = s; i <= e; i++) { const rv = ret(i); if (rv < mn) mn = rv; if (rv > mx) mx = rv; }
  const pad = (mx - mn) * 0.12 || 1; mn -= pad; mx += pad;
  const X = i => PL + (i - s) / (e - s) * (W - PL - PR);
  const Y = v => PT + (1 - (v - mn) / (mx - mn)) * (H - PT - PB);
  // 网格 + 左轴
  ctx.strokeStyle = 'rgba(120,112,100,.3)'; ctx.lineWidth = 1; ctx.font = '10px sans-serif';
  for (let k = 0; k <= 4; k++) {
    const v = mn + (mx - mn) * k / 4, y = Y(v);
    ctx.beginPath(); ctx.moveTo(PL, y); ctx.lineTo(W - PR, y); ctx.stroke();
    ctx.fillStyle = '#9a9288'; ctx.textAlign = 'right';
    ctx.fillText((v >= 0 ? '+' : '') + v.toFixed(1) + '%', PL - 4, y + 3);
  }
  // X轴日期
  const lc = Math.min(6, Math.max(2, Math.floor((W - PL - PR) / 100)));
  for (let k = 0; k <= lc; k++) {
    const i = Math.round(s + (e - s) * k / lc), x = X(i);
    ctx.fillStyle = '#9a9288'; ctx.textAlign = 'center';
    ctx.fillText(dates[i], x, H - PB + 12);
  }
  // 0%基准线
  if (mn < 0 && mx > 0) {
    ctx.strokeStyle = 'rgba(180,170,155,.25)'; ctx.setLineDash([4, 4]);
    ctx.beginPath(); ctx.moveTo(PL, Y(0)); ctx.lineTo(W - PR, Y(0)); ctx.stroke();
    ctx.setLineDash([]);
  }
  // 计算最大回撤（峰谷追踪，基于每日金额）
  let ddIdx = -1, ddPeak = -1, ddVal = 0;
  let peakVal = values[0], peakIdx = 0;
  for (let i = s; i <= e; i++) {
    const v = values[i - s];
    if (v > peakVal) { peakVal = v; peakIdx = i; }
    const dd = (v / peakVal - 1) * 100;
    if (dd < ddVal) { ddVal = dd; ddIdx = i; ddPeak = peakIdx; }
  }
  // 回撤区间浅红底
  if (ddIdx > s) {
    const x1 = X(ddPeak), x2 = X(ddIdx);
    ctx.fillStyle = 'rgba(239,68,68,.10)';
    ctx.fillRect(x1, PT, x2 - x1, H - PT - PB);
  }
  // 主曲线 + 渐变填充
  ctx.beginPath();
  for (let i = s; i <= e; i++) { const x = X(i), y = Y(ret(i)); i === s ? ctx.moveTo(x, y) : ctx.lineTo(x, y); }
  ctx.lineTo(X(e), H - PB); ctx.lineTo(X(s), H - PB); ctx.closePath();
  const g = ctx.createLinearGradient(0, PT, 0, H - PB);
  g.addColorStop(0, 'rgba(201,168,76,.15)'); g.addColorStop(1, 'rgba(201,168,76,0)');
  ctx.fillStyle = g; ctx.fill();
  ctx.beginPath();
  for (let i = s; i <= e; i++) { const x = X(i), y = Y(ret(i)); i === s ? ctx.moveTo(x, y) : ctx.lineTo(x, y); }
  ctx.strokeStyle = '#c9a84c'; ctx.lineWidth = 1.8; ctx.stroke();
  // 回撤级别时段标注（半透明着色 + 序号）—— 仅回撤分析 Tab 展示
  if (showDD && levels && levelSeg) {
    ctx.font = '9px sans-serif';
    for (let k = 0; k < levels.length; k++) {
      const lv = levels[k];
      const color = DD_COLORS[k % DD_COLORS.length];
      const seg = levelSeg[k];
      if (seg.length >= 2) {
        for (let j = 0; j + 1 < seg.length; j += 2) {
          const a = Math.max(s, seg[j]), b = Math.min(e, seg[j + 1]);
          if (b <= a) continue;
          const x1 = X(a), x2 = X(b);
          ctx.fillStyle = color + '22';
          ctx.fillRect(x1, PT, x2 - x1, H - PT - PB);
          ctx.fillStyle = color; ctx.textAlign = 'left';
          const lbl = '-' + lv + '%';
          ctx.fillText(lbl, Math.max(PL + 2, x1 + 2), PT + 10 * k + 10 * (k % 2));
        }
      }
    }
  }
  // 修复阶段标注（绿色系色块，颜色深浅 = 修复强度；不画文字，保持图面干净）
  if (showDD && ddEvents) {
    const strengths = ddEvents.filter(ev => ev.fix > 0).map(ev => ev.strength);
    const maxStr = Math.max(...strengths, 1);
    const fixColor = (t) => {
      const tt = Math.min(1, Math.max(0, t));
      // 亮绿 #4ade80 (74,222,128) → 深绿 #166534 (22,101,52)
      const rr = Math.round(74 + (22 - 74) * tt);
      const gg = Math.round(222 + (101 - 222) * tt);
      const bb = Math.round(128 + (52 - 128) * tt);
      return 'rgb(' + rr + ',' + gg + ',' + bb + ')';
    };
    ddEvents.forEach(ev => {
      if (ev.fix <= 0 || ev.v >= ev.r || -ev.dd < 5) return;
      const x1 = X(Math.max(s, ev.v)), x2 = X(Math.min(e, ev.r));
      if (x2 <= x1) return;
      const t = ev.strength / maxStr;
      const col = fixColor(t);
      const alpha = 0.10 + t * 0.22;
      ctx.fillStyle = col;
      ctx.globalAlpha = alpha;
      ctx.fillRect(x1, PT, x2 - x1, H - PT - PB);
      ctx.globalAlpha = 0.5 + t * 0.4;
      ctx.strokeStyle = col; ctx.lineWidth = 1; ctx.setLineDash([3, 2]);
      ctx.beginPath(); ctx.moveTo(x1, PT); ctx.lineTo(x1, H - PB);
      ctx.moveTo(x2, PT); ctx.lineTo(x2, H - PB); ctx.stroke();
      ctx.setLineDash([]);
      ctx.globalAlpha = 1;
    });
  }
  // 峰谷标记
  if (ddIdx > s) {
    ctx.font = '10px sans-serif'; ctx.textAlign = 'center';
    const px = X(ddPeak), py = Y(ret(ddPeak)), dx = X(ddIdx), dy = Y(ret(ddIdx));
    ctx.fillStyle = '#e8cf6f';
    ctx.beginPath(); ctx.arc(px, py, 4, 0, Math.PI * 2); ctx.fill();
    ctx.fillText('峰 ' + dates[ddPeak], Math.min(W - PR - 4, Math.max(PL + 30, px)), PT + 8);
    ctx.fillStyle = '#e05d5d';
    ctx.beginPath(); ctx.arc(dx, dy, 4, 0, Math.PI * 2); ctx.fill();
    ctx.fillText('最大回撤 ' + ddVal.toFixed(1) + '%', Math.min(W - PR - 4, Math.max(PL + 40, dx)), Math.max(PT + 18, dy - 6));
  }
}

// 逐日复利计算：遍历每天，金额按当日收益率滚动累计
// btRunToken 代际令牌：时代切换/重新运行后，在途的旧一轮计算作废（防止旧索引 × 新数据数组 → undefined/NaN）
let btRunToken = 0;
export async function runBacktest() {
  const token = ++btRunToken;
  const amt = parseFloat(document.getElementById('btAmount').value) || 0;
  const sd = document.getElementById('btStart').value;
  const ed = document.getElementById('btEnd').value;
  if (amt <= 0) { alert('请输入有效投入金额'); return; }
  if (!sd || !ed) { alert('请选择买入和卖出日期'); return; }
  if (sd > ed) { alert('买入日期不能晚于卖出日期'); return; }
  const s = findStartIdx(sd), e = findEndIdx(ed);
  if (s < 0 || e < 0 || e <= s) { alert('所选区间内没有有效交易日，请调整日期'); return; }
  // 显示进度条
  const prog = document.getElementById('btProgress');
  const bar = document.getElementById('btProgressBar');
  const ptxt = document.getElementById('btProgressText');
  const resEl = document.getElementById('btResults');
  resEl.innerHTML = '<div class="bt-stat" style="grid-column:1/-1"><div class="l">正在计算每日资金变化…</div></div>';
  prog.classList.add('show'); bar.style.width = '0%'; ptxt.textContent = '0%';
  // 逐日复利：values[i-s] = 第i个交易日的持有金额
  const values = new Array(e - s + 1);
  values[0] = amt;
  const BATCH = 40; // 每批40天，让出主线程刷新进度条
  for (let i = s + 1; i <= e; i++) {
    const r = prices[i] / prices[i - 1]; // 当日涨跌比例
    values[i - s] = values[i - s - 1] * r;
    if ((i - s) % BATCH === 0) {
      const pct = Math.round((i - s) / (e - s) * 100);
      bar.style.width = pct + '%'; ptxt.textContent = pct + '%';
      await new Promise(r2 => setTimeout(r2, 0));
      if (token !== btRunToken) return; // 已被新时代的重算作废
    }
  }
  bar.style.width = '100%'; ptxt.textContent = '100%';
  await new Promise(r2 => setTimeout(r2, 80));
  if (token !== btRunToken) return; // 已被新时代的重算作废
  prog.classList.remove('show');
  // 指标（全部基于逐日复利金额）
  const finalVal = values[values.length - 1];
  const totalRet = (finalVal / amt - 1) * 100;
  const days = (new Date(dates[e]) - new Date(dates[s])) / 86400000;
  const ann = Math.pow(finalVal / amt, 365 / days) - 1; // 年化(几何)
  let ddVal = 0, ddIdx = s, ddPeak = s, peakVal = values[0], peakIdx = s;
  let winDays = 0, lossDays = 0, maxDayGain = 0, maxDayLoss = 0;
  let nominalRet = 0; // 名义收益率：每日涨跌幅的算术加总
  // 回撤级别统计：5%为一个层次，按"独立回撤事件"计（每次从峰跌到谷算一次，取最深深度）
  const LEVELS = [5, 10, 15, 20, 25, 30];
  const levelReached = new Array(LEVELS.length).fill(0);
  // 收集独立回撤事件（峰→谷→修复到前高）
  const ddEvents = [];
  let pkVal = values[0], pkI = s, valleyVal = values[0], valleyI = s, inDD = false;
  for (let i = s + 1; i <= e; i++) {
    const v = values[i - s];
    // 逐日指标累加
    const dayRet = prices[i] / prices[i - 1] - 1;
    nominalRet += dayRet * 100;
    if (dayRet >= 0) { winDays++; maxDayGain = Math.max(maxDayGain, dayRet * 100); }
    else { lossDays++; maxDayLoss = Math.min(maxDayLoss, dayRet * 100); }
    // 回撤追踪
    if (v > peakVal) { peakVal = v; peakIdx = i; }
    const dd = (v / peakVal - 1) * 100;
    if (dd < ddVal) { ddVal = dd; ddIdx = i; ddPeak = peakIdx; }
    if (v > pkVal) {
      if (inDD) {
        ddEvents.push({ p: pkI, v: valleyI, r: i, dd: (valleyVal / pkVal - 1) * 100 });
        inDD = false;
      }
      pkVal = v; pkI = i; valleyVal = v; valleyI = i;
    } else {
      inDD = true;
      if (v < valleyVal) { valleyVal = v; valleyI = i; }
    }
  }
  if (inDD) {
    ddEvents.push({ p: pkI, v: valleyI, r: e, dd: (valleyVal / pkVal - 1) * 100 });
  }
  // 计算每个事件的修复天数与强度
  ddEvents.forEach(ev => {
    ev.fix = ev.r - ev.v; // 修复天数（交易日）
    const rec = (values[ev.r - s] / values[ev.v - s] - 1);
    ev.strength = ev.fix > 0 ? rec * 100 / ev.fix : 0;
  });
  // 每个回撤事件只归入它达到的"最高级别"（去重）
  const levelSeg = [...LEVELS].map(() => []);
  ddEvents.forEach(ev => {
    const depth = -ev.dd;
    let maxK = -1;
    for (let k = 0; k < LEVELS.length; k++) {
      if (depth >= LEVELS[k]) maxK = k;
    }
    if (maxK >= 0) {
      levelReached[maxK]++;
      levelSeg[maxK].push(ev.p, ev.v);
    }
  });
  const profit = totalRet >= 0;
  const volDiff = nominalRet - totalRet; // 复利效应差
  const yearSpan = days / 365;
  // 逐日复利路径示例：抽样展示5个节点
  const pathSamples = [0, 0.25, 0.5, 0.75, 1].map(f => {
    const i = Math.round(s + (e - s) * f);
    return { d: dates[i], v: values[i - s] };
  });
  const pathHtml = pathSamples.map((p, k) => {
    const chg = (p.v / amt - 1) * 100;
    const arrow = k < pathSamples.length - 1 ? ' → ' : '';
    return `<span style="display:inline-block;margin:2px 4px 2px 0;padding:2px 6px;background:var(--bg2);border-radius:5px;font-size:11px;color:var(--muted)">${p.d} <b style="color:${chg >= 0 ? 'var(--up)' : 'var(--down)'}">${fmtMoney(p.v)}</b> (${chg >= 0 ? '+' : ''}${chg.toFixed(1)}%)</span>${arrow}`;
  }).join('');
  const finalCls = profit ? 'up' : 'down';
  // Tab1 总趋势：核心指标卡 + 干净资金曲线 + 复利路径说明
  resEl.innerHTML = `
    <div class="bt-stat" style="grid-column:1/-1;text-align:center">
      <div class="l" style="font-size:12px;color:var(--muted)">投入 ${fmtMoney(amt)}（${dates[s]} 买入）→ 持有至 ${dates[e]}</div>
    </div>
    <div class="bt-stat"><div class="n ${finalCls}">${fmtMoney(finalVal)}</div><div class="l">最终金额（每日本金滚动后的真实金额）</div></div>
    <div class="bt-stat"><div class="n ${finalCls}">${(profit ? '+' : '') + totalRet.toFixed(2)}%</div><div class="l">实际收益率（复利，真实盈亏）</div></div>
    <div class="bt-stat"><div class="n">${(nominalRet >= 0 ? '+' : '') + nominalRet.toFixed(2)}%</div><div class="l">名义收益率（每日涨跌幅算术加总）</div></div>
    <div class="bt-stat"><div class="n ${volDiff >= 0 ? 'up' : 'down'}">${(volDiff >= 0 ? '+' : '') + volDiff.toFixed(2)}pp</div><div class="l">复利差（名义−实际，±取决于波动路径）</div></div>
    <div class="bt-stat"><div class="n ${ann >= 0 ? 'up' : 'down'}">${(ann >= 0 ? '+' : '') + (ann * 100).toFixed(2)}%</div><div class="l">年化收益率 · 持有${yearSpan.toFixed(1)}年</div></div>
    <div class="bt-stat"><div class="n ${maxDayGain > 0 ? 'up' : ''}">+${maxDayGain.toFixed(2)}%</div><div class="l">最大单日涨幅</div></div>
    <div class="bt-stat"><div class="n down">${maxDayLoss.toFixed(2)}%</div><div class="l">最大单日跌幅</div></div>
    <div class="bt-stat"><div class="n">${winDays} / ${lossDays}</div><div class="l">上涨 / 下跌天数</div></div>
  `;
  // 复利路径说明 — 文档卡片风格
  document.getElementById('btPathNote').innerHTML = `
    <div class="doc-title">复利效应说明</div>
    <div class="doc-section">
      <span class="doc-label">核心概念</span>
      本金每天按当日涨跌滚动，所以<b>同样的涨跌幅在不同本金上产生不同盈亏</b>。
      <div class="doc-code">
本金 $10,000 → 先 -50% → $5,000 → 再 +50% → <b>$7,500</b><br>
名义收益率 = -50% + 50% = <b>0%</b><br>
实际收益率 = (7,500/10,000 - 1) = <b>-25%</b>，真实亏损 $2,500
      </div>
    </div>
    <div class="doc-section">
      <span class="doc-label">逐日复利路径</span>
      ${e - s + 1}个交易日每日按收盘涨跌滚动本金，抽样节点：
      <div class="doc-code">${pathHtml}</div>
    </div>
  `;
  // Tab2 回撤分析：按档位分组，"档位 → 回撤明细 → 修复"因果链视图
  const ddChain = LEVELS.map((lv, k) => ({ lv, k, cnt: levelReached[k], events: [] }))
    .filter(g => g.cnt > 0)
    .reverse() // 深档在上
    .map(g => {
      g.events = ddEvents.filter(ev => -ev.dd >= g.lv && (g.k === LEVELS.length - 1 || -ev.dd < LEVELS[g.k + 1]))
        .sort((a, b) => b.dd - a.dd);
      return g;
    });
  document.getElementById('btDDResults').innerHTML = `
    <div class="doc-note">
      <div class="doc-title">回撤分析说明</div>
      <div class="doc-section">
        <span class="doc-label">归类规则</span>
        回撤级别按每次回撤的<b>最深深度</b>归入最高档，与上方资金曲线图色块一一对应；右侧列出该档位下的具体回撤 → 修复记录。
      </div>
      <div class="doc-section">
        <span class="doc-label">指标定义</span>
        <div class="doc-code">
修复天数 = 谷底回到前高的交易日数<br>
修复强度 = 谷底至修复完成的日均涨幅（%/日）<br>
图中绿色深浅 = 修复强度（越深修复越快）
        </div>
      </div>
    </div>
    <div class="bt-chain">${ddChain.map(g => `
      <div class="bt-chain-row">
        <div class="bt-chain-lv">
          <div class="lv-big">-${g.lv}%</div>
          <div class="lv-sub">${g.cnt} 次</div>
        </div>
        <div class="bt-chain-arrow">→</div>
        <div class="bt-chain-detail">
          ${g.events.map(ev => `
            <div class="bt-chain-ev">
              <span class="ev-date">${dates[ev.p]} → ${dates[ev.v]}</span>
              <span class="ev-dd">${ev.dd.toFixed(1)}%</span>
              <span class="ev-fix">修复 <b>${ev.fix}天</b> · <b>${ev.strength.toFixed(2)}%/日</b></span>
            </div>
          `).join('')}
        </div>
      </div>
    `).join('')}</div>
  `;
  // 保存本次回测参数，供 Tab 切换时重绘
  state.lastBt = { s, e, values, LEVELS, levelSeg, ddEvents };
  // 分别绘制两个图：Tab1 干净曲线，Tab2 带色块
  drawBtChart(s, e, values, null, null, null, 'btCanvas', false);
  drawBtChart(s, e, values, LEVELS, levelSeg, ddEvents, 'btCanvasDD', true);
}

// 页面级导航切换（宏观走势 / 模拟回测）
export function initPageNav() {
  document.getElementById('pageNav').addEventListener('click', (e) => {
    const btn = e.target.closest('.page-tab');
    if (!btn) return;
    document.querySelectorAll('#pageNav .page-tab').forEach(b => b.classList.toggle('active', b === btn));
    const page = btn.dataset.page;
    document.getElementById('pageChart').classList.toggle('active', page === 'chart');
    document.getElementById('pageBacktest').classList.toggle('active', page === 'backtest');
    // 切到回测页时确保两个 canvas 都正确绘制
    //   pageBacktest 由 display:none 变为 block 后，其内部 .bt-chart-box 的 layout
    //   需要等浏览器绘制，因此用 requestAnimationFrame 等待下一帧再画
    if (page === 'backtest' && state.lastBt) {
      requestAnimationFrame(() => {
        if (!state.lastBt) return;
        const { s, e, values, LEVELS, levelSeg, ddEvents } = state.lastBt;
        drawBtChart(s, e, values, null, null, null, 'btCanvas', false);
        drawBtChart(s, e, values, LEVELS, levelSeg, ddEvents, 'btCanvasDD', true);
      });
    }
  });
}

// 初始化回测：默认参数 + 事件绑定 + 自动执行一次
export function initBacktest() {
  document.getElementById('btAmount').value = '10000';
  document.getElementById('btStart').value = dates[0];
  document.getElementById('btEnd').value = dates[dates.length - 1];
  document.getElementById('btRun').onclick = runBacktest;
  // Tab 切换（总趋势 / 回撤分析）
  document.getElementById('btTabs').addEventListener('click', (e) => {
    const btn = e.target.closest('.bt-tab');
    if (!btn) return;
    document.querySelectorAll('#btTabs .bt-tab').forEach(b => b.classList.toggle('active', b === btn));
    const tab = btn.dataset.tab;
    document.getElementById('btPaneTrend').classList.toggle('active', tab === 'trend');
    document.getElementById('btPaneDD').classList.toggle('active', tab === 'dd');
    // 切换后重绘当前激活的图（display:none → block，等下一帧 layout 完成）
    if (state.lastBt) {
      requestAnimationFrame(() => {
        if (!state.lastBt) return;
        const { s, e, values, LEVELS, levelSeg, ddEvents } = state.lastBt;
        if (tab === 'trend') drawBtChart(s, e, values, null, null, null, 'btCanvas', false);
        else drawBtChart(s, e, values, LEVELS, levelSeg, ddEvents, 'btCanvasDD', true);
      });
    }
  });
  runBacktest();
}

// 时代切换后重置回测：输入重设为当前时代范围并自动重算（dates/prices 为活绑定，随时代变化）
export function resetBacktestEra() {
  document.getElementById('btAmount').value = '10000';
  document.getElementById('btStart').value = dates[0];
  document.getElementById('btEnd').value = dates[dates.length - 1];
  runBacktest();
}
