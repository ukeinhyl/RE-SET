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
  isSample: false
};

// Charts
const charts = {};

// ---------- Helpers ----------
function uid() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

function todayISO() {
  const d = new Date();
  return d.toISOString().slice(0, 10);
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
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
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

// ---------- Sample Data ----------
function generateSampleData() {
  const emotions = ['Happy', 'Motivated', 'Calm', 'Tired', 'Stressed', 'Overwhelmed', 'Anxious', 'Unmotivated'];
  const workloads = ['Light', 'Moderate', 'Heavy', 'Very Heavy'];
  const entries = [];
  const today = new Date();

  for (let i = 13; i >= 0; i--) {
    const d = new Date(today);
    d.setDate(d.getDate() - i);
    const iso = d.toISOString().slice(0, 10);
    const study = +(3 + Math.random() * 5).toFixed(1);
    const sleep = +(5.5 + Math.random() * 3.5).toFixed(1);
    const stress = Math.min(10, Math.max(1, Math.round(4 + Math.random() * 4 + (sleep < 6.5 ? 1.5 : 0))));
    const emotion = emotions[Math.floor(Math.random() * emotions.length)];
    const workload = workloads[Math.floor(Math.random() * workloads.length)];
    entries.push({
      id: uid(),
      date: iso,
      studyHours: study,
      sleepHours: sleep,
      stressLevel: stress,
      emotion,
      workload,
      notes: i === 0 ? 'Sample day — replace with your own entries.' : '',
      isSample: true
    });
  }
  return entries;
}

function ensureSampleIfEmpty() {
  if (state.entries.length === 0) {
    state.entries = generateSampleData();
    state.isSample = true;
    localStorage.setItem(SAMPLE_FLAG, '1');
    save();
  } else {
    state.isSample = state.entries.some(e => e.isSample);
  }
}

// ---------- Risk Engine ----------
function analyzeRisk(entries) {
  const recent = [...entries]
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, 7);

  if (recent.length === 0) {
    return {
      level: 'low',
      label: 'LOW RISK',
      summary: 'Not enough data yet. Log a few days to see your wellness indicator.',
      factors: {
        study: { status: 'ok', text: 'No data' },
        sleep: { status: 'ok', text: 'No data' },
        stress: { status: 'ok', text: 'No data' },
        emotion: { status: 'ok', text: 'No data' },
        workload: { status: 'ok', text: 'No data' }
      },
      alerts: [],
      score: 0
    };
  }

  const avgStudy = recent.reduce((s, e) => s + e.studyHours, 0) / recent.length;
  const avgSleep = recent.reduce((s, e) => s + e.sleepHours, 0) / recent.length;
  const avgStress = recent.reduce((s, e) => s + e.stressLevel, 0) / recent.length;
  const highStressDays = recent.filter(e => e.stressLevel >= 7).length;
  const lowSleepDays = recent.filter(e => e.sleepHours < 6.5).length;
  const highStudyDays = recent.filter(e => e.studyHours >= 7).length;
  const negEmotions = ['Tired', 'Stressed', 'Overwhelmed', 'Anxious', 'Unmotivated'];
  const negCount = recent.filter(e => negEmotions.includes(e.emotion)).length;
  const heavyWorkload = recent.filter(e => e.workload === 'Heavy' || e.workload === 'Very Heavy').length;

  let score = 0;
  const factors = {};
  const alerts = [];

  // Study
  if (avgStudy >= 8 || highStudyDays >= 4) {
    factors.study = { status: 'bad', text: 'Consistently high' };
    score += 2;
    alerts.push('You’ve been logging long study hours. Consider shorter, focused sessions with breaks.');
  } else if (avgStudy >= 6 || highStudyDays >= 2) {
    factors.study = { status: 'warn', text: 'Somewhat elevated' };
    score += 1;
  } else {
    factors.study = { status: 'ok', text: 'Manageable' };
  }

  // Sleep
  if (avgSleep < 6 || lowSleepDays >= 4) {
    factors.sleep = { status: 'bad', text: 'Often insufficient' };
    score += 2;
    alerts.push('You’ve been recording limited sleep. Try prioritizing a more consistent sleep schedule.');
  } else if (avgSleep < 7 || lowSleepDays >= 2) {
    factors.sleep = { status: 'warn', text: 'Could be better' };
    score += 1;
    alerts.push('Sleep has been a bit short on some nights. Even 30–60 extra minutes can help.');
  } else {
    factors.sleep = { status: 'ok', text: 'Generally sufficient' };
  }

  // Stress
  if (avgStress >= 7.5 || highStressDays >= 4) {
    factors.stress = { status: 'bad', text: 'Frequently high' };
    score += 2;
    alerts.push('Your stress levels have been consistently high. Consider taking time to rest and recharge.');
  } else if (avgStress >= 5.5 || highStressDays >= 2) {
    factors.stress = { status: 'warn', text: 'Moderately elevated' };
    score += 1;
  } else {
    factors.stress = { status: 'ok', text: 'Mostly manageable' };
  }

  // Emotion
  if (negCount >= 5) {
    factors.emotion = { status: 'bad', text: 'Often strained' };
    score += 2;
    alerts.push('You’ve often felt tired, stressed, or overwhelmed. Small recovery activities can help.');
  } else if (negCount >= 3) {
    factors.emotion = { status: 'warn', text: 'Mixed signals' };
    score += 1;
  } else {
    factors.emotion = { status: 'ok', text: 'Generally steady' };
  }

  // Workload
  if (heavyWorkload >= 5) {
    factors.workload = { status: 'bad', text: 'Often very heavy' };
    score += 2;
    alerts.push('Your academic workload appears heavy. Consider organizing tasks and taking regular breaks.');
  } else if (heavyWorkload >= 3) {
    factors.workload = { status: 'warn', text: 'Sometimes heavy' };
    score += 1;
  } else {
    factors.workload = { status: 'ok', text: 'Balanced overall' };
  }

  // Combined patterns
  if (avgStudy >= 6.5 && avgSleep < 6.5) {
    score += 1;
    alerts.push('High study hours combined with less sleep is a common burnout pattern. Try protecting rest time.');
  }

  let level, label, summary;
  if (score >= 6) {
    level = 'high';
    label = 'HIGH RISK';
    summary = 'Recent records show several concerning patterns that may indicate elevated academic strain. This is an informational wellness indicator only — not a medical diagnosis. Consider recovery activities and talking to someone you trust.';
  } else if (score >= 3) {
    level = 'moderate';
    label = 'MODERATE RISK';
    summary = 'You’re showing some potentially concerning academic patterns. Improving study–rest balance and stress recovery could help. This is not a medical diagnosis.';
  } else {
    level = 'low';
    label = 'LOW RISK';
    summary = 'Your recent habits generally look manageable, with reasonable stress and recovery. Keep balancing study and rest. This is an informational wellness indicator only.';
  }

  return { level, label, summary, factors, alerts, score, avgStudy, avgSleep, avgStress };
}

// ---------- Recovery Recommendations ----------
function buildRecoveryPlan(analysis, entries) {
  const items = [];
  const goals = [];

  const recent = [...entries].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 7);
  const avgSleep = recent.length ? recent.reduce((s, e) => s + e.sleepHours, 0) / recent.length : 7;
  const avgStudy = recent.length ? recent.reduce((s, e) => s + e.studyHours, 0) / recent.length : 4;
  const avgStress = recent.length ? recent.reduce((s, e) => s + e.stressLevel, 0) / recent.length : 4;

  if (avgSleep < 7) {
    items.push({
      icon: '😴',
      title: 'Protect your sleep window',
      desc: 'Aim for a consistent bedtime and wake time. Reduce late-night studying when possible.',
      duration: 'Ongoing · target 7–9 hrs'
    });
    goals.push({ id: 'sleep', label: 'Get at least 7 hours of sleep tonight' });
  }

  if (avgStress >= 6) {
    items.push({
      icon: '🌬️',
      title: 'Short breathing or calm break',
      desc: 'Try a 2–5 minute breathing exercise when stress rises. The Wellness Corner has a guided version.',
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

  goals.push({ id: 'log', label: 'Log today’s entry in the Daily Tracker' });

  return { items, goals };
}

// ---------- Notifications ----------
function refreshNotifications(analysis) {
  const existing = new Set(state.notifications.map(n => n.text));
  const newOnes = [];

  (analysis.alerts || []).forEach(text => {
    if (!existing.has(text)) {
      newOnes.push({
        id: uid(),
        text,
        time: new Date().toISOString(),
        read: false
      });
    }
  });

  if (newOnes.length) {
    state.notifications = [...newOnes, ...state.notifications].slice(0, 20);
    save();
  }
  renderNotifications();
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
    list.innerHTML = '<p class="empty-state">No new alerts. You’re doing great — keep tracking!</p>';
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
  localStorage.setItem(THEME_KEY, isDark ? 'dark' : 'light');
  const lightBtn = document.getElementById('themeLight');
  const darkBtn = document.getElementById('themeDark');
  if (lightBtn) lightBtn.classList.toggle('active', !isDark);
  if (darkBtn) darkBtn.classList.toggle('active', isDark);
}

function loadTheme() {
  const saved = localStorage.getItem(THEME_KEY);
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
  let list = [...state.entries].sort((a, b) => a.date.localeCompare(b.date));
  if (rangeDays && rangeDays !== 'all') {
    const cutoff = new Date();
    cutoff.setDate(cutoff.getDate() - Number(rangeDays));
    const cutISO = cutoff.toISOString().slice(0, 10);
    list = list.filter(e => e.date >= cutISO);
  }
  return list;
}

function renderDashCharts() {
  const recent = getSortedEntries(7);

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

function renderRiskHistoryChart(analysis) {
  destroyChart('riskHistory');
  // Approximate risk score per day from last 14 entries
  const recent = [...state.entries].sort((a, b) => a.date.localeCompare(b.date)).slice(-14);
  if (recent.length === 0) return;

  const scores = recent.map(e => {
    let s = 0;
    if (e.studyHours >= 7) s += 1;
    if (e.sleepHours < 6.5) s += 1;
    if (e.stressLevel >= 7) s += 1.5;
    if (['Overwhelmed', 'Anxious', 'Stressed', 'Unmotivated'].includes(e.emotion)) s += 1;
    if (e.workload === 'Very Heavy') s += 1;
    else if (e.workload === 'Heavy') s += 0.5;
    return Math.min(10, s * 2);
  });

  charts.riskHistory = new Chart(document.getElementById('riskHistoryChart'), {
    type: 'line',
    data: {
      labels: recent.map(e => shortDate(e.date)),
      datasets: [{
        label: 'Daily strain indicator (approx.)',
        data: scores,
        borderColor: '#8ba3b8',
        backgroundColor: 'rgba(139,163,184,0.15)',
        fill: true,
        tension: 0.35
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
    document.getElementById('statStressLabel').textContent = stressLabel(latest.stressLevel);
  } else {
    document.getElementById('statStress').textContent = '—';
    document.getElementById('statStressLabel').textContent = '—';
  }

  document.getElementById('statEntries').textContent = state.entries.filter(e => !e.isSample).length || state.entries.length;

  // Risk pill
  const pill = document.getElementById('dashRiskPill');
  pill.className = 'risk-pill ' + analysis.level;
  document.getElementById('dashRiskLabel').textContent = analysis.label.replace(' RISK', '') + ' Risk';

  // Sample banner
  const banner = document.getElementById('sampleBanner');
  banner.hidden = !state.isSample;

  // Today snapshot
  const today = todayISO();
  const todayEntry = state.entries.find(e => e.date === today && !e.isSample) ||
    state.entries.find(e => e.date === today);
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
      ${todayEntry.notes ? `<p class="entry-notes" style="margin-top:0.75rem">“${escapeHtml(todayEntry.notes)}”</p>` : ''}
    `;
  } else {
    snap.innerHTML = '<p class="empty-state">No entry for today yet. Head to Daily Tracker to log how you’re doing.</p>';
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
    alertsEl.innerHTML = '<p class="empty-state">No concerning patterns detected right now. Nice work staying balanced!</p>';
  }

  renderRiskHistoryChart(analysis);
}

function updateRecoveryPage() {
  const analysis = analyzeRisk(state.entries);
  const plan = buildRecoveryPlan(analysis, state.entries);

  document.getElementById('recoveryMessage').textContent =
    state.entries.length < 3
      ? 'Log a few days of data so we can tailor recovery ideas for you. Meanwhile, try the general suggestions below.'
      : `Based on your recent patterns (${analysis.label.toLowerCase()}), here are flexible recovery ideas. Adjust them to fit your schedule.`;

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
    <div class="entry-item" data-id="${e.id}">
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
        <button type="button" class="edit-btn" data-id="${e.id}">Edit</button>
        <button type="button" class="del del-btn" data-id="${e.id}">Delete</button>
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
  document.getElementById('userGoal').value = state.studyGoal || 4;
}

// ---------- Form / CRUD ----------
function getSelectedChip(groupId) {
  const selected = document.querySelector(`#${groupId} .chip.selected`);
  return selected ? selected.dataset.value : '';
}

function setChip(groupId, value) {
  document.querySelectorAll(`#${groupId} .chip`).forEach(c => {
    c.classList.toggle('selected', c.dataset.value === value);
  });
  const hidden = groupId === 'emotionGroup' ? 'emotion' : 'workload';
  document.getElementById(hidden).value = value || '';
}

function resetForm() {
  document.getElementById('entryForm').reset();
  document.getElementById('editId').value = '';
  document.getElementById('entryDate').value = todayISO();
  document.getElementById('stressLevel').value = 5;
  document.getElementById('stressDisplay').textContent = '5';
  document.getElementById('emotion').value = '';
  document.getElementById('workload').value = '';
  document.querySelectorAll('#emotionGroup .chip, #workloadGroup .chip').forEach(c => c.classList.remove('selected'));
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

  if (editId) {
    const idx = state.entries.findIndex(x => x.id === editId);
    if (idx >= 0) {
      state.entries[idx] = { ...state.entries[idx], ...payload, isSample: false };
    }
    toast('Entry updated');
  } else {
    // Replace same-date entry if exists (prefer real over sample)
    const existing = state.entries.findIndex(x => x.date === payload.date);
    if (existing >= 0) {
      state.entries[existing] = { ...state.entries[existing], ...payload, id: state.entries[existing].id, isSample: false };
      toast('Entry for this date updated');
    } else {
      state.entries.push({ id: uid(), ...payload });
      toast('Entry saved');
    }
  }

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
    dashboard: 'Dashboard',
    tracker: 'Daily Tracker',
    risk: 'Risk Monitor',
    recovery: 'Recovery Planner',
    progress: 'Progress',
    wellness: 'Wellness Corner',
    settings: 'Settings'
  };
  document.getElementById('pageTitle').textContent = titles[page] || 'RE:SET';

  // Close mobile sidebar + notifications
  document.getElementById('sidebar').classList.remove('open');
  document.getElementById('overlay').classList.remove('show');
  closeNotifPanel();

  // Page-specific refresh
  if (page === 'dashboard') updateDashboard();
  if (page === 'tracker') renderEntriesList();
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
  { name: 'hold', text: 'Hold…', duration: 4000 },
  { name: 'exhale', text: 'Breathe out…', duration: 4000 },
  { name: 'rest', text: 'Rest…', duration: 4000 }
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

function startTimer() {
  if (timerInterval) return;
  document.getElementById('timerStart').textContent = 'Pause';
  timerInterval = setInterval(() => {
    if (timerSeconds <= 0) {
      clearInterval(timerInterval);
      timerInterval = null;
      document.getElementById('timerStart').textContent = 'Start Timer';
      toast('Break time is up! Ready to refocus?');
      return;
    }
    timerSeconds--;
    updateTimerDisplay();
  }, 1000);
}

function pauseTimer() {
  clearInterval(timerInterval);
  timerInterval = null;
  document.getElementById('timerStart').textContent = 'Start Timer';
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
  updateDashboard();
  renderEntriesList();
  renderNotifications();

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
    save();
    renderNotifications();
    toast('Alerts cleared');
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
      document.querySelectorAll('#emotionGroup .chip').forEach(c => c.classList.remove('selected'));
      chip.classList.add('selected');
      document.getElementById('emotion').value = chip.dataset.value;
    });
  });
  document.querySelectorAll('#workloadGroup .chip').forEach(chip => {
    chip.addEventListener('click', () => {
      document.querySelectorAll('#workloadGroup .chip').forEach(c => c.classList.remove('selected'));
      chip.classList.add('selected');
      document.getElementById('workload').value = chip.dataset.value;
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
    state.studyGoal = parseFloat(document.getElementById('userGoal').value) || 4;
    save();
    updateUserUI();
    updateGreeting();
    toast('Preferences saved');
  });

  document.getElementById('exportData').addEventListener('click', () => {
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `reset-data-${todayISO()}.json`;
    a.click();
    URL.revokeObjectURL(url);
    toast('Data exported');
  });

  document.getElementById('clearAllData').addEventListener('click', () => {
    if (!confirm('This will permanently delete all your entries, preferences, and checklist progress on this device. Continue?')) return;
    state = {
      userName: 'Student',
      studyGoal: 4,
      entries: [],
      notifications: [],
      checklist: {},
      isSample: false
    };
    localStorage.removeItem(STORAGE_KEY);
    localStorage.removeItem(SAMPLE_FLAG);
    ensureSampleIfEmpty();
    updateUserUI();
    resetForm();
    updateDashboard();
    renderEntriesList();
    toast('All data cleared. Sample data loaded for exploration.');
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
