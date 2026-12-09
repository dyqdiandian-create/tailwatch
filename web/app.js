/* TailWatch dashboard — fetches agent output from ./data/ (relative paths only).
   Works over http(s) and GitHub Pages. Opening via file:// blocks fetch() in most
   browsers; use `python3 -m http.server` in this directory instead. */
(function () {
  'use strict';

  var DATA = {
    portfolio: 'data/portfolio.json',
    universe: 'data/universe.json',
    decisions: 'data/decisions.json'
  };

  function $(id) { return document.getElementById(id); }

  function fmtUsd(n) {
    if (n == null || isNaN(n)) return '—';
    if (n >= 1000000) return '$' + (n / 1000000).toFixed(2) + 'M';
    if (n >= 1000) return '$' + (n / 1000).toFixed(1) + 'K';
    return '$' + n.toFixed(2);
  }

  function fmtPrice(n) {
    if (n == null || isNaN(n)) return '—';
    if (n >= 1) return '$' + n.toFixed(2);
    if (n >= 0.01) return '$' + n.toFixed(4);
    return '$' + n.toFixed(6);
  }

  function fmtPct(n, digits) {
    if (n == null || isNaN(n)) return '—';
    var d = (digits == null ? 1 : digits);
    return (n > 0 ? '+' : '') + n.toFixed(d) + '%';
  }

  function fmtSol(n, digits) {
    if (n == null || isNaN(n)) return '—';
    return n.toFixed(digits == null ? 2 : digits) + ' SOL';
  }

  function fmtTime(iso) {
    if (!iso) return '—';
    var d = new Date(iso);
    if (isNaN(d.getTime())) return String(iso);
    return d.toLocaleString(undefined, {
      year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', hour12: false
    });
  }

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function pill(decision) {
    var d = esc(decision || '—');
    return '<span class="pill pill-' + d + '">' + d + '</span>';
  }

  function pctCell(n) {
    var cls = n > 0 ? 'pos' : (n < 0 ? 'neg' : '');
    return '<td class="num ' + cls + '">' + esc(fmtPct(n)) + '</td>';
  }

  function renderPortfolio(p) {
    $('cash').textContent = fmtSol(p.cashSol);
    var positions = p.positions || [];
    $('positions-count').textContent = String(positions.length);
    $('total-value').textContent = fmtSol(p.totalValueSol);
    var pnlEl = $('total-pnl');
    pnlEl.textContent = fmtPct(p.totalPnlPct, 2);
    pnlEl.className = 'value num ' + (p.totalPnlPct > 0 ? 'pos' : (p.totalPnlPct < 0 ? 'neg' : ''));

    var tbody = document.querySelector('#positions-table tbody');
    if (!positions.length) {
      tbody.innerHTML = '<tr><td colspan="5" class="empty">暂无持仓（全部为现金）。</td></tr>';
      return;
    }
    tbody.innerHTML = positions.map(function (pos) {
      return '<tr>' +
        '<td class="sym">' + esc(pos.symbol) + '<small>' + esc(pos.mint ? pos.mint.slice(0, 8) + '…' : '') + '</small></td>' +
        '<td class="num">' + esc(fmtSol(pos.amountSol)) + '</td>' +
        '<td class="num">' + esc(fmtPrice(pos.entryPrice)) + '</td>' +
        '<td class="num">' + esc(fmtPrice(pos.currentPrice)) + '</td>' +
        pctCell(pos.pnlPct) +
        '</tr>';
    }).join('');
  }

  function renderUniverse(u) {
    var tokens = (u.tokens || []).slice().sort(function (a, b) {
      return (b.score || 0) - (a.score || 0);
    });
    var tbody = document.querySelector('#universe-table tbody');
    if (!tokens.length) {
      tbody.innerHTML = '<tr><td colspan="8" class="empty">本轮未筛查到代币。</td></tr>';
      return;
    }
    tbody.innerHTML = tokens.map(function (t) {
      return '<tr>' +
        '<td class="sym">' + esc(t.symbol) + '<small>' + esc(t.name || '') + '</small></td>' +
        '<td class="num">' + esc(fmtPrice(t.priceUsd)) + '</td>' +
        pctCell(t.priceChange24h) +
        '<td class="num">' + esc(fmtUsd(t.liquidityUsd)) + '</td>' +
        '<td class="num">' + esc(fmtUsd(t.volume24h)) + '</td>' +
        '<td class="num">' + esc(t.holders != null ? t.holders.toLocaleString() : '—') + '</td>' +
        '<td class="num"><b>' + esc(t.score != null ? String(t.score) : '—') + '</b></td>' +
        '<td>' + pill(t.decision) + '</td>' +
        '</tr>';
    }).join('');
  }

  function renderDecisions(list) {
    var box = $('decision-log');
    var decisions = (list || []).slice().sort(function (a, b) {
      return (b.seq || 0) - (a.seq || 0);
    });
    if (!decisions.length) {
      box.innerHTML = '<p class="empty">暂无决策记录。</p>';
      return;
    }
    box.innerHTML = decisions.map(function (d) {
      var tok = d.token || {};
      var reasons = (d.reasons || []).map(function (r) {
        return '<li>' + esc(r) + '</li>';
      }).join('');
      var cites = (d.citations || []).map(function (c) {
        return '<div>' + esc(c) + '</div>';
      }).join('');
      var action = d.action || {};
      var actionText = action.type === 'NONE' || !action.type
        ? '无操作'
        : esc(action.type) + (action.amountSol != null ? ' ' + esc(fmtSol(action.amountSol)) : '');
      return '<article class="entry">' +
        '<div class="head">' +
          '<span class="sym">' + esc(tok.symbol || '—') + '</span>' +
          '<span class="score">信心分 ' + esc(d.score != null ? String(d.score) : '—') + ' · #' + esc(d.seq != null ? String(d.seq) : '—') + '</span>' +
          pill(d.decision) +
          '<time>' + esc(fmtTime(d.ts)) + '</time>' +
        '</div>' +
        (reasons ? '<ul>' + reasons + '</ul>' : '') +
        (cites ? '<p class="cites"><b>数据引用：</b>' + cites + '</p>' : '') +
        '<p class="action">操作：' + actionText + '</p>' +
        '<details><summary>查看原始数据（JSON · 含哈希链）</summary>' +
        '<pre>' + esc(JSON.stringify(d, null, 2)) + '</pre></details>' +
        '</article>';
    }).join('');
  }

  function showError(msg) {
    var el = $('load-error');
    el.textContent = msg;
    el.classList.add('show');
  }

  function loadJson(url) {
    return fetch(url, { cache: 'no-store' }).then(function (res) {
      if (!res.ok) throw new Error(url + ' → HTTP ' + res.status);
      return res.json();
    });
  }

  Promise.all([
    loadJson(DATA.portfolio),
    loadJson(DATA.universe),
    loadJson(DATA.decisions)
  ]).then(function (results) {
    var portfolio = results[0], universe = results[1], decisions = results[2];
    renderPortfolio(portfolio);
    renderUniverse(universe);
    renderDecisions(decisions);
    var stamps = [portfolio.updatedAt, universe.updatedAt];
    if (decisions && decisions.length) {
      stamps.push(decisions[decisions.length - 1].ts);
    }
    var latest = stamps.filter(Boolean).sort().pop();
    $('updated-at').textContent = fmtTime(latest);
  }).catch(function (err) {
    showError('数据加载失败：' + err.message +
      '。请用本地服务器打开本页（在本目录运行 python3 -m http.server），不要直接用 file:// 打开——浏览器会拦截 file:// 下的 fetch 请求。');
    document.querySelectorAll('tbody').forEach(function (tb) {
      tb.innerHTML = '<tr><td colspan="8" class="empty">数据未加载。</td></tr>';
    });
    var log = $('decision-log');
    if (log) log.innerHTML = '<p class="empty">数据未加载。</p>';
  });
})();
