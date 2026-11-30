import {
  TEAMS,
  BIM_GRADES,
  BONUS_TASKS,
  CATEGORIES,
  SURPRISE_TYPES,
  PENALTY_TYPES,
  RULES_SECTIONS,
  getTeamById,
  getCategoryByKey
} from './data.js';
import {
  getBackendMode,
  isAuthenticated,
  checkSession,
  login,
  logout,
  fetchScores,
  addScore,
  deleteScore,
  importScores,
  resetScores,
  loadLocalLog
} from './api.js';
import { isSoundEnabled, toggleSound, playPointSound, playFanfare } from './sound.js';

const SLOT_HEIGHT = 130;
const THEME_STORAGE_KEY = 'gincana_theme';

let state = {
  log: [],
  tab: 'placar', // 'placar' | 'painel' | 'lancar' | 'hist'
  sel: { t: null, c: null, sub: null },
  filters: { team: '', cat: '', query: '' },
  busy: false,
  lastBoard: {}
};

const $ = (selector) => document.querySelector(selector);

function esc(value) {
  return String(value ?? '').replace(/[&<>"]/g, (ch) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;'
  }[ch]));
}

function toast(message) {
  const el = $('#toast');
  if (!el) return;
  el.textContent = message;
  el.classList.add('show');
  clearTimeout(el._timer);
  el._timer = setTimeout(() => el.classList.remove('show'), 2500);
}

function teamTotals(teamId) {
  const breakdown = {
    bonus: 0,
    perg: 0,
    voz: 0,
    jogos: 0,
    circ: 0,
    pun: 0
  };
  let total = 0;

  for (const entry of state.log) {
    if (entry.t !== teamId) continue;
    const value = Number(entry.v) || 0;
    if (Object.hasOwn(breakdown, entry.k)) {
      breakdown[entry.k] += value;
    }
    total += value;
  }

  return {
    ...breakdown,
    jogos: breakdown.jogos,
    gincana: total - breakdown.jogos,
    total
  };
}

function rankLevel(level) {
  return TEAMS
    .filter((team) => team.l === level)
    .map((team) => ({ team, ...teamTotals(team.id) }))
    .sort((a, b) => b.total - a.total);
}

function formatGrade(grade) {
  return grade.toFixed(1).replace('.', ',');
}

function updateTopbar() {
  const syncBadge = $('#sync-badge');
  const authBadge = $('#auth-badge');
  const soundBtn = $('#btn-sound');
  const themeBtn = $('#btn-theme');

  if (syncBadge) {
    if (getBackendMode() === 'supabase') {
      syncBadge.textContent = '🟢 Ao Vivo (Supabase)';
      syncBadge.className = 'pill pill-live';
    } else {
      syncBadge.textContent = '🟡 Modo Local';
      syncBadge.className = 'pill';
    }
  }

  if (authBadge) {
    if (isAuthenticated()) {
      authBadge.textContent = '🔓 Jurado Ativo · Bloquear';
      authBadge.className = 'pill pill-unlocked';
    } else {
      authBadge.textContent = '🔒 Acesso Jurado';
      authBadge.className = 'pill pill-lock';
    }
  }

  if (soundBtn) {
    const enabled = isSoundEnabled();
    soundBtn.textContent = enabled ? '🔊' : '🔇';
    soundBtn.title = enabled ? 'Som ativado (clique para silenciar)' : 'Som silenciado (clique para ativar)';
  }

  if (themeBtn) {
    const currentTheme = document.documentElement.getAttribute('data-theme');
    const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
    const isDark = currentTheme ? currentTheme === 'dark' : prefersDark;
    themeBtn.textContent = isDark ? '☀️' : '🌙';
  }
}

function renderNav() {
  const lockIcon = isAuthenticated() ? '🔓' : '🔒';
  const tabs = [
    ['placar', '🏆 Placar'],
    ['painel', '📊 Provas & Regras'],
    ['lancar', `${lockIcon} Lançar Pontos`],
    ['hist', '📋 Histórico']
  ];

  $('#nav').innerHTML = tabs
    .map(
      ([key, label]) =>
        `<button type="button" data-tab="${key}" class="${state.tab === key ? 'on' : ''}">${label}</button>`
    )
    .join('');

  $('#nav').querySelectorAll('button').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.tab = btn.dataset.tab;
      if (state.tab === 'lancar') {
        state.sel = { t: null, c: null, sub: null };
      }
      render();
    });
  });
}

function renderPlacar() {
  const lastEntry = state.log[0];
  const lastTeam = lastEntry ? getTeamById(lastEntry.t) : null;
  const r1 = rankLevel(1);
  const r2 = rankLevel(2);
  const totalPoints = state.log.reduce((sum, item) => sum + (Number(item.v) || 0), 0);

  const summary = `
    <div class="summary-strip">
      <div class="stat-card">
        <div class="stat-label">Líder Nível I</div>
        <div class="stat-value">
          <span class="dot" style="--c:${r1[0].team.c}"></span>
          <span>${r1[0].team.n} (${r1[0].total} pts)</span>
        </div>
      </div>
      <div class="stat-card">
        <div class="stat-label">Líder Nível II</div>
        <div class="stat-value">
          <span class="dot" style="--c:${r2[0].team.c}"></span>
          <span>${r2[0].team.n} (${r2[0].total} pts)</span>
        </div>
      </div>
      <div class="stat-card">
        <div class="stat-label">Lançamentos</div>
        <div class="stat-value">${state.log.length}</div>
      </div>
      <div class="stat-card">
        <div class="stat-label">Total Distribuído</div>
        <div class="stat-value">${totalPoints} pts</div>
      </div>
    </div>
  `;

  const tickerText = lastEntry && lastTeam
    ? `Último lançamento: <b>${esc(lastTeam.n)}</b> ${lastEntry.v > 0 ? '+' : ''}${lastEntry.v} · ${esc(lastEntry.d)}`
    : 'Aguardando o primeiro lançamento de pontos…';

  const ticker = `
    <div class="tick">
      <span class="live"><i></i>AO VIVO</span>
      <span>${tickerText}</span>
    </div>
  `;

  const boards = [1, 2]
    .map((level) => {
      const levelTeams = TEAMS.filter((t) => t.l === level);
      const cardsHtml = levelTeams
        .map(
          (team) => `
          <div class="card rk" id="card-${team.id}" data-team="${team.id}" style="--c:${team.c}">
            <div class="pos"></div>
            <div class="nm">
              <div class="nm-row">
                <span>${team.n}</span>
              </div>
              <small></small>
              <div class="bar"><i></i></div>
              <button type="button" class="lnk" data-info="${team.id}">Ver detalhes</button>
            </div>
            <div class="pt"><span class="n">0</span><small>pontos</small></div>
          </div>`
        )
        .join('');

      return `
        <section>
          <div class="level-header">
            <h2>Nível ${level === 1 ? 'I' : 'II'}</h2>
            <span class="level-badge">${level === 1 ? '6º e 7º anos' : '8º e 9º anos'}</span>
          </div>
          <div class="board" style="height:${SLOT_HEIGHT * 4}px">${cardsHtml}</div>
        </section>`;
    })
    .join('');

    return `
      ${summary}
      ${ticker}
      <div class="grid">${boards}</div>
      <div class="tools">
        <button type="button" id="btn-placar-telao">⛶ Abrir Modo Telão</button>
        <button type="button" id="btn-placar-refresh">🔄 Atualizar Placar</button>
      </div>
    `;
}

function paintBoard() {
  [1, 2].forEach((level) => {
    const ranked = rankLevel(level);
    const maxScore = Math.max(1, ...ranked.map((item) => Math.max(0, item.total)));

    ranked.forEach((item, index) => {
      const el = $(`#card-${item.team.id}`);
      if (!el) return;

      const hadPrevious = Boolean(state.lastBoard[item.team.id]);
      const old = state.lastBoard[item.team.id] || { p: index, s: item.total };
      const bar = el.querySelector('.bar i');
      const numEl = el.querySelector('.n');
      const grade = BIM_GRADES[index];

      el.querySelector('.pos').textContent = ['🥇', '🥈', '🥉', '4º'][index];
      el.querySelector('small').textContent = `Nota 4º bim: ${formatGrade(grade)} por disciplina`;

      el.style.transition = 'none';
      el.style.transform = `translateY(${old.p * SLOT_HEIGHT}px)`;
      bar.style.transition = 'none';
      bar.style.width = `${(Math.max(0, old.s) / maxScore) * 100}%`;
      numEl.textContent = old.s;

      el.offsetWidth; // force reflow for FLIP animation
      el.style.transition = '';
      bar.style.transition = '';
      el.style.transform = `translateY(${index * SLOT_HEIGHT}px)`;
      bar.style.width = `${(Math.max(0, item.total) / maxScore) * 100}%`;
      el.style.zIndex = index < old.p ? 3 : index === old.p ? 1 : 2;

      const delta = item.total - old.s;
      if (delta !== 0) {
        el.classList.add('flash');
        setTimeout(() => el.classList.remove('flash'), 1600);

        const floatEl = document.createElement('div');
        floatEl.className = `fl${delta < 0 ? ' neg' : ''}`;
        floatEl.textContent = `${delta > 0 ? '+' : ''}${delta}`;
        el.appendChild(floatEl);
        setTimeout(() => floatEl.remove(), 1600);

        const start = performance.now();
        const animateCount = (now) => {
          const progress = Math.min(1, (now - start) / 900);
          numEl.textContent = Math.round(old.s + delta * (1 - Math.pow(1 - progress, 3)));
          if (progress < 1) requestAnimationFrame(animateCount);
        };
        requestAnimationFrame(animateCount);
      } else {
        numEl.textContent = item.total;
      }

      if (hadPrevious && index === 0 && old.p !== 0) {
        spawnConfetti(item.team.c);
        playFanfare();
      }

      state.lastBoard[item.team.id] = { p: index, s: item.total };
    });
  });

  // Card click handlers
  document.querySelectorAll('.rk').forEach((card) => {
    card.addEventListener('click', () => showTeamInfo(card.dataset.team));
  });

  const telaoBtn = $('#btn-placar-telao');
  if (telaoBtn) telaoBtn.addEventListener('click', toggleTelao);

  const refreshBtn = $('#btn-placar-refresh');
  if (refreshBtn) {
    refreshBtn.addEventListener('click', async () => {
      await syncFromServer(true);
      toast('Placar atualizado!');
    });
  }
}

function spawnConfetti(color) {
  const palette = ['#FACC15', '#EF4444', '#06B6D4', '#22C55E', '#9333EA'];
  for (let i = 0; i < 48; i += 1) {
    const piece = document.createElement('i');
    piece.className = 'cf';
    piece.style.cssText = `
      left:${Math.random() * 100}vw;
      background:${i % 2 ? color : palette[i % palette.length]};
      animation-delay:${Math.random() * 0.4}s;
      --x:${Math.random() * 200 - 100}px;
    `;
    document.body.appendChild(piece);
    setTimeout(() => piece.remove(), 3000);
  }
}

function showTeamInfo(teamId) {
  const team = getTeamById(teamId);
  if (!team) return;

  const totals = teamTotals(teamId);
  const levelRank = rankLevel(team.l);
  const position = levelRank.findIndex((item) => item.team.id === teamId) + 1;
  const grade = BIM_GRADES[position - 1] ?? 2;

  const recent = state.log
    .filter((entry) => entry.t === teamId)
    .slice(0, 4)
    .map(
      (entry) =>
        `<div class="breakdown-row"><span>${esc(entry.d)}</span><strong class="${entry.v < 0 ? 'neg' : 'ok'}">${entry.v > 0 ? '+' : ''}${entry.v}</strong></div>`
    )
    .join('');

  const dlg = $('#dlg');
  dlg.innerHTML = `
    <h3 style="margin-top:0;display:flex;align-items:center;gap:8px;">
      <span class="dot" style="--c:${team.c}"></span>
      <span>${team.n} · ${position}º lugar (Nível ${team.l === 1 ? 'I' : 'II'})</span>
    </h3>
    <p><b>Professor(es):</b> ${esc(team.p)}</p>
    <p><b>Representante:</b> ${esc(team.r)}</p>
    <p><b>Nota 4º Bimestre atual:</b> ${formatGrade(grade)} pts por disciplina</p>

    <div class="breakdown">
      <div class="breakdown-row"><span>🎁 Tarefas Bônus</span><strong>${totals.bonus} pts</strong></div>
      <div class="breakdown-row"><span>❓ Perguntas</span><strong>${totals.perg} pts</strong></div>
      <div class="breakdown-row"><span>🎤 A Mais Bela Voz</span><strong>${totals.voz} pts</strong></div>
      <div class="breakdown-row"><span>⚽ Jogos Internos</span><strong>${totals.jogos} pts</strong></div>
      <div class="breakdown-row"><span>🏃 Circuito / Surpresa</span><strong>${totals.circ} pts</strong></div>
      <div class="breakdown-row"><span>🚫 Punições</span><strong class="${totals.pun < 0 ? 'neg' : ''}">${totals.pun} pts</strong></div>
      <hr style="border:0;border-top:1px solid var(--ln);margin:8px 0">
      <div class="breakdown-row"><strong>Total Geral</strong><strong>${totals.total} pts</strong></div>
    </div>

    ${recent ? `<p class="hint" style="margin-bottom:6px"><b>Últimos lançamentos:</b></p><div class="breakdown">${recent}</div>` : ''}

    <button type="button" class="big" id="dlg-close">Fechar</button>
  `;

  dlg.showModal();
  $('#dlg-close').addEventListener('click', () => dlg.close());
}

function getBonusStatus(teamId, taskName) {
  const matches = state.log.filter(
    (entry) => entry.t === teamId && entry.k === 'bonus' && String(entry.d || '').startsWith(taskName)
  );
  if (!matches.length) return 'pending';
  return matches[0].v > 0 ? 'done' : 'missed';
}

function renderPainel() {
  const headerCols = TEAMS.map(
    (team) => `<th><span class="team-pill"><span class="dot" style="--c:${team.c}"></span>${team.n}</span></th>`
  ).join('');

  const rows = BONUS_TASKS.map((task) => {
    const cells = TEAMS.map((team) => {
      const status = getBonusStatus(team.id, task);
      if (status === 'done') return '<td title="Cumprida (+100)">✅</td>';
      if (status === 'missed') return '<td title="Não realizada (0)">❌</td>';
      return '<td title="Pendente">⏳</td>';
    }).join('');
    return `<tr><td>${esc(task)}</td>${cells}</tr>`;
  }).join('');

  const rulesHtml = RULES_SECTIONS.map(
    (rule) => `
      <div class="rule-box">
        <h4>${esc(rule.title)}</h4>
        <p>${esc(rule.text)}</p>
      </div>`
  ).join('');

  return `
    <div class="panel-wide">
      <div class="section-card">
        <h3>🎁 Checklist das Tarefas Bônus (+100 pts)</h3>
        <p class="hint" style="margin-top:0">Acompanhe em tempo real o cumprimento das tarefas por turma (✅ Cumprida · ❌ Não realizada · ⏳ Pendente).</p>
        <div class="table-wrap">
          <table class="matrix">
            <thead>
              <tr>
                <th>Tarefa Bônus</th>
                ${headerCols}
              </tr>
            </thead>
            <tbody>${rows}</tbody>
          </table>
        </div>
      </div>

      <div class="section-card">
        <h3>📜 Regulamento Rápido da Gincana</h3>
        <div class="rules-grid">${rulesHtml}</div>
      </div>
    </div>
  `;
}

function renderLockScreen(message = 'Digite a senha da comissão organizadora para lançar, editar ou remover notas.') {
  return `
    <div class="lock-card">
      <div class="lock-icon">🔐</div>
      <h2>Área Restrita dos Jurados</h2>
      <p>${esc(message)}</p>
      <form id="login-form">
        <div class="pw-wrap">
          <input type="password" id="admin-password" placeholder="Senha da comissão" autocomplete="current-password" required>
          <button type="button" class="pw-toggle" id="toggle-pw" aria-label="Mostrar ou ocultar senha">👁️</button>
        </div>
        <button type="submit" class="big" id="btn-login">Desbloquear Lançamentos</button>
      </form>
      <p class="hint" style="margin-top:14px">O placar e o histórico continuam públicos para toda a escola.</p>
    </div>
  `;
}

function attachLockScreenEvents(onSuccess) {
  const form = $('#login-form');
  const pwInput = $('#admin-password');
  const toggleBtn = $('#toggle-pw');

  if (toggleBtn && pwInput) {
    toggleBtn.addEventListener('click', () => {
      const show = pwInput.type === 'password';
      pwInput.type = show ? 'text' : 'password';
      toggleBtn.textContent = show ? '🙈' : '👁️';
    });
  }

  if (form) {
    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      const btn = $('#btn-login');
      btn.disabled = true;
      btn.textContent = 'Verificando…';

      const res = await login(pwInput.value);
      if (res.ok) {
        toast('Acesso de jurado liberado!');
        updateTopbar();
        if (onSuccess) onSuccess();
        else render();
      } else {
        toast(res.message || 'Senha incorreta.');
        btn.disabled = false;
        btn.textContent = 'Desbloquear Lançamentos';
        pwInput.focus();
        pwInput.select();
      }
    });
  }
}

function renderLancar() {
  if (!isAuthenticated()) {
    return renderLockScreen();
  }

  const teamButtons = TEAMS.map(
    (team) => `
      <button type="button" class="opt t ${state.sel.t === team.id ? 'on' : ''}" style="--c:${team.c}" data-pick-team="${team.id}">
        ${team.n}
      </button>`
  ).join('');

  let html = `
    <div class="admin-banner">
      <span>🔓 <b>Modo Jurado Ativo</b> — Você pode lançar notas no placar.</span>
      <button type="button" id="btn-lock-now">🔒 Bloquear</button>
    </div>
    <div class="step">
      <h2>1 · Escolha a Turma</h2>
      <div class="opts">${teamButtons}</div>
    </div>
  `;

  if (state.sel.t) {
    const catButtons = CATEGORIES.map(
      (cat) => `
        <button type="button" class="opt ${state.sel.c === cat.k ? 'on' : ''}" data-pick-cat="${cat.k}">
          ${cat.t}
        </button>`
    ).join('');

    html += `
      <div class="step">
        <h2>2 · Categoria</h2>
        <div class="opts">${catButtons}</div>
      </div>
    `;
  }

  if (state.sel.t && state.sel.c) {
    html += `
      <div class="step">
        <h2>3 · Pontos</h2>
        ${renderScoreForm()}
      </div>
    `;
  }

  return `<div class="panel">${html}</div>`;
}

function renderScoreForm() {
  const cat = state.sel.c;
  const noteInput = `
    <label for="score-note">Observação opcional (ex: nome do jurado ou detalhe)</label>
    <input type="text" id="score-note" maxlength="80" placeholder="Opcional…">
  `;

  if (cat === 'bonus') {
    const items = BONUS_TASKS.map(
      (task, index) => `
        <button type="button" class="opt ${state.sel.sub === index ? 'on' : ''}" data-pick-sub="${index}">
          ${esc(task)}
        </button>`
    ).join('');

    const actions =
      state.sel.sub != null
        ? `${noteInput}
           <div class="row" style="margin-top:14px">
             <button type="button" class="opt" style="flex:1" id="btn-bonus-ok">✅ Cumprida +100</button>
             <button type="button" class="opt" style="flex:1" id="btn-bonus-no">❌ Não realizada 0</button>
           </div>`
        : '';

    return `<div class="opts opts-single">${items}</div>${actions}`;
  }

  if (cat === 'perg') {
    return `
      ${noteInput}
      <div class="opts opts-single" style="margin-top:12px">
        <button type="button" class="opt" data-perg="100" data-desc="Pergunta: individual correta">+100 · Individual correta (30s)</button>
        <button type="button" class="opt" data-perg="50" data-desc="Pergunta: equipe correta">+50 · Equipe correta (1 min)</button>
        <button type="button" class="opt" data-perg="0" data-desc="Pergunta: erro/ausente">0 · Erro / ausente sem atestado</button>
      </div>
    `;
  }

  if (cat === 'voz') {
    return `
      <label for="voz-d">Dicção (50–100)</label>
      <input type="number" id="voz-d" min="50" max="100" inputmode="numeric" placeholder="Ex: 85">
      <label for="voz-r">Ritmo (50–100)</label>
      <input type="number" id="voz-r" min="50" max="100" inputmode="numeric" placeholder="Ex: 90">
      <label for="voz-a">Afinação (50–100)</label>
      <input type="number" id="voz-a" min="50" max="100" inputmode="numeric" placeholder="Ex: 88">
      ${noteInput}
      <p class="hint">Some as notas dos 3 jurados ou informe a média por critério (total entre 150 e 300).</p>
      <button type="button" class="big" id="btn-voz-submit">Confirmar Pontos</button>
    `;
  }

  if (cat === 'jogos') {
    return `
      <label for="score-val">Pontos dos Jogos Internos</label>
      <input type="number" id="score-val" inputmode="numeric" placeholder="Ex: 100">
      <div class="preset-row">
        <button type="button" class="preset-btn" data-preset="50">+50</button>
        <button type="button" class="preset-btn" data-preset="100">+100</button>
        <button type="button" class="preset-btn" data-preset="150">+150</button>
        <button type="button" class="preset-btn" data-preset="200">+200</button>
      </div>
      ${noteInput}
      <button type="button" class="big" id="btn-jogos-submit">Confirmar Pontos</button>
    `;
  }

  if (cat === 'circ') {
    const subs = SURPRISE_TYPES.map(
      (name, index) => `
        <button type="button" class="opt ${state.sel.sub === index ? 'on' : ''}" style="flex:1" data-pick-sub="${index}">
          ${esc(name)}
        </button>`
    ).join('');

    const formBody =
      state.sel.sub != null
        ? `<label for="score-val">Pontos</label>
           <input type="number" id="score-val" inputmode="numeric" placeholder="Ex: 100">
           <div class="preset-row">
             <button type="button" class="preset-btn" data-preset="50">+50</button>
             <button type="button" class="preset-btn" data-preset="100">+100</button>
             <button type="button" class="preset-btn" data-preset="150">+150</button>
           </div>
           ${noteInput}
           <button type="button" class="big" id="btn-circ-submit">Confirmar Pontos</button>`
        : '';

    return `<div class="row">${subs}</div>${formBody}`;
  }

  if (cat === 'pun') {
    const subs = PENALTY_TYPES.map(
      (item, index) => `
        <button type="button" class="opt ${state.sel.sub === index ? 'on' : ''}" style="flex:1" data-pick-sub="${index}">
          ${esc(item.label)}
        </button>`
    ).join('');

    const formBody =
      state.sel.sub != null
        ? `<label for="score-val">Pontos a descontar</label>
           <input type="number" id="score-val" min="1" inputmode="numeric" placeholder="Ex: 50">
           <div class="preset-row">
             <button type="button" class="preset-btn" data-preset="25">-25</button>
             <button type="button" class="preset-btn" data-preset="50">-50</button>
             <button type="button" class="preset-btn" data-preset="100">-100</button>
           </div>
           ${noteInput}
           <button type="button" class="big" id="btn-pun-submit">Aplicar Punição</button>`
        : '';

    return `<div class="row">${subs}</div>${formBody}`;
  }

  return '';
}

function attachLancarEvents() {
  if (!isAuthenticated()) {
    attachLockScreenEvents();
    return;
  }

  const lockNow = $('#btn-lock-now');
  if (lockNow) {
    lockNow.addEventListener('click', () => {
      logout();
      updateTopbar();
      toast('Modo jurado bloqueado.');
      render();
    });
  }

  document.querySelectorAll('[data-pick-team]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.sel.t = btn.dataset.pickTeam;
      render();
    });
  });

  document.querySelectorAll('[data-pick-cat]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.sel.c = btn.dataset.pickCat;
      state.sel.sub = null;
      render();
    });
  });

  document.querySelectorAll('[data-pick-sub]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.sel.sub = Number(btn.dataset.pickSub);
      render();
    });
  });

  document.querySelectorAll('[data-preset]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const input = $('#score-val');
      if (input) input.value = btn.dataset.preset;
    });
  });

  const getNote = () => ($('#score-note')?.value || '').trim();

  const bonusOk = $('#btn-bonus-ok');
  if (bonusOk) {
    bonusOk.addEventListener('click', () => {
      submitScore(100, `${BONUS_TASKS[state.sel.sub]} (cumprida)`, getNote());
    });
  }

  const bonusNo = $('#btn-bonus-no');
  if (bonusNo) {
    bonusNo.addEventListener('click', () => {
      submitScore(0, `${BONUS_TASKS[state.sel.sub]} (não realizada)`, getNote());
    });
  }

  document.querySelectorAll('[data-perg]').forEach((btn) => {
    btn.addEventListener('click', () => {
      submitScore(Number(btn.dataset.perg), btn.dataset.desc, getNote());
    });
  });

  const vozBtn = $('#btn-voz-submit');
  if (vozBtn) {
    vozBtn.addEventListener('click', () => {
      const scores = ['#voz-d', '#voz-r', '#voz-a'].map((id) => Number($(id)?.value));
      if (scores.some((n) => Number.isNaN(n) || n < 50 || n > 100)) {
        toast('Informe notas válidas entre 50 e 100 em cada critério.');
        return;
      }
      const total = scores[0] + scores[1] + scores[2];
      submitScore(total, `A Mais Bela Voz (D${scores[0]}/R${scores[1]}/A${scores[2]})`, getNote());
    });
  }

  const jogosBtn = $('#btn-jogos-submit');
  if (jogosBtn) {
    jogosBtn.addEventListener('click', () => {
      const val = Number($('#score-val')?.value);
      if (Number.isNaN(val) || $('#score-val')?.value === '') {
        toast('Informe um valor válido.');
        return;
      }
      submitScore(val, 'Jogos Internos', getNote());
    });
  }

  const circBtn = $('#btn-circ-submit');
  if (circBtn) {
    circBtn.addEventListener('click', () => {
      const val = Number($('#score-val')?.value);
      if (Number.isNaN(val) || $('#score-val')?.value === '') {
        toast('Informe um valor válido.');
        return;
      }
      submitScore(val, SURPRISE_TYPES[state.sel.sub], getNote());
    });
  }

  const punBtn = $('#btn-pun-submit');
  if (punBtn) {
    punBtn.addEventListener('click', () => {
      const val = Math.abs(Number($('#score-val')?.value));
      if (!val || Number.isNaN(val)) {
        toast('Informe quantos pontos serão descontados.');
        return;
      }
      submitScore(-val, PENALTY_TYPES[state.sel.sub].description, getNote());
    });
  }
}

async function submitScore(value, description, note) {
  if (state.busy) return;
  state.busy = true;

  const team = getTeamById(state.sel.t);
  try {
    const created = await addScore({
      t: state.sel.t,
      k: state.sel.c,
      d: description,
      v: value,
      note: note || undefined
    });

    state.log = [created, ...state.log];
    playPointSound(value);
    toast(`${value > 0 ? '+' : ''}${value} pts · ${team ? team.n : ''}`);
    state.sel = { t: null, c: null, sub: null };
    render();
  } catch (err) {
    toast(err.message || 'Erro ao salvar pontuação.');
    updateTopbar();
    render();
  } finally {
    state.busy = false;
  }
}

function renderHist() {
  const { team, cat, query } = state.filters;
  const q = query.trim().toLowerCase();

  const filtered = state.log.filter((entry) => {
    if (team && entry.t !== team) return false;
    if (cat && entry.k !== cat) return false;
    if (q) {
      const teamObj = getTeamById(entry.t);
      const hay = `${teamObj?.n || ''} ${entry.d || ''} ${entry.note || ''}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  const teamOptions = ['<option value="">Todas as turmas</option>']
    .concat(TEAMS.map((t) => `<option value="${t.id}" ${team === t.id ? 'selected' : ''}>${t.n}</option>`))
    .join('');

  const catOptions = ['<option value="">Todas as categorias</option>']
    .concat(CATEGORIES.map((c) => `<option value="${c.k}" ${cat === c.k ? 'selected' : ''}>${c.t}</option>`))
    .join('');

  const unlocked = isAuthenticated();

  const listHtml = filtered.length
    ? filtered
        .map((entry) => {
          const teamObj = getTeamById(entry.t) || { n: entry.t, c: '#999' };
          const dt = new Date(entry.at);
          const dateStr = Number.isNaN(dt.getTime())
            ? ''
            : `${dt.toLocaleDateString('pt-BR')} ${dt.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}`;
          const catObj = getCategoryByKey(entry.k);

          return `
            <div class="hist" style="--c:${teamObj.c}">
              <div class="i">
                <b>${esc(teamObj.n)}</b> · ${esc(entry.d)}
                ${entry.note ? `<div class="note">Obs: ${esc(entry.note)}</div>` : ''}
                <small>${catObj ? esc(catObj.t) + ' · ' : ''}${dateStr}</small>
              </div>
              <div class="v ${entry.v < 0 ? 'neg' : entry.v > 0 ? 'ok' : ''}">${entry.v > 0 ? '+' : ''}${entry.v}</div>
              ${unlocked ? `<button type="button" class="del" title="Excluir lançamento" data-del="${esc(entry.id)}">🗑️</button>` : ''}
            </div>`;
        })
        .join('')
    : '<div class="empty">Nenhum lançamento encontrado para este filtro.</div>';

  const adminTools = unlocked
    ? `<button type="button" id="btn-import">⬆️ Importar backup</button>
       <button type="button" id="btn-reset" style="color:var(--danger)">♻️ Resetar gincana</button>
       <input type="file" id="imp-file" accept=".json" hidden>`
    : '';

  return `
    <div class="panel">
      <div class="filters">
        <select id="filter-team" aria-label="Filtrar por turma">${teamOptions}</select>
        <select id="filter-cat" aria-label="Filtrar por categoria">${catOptions}</select>
        <input type="text" id="filter-query" placeholder="Buscar descrição..." value="${esc(query)}">
      </div>
      <p class="hint" style="margin:0 0 14px">Exibindo <b>${filtered.length}</b> de <b>${state.log.length}</b> lançamentos.</p>
      ${listHtml}
      <div class="tools">
        <button type="button" id="btn-export">⬇️ Exportar backup (.json)</button>
        ${adminTools}
      </div>
    </div>
  `;
}

function attachHistEvents() {
  $('#filter-team')?.addEventListener('change', (e) => {
    state.filters.team = e.target.value;
    render();
  });

  $('#filter-cat')?.addEventListener('change', (e) => {
    state.filters.cat = e.target.value;
    render();
  });

  $('#filter-query')?.addEventListener('input', (e) => {
    state.filters.query = e.target.value;
    const caret = e.target.selectionStart;
    render();
    const nextInput = $('#filter-query');
    if (nextInput) {
      nextInput.focus();
      nextInput.setSelectionRange(caret, caret);
    }
  });

  document.querySelectorAll('[data-del]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const id = btn.dataset.del;
      try {
        await deleteScore(id);
        state.log = state.log.filter((entry) => String(entry.id) !== String(id));
        toast('Lançamento removido.');
        render();
      } catch (err) {
        toast(err.message || 'Erro ao excluir.');
        updateTopbar();
        render();
      }
    });
  });

  $('#btn-export')?.addEventListener('click', () => {
    const blob = new Blob([JSON.stringify({ log: state.log }, null, 2)], { type: 'application/json' });
    const anchor = document.createElement('a');
    anchor.href = URL.createObjectURL(blob);
    anchor.download = 'gincana-lindaura-2026-backup.json';
    anchor.click();
    URL.revokeObjectURL(anchor.href);
  });

  $('#btn-import')?.addEventListener('click', () => $('#imp-file')?.click());

  $('#imp-file')?.addEventListener('change', (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        if (!Array.isArray(parsed?.log)) throw new Error('Formato inválido');
        state.log = await importScores(parsed.log);
        toast('Backup importado com sucesso!');
        render();
      } catch (err) {
        toast(err.message || 'Arquivo JSON inválido.');
      }
    };
    reader.readAsText(file);
  });

  $('#btn-reset')?.addEventListener('click', () => {
    const dlg = $('#dlg');
    dlg.innerHTML = `
      <h3 style="margin-top:0">Resetar gincana?</h3>
      <p>Todos os lançamentos serão apagados permanentemente. Recomendamos exportar um backup antes.</p>
      <div class="row" style="margin-top:16px">
        <button type="button" class="opt" style="flex:1" id="reset-cancel">Cancelar</button>
        <button type="button" class="opt" style="flex:1;border-color:var(--danger);color:var(--danger)" id="reset-confirm">Apagar tudo</button>
      </div>
    `;
    dlg.showModal();
    $('#reset-cancel').addEventListener('click', () => dlg.close());
    $('#reset-confirm').addEventListener('click', async () => {
      try {
        await resetScores();
        state.log = [];
        state.lastBoard = {};
        dlg.close();
        toast('Gincana resetada.');
        render();
      } catch (err) {
        dlg.close();
        toast(err.message || 'Erro ao resetar.');
      }
    });
  });
}

function toggleTelao() {
  const isEntering = !document.body.classList.contains('telao');
  if (isEntering) {
    state.tab = 'placar';
    render();
    document.body.classList.add('telao');
    $('#exit-telao').hidden = false;
    const root = document.documentElement;
    if (root.requestFullscreen) {
      root.requestFullscreen().catch(() => {});
    }
  } else {
    document.body.classList.remove('telao');
    $('#exit-telao').hidden = true;
    if (document.fullscreenElement && document.exitFullscreen) {
      document.exitFullscreen().catch(() => {});
    }
  }
}

function initTheme() {
  try {
    const saved = localStorage.getItem(THEME_STORAGE_KEY);
    if (saved === 'dark' || saved === 'light') {
      document.documentElement.setAttribute('data-theme', saved);
    }
  } catch {
    // ignore
  }
}

function toggleTheme() {
  const current = document.documentElement.getAttribute('data-theme');
  const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
  const isDark = current ? current === 'dark' : prefersDark;
  const next = isDark ? 'light' : 'dark';
  document.documentElement.setAttribute('data-theme', next);
  try {
    localStorage.setItem(THEME_STORAGE_KEY, next);
  } catch {
    // ignore
  }
  updateTopbar();
}

function openAuthModal() {
  if (isAuthenticated()) {
    logout();
    updateTopbar();
    toast('Modo jurado bloqueado.');
    render();
    return;
  }

  const dlg = $('#dlg');
  dlg.innerHTML = renderLockScreen('Informe a senha da comissão para liberar o lançamento de notas.');
  dlg.showModal();
  attachLockScreenEvents(() => {
    dlg.close();
    render();
  });

  dlg.addEventListener(
    'click',
    (e) => {
      if (e.target === dlg) dlg.close();
    },
    { once: true }
  );
}

function render() {
  updateTopbar();
  renderNav();

  const app = $('#app');
  if (state.tab === 'placar') {
    app.innerHTML = renderPlacar();
    paintBoard();
  } else if (state.tab === 'painel') {
    app.innerHTML = renderPainel();
  } else if (state.tab === 'lancar') {
    app.innerHTML = renderLancar();
    attachLancarEvents();
  } else {
    app.innerHTML = renderHist();
    attachHistEvents();
  }
}

async function syncFromServer(forceRender = false) {
  const nextLog = await fetchScores();
  const changed = JSON.stringify(nextLog) !== JSON.stringify(state.log);
  state.log = nextLog;
  if (changed || forceRender) {
    render();
  } else {
    updateTopbar();
  }
}

async function init() {
  initTheme();
  await checkSession();
  state.log = await fetchScores();
  render();

  $('#btn-sound')?.addEventListener('click', () => {
    const enabled = toggleSound();
    updateTopbar();
    toast(enabled ? 'Sons ativados 🔊' : 'Sons silenciados 🔇');
  });

  $('#btn-theme')?.addEventListener('click', toggleTheme);
  $('#btn-telao')?.addEventListener('click', toggleTelao);
  $('#exit-telao')?.addEventListener('click', toggleTelao);
  $('#auth-badge')?.addEventListener('click', openAuthModal);

  document.addEventListener('fullscreenchange', () => {
    if (!document.fullscreenElement && document.body.classList.contains('telao')) {
      document.body.classList.remove('telao');
      $('#exit-telao').hidden = true;
    }
  });

  // Sync across tabs in local mode
  window.addEventListener('storage', (event) => {
    if (event.key === 'gincana2026' && getBackendMode() === 'local') {
      state.log = loadLocalLog();
      render();
    }
  });

  // Auto-refresh every 5s when connected to Supabase
  setInterval(() => {
    if (getBackendMode() === 'supabase' && !document.hidden) {
      syncFromServer(false);
    }
  }, 5000);
}

init();
