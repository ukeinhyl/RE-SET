/* ===== RE:SET — Application Logic ===== */

const STORAGE_KEY = 'reset_data_v1';
const SAMPLE_FLAG = 'reset_has_sample';
const THEME_KEY = 'reset_theme';

// ---------- State ----------
let state = {
  userName: 'Student',
  studyGoal: 4,
  entries: [],
  notifications: [],
  checklist: {},
  isSample: false,
  tasks: []
};

// Charts
const charts = {};

// ---------- Helpers ----------
function uid() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

function localISO(d = new Date()) {
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
}
function todayISO() { return localISO(); }
function recentEntries(entries, days = 7) {
  const cutoff = new Date(); cutoff.setDate(cutoff.getDate() - days + 1);
  return entries.filter(e => !e.isSample && e.date >= localISO(cutoff) && e.date <= todayISO()).sort((a,b)=>a.date.localeCompare(b.date));
}

function formatDate(iso) {
  const d = new Date(iso + 'T12:00:00');
  return d.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' });
}

function shortDate(iso) {
  const d = new Date(iso + 'T12:00:00');
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

function stressLabel(n) {
  if (n <= 3) return 'Low';
  if (n <= 6) return 'Moderate';
  if (n <= 8) return 'High';
  return 'Very High';
}

function toast(msg) {
  const el = document.getElementById('toast');
  el.textContent = msg;
  el.hidden = false;
  requestAnimationFrame(() => el.classList.add('show'));
  setTimeout(() => {
    el.classList.remove('show');
    setTimeout(() => { el.hidden = true; }, 300);
  }, 2800);
}

function save() {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch(e) { toast('Storage unavailable. Export a backup before closing.'); }
}

function load() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      state = { ...state, ...parsed };
    }
  } catch (e) {
    console.warn('Could not load saved data', e);
  }
}

// ---------- Migration and descriptive wellness insights ----------
function ensureSampleIfEmpty() {
  state.entries = (Array.isArray(state.entries) ? state.entries : []).filter(e => !e.isSample);
  state.tasks = Array.isArray(state.tasks) ? state.tasks : [];
  state.isSample = false;
  if (!state.v2Migrated) { state.notifications = []; state.v2Migrated = true; }
  save();
}
function analyzeRisk(entries) {
  const recent = recentEntries(entries);
  const count = recent.length;
  const avg = key => count ? recent.reduce((sum,e)=>sum+e[key],0)/count : 0;
  const factors = Object.fromEntries(['study','sleep','stress','emotion','workload'].map(k=>[k,{status:'neutral',text:'No records'}]));
  const alerts = [];
  if (count) {
    const shortSleep = recent.filter(e=>e.sleepHours<8).length;
    const heavy = recent.filter(e=>['Heavy','Very Heavy'].includes(e.workload)).length;
    const moods = [...new Set(recent.map(e=>e.emotion))];
    factors.study.text = `${avg('studyHours').toFixed(1)} h average`;
    factors.sleep.text = `${avg('sleepHours').toFixed(1)} h average`;
    factors.stress.text = `${avg('stressLevel').toFixed(1)} / 10 average`;
    factors.emotion.text = moods.join(', ');
    factors.workload.text = `${heavy} of ${count} days reported heavy workload`;
    if (shortSleep) alerts.push(`You reported less than 8 hours of sleep on ${shortSleep} of ${count} recorded days. Teenagers generally need 8–10 hours per 24 hours.`);
    if (heavy) alerts.push('You reported a heavy workload on some days. Consider breaking large tasks into smaller steps or asking for help.');
    if (recent.some(e=>e.stressLevel>=7)) alerts.push('You reported high stress on at least one day. Consider taking a break or talking with someone you trust.');
  }
  return {level:'neutral',label:count?`${count} of 7 days recorded`:'No entries yet',summary: count ? 'These are descriptive observations from your check-ins over the last seven calendar days. Missing days are not counted, and no burnout risk is calculated.' : 'There are no check-ins from the past seven days. You can still explore general recovery ideas.',factors,alerts};
}

// ---------- Recovery Recommendations ----------
function buildRecoveryPlan(analysis, entries) {
  const items = [];
  const goals = [];

  const recent = recentEntries(entries);
  const avgSleep = recent.length ? recent.reduce((s, e) => s + e.sleepHours, 0) / recent.length : 8;
  const avgStudy = recent.length ? recent.reduce((s, e) => s + e.studyHours, 0) / recent.length : 0;
  const avgStress = recent.length ? recent.reduce((s, e) => s + e.stressLevel, 0) / recent.length : 0;

  if (recent.length && avgSleep < 8) {
    items.push({
      icon: '😴',
      title: 'Protect your sleep window',
      desc: 'Aim for a consistent bedtime and wake time. Reduce late-night studying when possible.',
      duration: 'Ongoing · target 8–10 hrs'
    });
    goals.push({ id: 'sleep', label: 'Make time for a consistent bedtime' });
  }

  if (avgStress >= 6) {
    items.push({
      icon: '🌬️',
      title: 'Short breathing or calm break',
      desc: 'Try a 2–5 minute breathing exercise when stress rises. The Wellness Toolkit has a guided version.',
      duration: '2–5 minutes, as needed'
    });
    goals.push({ id: 'breathe', label: 'Do one guided breathing session' });
  }

  if (avgStudy >= 6) {
    items.push({
      icon: '📚',
      title: 'Chunk your study time',
      desc: 'Break work into 45–60 minute blocks with short breaks. Avoid marathon sessions when you can.',
      duration: 'Each study block'
    });
    goals.push({ id: 'break', label: 'Take at least one real break during study' });
  }

  const negEmotions = ['Tired', 'Stressed', 'Overwhelmed', 'Anxious', 'Unmotivated'];
  const recentNeg = recent.filter(e => negEmotions.includes(e.emotion)).length;
  if (recentNeg >= 2) {
    items.push({
      icon: '🤝',
      title: 'Reach out if you need support',
      desc: 'Talking to a friend, family member, teacher, or counselor can ease overwhelm.',
      duration: 'When you feel ready'
    });
    goals.push({ id: 'connect', label: 'Check in with someone you trust (optional)' });
  }

  const heavy = recent.filter(e => e.workload === 'Heavy' || e.workload === 'Very Heavy').length;
  if (heavy >= 2) {
    items.push({
      icon: '📋',
      title: 'Prioritize and break tasks down',
      desc: 'List what matters most. Split big assignments into small, clear steps.',
      duration: '10–15 min planning'
    });
    goals.push({ id: 'prioritize', label: 'Write a short priority list for tomorrow' });
  }

  // Always include gentle defaults
  if (items.length === 0) {
    items.push({
      icon: '🚶',
      title: 'Move a little',
      desc: 'A short walk or stretch between study blocks supports focus and mood.',
      duration: '5–15 minutes'
    });
    items.push({
      icon: '💧',
      title: 'Hydrate and pause',
      desc: 'Simple self-care: water, a snack, and a few minutes away from screens.',
      duration: 'Throughout the day'
    });
  }

  if (goals.length === 0) {
    goals.push({ id: 'water', label: 'Drink water regularly today' });
    goals.push({ id: 'pause', label: 'Take one intentional short break' });
  }

  goals.push({ id: 'log', label: 'Log today’s entry in the Daily Check-in' });

  return { items, goals };
}

// ---------- Notifications ----------
function refreshNotifications() {
  const tomorrow=new Date();tomorrow.setDate(tomorrow.getDate()+1);
  const date=todayISO(), dismissed=state.dismissedReminderDate===date;
  const old=new Map(state.notifications.map(n=>[n.id,n]));
  state.notifications=dismissed?[]:pendingTasks().filter(t=>t.date===date||t.date===localISO(tomorrow)).map(t=>{
    const id=`task-${t.id}-${date}`;return {id,text:`An academic task is due ${t.date===date?'today':'tomorrow'}. Open your planner to review it.`,time:old.get(id)?.time||new Date().toISOString(),read:old.get(id)?.read||false};
  });
  save();renderNotifications();
}

function renderNotifications() {
  const list = document.getElementById('notifList');
  const badge = document.getElementById('notifBadge');
  if (!list || !badge) return;

  const unread = state.notifications.filter(n => !n.read).length;

  if (unread > 0) {
    badge.hidden = false;
    badge.textContent = unread > 9 ? '9+' : String(unread);
  } else {
    badge.hidden = true;
  }

  if (state.notifications.length === 0) {
    list.innerHTML = '<p class="empty-state">No reminders at the moment.</p>';
    return;
  }

  list.innerHTML = state.notifications.map(n => `
    <div class="notif-item">
      ${escapeHtml(n.text)}
      <div class="notif-time">${new Date(n.time).toLocaleString(undefined, {
        month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit'
      })}</div>
    </div>
  `).join('');
}

function openNotifPanel() {
  const panel = document.getElementById('notifPanel');
  const btn = document.getElementById('notifBtn');
  if (!panel || !btn) return;
  panel.hidden = false;
  btn.setAttribute('aria-expanded', 'true');
  // Mark as read when opened
  let changed = false;
  state.notifications.forEach(n => {
    if (!n.read) { n.read = true; changed = true; }
  });
  if (changed) {
    save();
    renderNotifications();
  }
}

function closeNotifPanel() {
  const panel = document.getElementById('notifPanel');
  const btn = document.getElementById('notifBtn');
  if (!panel || !btn) return;
  panel.hidden = true;
  btn.setAttribute('aria-expanded', 'false');
}

function toggleNotifPanel(e) {
  if (e) {
    e.preventDefault();
    e.stopPropagation();
  }
  const panel = document.getElementById('notifPanel');
  if (!panel) return;
  if (panel.hidden) openNotifPanel();
  else closeNotifPanel();
}

// ---------- Theme ----------
function applyTheme(theme) {
  const isDark = theme === 'dark';
  document.documentElement.classList.toggle('dark', isDark);
  try { localStorage.setItem(THEME_KEY, isDark ? 'dark' : 'light'); } catch(e) {}
  const lightBtn = document.getElementById('themeLight');
  const darkBtn = document.getElementById('themeDark');
  if (lightBtn) lightBtn.classList.toggle('active', !isDark);
  if (darkBtn) darkBtn.classList.toggle('active', isDark);
}

function loadTheme() {
  let saved; try { saved = localStorage.getItem(THEME_KEY); } catch(e) {}
  if (saved === 'dark' || saved === 'light') {
    applyTheme(saved);
  } else if (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches) {
    applyTheme('dark');
  } else {
    applyTheme('light');
  }
}

function toggleTheme() {
  const isDark = document.documentElement.classList.contains('dark');
  applyTheme(isDark ? 'light' : 'dark');
  toast(isDark ? 'Switched to light mode' : 'Switched to dark mode');
}

function escapeHtml(str) {
  const div = document.createElement('div');
  div.textContent = str;
  return div.innerHTML;
}

// ---------- Charts ----------
const chartDefaults = {
  responsive: true,
  maintainAspectRatio: false,
  plugins: {
    legend: { labels: { font: { family: 'Inter', size: 11 } } }
  },
  scales: {
    x: { grid: { display: false }, ticks: { font: { size: 10 } } },
    y: { beginAtZero: true, grid: { color: 'rgba(0,0,0,0.04)' }, ticks: { font: { size: 10 } } }
  }
};

function destroyChart(key) {
  if (charts[key]) {
    charts[key].destroy();
    charts[key] = null;
  }
}

function getSortedEntries(rangeDays) {
  return rangeDays && rangeDays !== 'all' ? recentEntries(state.entries, Number(rangeDays)) : state.entries.filter(e=>!e.isSample && e.date<=todayISO()).sort((a,b)=>a.date.localeCompare(b.date));
}
function calendarWeek() {
  const entries = new Map(getSortedEntries(7).map(e=>[e.date,e]));
  return Array.from({length:7},(_,i)=>{ const d=new Date(); d.setDate(d.getDate()-6+i); const date=localISO(d); return entries.get(date)||{date,studyHours:null,sleepHours:null,stressLevel:null}; });
}

function renderDashCharts() {
  const recent = calendarWeek();

  destroyChart('dashStudySleep');
  destroyChart('dashStress');

  const labels = recent.map(e => shortDate(e.date));
  const studyData = recent.map(e => e.studyHours);
  const sleepData = recent.map(e => e.sleepHours);
  const stressData = recent.map(e => e.stressLevel);

  const ctx1 = document.getElementById('dashStudySleepChart');
  if (ctx1) {
    charts.dashStudySleep = new Chart(ctx1, {
      type: 'bar',
      data: {
        labels,
        datasets: [
          {
            label: 'Study (hrs)',
            data: studyData,
            backgroundColor: 'rgba(125, 155, 138, 0.7)',
            borderRadius: 6
          },
          {
            label: 'Sleep (hrs)',
            data: sleepData,
            backgroundColor: 'rgba(139, 163, 184, 0.7)',
            borderRadius: 6
          }
        ]
      },
      options: { ...chartDefaults }
    });
  }

  const ctx2 = document.getElementById('dashStressChart');
  if (ctx2) {
    charts.dashStress = new Chart(ctx2, {
      type: 'line',
      data: {
        labels,
        datasets: [{
          label: 'Stress (1–10)',
          data: stressData,
          borderColor: '#c4705a',
          backgroundColor: 'rgba(196, 112, 90, 0.12)',
          fill: true,
          tension: 0.35,
          pointRadius: 4,
          pointBackgroundColor: '#c4705a'
        }]
      },
      options: {
        ...chartDefaults,
        scales: {
          ...chartDefaults.scales,
          y: { ...chartDefaults.scales.y, max: 10, min: 0 }
        }
      }
    });
  }
}

function renderProgressCharts() {
  const range = document.getElementById('progressRange').value;
  const list = getSortedEntries(range === 'all' ? null : range);

  destroyChart('progStudy');
  destroyChart('progSleep');
  destroyChart('progStress');
  destroyChart('progEmotion');

  const labels = list.map(e => shortDate(e.date));

  const opts = { ...chartDefaults };

  charts.progStudy = new Chart(document.getElementById('progStudyChart'), {
    type: 'line',
    data: {
      labels,
      datasets: [{
        label: 'Study hours',
        data: list.map(e => e.studyHours),
        borderColor: '#5c7a6a',
        backgroundColor: 'rgba(125,155,138,0.15)',
        fill: true,
        tension: 0.3
      }]
    },
    options: opts
  });

  charts.progSleep = new Chart(document.getElementById('progSleepChart'), {
    type: 'line',
    data: {
      labels,
      datasets: [{
        label: 'Sleep hours',
        data: list.map(e => e.sleepHours),
        borderColor: '#6b8499',
        backgroundColor: 'rgba(139,163,184,0.15)',
        fill: true,
        tension: 0.3
      }]
    },
    options: opts
  });

  charts.progStress = new Chart(document.getElementById('progStressChart'), {
    type: 'line',
    data: {
      labels,
      datasets: [{
        label: 'Stress',
        data: list.map(e => e.stressLevel),
        borderColor: '#c4705a',
        backgroundColor: 'rgba(196,112,90,0.12)',
        fill: true,
        tension: 0.3
      }]
    },
    options: {
      ...opts,
      scales: { ...opts.scales, y: { ...opts.scales.y, max: 10, min: 0 } }
    }
  });

  // Emotion frequency
  const emotionCounts = {};
  list.forEach(e => {
    emotionCounts[e.emotion] = (emotionCounts[e.emotion] || 0) + 1;
  });
  const emoLabels = Object.keys(emotionCounts);
  const emoData = Object.values(emotionCounts);
  const colors = ['#7d9b8a', '#8ba3b8', '#d4a84b', '#c4705a', '#9b8a7d', '#6b9b7a', '#a8c4b4', '#b89b8a'];

  charts.progEmotion = new Chart(document.getElementById('progEmotionChart'), {
    type: 'doughnut',
    data: {
      labels: emoLabels,
      datasets: [{
        data: emoData,
        backgroundColor: colors.slice(0, emoLabels.length),
        borderWidth: 0
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: { legend: { position: 'right', labels: { font: { size: 11 } } } }
    }
  });

  // Summary
  if (list.length) {
    const avgS = (list.reduce((s, e) => s + e.studyHours, 0) / list.length).toFixed(1);
    const avgSl = (list.reduce((s, e) => s + e.sleepHours, 0) / list.length).toFixed(1);
    const avgSt = (list.reduce((s, e) => s + e.stressLevel, 0) / list.length).toFixed(1);
    let topMood = '—';
    let maxC = 0;
    Object.entries(emotionCounts).forEach(([k, v]) => {
      if (v > maxC) { maxC = v; topMood = k; }
    });
    document.getElementById('sumStudy').textContent = avgS + 'h';
    document.getElementById('sumSleep').textContent = avgSl + 'h';
    document.getElementById('sumStress').textContent = avgSt;
    document.getElementById('sumMood').textContent = topMood;
  } else {
    document.getElementById('sumStudy').textContent = '—';
    document.getElementById('sumSleep').textContent = '—';
    document.getElementById('sumStress').textContent = '—';
    document.getElementById('sumMood').textContent = '—';
  }
}

function renderRiskHistoryChart() {
  destroyChart('riskHistory');
  const recent = getSortedEntries(14);
  charts.riskHistory = new Chart(document.getElementById('riskHistoryChart'), {
    type:'line', data:{labels:recent.map(e=>shortDate(e.date)),datasets:[{label:'Reported stress (1–10)',data:recent.map(e=>e.stressLevel),borderColor:'#397F78'}]}, options:{...chartDefaults,scales:{y:{min:0,max:10}}}
  });
}

// ---------- UI Updates ----------
function updateGreeting() {
  const hour = new Date().getHours();
  let g = 'Hello';
  if (hour < 12) g = 'Good morning';
  else if (hour < 17) g = 'Good afternoon';
  else g = 'Good evening';
  const name = state.userName || 'Student';
  document.getElementById('greeting').textContent = `${g}, ${name}!`;
  document.getElementById('currentDate').textContent = new Date().toLocaleDateString(undefined, {
    weekday: 'long', year: 'numeric', month: 'long', day: 'numeric'
  });
}

function updateDashboard() {
  updateGreeting();
  const analysis = analyzeRisk(state.entries);
  const recent = getSortedEntries(7);

  // Stats
  if (recent.length) {
    const avgStudy = (recent.reduce((s, e) => s + e.studyHours, 0) / recent.length).toFixed(1);
    const avgSleep = (recent.reduce((s, e) => s + e.sleepHours, 0) / recent.length).toFixed(1);
    document.getElementById('statStudy').textContent = avgStudy + 'h';
    document.getElementById('statSleep').textContent = avgSleep + 'h';
  } else {
    document.getElementById('statStudy').textContent = '—';
    document.getElementById('statSleep').textContent = '—';
  }

  const latest = [...state.entries].sort((a, b) => b.date.localeCompare(a.date))[0];
  if (latest) {
    document.getElementById('statStress').textContent = latest.stressLevel;
    document.getElementById('statStressLabel').textContent = `${stressLabel(latest.stressLevel)} · ${shortDate(latest.date)}`;
  } else {
    document.getElementById('statStress').textContent = '—';
    document.getElementById('statStressLabel').textContent = '—';
  }

  document.getElementById('statEntries').textContent = state.entries.filter(e => !e.isSample).length || state.entries.length;

  // Risk pill
  const pill = document.getElementById('dashRiskPill');
  pill.className = 'risk-pill ' + analysis.level;
  document.getElementById('dashRiskLabel').textContent = analysis.label;
  document.getElementById('weekCoverage').textContent = `${recent.length} of 7 calendar days recorded · Missing days are not estimated.`;
  updateHomeTasks();

  // Sample banner
  const banner = document.getElementById('sampleBanner');
  banner.hidden = !state.isSample;

  // Today snapshot
  const today = todayISO();
  const todayEntry = state.entries.find(e => e.date === today && !e.isSample) ||
    null;
  document.getElementById('checkinCTA').innerHTML = todayEntry ? 'View or update check-in <span aria-hidden="true">↗</span>' : 'Start daily check-in <span aria-hidden="true">↗</span>';
  const snap = document.getElementById('todaySnapshot');
  if (todayEntry) {
    snap.innerHTML = `
      <div class="snapshot-grid">
        <div class="snap-item"><div class="snap-label">Study</div><div class="snap-val">${todayEntry.studyHours}h</div></div>
        <div class="snap-item"><div class="snap-label">Sleep</div><div class="snap-val">${todayEntry.sleepHours}h</div></div>
        <div class="snap-item"><div class="snap-label">Stress</div><div class="snap-val">${todayEntry.stressLevel}/10</div></div>
        <div class="snap-item"><div class="snap-label">Mood</div><div class="snap-val">${escapeHtml(todayEntry.emotion)}</div></div>
        <div class="snap-item"><div class="snap-label">Workload</div><div class="snap-val">${escapeHtml(todayEntry.workload)}</div></div>
      </div>
    `;
  } else {
    snap.innerHTML = '<p class="empty-state">No entry for today yet. Head to Daily Check-in to log how you’re doing.</p>';
  }

  renderDashCharts();
  refreshNotifications(analysis);
}

function updateRiskPage() {
  const analysis = analyzeRisk(state.entries);
  const badge = document.getElementById('riskLevelBadge');
  badge.textContent = analysis.label;
  badge.className = 'risk-level-badge ' + analysis.level;
  document.getElementById('riskSummary').textContent = analysis.summary;

  const setFactor = (id, f) => {
    const el = document.getElementById(id);
    el.textContent = f.text;
    el.className = 'factor-status ' + f.status;
  };
  setFactor('factorStudy', analysis.factors.study);
  setFactor('factorSleep', analysis.factors.sleep);
  setFactor('factorStress', analysis.factors.stress);
  setFactor('factorEmotion', analysis.factors.emotion);
  setFactor('factorWorkload', analysis.factors.workload);

  const alertsEl = document.getElementById('riskAlerts');
  if (analysis.alerts.length) {
    alertsEl.innerHTML = analysis.alerts.map(a => `<div class="alert-item">${escapeHtml(a)}</div>`).join('');
  } else {
    alertsEl.innerHTML = '<p class="empty-state">No specific suggestions from recent entries. General recovery ideas are always available.</p>';
  }

  renderRiskHistoryChart(analysis);
}

function updateRecoveryPage() {
  const analysis = analyzeRisk(state.entries);
  const plan = buildRecoveryPlan(analysis, state.entries);

  document.getElementById('recoveryMessage').textContent =
    recentEntries(state.entries).length === 0
      ? 'Log a few days of data so we can tailor recovery ideas for you. Meanwhile, try the general suggestions below.'
      : `Here are optional ideas based on ${analysis.label.toLowerCase()}. Choose only what fits your schedule.`;

  document.getElementById('recoveryList').innerHTML = plan.items.map(item => `
    <div class="recovery-item">
      <div class="recovery-icon">${item.icon}</div>
      <div class="recovery-body">
        <h4>${escapeHtml(item.title)}</h4>
        <p>${escapeHtml(item.desc)}</p>
        <div class="recovery-duration">${escapeHtml(item.duration)}</div>
      </div>
    </div>
  `).join('');

  // Checklist
  const today = todayISO();
  if (!state.checklist[today]) {
    state.checklist[today] = {};
  }
  const doneMap = state.checklist[today];

  const list = document.getElementById('recoveryChecklist');
  list.innerHTML = plan.goals.map(g => {
    const checked = !!doneMap[g.id];
    return `
      <label class="check-item ${checked ? 'done' : ''}">
        <input type="checkbox" data-goal="${g.id}" ${checked ? 'checked' : ''}>
        <span class="check-label">${escapeHtml(g.label)}</span>
      </label>
    `;
  }).join('');

  list.querySelectorAll('input[type="checkbox"]').forEach(cb => {
    cb.addEventListener('change', () => {
      const id = cb.dataset.goal;
      if (!state.checklist[today]) state.checklist[today] = {};
      state.checklist[today][id] = cb.checked;
      save();
      cb.closest('.check-item').classList.toggle('done', cb.checked);
      updateRecoveryProgress(plan.goals);
    });
  });

  updateRecoveryProgress(plan.goals);
}

function updateRecoveryProgress(goals) {
  const today = todayISO();
  const doneMap = state.checklist[today] || {};
  const total = goals.length;
  const done = goals.filter(g => doneMap[g.id]).length;
  const pct = total ? Math.round((done / total) * 100) : 0;
  document.getElementById('recoveryProgressBar').style.width = pct + '%';
  document.getElementById('recoveryProgressText').textContent = `${done} of ${total} goals completed`;
}

function renderEntriesList() {
  const list = document.getElementById('entriesList');
  const sorted = [...state.entries].sort((a, b) => b.date.localeCompare(a.date));
  document.getElementById('entryCount').textContent = `${sorted.length} entr${sorted.length === 1 ? 'y' : 'ies'}`;

  if (sorted.length === 0) {
    list.innerHTML = '<p class="empty-state">No entries yet. Log your first day above!</p>';
    return;
  }

  list.innerHTML = sorted.map(e => `
    <div class="entry-item" data-id="${escapeHtml(e.id).replace(/"/g, "&quot;")}">
      <div>
        <div class="entry-meta">
          <span class="date">${formatDate(e.date)}</span>
          <span>${e.studyHours}h study</span>
          <span>${e.sleepHours}h sleep</span>
          <span>Stress ${e.stressLevel}/10</span>
        </div>
        <div class="entry-tags">
          <span class="tag">${escapeHtml(e.emotion)}</span>
          <span class="tag">${escapeHtml(e.workload)}</span>
          ${e.isSample ? '<span class="tag">Sample</span>' : ''}
        </div>
        ${e.notes ? `<div class="entry-notes">“${escapeHtml(e.notes)}”</div>` : ''}
      </div>
      <div class="entry-actions">
        <button type="button" class="edit-btn" data-id="${escapeHtml(e.id).replace(/"/g, "&quot;")}">Edit</button>
        <button type="button" class="del del-btn" data-id="${escapeHtml(e.id).replace(/"/g, "&quot;")}">Delete</button>
      </div>
    </div>
  `).join('');

  list.querySelectorAll('.edit-btn').forEach(btn => {
    btn.addEventListener('click', () => startEdit(btn.dataset.id));
  });
  list.querySelectorAll('.del-btn').forEach(btn => {
    btn.addEventListener('click', () => deleteEntry(btn.dataset.id));
  });
}

function updateUserUI() {
  const name = state.userName || 'Student';
  document.getElementById('sidebarUserName').textContent = name;
  document.getElementById('userAvatar').textContent = name.charAt(0).toUpperCase();
  document.getElementById('userName').value = name;
}

// ---------- Form / CRUD ----------
function getSelectedChip(groupId) {
  const selected = document.querySelector(`#${groupId} .chip.selected`);
  return selected ? selected.dataset.value : '';
}

function setChip(groupId, value) {
  document.querySelectorAll(`#${groupId} .chip`).forEach(c => {
    c.classList.toggle('selected', c.dataset.value === value);
    c.setAttribute('aria-pressed', String(c.dataset.value === value));
  });
  const hidden = groupId === 'emotionGroup' ? 'emotion' : 'workload';
  document.getElementById(hidden).value = value || '';
}

function resetForm() {
  document.getElementById('entryForm').reset();
  document.getElementById('editId').value = '';
  document.getElementById('entryDate').max = todayISO();
  document.getElementById('entryDate').value = todayISO();
  document.getElementById('stressLevel').value = 5;
  document.getElementById('stressDisplay').textContent = '5';
  document.getElementById('emotion').value = '';
  document.getElementById('workload').value = '';
  setChip('emotionGroup',''); setChip('workloadGroup','');
  document.getElementById('saveBtn').textContent = 'Save Entry';
  document.getElementById('cancelEditBtn').hidden = true;
}

function startEdit(id) {
  const entry = state.entries.find(e => e.id === id);
  if (!entry) return;
  document.getElementById('editId').value = entry.id;
  document.getElementById('entryDate').value = entry.date;
  document.getElementById('studyHours').value = entry.studyHours;
  document.getElementById('sleepHours').value = entry.sleepHours;
  document.getElementById('stressLevel').value = entry.stressLevel;
  document.getElementById('stressDisplay').textContent = entry.stressLevel;
  setChip('emotionGroup', entry.emotion);
  setChip('workloadGroup', entry.workload);
  document.getElementById('notes').value = entry.notes || '';
  document.getElementById('saveBtn').textContent = 'Update Entry';
  document.getElementById('cancelEditBtn').hidden = false;
  navigateTo('tracker');
  document.getElementById('entryForm').scrollIntoView({ behavior: 'smooth' });
}

function deleteEntry(id) {
  if (!confirm('Delete this entry? This cannot be undone.')) return;
  state.entries = state.entries.filter(e => e.id !== id);
  state.isSample = state.entries.some(e => e.isSample);
  save();
  renderEntriesList();
  updateDashboard();
  toast('Entry deleted');
}

function handleSaveEntry(e) {
  e.preventDefault();
  const emotion = document.getElementById('emotion').value;
  const workload = document.getElementById('workload').value;
  if (!emotion) {
    toast('Please select how you are feeling');
    return;
  }
  if (!workload) {
    toast('Please select your academic workload');
    return;
  }

  const editId = document.getElementById('editId').value;
  const payload = {
    date: document.getElementById('entryDate').value,
    studyHours: parseFloat(document.getElementById('studyHours').value),
    sleepHours: parseFloat(document.getElementById('sleepHours').value),
    stressLevel: parseInt(document.getElementById('stressLevel').value, 10),
    emotion,
    workload,
    notes: document.getElementById('notes').value.trim(),
    isSample: false
  };

  if (!payload.date || payload.date > todayISO() || ![payload.studyHours,payload.sleepHours].every(n=>Number.isFinite(n)&&n>=0&&n<=24) || payload.studyHours+payload.sleepHours>24) {
    toast('Check the date and hours: study and sleep together cannot exceed 24 hours.'); return;
  }
  const conflict = state.entries.find(x=>x.date===payload.date && x.id!==editId);
  if (conflict && !confirm('Replace the existing check-in for this date?')) return;
  state.entries = state.entries.filter(x=>x.id!==editId && x.id!==conflict?.id && !x.isSample);
  state.entries.push({id:editId || conflict?.id || uid(),...payload});
  toast('Check-in saved');

  state.isSample = state.entries.some(e => e.isSample);
  save();
  resetForm();
  renderEntriesList();
  updateDashboard();
}

// ---------- Navigation ----------
function navigateTo(page) {
  document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
  document.querySelectorAll('.nav-item').forEach(n => n.classList.remove('active'));
  const pageEl = document.getElementById('page-' + page);
  if (pageEl) pageEl.classList.add('active');
  const nav = document.querySelector(`.nav-item[data-page="${page}"]`);
  if (nav) nav.classList.add('active');

  const titles = {
    dashboard: 'Home',
    planner: 'Academic Planner',
    tracker: 'Daily Check-in',
    risk: 'Wellness Insights',
    recovery: 'Recovery Planner',
    progress: 'History & Trends',
    wellness: 'Wellness Toolkit',
    settings: 'Settings'
  };
  document.getElementById('pageTitle').textContent = titles[page] || 'RE:SET';

  // Close mobile sidebar + notifications
  document.getElementById('sidebar').classList.remove('open');
  document.getElementById('overlay').classList.remove('show');
  closeNotifPanel();

  // Page-specific refresh
  document.querySelectorAll('.nav-item,.mobile-link').forEach(el=>{ const active=(el.dataset.page||el.dataset.go)===page; el.classList.toggle('active',active); if(active)el.setAttribute('aria-current','page');else el.removeAttribute('aria-current'); });
  window.scrollTo(0,0);
  if (page === 'planner') renderPlanner();
  if (page === 'dashboard') updateDashboard();
  if (page === 'tracker') { document.getElementById('entryDate').max=todayISO(); renderEntriesList(); }
  if (page === 'risk') updateRiskPage();
  if (page === 'recovery') updateRecoveryPage();
  if (page === 'progress') renderProgressCharts();
  if (page === 'settings') {
    updateUserUI();
    const isDark = document.documentElement.classList.contains('dark');
    document.getElementById('themeLight')?.classList.toggle('active', !isDark);
    document.getElementById('themeDark')?.classList.toggle('active', isDark);
  }
}

// ---------- Breathing Exercise ----------
let breathTimer = null;
let breathPhase = 0;
const breathPhases = [
  { name: 'inhale', text: 'Breathe in…', duration: 4000 },
  { name: 'exhale', text: 'Breathe out…', duration: 4000 },

];

function runBreathCycle() {
  const circle = document.getElementById('breathCircle');
  const text = document.getElementById('breathText');
  const phase = breathPhases[breathPhase];
  circle.className = 'breath-circle ' + phase.name;
  text.textContent = phase.text;
  breathTimer = setTimeout(() => {
    breathPhase = (breathPhase + 1) % breathPhases.length;
    runBreathCycle();
  }, phase.duration);
}

function startBreathing() {
  breathPhase = 0;
  document.getElementById('breathStart').disabled = true;
  document.getElementById('breathStop').disabled = false;
  runBreathCycle();
}

function stopBreathing() {
  clearTimeout(breathTimer);
  breathTimer = null;
  const circle = document.getElementById('breathCircle');
  circle.className = 'breath-circle';
  document.getElementById('breathText').textContent = 'Tap Start';
  document.getElementById('breathStart').disabled = false;
  document.getElementById('breathStop').disabled = true;
}

// ---------- Study Break Timer ----------
let timerInterval = null;
let timerSeconds = 5 * 60;

function updateTimerDisplay() {
  const m = Math.floor(timerSeconds / 60);
  const s = timerSeconds % 60;
  document.getElementById('timerDisplay').textContent =
    String(m).padStart(2, '0') + ':' + String(s).padStart(2, '0');
}

let timerDeadline = 0;
function startTimer() {
  if (timerInterval) return;
  if (timerSeconds<=0) timerSeconds=Number(document.querySelector('.timer-presets .selected')?.dataset.mins||5)*60;
  timerDeadline=Date.now()+timerSeconds*1000;
  document.getElementById('timerStart').textContent='Pause';
  updateTimerDisplay();
  timerInterval=setInterval(()=>{
    timerSeconds=Math.max(0,Math.ceil((timerDeadline-Date.now())/1000)); updateTimerDisplay();
    if (!timerSeconds) { pauseTimer(); toast('Session complete. Take your time.'); }
  },250);
}
function pauseTimer() {
  if(timerInterval) timerSeconds=Math.max(0,Math.ceil((timerDeadline-Date.now())/1000));
  clearInterval(timerInterval);timerInterval=null;updateTimerDisplay();
  document.getElementById('timerStart').textContent='Start Timer';
}
function resetTimer(mins) {
  pauseTimer();
  timerSeconds = (mins || 5) * 60;
  updateTimerDisplay();
}

// ---------- Mindfulness & Reminders ----------
const mindfulnessPrompts = [
  'Notice five things you can see right now. Take your time.',
  'Feel your feet on the floor. Name three sensations.',
  'Take three slow breaths. Notice the air entering and leaving.',
  'Listen for the farthest sound you can hear.',
  'Unclench your jaw and drop your shoulders. Soften for a moment.',
  'Think of one small thing that went okay today.',
  'Place a hand on your chest. Feel one full breath cycle.'
];

const reminderQuotes = [
  '“Progress, not perfection.”',
  '“Rest is part of the work.”',
  '“You don’t have to do everything today.”',
  '“Small steps still move you forward.”',
  '“Your worth is not your productivity.”',
  '“It’s okay to pause and reset.”',
  '“Asking for help is a strength.”',
  '“One focused hour beats three distracted ones.”'
];

// ---------- Init & Events ----------
function init() {
  loadTheme();
  load();
  ensureSampleIfEmpty();
  updateUserUI();
  resetForm();
  initPlanner();
  updateDashboard();
  renderEntriesList();
  renderNotifications();

  document.querySelectorAll('[data-go]').forEach(btn=>btn.addEventListener('click',()=>{ if(btn.id==='checkinCTA'){const e=state.entries.find(e=>e.date===todayISO()); if(e){startEdit(e.id);return;} resetForm();} navigateTo(btn.dataset.go); }));
  navigateTo('dashboard');
  // Nav
  document.querySelectorAll('.nav-item').forEach(btn => {
    btn.addEventListener('click', () => navigateTo(btn.dataset.page));
  });

  document.getElementById('menuBtn').addEventListener('click', () => {
    document.getElementById('sidebar').classList.add('open');
    document.getElementById('overlay').classList.add('show');
  });
  document.getElementById('sidebarClose').addEventListener('click', () => {
    document.getElementById('sidebar').classList.remove('open');
    document.getElementById('overlay').classList.remove('show');
  });
  document.getElementById('overlay').addEventListener('click', () => {
    document.getElementById('sidebar').classList.remove('open');
    document.getElementById('overlay').classList.remove('show');
  });

  // Theme toggle (topbar)
  document.getElementById('themeBtn').addEventListener('click', (e) => {
    e.stopPropagation();
    toggleTheme();
  });
  document.getElementById('themeLight').addEventListener('click', () => {
    applyTheme('light');
    toast('Switched to light mode');
  });
  document.getElementById('themeDark').addEventListener('click', () => {
    applyTheme('dark');
    toast('Switched to dark mode');
  });

  // Notifications — fixed toggle + outside click
  document.getElementById('notifBtn').addEventListener('click', toggleNotifPanel);
  document.getElementById('clearNotifs').addEventListener('click', (e) => {
    e.stopPropagation();
    state.notifications = [];
    state.dismissedReminderDate=todayISO();
    save();
    renderNotifications();
    toast('Reminders cleared for today');
  });
  // Prevent panel clicks from closing via document listener
  document.getElementById('notifPanel').addEventListener('click', (e) => {
    e.stopPropagation();
  });
  document.getElementById('notifWrap').addEventListener('click', (e) => {
    // keep events inside wrap from bubbling incorrectly
  });

  // Form chips
  document.querySelectorAll('#emotionGroup .chip').forEach(chip => {
    chip.addEventListener('click', () => {
      setChip('emotionGroup',chip.dataset.value);
    });
  });
  document.querySelectorAll('#workloadGroup .chip').forEach(chip => {
    chip.addEventListener('click', () => {
      setChip('workloadGroup',chip.dataset.value);
    });
  });

  document.getElementById('stressLevel').addEventListener('input', e => {
    document.getElementById('stressDisplay').textContent = e.target.value;
  });

  document.getElementById('entryForm').addEventListener('submit', handleSaveEntry);
  document.getElementById('cancelEditBtn').addEventListener('click', resetForm);

  // Sample clear
  document.getElementById('clearSampleBtn').addEventListener('click', () => {
    state.entries = state.entries.filter(e => !e.isSample);
    state.isSample = false;
    save();
    updateDashboard();
    renderEntriesList();
    toast('Sample data cleared');
  });

  // Recovery checklist reset
  document.getElementById('resetChecklistBtn').addEventListener('click', () => {
    const today = todayISO();
    state.checklist[today] = {};
    save();
    updateRecoveryPage();
    toast('Checklist reset for today');
  });

  // Progress range
  document.getElementById('progressRange').addEventListener('change', renderProgressCharts);

  // Breathing
  document.getElementById('breathStart').addEventListener('click', startBreathing);
  document.getElementById('breathStop').addEventListener('click', stopBreathing);

  // Timer
  document.querySelectorAll('.timer-presets .chip').forEach(chip => {
    chip.addEventListener('click', () => {
      document.querySelectorAll('.timer-presets .chip').forEach(c => c.classList.remove('selected'));
      chip.classList.add('selected');
      resetTimer(parseInt(chip.dataset.mins, 10));
    });
  });
  document.getElementById('timerStart').addEventListener('click', () => {
    if (timerInterval) pauseTimer();
    else startTimer();
  });
  document.getElementById('timerReset').addEventListener('click', () => {
    const selected = document.querySelector('.timer-presets .chip.selected');
    resetTimer(selected ? parseInt(selected.dataset.mins, 10) : 5);
  });

  // Mindfulness
  document.getElementById('newMindfulness').addEventListener('click', () => {
    const p = mindfulnessPrompts[Math.floor(Math.random() * mindfulnessPrompts.length)];
    document.getElementById('mindfulnessPrompt').textContent = p;
  });

  // Reminders
  document.getElementById('shuffleReminders').addEventListener('click', () => {
    const shuffled = [...reminderQuotes].sort(() => Math.random() - 0.5).slice(0, 3);
    document.getElementById('remindersList').innerHTML = shuffled.map(q => `<blockquote>${q}</blockquote>`).join('');
  });

  // Settings
  document.getElementById('saveSettings').addEventListener('click', () => {
    state.userName = document.getElementById('userName').value.trim() || 'Student';
    save();
    updateUserUI();
    updateGreeting();
    toast('Preferences saved');
  });

  document.getElementById('exportData').addEventListener('click',()=>{
    const entries=getSortedEntries().map(({date,studyHours,sleepHours,stressLevel,emotion,workload})=>({date,studyHours,sleepHours,stressLevel,emotion,workload}));
    if(confirm('Export your check-in measurements? Notes, name and tasks are excluded, but these records may still be sensitive.')) downloadJSON({version:2,entries},'reset-checkins');
  });
  document.getElementById('backupData').addEventListener('click',()=>{
    if(confirm('This backup contains private notes, tasks and profile details. Keep it somewhere private. Export?')) downloadJSON({version:2,backup:true,state},'reset-private-backup');
  });
  document.getElementById('restoreData').addEventListener('click',()=>document.getElementById('restoreFile').click());
  document.getElementById('restoreFile').addEventListener('change',async e=>{
    const file=e.target.files[0];e.target.value='';if(!file)return;
    try {
      if(file.size>5_000_000)throw Error('File is too large');
      const data=JSON.parse(await file.text()); const restored=validateBackup(data);
      if(!confirm('Replace current records with this backup?'))return;
      state=restored;save();updateUserUI();resetForm();resetTaskForm();renderEntriesList();updateDashboard();toast('Backup restored');
    } catch(err){toast('Could not restore: invalid backup.');}
  });
  document.getElementById('clearAllData').addEventListener('click',()=>{
    if(!confirm('Permanently delete your entries, tasks, preferences and recovery checklist on this device?'))return;
    state={userName:'Student',entries:[],tasks:[],notifications:[],checklist:{},isSample:false,v2Migrated:true};
    localStorage.removeItem(STORAGE_KEY);localStorage.removeItem(SAMPLE_FLAG);localStorage.removeItem(THEME_KEY);
    document.documentElement.classList.remove('dark');document.getElementById('themeLight').classList.add('active');document.getElementById('themeDark').classList.remove('active');
    resetTimer(5);stopBreathing();updateUserUI();resetForm();resetTaskForm();renderEntriesList();updateDashboard();renderNotifications();toast('All local records cleared.');
  });

  // Close notif panel on outside click (use capture-safe check)
  document.addEventListener('click', (e) => {
    const wrap = document.getElementById('notifWrap');
    const panel = document.getElementById('notifPanel');
    if (!panel || panel.hidden) return;
    if (wrap && !wrap.contains(e.target)) {
      closeNotifPanel();
    }
  });

  // Close notif on Escape
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') closeNotifPanel();
  });
}

document.addEventListener('DOMContentLoaded', init);

// ---------- Lightweight, local SVG charts (no external dependencies) ----------
// Same chart configuration interface as the original rendering functions.
class Chart {
  constructor(canvas, config) {
    this.canvas=canvas;
    const {type,data,options={}}=config;
    const host=document.createElement('div');host.className='local-chart';
    canvas.hidden=true;canvas.insertAdjacentElement('afterend',host);this.host=host;
    const labels=data.labels||[], sets=data.datasets||[];
    const rows=labels.map((label,i)=>[label,...sets.map(s=>s.data[i]??null)]);
    if(!rows.length||!sets.some(s=>s.data.some(v=>v!==null&&Number.isFinite(v)))) {
      host.innerHTML='<div class="chart-empty"><span aria-hidden="true">—</span><p>No records to display yet</p><small>Your check-ins will appear here.</small></div>';return;
    }
    const ns='http://www.w3.org/2000/svg';
    const el=(tag,attrs={},value)=>{const n=document.createElementNS(ns,tag);for(const [k,v] of Object.entries(attrs))n.setAttribute(k,String(v));if(value!==undefined)n.textContent=value;return n;};
    const svg=el('svg',{viewBox:'0 0 420 180',role:'img','aria-label':type==='doughnut'?'Emotion distribution':sets.map(s=>s.label).join(' and ')});host.append(svg);
    const colors=['var(--chart-primary)','#8ba3b8','#b98553','#9b7d9e','#7da995','#c48070','#758aa4','#a3a66b'];
    const legend=document.createElement('div');legend.className='chart-legend';
    const addLegend=(label,color)=>{const item=document.createElement('span'),dot=document.createElement('i');dot.style.background=color;item.append(dot,document.createTextNode(label));legend.append(item);};
    if(type==='doughnut') {
      const total=sets[0].data.reduce((a,b)=>a+b,0);let offset=0;const circumference=2*Math.PI*57;
      sets[0].data.forEach((v,i)=>{const length=v/total*circumference;svg.append(el('circle',{cx:210,cy:90,r:57,fill:'none',stroke:colors[i%colors.length],'stroke-width':23,'stroke-dasharray':`${length} ${circumference-length}`,'stroke-dashoffset':-offset,transform:'rotate(-90 210 90)'}));offset+=length;addLegend(`${labels[i]} (${v})`,colors[i%colors.length]);});
      svg.append(el('text',{x:210,y:87,'text-anchor':'middle',class:'chart-center'},total));svg.append(el('text',{x:210,y:105,'text-anchor':'middle',class:'chart-label'},'entries'));
    } else {
      const x0=40,x1=404,y0=150,y1=14,plot=x1-x0;
      const max=options.scales?.y?.max||Math.max(4,Math.ceil(Math.max(...sets.flatMap(s=>s.data.filter(Number.isFinite)))/4)*4);
      const y=v=>y0-(y0-y1)*v/max;const step=plot/labels.length;const x=i=>x0+step*(i+.5);
      for(let i=0;i<=4;i++){const v=max*i/4,yy=y(v);svg.append(el('line',{x1:x0,x2:x1,y1:yy,y2:yy,class:'chart-gridline'}),el('text',{x:x0-8,y:yy+3,'text-anchor':'end',class:'chart-label'},Number(v.toFixed(1))));}
      labels.forEach((label,i)=>{if(labels.length<=8||i===0||i===labels.length-1||i%Math.ceil(labels.length/6)===0)svg.append(el('text',{x:x(i),y:170,'text-anchor':'middle',class:'chart-label'},label));});
      sets.forEach((set,si)=>{
        const color=colors[si%colors.length];addLegend(set.label||'Recorded value',color);
        if(type==='bar') {const w=Math.min(24,step*.7/sets.length);set.data.forEach((v,i)=>{if(Number.isFinite(v)){const rect=el('rect',{x:x(i)+(si-(sets.length-1)/2)*w-w/2,y:y(v),width:Math.max(1,w-2),height:Math.max(1,y0-y(v)),rx:3,fill:color});rect.append(el('title',{},`${labels[i]}: ${v}`));svg.append(rect);}});}
        else {let segment=[];const flush=()=>{if(segment.length>1)svg.append(el('polyline',{points:segment.join(' '),fill:'none',stroke:color,'stroke-width':2.5,'stroke-linejoin':'round','stroke-linecap':'round'}));segment=[];};set.data.forEach((v,i)=>{if(Number.isFinite(v))segment.push(`${x(i)},${y(v)}`);else flush();});flush();set.data.forEach((v,i)=>{if(Number.isFinite(v)){const dot=el('circle',{cx:x(i),cy:y(v),r:3.6,fill:color});dot.append(el('title',{},`${labels[i]}: ${v}`));svg.append(dot);}});}
      });
    }
    host.append(legend);
    const details=document.createElement('details');details.className='chart-data';const summary=document.createElement('summary');summary.textContent='View data';details.append(summary);
    const table=document.createElement('table');const head=document.createElement('tr');[type==='doughnut'?'Emotion':'Date',...sets.map(s=>s.label||'Count')].forEach(t=>{const th=document.createElement('th');th.scope='col';th.textContent=t;head.append(th);});const thead=document.createElement('thead');thead.append(head);table.append(thead);const tbody=document.createElement('tbody');rows.forEach(row=>{const tr=document.createElement('tr');row.forEach(v=>{const td=document.createElement('td');td.textContent=v===null?'Not recorded':String(v);tr.append(td);});tbody.append(tr);});table.append(tbody);details.append(table);host.append(details);
  }
  destroy(){this.host.remove();this.canvas.hidden=false;}
}

// ---------- Academic planner ----------
function pendingTasks(){return state.tasks.filter(t=>!t.done).sort((a,b)=>a.date.localeCompare(b.date)||Number(b.priority==='high')-Number(a.priority==='high')||a.title.localeCompare(b.title));}
function updateHomeTasks(){const count=pendingTasks().length;document.getElementById('homeTasks').textContent=count?`${count} pending ${count===1?'task':'tasks'} · Choose a manageable next step.`:'Keep your deadlines in one place.';}
function resetTaskForm(){document.getElementById('taskForm').reset();document.getElementById('taskEditId').value='';document.getElementById('taskDate').value=todayISO();document.getElementById('taskSave').textContent='Add task';document.getElementById('taskCancel').hidden=true;}
function renderPlanner(){
  const pending=pendingTasks(); const tasks=[...pending,...state.tasks.filter(t=>t.done)];
  document.getElementById('taskCount').textContent=`${pending.length} pending · ${tasks.length-pending.length} complete`;
  const list=document.getElementById('taskList');list.replaceChildren();
  if(!tasks.length){list.innerHTML='<p class="empty-state">No tasks yet. Add an assignment or a review session when you are ready.</p>';}
  tasks.forEach(t=>{
    const row=document.createElement('div');row.className='task-row'+(t.done?' task-done':'');
    const check=document.createElement('input');check.type='checkbox';check.checked=t.done;check.setAttribute('aria-label',`Mark ${t.title} complete`);check.addEventListener('change',()=>{t.done=check.checked;save();renderPlanner();});
    const content=document.createElement('div');content.className='task-info';const title=document.createElement('strong');title.textContent=t.title;
    const meta=document.createElement('small');meta.textContent=`${t.date<todayISO()&&!t.done?'Past due · ':''}${formatDate(t.date)} · ${t.minutes} min${t.priority==='high'?' · Important':''}`;content.append(title,meta);
    const actions=document.createElement('div');actions.className='entry-actions';
    const edit=document.createElement('button');edit.textContent='Edit';edit.type='button';edit.addEventListener('click',()=>{document.getElementById('taskEditId').value=t.id;document.getElementById('taskTitle').value=t.title;document.getElementById('taskDate').value=t.date;document.getElementById('taskMinutes').value=t.minutes;document.getElementById('taskPriority').value=t.priority;document.getElementById('taskSave').textContent='Save changes';document.getElementById('taskCancel').hidden=false;document.getElementById('taskTitle').focus();});
    const del=document.createElement('button');del.textContent='Delete';del.type='button';del.className='del';del.addEventListener('click',()=>{if(!confirm('Delete this task?'))return;state.tasks=state.tasks.filter(x=>x.id!==t.id);if(document.getElementById('taskEditId').value===t.id)resetTaskForm();save();renderPlanner();});actions.append(edit,del);row.append(check,content,actions);list.append(row);
  });
  renderSuggestedPlan();updateHomeTasks();refreshNotifications();
}
function renderSuggestedPlan(){
  const host=document.getElementById('suggestedPlan');host.replaceChildren();
  let remaining=Number(document.getElementById('availableMinutes').value);const tasks=pendingTasks();
  const note=msg=>{const p=document.createElement('p');p.className='muted plan-note';p.textContent=msg;host.append(p);};
  if(!remaining){note('No study session needed. You can revisit your tasks later.');return;}
  if(!tasks.length){note('No pending tasks. You can use this time as you prefer.');return;}
  let elapsed=0;let used=0;
  for(const task of tasks){let todo=task.minutes;while(todo>0&&remaining>=5){
    if(used){if(remaining<10)break;addBlock('Short break',5,true);remaining-=5;elapsed+=5;}
    const duration=Math.min(25,todo,remaining);addBlock(task.title,duration,false);remaining-=duration;elapsed+=duration;todo-=duration;used++;
  } if(remaining<10)break;}
  function addBlock(title,minutes,isBreak){const line=document.createElement('div');line.className='plan-block'+(isBreak?' break-block':'');const time=document.createElement('small');time.textContent=`+${elapsed} min`;const text=document.createElement('span');text.textContent=title;const dur=document.createElement('strong');dur.textContent=`${minutes}m`;line.append(time,text,dur);host.append(line);}
  note('This is a suggestion, not a requirement. Any unfinished work can be rescheduled; take extra breaks whenever needed.');
}
function initPlanner(){
  resetTaskForm();document.getElementById('availableMinutes').addEventListener('change',renderSuggestedPlan);
  document.getElementById('taskCancel').addEventListener('click',resetTaskForm);
  document.getElementById('taskForm').addEventListener('submit',e=>{e.preventDefault();const title=document.getElementById('taskTitle').value.trim(),date=document.getElementById('taskDate').value,minutes=Number(document.getElementById('taskMinutes').value),priority=document.getElementById('taskPriority').value,id=document.getElementById('taskEditId').value;if(!title||!validDate(date)||!Number.isInteger(minutes)||minutes<5||minutes>600||!['normal','high'].includes(priority)){toast('Check the task details.');return;}const existing=state.tasks.find(t=>t.id===id);if(existing)Object.assign(existing,{title,date,minutes,priority});else state.tasks.push({id:uid(),title,date,minutes,priority,done:false});save();resetTaskForm();renderPlanner();toast(existing?'Task updated':'Task added');});
}
function validDate(s){return typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&localISO(new Date(s+'T12:00:00'))===s;}
function downloadJSON(data,name){const blob=new Blob([JSON.stringify(data,null,2)],{type:'application/json'});const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download=`${name}-${todayISO()}.json`;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);toast('Export created');}
function validateBackup(data){
  if(data.version!==2||data.backup!==true||!data.state)throw Error('Invalid backup');const s=data.state;
  if(!Array.isArray(s.entries)||!Array.isArray(s.tasks)||s.entries.length>10000||s.tasks.length>10000)throw Error('Invalid data');
  const moods=['Happy','Motivated','Calm','Tired','Stressed','Overwhelmed','Anxious','Unmotivated'],workloads=['Light','Moderate','Heavy','Very Heavy'];
  const byDate=new Map();s.entries.forEach(e=>{if(e.isSample)return;if(!validDate(e.date)||e.date>todayISO()||![e.studyHours,e.sleepHours].every(n=>Number.isFinite(n)&&n>=0&&n<=24)||!Number.isInteger(e.stressLevel)||e.stressLevel<1||e.stressLevel>10||!moods.includes(e.emotion)||!workloads.includes(e.workload))throw Error('Invalid entry');byDate.set(e.date,{id:uid(),date:e.date,studyHours:e.studyHours,sleepHours:e.sleepHours,stressLevel:e.stressLevel,emotion:e.emotion,workload:e.workload,notes:typeof e.notes==='string'?e.notes.slice(0,1000):'',isSample:false});});
  const tasks=s.tasks.map(t=>{if(typeof t.title!=='string'||!t.title.trim()||!validDate(t.date)||!Number.isInteger(t.minutes)||t.minutes<5||t.minutes>600||!['normal','high'].includes(t.priority))throw Error('Invalid task');return {id:uid(),title:t.title.slice(0,100),date:t.date,minutes:t.minutes,priority:t.priority,done:t.done===true};});
  const checklist={};if(s.checklist&&typeof s.checklist==='object')Object.entries(s.checklist).forEach(([date,value])=>{if(validDate(date)&&value&&typeof value==='object')checklist[date]=Object.fromEntries(Object.entries(value).filter(([k,v])=>['sleep','breathe','break','connect','prioritize','water','pause','log'].includes(k)&&typeof v==='boolean'));});
  return {userName:typeof s.userName==='string'?s.userName.slice(0,40):'Student',entries:[...byDate.values()],tasks,checklist,notifications:[],isSample:false,v2Migrated:true};
}
