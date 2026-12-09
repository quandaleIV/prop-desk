(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const DEFAULTS = { eval_budget: 230, tools_budget: 100, eval_price: 55.94, ceiling: 1425, rolling30_r: null };
  const S = { accounts: [], ledger: [], cfg: { ...DEFAULTS }, sb: null, user: null, signUp: false };

  // ---------- helpers ----------
  const pad = n => String(n).padStart(2, '0');
  const today = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
  const ym = s => (s || '').slice(0, 7);
  const curYM = () => today().slice(0, 7);
  const MON = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
  const monthName = k => { const [y, m] = k.split('-'); return `${MON[+m - 1]} ${y}`; };
  const nextMonthName = () => { const d = new Date(); d.setMonth(d.getMonth() + 1, 1); return `1 ${MON[d.getMonth()]}`; };
  const shortDate = s => { if (!s) return ''; const [y, m, d] = s.split('-'); return `${+d} ${MON[+m - 1]}`; };
  const aud = (n, signed) => {
    const v = Math.abs(+n || 0);
    const s = 'A$' + v.toLocaleString('en-AU', { minimumFractionDigits: v % 1 ? 2 : 0, maximumFractionDigits: 2 });
    if (!signed) return s;
    return (n > 0 ? '+' : n < 0 ? '−' : '') + s;
  };
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const daysSince = s => s ? Math.max(0, Math.round((Date.now() - new Date(s + 'T00:00:00').getTime()) / 864e5)) : 0;
  const ago = iso => { const m = Math.round((Date.now() - new Date(iso).getTime()) / 6e4); return m < 1 ? 'just now' : m < 60 ? `${m} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : `${Math.round(m / 1440)} d ago`; };
  const note = (el, msg, kind) => { el.textContent = msg; el.className = 'note' + (kind ? ' ' + kind : ''); };

  // ---------- numbers ----------
  function events() {
    const ev = [];
    for (const a of S.accounts) ev.push({ src: 'accounts', id: a.id, date: a.purchased, label: a.name, kind: 'eval', amount: -(+a.cost || 0) });
    for (const l of S.ledger) ev.push({ src: 'ledger', id: l.id, date: l.date, label: l.label, kind: l.kind, amount: l.kind === 'payout' ? +l.amount : -(+l.amount || 0), account_id: l.account_id });
    return ev.sort((a, b) => (a.date || '').localeCompare(b.date || ''));
  }
  function month(k) {
    let evals = 0, tools = 0, pay = 0;
    for (const e of events()) {
      if (ym(e.date) !== k) continue;
      if (e.kind === 'payout') pay += e.amount; else if (e.kind === 'tool') tools -= e.amount; else evals -= e.amount;
    }
    return { evals, tools, pay };
  }
  function totals() {
    let spent = 0, paid = 0, payouts = 0;
    for (const e of events()) { if (e.kind === 'payout') { paid += e.amount; payouts++; } else spent -= e.amount; }
    return { spent, paid, payouts, net: paid - spent };
  }
  const phaseOf = p => ({ phase: p < 2 ? 1 : p < 4 ? 2 : 3, slots: p < 2 ? 3 : 5 + Math.floor((p - 2) / 2) });
  function passStats() {
    const fin = S.accounts.filter(a => a.passed || a.status === 'failed')
      .map(a => ({ passed: !!a.passed, when: a.passed_on || a.ended_on || a.purchased || '' }))
      .sort((a, b) => a.when.localeCompare(b.when));
    const last10 = fin.slice(-10);
    return { finished: fin.length, passedAll: fin.filter(f => f.passed).length, passed10: last10.filter(f => f.passed).length };
  }

  // ---------- render ----------
  function render() {
    const k = curYM(), c = S.cfg, m = month(k), T = totals(), P = phaseOf(T.payouts), ps = passStats();
    const price = +c.eval_price || 1;
    const active = S.accounts.filter(a => a.status === 'eval');
    const evalLeft = c.eval_budget - m.evals;
    const ceilHit = T.payouts < 2 && T.spent >= c.ceiling;
    const passRed = ps.finished >= 10 && ps.passed10 <= 4;
    const r30Red = c.rolling30_r !== null && c.rolling30_r !== '' && +c.rolling30_r <= 0;

    $('monthLabel').textContent = monthName(k);

    // verdict
    let tone, state, title, why;
    if (ceilHit) { tone = 'stop'; state = 'Stop and review'; title = 'The loss ceiling is reached.'; why = `You've spent ${aud(T.spent)} with fewer than 2 payouts. Review the system before spending more.`; }
    else if (passRed) { tone = 'stop'; state = 'Stop buying'; title = 'Pass rate is below the line.'; why = `${ps.passed10} of your last 10 evals passed. 4 or fewer means review the system before buying more.`; }
    else if (r30Red) { tone = 'stop'; state = 'Pause'; title = 'Your last 30 trades are flat or down.'; why = `Net ${(+c.rolling30_r).toFixed(1)}R. Pause new evals until it's back above 0R.`; }
    else if (active.length >= P.slots) { tone = 'hold'; state = 'Hold'; title = `All ${P.slots} eval slots are running.`; why = 'Trade what you have. Buy the next one when an eval passes or breaches.'; }
    else if (evalLeft < price) { tone = 'hold'; state = 'Wait'; title = `This month's eval budget is spent.`; why = `${aud(Math.max(0, evalLeft))} left, not enough for another eval. It resets on ${nextMonthName()}.`; }
    else { tone = 'go'; state = 'Clear to buy'; const free = P.slots - active.length; title = free > 1 ? `You can buy ${Math.min(free, Math.floor(evalLeft / price))} more eval${Math.min(free, Math.floor(evalLeft / price)) > 1 ? 's' : ''}.` : 'You can buy another eval.'; why = `${active.length} of ${P.slots} slots running and ${aud(evalLeft)} of this month's budget left.`; }
    const v = document.querySelector('.verdict'); v.dataset.tone = tone;
    $('verdictState').textContent = state; $('verdictTitle').textContent = title; $('verdictWhy').textContent = why;

    // tickets
    const bought = S.accounts.filter(a => ym(a.purchased) === k);
    const resets = S.ledger.filter(l => ym(l.date) === k && (l.kind === 'reset' || l.kind === 'other'));
    const spentItems = [...bought.map(a => ({ label: a.name, amount: +a.cost })), ...resets.map(l => ({ label: l.label, amount: +l.amount }))];
    const capCount = Math.max(1, Math.floor(c.eval_budget / price));
    const slips = $('slips'); slips.innerHTML = '';
    let running = 0;
    spentItems.forEach(it => {
      running += it.amount;
      const d = document.createElement('div'); d.className = 'slip' + (running > c.eval_budget ? ' over' : '');
      d.innerHTML = `<span>${esc(it.label)}</span><b>${aud(it.amount)}</b>`;
      slips.appendChild(d);
    });
    const openCount = Math.max(0, Math.floor(Math.max(0, evalLeft) / price));
    for (let i = 0; i < openCount; i++) { const d = document.createElement('div'); d.className = 'slip open'; d.innerHTML = `<span>Available</span><b>${aud(price)}</b>`; slips.appendChild(d); }
    $('slipsCaption').textContent = `${aud(m.evals)} of ${aud(c.eval_budget)} eval budget used in ${monthName(k).split(' ')[0]} · ${capCount} evals a month at ${aud(price)}`;

    // facts
    $('fNet').textContent = aud(T.net, true); $('fNet').className = 'fact-num ' + (T.net > 0 ? 'pos' : T.net < 0 ? 'neg' : '');
    $('fNetSub').textContent = `${aud(T.paid)} paid out, ${aud(T.spent)} spent`;
    if (T.payouts >= 2) { $('fCeil').textContent = 'Off'; $('fCeilSub').textContent = 'Self-funding after 2 payouts'; }
    else { $('fCeil').textContent = Math.min(999, Math.round(T.spent / (c.ceiling || 1) * 100)) + '%'; $('fCeilSub').textContent = `${aud(T.spent)} of ${aud(c.ceiling)}`; }
    $('fCeil').className = 'fact-num ' + (ceilHit ? 'neg' : '');
    $('fPhase').textContent = P.phase; $('fPhaseSub').textContent = `${T.payouts} payout${T.payouts === 1 ? '' : 's'} · ${P.slots} eval slots`;
    if (c.rolling30_r === null || c.rolling30_r === '') { $('fR30').textContent = '–'; $('fR30Sub').textContent = 'Add it in Settings'; $('fR30').className = 'fact-num'; }
    else { const r = +c.rolling30_r; $('fR30').textContent = (r > 0 ? '+' : '') + r.toFixed(1) + 'R'; $('fR30').className = 'fact-num ' + (r > 0 ? 'pos' : 'neg'); $('fR30Sub').textContent = c.journal_synced_at ? `${c.journal_wins ?? 0}W / ${c.journal_losses ?? 0}L · ${c.journal_streak ? c.journal_streak + ' losses running · ' : ''}synced ${ago(c.journal_synced_at)}` : 'Expected about +12R'; }

    renderBoard(P);
    renderQuick();
    renderRules(T, evalLeft, ps, price);
    renderChart();
    renderLedger();
    renderDist(ps);
    renderAcctOptions();
    fillSettings();
  }

  function renderBoard(P) {
    const active = S.accounts.filter(a => a.status === 'eval');
    const funded = S.accounts.filter(a => a.status === 'funded');
    const closed = S.accounts.filter(a => ['failed', 'lost', 'closed'].includes(a.status));
    const sm = $('slotMeter'); sm.innerHTML = '';
    for (let i = 0; i < Math.max(P.slots, active.length); i++) { const s = document.createElement('i'); if (i < active.length) s.className = 'on'; sm.appendChild(s); }
    sm.append(` ${active.length} of ${P.slots} slots`);

    const b = $('board'); b.innerHTML = '';
    const group = (title, list, empty) => {
      const g = document.createElement('div'); g.className = 'group';
      g.innerHTML = `<div class="group-title">${esc(title)}</div>`;
      if (!list.length) { const e = document.createElement('p'); e.className = 'empty'; e.textContent = empty; g.appendChild(e); }
      for (const a of list) {
        const paid = S.ledger.filter(l => l.kind === 'payout' && l.account_id === a.id).reduce((s, l) => s + (+l.amount || 0), 0);
        let meta = `${esc(a.firm || '')} · bought ${shortDate(a.purchased)} · ${aud(a.cost)}`;
        if (a.status === 'eval') meta += ` · day ${daysSince(a.purchased)}`;
        if (a.status === 'funded') meta += ` · funded ${shortDate(a.passed_on)}${paid ? ` · ${aud(paid)} paid` : ''}`;
        if (a.status === 'failed') meta += ` · breached ${shortDate(a.ended_on)}`;
        if (a.status === 'lost') meta += ` · lost ${shortDate(a.ended_on)}${paid ? ` · ${aud(paid)} paid` : ''}`;
        const row = document.createElement('div'); row.className = 'acct ' + a.status;
        row.innerHTML = `<div><div class="acct-name">${esc(a.name)}</div><div class="acct-meta">${meta}</div></div><div class="acts"></div>`;
        const acts = row.querySelector('.acts');
        if (a.status === 'eval') {
          acts.append(btn('Passed', 'good', () => updAcct(a.id, { status: 'funded', passed: true, passed_on: today() })));
          acts.append(btn('Breached', 'bad', () => updAcct(a.id, { status: 'failed', ended_on: today() }), true));
        } else if (a.status === 'funded') {
          acts.append(btn('Log payout', 'good', () => preparePayout(a.id)));
          acts.append(btn('Lost', 'bad', () => updAcct(a.id, { status: 'lost', ended_on: today() }), true));
        } else {
          acts.append(btn('Remove', '', () => del('accounts', a.id), true));
        }
        g.appendChild(row);
      }
      return g;
    };
    b.append(group('Evals running', active, 'No evals running. Log one with the button on the right.'));
    b.append(group('Funded', funded, 'None yet. Tap Passed on an eval when it hits target.'));
    if (closed.length) b.append(group('Closed', closed.slice().reverse(), ''));
  }

  function btn(text, tone, fn, confirm) {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'btn' + (tone ? ' ' + tone : ''); b.textContent = text;
    let armed = false, t;
    b.addEventListener('click', () => {
      if (confirm && !armed) { armed = true; b.textContent = 'Confirm'; b.classList.add('armed'); t = setTimeout(() => { armed = false; b.textContent = text; b.classList.remove('armed'); }, 3000); return; }
      clearTimeout(t); fn();
    });
    return b;
  }

  function renderQuick() {
    const q = $('quick'); const price = +S.cfg.eval_price || 0;
    q.innerHTML = `<button class="chip" type="button" data-q="eval">+ Eval · ${aud(price)}</button><button class="chip" type="button" data-q="tv">+ TradingView · A$30</button><button class="chip" type="button" data-q="ts">+ TradeSyncer · A$37.55</button>`;
  }

  function renderRules(T, evalLeft, ps, price) {
    const c = S.cfg, out = [];
    const rule = (tone, badge, title, text) => out.push(`<li class="rule" data-tone="${tone}"><span class="rule-badge">${esc(badge)}</span><div><strong>${esc(title)}</strong><p>${esc(text)}</p></div></li>`);
    if (ps.finished < 10) rule('', `${ps.finished}/10`, 'Pass rate after 10 evals', `${ps.finished} finished, ${ps.passedAll} passed. Judged once 10 have finished. Expected 74%.`);
    else { const n = ps.passed10; rule(n <= 4 ? 'stop' : n <= 6 ? 'hold' : 'go', `${n}/10`, 'Pass rate, last 10 evals', n <= 4 ? 'Stop buying evals and review the system.' : n <= 6 ? 'Keep going, but check the journal for rule breaks and slippage.' : 'On track. Expected about 7 out of 10.'); }
    if (c.rolling30_r === null || c.rolling30_r === '') rule('hold', 'Update', 'Last 30 live trades', 'Enter the net R of your last 30 trades in Settings.');
    else { const r = +c.rolling30_r; rule(r <= 0 ? 'stop' : 'go', (r > 0 ? '+' : '') + r.toFixed(1) + 'R', 'Last 30 live trades', r <= 0 ? 'Pause new evals until it recovers above 0R.' : 'Positive. Expected about +12R over 30 trades.'); }
    rule(evalLeft <= 0 ? 'stop' : evalLeft < price ? 'hold' : 'go', evalLeft <= 0 ? 'Spent' : aud(evalLeft) + ' left', 'Monthly eval budget', evalLeft <= 0 ? 'No more evals until next month. No top-ups.' : evalLeft < price ? 'Not enough left for another eval this month.' : 'Room to replace a failed eval.');
    if (T.payouts < 2) { const hit = T.spent >= c.ceiling; rule(hit ? 'stop' : 'go', hit ? 'Reached' : aud(c.ceiling - T.spent) + ' left', 'Total loss ceiling', hit ? 'Stop and review before spending more.' : 'What you\'ll lose at most before 2 payouts prove the plan.'); }
    else rule('go', 'Off', 'Total loss ceiling', 'Self-funding: evals now come from payouts.');
    $('rules').innerHTML = out.join('');
  }

  function monthRange() {
    const ks = new Set([curYM()]); for (const e of events()) if (e.date) ks.add(ym(e.date));
    const sorted = [...ks].sort(); let [y, m] = sorted[0].split('-').map(Number); const end = curYM(); const out = [];
    while (true) { const kk = `${y}-${pad(m)}`; out.push(kk); if (kk >= end) break; if (++m > 12) { m = 1; y++; } }
    while (out.length < 6) { let [yy, mm] = out[out.length - 1].split('-').map(Number); if (++mm > 12) { mm = 1; yy++; } out.push(`${yy}-${pad(mm)}`); }
    return out.slice(-9);
  }
  function niceStep(raw) { const p = Math.pow(10, Math.floor(Math.log10(raw || 1))); const f = raw / p; return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * p; }
  function renderChart() {
    const svg = $('chart'), W = 760, H = 250, L = 54, R = 14, T = 18, B = 36, c = S.cfg;
    const data = monthRange().map(k => ({ k, ...month(k) }));
    const budget = (+c.eval_budget) + (+c.tools_budget);
    const maxV = Math.max(budget, ...data.map(d => Math.max(d.evals + d.tools, d.pay))) * 1.12 || 100;
    const step = niceStep(maxV / 4), top = Math.ceil(maxV / step) * step;
    const y = v => T + (H - T - B) * (1 - v / top), bw = (W - L - R) / data.length;
    const font = 'font-family="Archivo, system-ui, sans-serif"';
    let s = '';
    for (let v = 0; v <= top + 1e-6; v += step) s += `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" stroke="var(--line)"/><text x="${L - 8}" y="${y(v) + 4}" text-anchor="end" font-size="11" fill="var(--muted)" ${font}>${v === 0 ? '0' : '$' + v}</text>`;
    data.forEach((d, i) => {
      const cx = L + bw * i + bw / 2, w = Math.min(24, bw * .3), x1 = cx - w - 2, x2 = cx + 2;
      if (d.evals > 0) s += `<rect x="${x1}" y="${y(d.evals)}" width="${w}" height="${y(0) - y(d.evals)}" rx="3" fill="var(--bar-eval)"><title>${monthName(d.k)}: evals ${aud(d.evals)}</title></rect>`;
      if (d.tools > 0) s += `<rect x="${x1}" y="${y(d.evals + d.tools)}" width="${w}" height="${y(d.evals) - y(d.evals + d.tools)}" rx="3" fill="var(--bar-tools)"><title>${monthName(d.k)}: tools ${aud(d.tools)}</title></rect>`;
      if (d.pay > 0) s += `<rect x="${x2}" y="${y(d.pay)}" width="${w}" height="${y(0) - y(d.pay)}" rx="3" fill="var(--bar-pay)"><title>${monthName(d.k)}: payouts ${aud(d.pay)}</title></rect>`;
      const tot = d.evals + d.tools; if (tot > 0) s += `<text x="${x1 + w / 2}" y="${y(tot) - 6}" text-anchor="middle" font-size="11" font-weight="600" fill="var(--ink)" ${font}>${Math.round(tot)}</text>`;
      const cur = d.k === curYM();
      s += `<text x="${cx}" y="${H - 12}" text-anchor="middle" font-size="12" fill="${cur ? 'var(--ink)' : 'var(--muted)'}" font-weight="${cur ? 700 : 400}" ${font}>${monthName(d.k).split(' ')[0]}</text>`;
    });
    s += `<line x1="${L}" x2="${W - R}" y1="${y(budget)}" y2="${y(budget)}" stroke="var(--down)" stroke-width="1.5" stroke-dasharray="5 4"/>`;
    s += `<text x="${W - R}" y="${y(budget) - 6}" text-anchor="end" font-size="11" fill="var(--down)" ${font}>A$${budget} budget</text>`;
    s += `<line x1="${L}" x2="${W - R}" y1="${y(0)}" y2="${y(0)}" stroke="var(--muted)"/>`;
    svg.innerHTML = s;
  }

  const KIND = { eval: 'Eval', reset: 'Reset', tool: 'Subscription', payout: 'Payout', other: 'Other' };
  function renderLedger() {
    const ev = events().slice().reverse(), tb = $('ledBody'); tb.innerHTML = '';
    $('ledCount').textContent = `${ev.length} entr${ev.length === 1 ? 'y' : 'ies'}`;
    if (!ev.length) { tb.innerHTML = '<tr><td colspan="5" class="muted">Nothing logged yet. Evals, subscriptions and payouts you log will show here, newest first.</td></tr>'; return; }
    for (const e of ev) {
      const acct = e.account_id ? S.accounts.find(a => a.id === e.account_id) : null;
      const tr = document.createElement('tr');
      tr.innerHTML = `<td>${shortDate(e.date)}</td><td>${esc(e.label)}${acct ? ` <span class="muted">· ${esc(acct.name)}</span>` : ''}</td><td><span class="tag">${KIND[e.kind] || esc(e.kind)}</span></td><td class="num ${e.amount < 0 ? 'neg' : 'pos'}">${aud(e.amount, true)}</td><td class="num"></td>`;
      tr.lastElementChild.append(btn('Delete', '', () => del(e.src, e.id), true));
      tb.appendChild(tr);
    }
  }

  const DIST = [0, 0, .001, .004, .019, .066, .158, .256, .274, .173, .049];
  function renderDist(ps) {
    const svg = $('dist'), W = 440, H = 180, L = 6, R = 6, T = 22, B = 28, bw = (W - L - R) / 11, mx = .3;
    const you = ps.finished >= 10 ? ps.passed10 : null; let s = '';
    DIST.forEach((p, k) => {
      const x = L + bw * k + 4, w = bw - 8, h = (H - T - B) * (p / mx), y = H - B - h;
      const col = k <= 4 ? 'var(--down)' : k <= 6 ? 'var(--warn)' : 'var(--up)';
      s += `<rect x="${x}" y="${y}" width="${w}" height="${Math.max(h, 1)}" rx="3" fill="${col}" opacity="${you === null || you === k ? 1 : .4}"><title>${k} of 10: ${(p * 100).toFixed(1)}%</title></rect>`;
      if (p >= .01) s += `<text x="${x + w / 2}" y="${y - 5}" text-anchor="middle" font-size="10" fill="var(--muted)" font-family="Archivo, sans-serif">${Math.round(p * 100)}%</text>`;
      s += `<text x="${x + w / 2}" y="${H - 9}" text-anchor="middle" font-size="12" fill="${you === k ? 'var(--ink)' : 'var(--muted)'}" font-weight="${you === k ? 700 : 400}" font-family="Archivo, sans-serif">${k}</text>`;
    });
    svg.innerHTML = s;
  }

  function renderAcctOptions() {
    const sel = $('fAcct'), cur = sel.value, list = S.accounts.filter(a => a.status === 'funded' || a.status === 'lost');
    sel.innerHTML = list.length ? list.map(a => `<option value="${esc(a.id)}">${esc(a.name)}</option>`).join('') : '<option value="">No funded accounts yet</option>';
    if (list.some(a => a.id === cur)) sel.value = cur;
  }
  function fillSettings() {
    const c = S.cfg, map = { sEval: c.eval_budget, sTools: c.tools_budget, sPrice: c.eval_price, sCeil: c.ceiling, sR30: c.rolling30_r ?? '' };
    for (const [id, v] of Object.entries(map)) if (document.activeElement !== $(id)) $(id).value = v;
  }

  // ---------- data ----------
  async function load() {
    const [a, l, s] = await Promise.all([
      S.sb.from('accounts').select('*').order('purchased'),
      S.sb.from('ledger').select('*').order('date'),
      S.sb.from('settings').select('*').maybeSingle()
    ]);
    if (a.error || l.error || s.error) { showError(a.error || l.error || s.error); return; }
    S.accounts = a.data; S.ledger = l.data; S.cfg = s.data ? { ...DEFAULTS, ...s.data } : { ...DEFAULTS };
    render();
  }
  function showError(e) { note($('formNote'), `Couldn't reach your data: ${e.message}`, 'err'); }
  async function run(p, ok) {
    const { error } = await p;
    if (error) { note($('formNote'), `That didn't save: ${error.message}`, 'err'); return false; }
    if (ok) note($('formNote'), ok, 'ok');
    await load(); return true;
  }
  const updAcct = (id, patch) => run(S.sb.from('accounts').update(patch).eq('id', id));
  const del = (table, id) => run(S.sb.from(table).delete().eq('id', id), 'Deleted.');

  function preparePayout(id) {
    $('fKind').value = 'payout'; syncForm(); $('fAcct').value = id;
    const a = S.accounts.find(x => x.id === id); $('fLabel').value = a ? `Payout · ${a.name}` : 'Payout';
    $('fAmt').value = ''; $('fDate').value = today(); $('fAmt').focus({ preventScroll: true });
    $('logForm').scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'center' });
  }
  function syncForm() {
    const k = $('fKind').value;
    $('fAcctWrap').hidden = k !== 'payout';
    $('fSubmit').textContent = k === 'payout' ? 'Add payout' : 'Add to ledger';
    $('fLabel').placeholder = { eval: 'LucidFlex 25K #3', reset: 'Reset · LucidFlex 25K', tool: 'TradingView', payout: 'Payout · LucidFlex 25K', other: 'What it was' }[k];
  }

  // ---------- events ----------
  $('fKind').addEventListener('change', syncForm);
  $('logForm').addEventListener('submit', async ev => {
    ev.preventDefault();
    const kind = $('fKind').value, amount = parseFloat($('fAmt').value), date = $('fDate').value || today();
    let label = $('fLabel').value.trim();
    if (!(amount >= 0)) { note($('formNote'), 'Enter the amount in AUD.', 'err'); $('fAmt').focus(); return; }
    let ok;
    if (kind === 'eval') {
      label = label || `Eval ${S.accounts.length + 1}`;
      ok = await run(S.sb.from('accounts').insert({ name: label, firm: guessFirm(label), cost: amount, purchased: date, status: 'eval' }), `Logged ${label}.`);
    } else {
      const row = { date, kind, label: label || KIND[kind], amount };
      if (kind === 'payout') { if (!$('fAcct').value) { note($('formNote'), 'Pick the funded account this payout came from.', 'err'); return; } row.account_id = $('fAcct').value; }
      ok = await run(S.sb.from('ledger').insert(row), `Logged ${row.label}.`);
    }
    if (ok) { $('fLabel').value = ''; $('fAmt').value = ''; }
  });
  const guessFirm = n => /lucid/i.test(n) ? 'Lucid' : /tradeify/i.test(n) ? 'Tradeify' : /fundednext/i.test(n) ? 'FundedNext' : 'Other';
  $('quick').addEventListener('click', async ev => {
    const q = ev.target.closest('[data-q]')?.dataset.q; if (!q) return; const d = today();
    if (q === 'eval') {
      const n = S.accounts.filter(a => /LucidFlex 25K/i.test(a.name || '')).length + 1;
      const name = `LucidFlex 25K #${n}`, price = +S.cfg.eval_price;
      await run(S.sb.from('accounts').insert({ name, firm: 'Lucid', cost: price, purchased: d, status: 'eval' }), `Logged ${name} for ${aud(price)}.`);
    } else if (q === 'tv') await run(S.sb.from('ledger').insert({ date: d, kind: 'tool', label: 'TradingView', amount: 30 }), 'Logged TradingView for A$30.');
    else if (q === 'ts') await run(S.sb.from('ledger').insert({ date: d, kind: 'tool', label: 'TradeSyncer', amount: 37.55 }), 'Logged TradeSyncer for A$37.55.');
  });
  $('setForm').addEventListener('submit', async ev => {
    ev.preventDefault();
    const r = $('sR30').value.trim();
    const body = { eval_budget: +$('sEval').value || 0, tools_budget: +$('sTools').value || 0, eval_price: +$('sPrice').value || 0, ceiling: +$('sCeil').value || 0, rolling30_r: r === '' ? null : +r };
    const { error } = await S.sb.from('settings').upsert({ user_id: S.user.id, ...body });
    note($('setNote'), error ? `That didn't save: ${error.message}` : 'Settings saved.', error ? 'err' : 'ok');
    if (!error) load();
  });
  $('authToggle').addEventListener('click', () => {
    S.signUp = !S.signUp;
    $('authSubmit').textContent = S.signUp ? 'Create account' : 'Sign in';
    $('authToggle').textContent = S.signUp ? 'Already have an account? Sign in' : 'First time here? Create your account';
    $('authPass').autocomplete = S.signUp ? 'new-password' : 'current-password';
    note($('authNote'), '');
  });
  $('authForm').addEventListener('submit', async ev => {
    ev.preventDefault();
    const email = $('authEmail').value.trim(), password = $('authPass').value;
    const fn = S.signUp ? S.sb.auth.signUp({ email, password }) : S.sb.auth.signInWithPassword({ email, password });
    $('authSubmit').disabled = true;
    const { data, error } = await fn;
    $('authSubmit').disabled = false;
    if (error) { note($('authNote'), error.message, 'err'); return; }
    if (S.signUp && !data.session) note($('authNote'), 'Account created. Confirm the email Supabase sent you, then sign in.', 'ok');
  });
  $('signOut').addEventListener('click', () => S.sb.auth.signOut());
  document.addEventListener('visibilitychange', () => { if (!document.hidden && S.user) load(); });

  // ---------- boot ----------
  function show(view) { for (const v of ['authView', 'setupView', 'appView']) $(v).hidden = v !== view; }
  function boot() {
    $('fDate').value = today(); syncForm();
    const cfg = window.PROP_DESK_CONFIG || {};
    if (window.__DEMO__) { Object.assign(S, window.__DEMO__); show('appView'); render(); return; }
    if (!cfg.supabaseUrl || !cfg.supabaseAnonKey || !window.supabase) { show('setupView'); return; }
    S.sb = window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseAnonKey);
    S.sb.auth.onAuthStateChange((_e, session) => {
      S.user = session?.user || null;
      if (S.user) { show('appView'); setTimeout(load, 0); } else show('authView');
    });
  }
  boot();
})();
