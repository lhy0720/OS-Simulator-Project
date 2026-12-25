/* =========================================================
   Task 1: CPU Scheduling Simulator Engine & UI Controller
   Algorithms: FCFS, SJF (Non-preemptive), Round Robin (RR)
   ========================================================= */

const PALETTE = [
  "#2563eb", "#0d9488", "#d97706", "#7c3aed",
  "#e11d48", "#0284c7", "#059669", "#ea580c"
];

const PRESETS = {
  convoy: {
    name: "護衛效應 (Convoy Effect)",
    algo: "FCFS",
    quantum: 2,
    processes: [
      { id: "P1", at: 0, bt: 20 },
      { id: "P2", at: 0, bt: 2 },
      { id: "P3", at: 0, bt: 2 },
      { id: "P4", at: 0, bt: 2 }
    ]
  },
  idle: {
    name: "交錯到達＋CPU 閒置",
    algo: "SJF",
    quantum: 2,
    processes: [
      { id: "P1", at: 0, bt: 5 },
      { id: "P2", at: 1, bt: 6 },
      { id: "P3", at: 2, bt: 2 },
      { id: "P4", at: 16, bt: 2 }
    ]
  },
  quantum: {
    name: "RR 時間片權衡",
    algo: "RR",
    quantum: 2,
    processes: [
      { id: "P1", at: 0, bt: 6 },
      { id: "P2", at: 0, bt: 4 },
      { id: "P3", at: 0, bt: 2 },
      { id: "P4", at: 0, bt: 8 }
    ]
  }
};

const ALGO_INFO = {
  FCFS: "<strong>FCFS（先到先服務）</strong>：依照 Arrival Time 順序排進 Ready Queue，先到先執行且不可搶先。實作最簡單，但若大程序先到達，會造成後續小程序排隊乾等（<strong>護衛效應 Convoy Effect</strong>）。",
  SJF: "<strong>SJF（非搶先最短工作優先）</strong>：每當 CPU 空閒時，從目前 Ready Queue 中挑選 <strong>Burst Time 最短</strong> 的程序執行到結束（平手時以先到達者優先）。可顯著降低平均等待時間。",
  RR: "<strong>RR（時間輪轉法）</strong>：為每個程序分配固定長度的 <strong>Time Quantum（時間片）</strong>。時間一到若尚未完成，會被強制搶先並放回 Ready Queue 尾端，兼顧公平性與短反應時間。"
};

// Application State
let processes = PRESETS.convoy.processes.map((p, i) => ({ ...p, color: PALETTE[i % PALETTE.length] }));
let currentAlgo = "FCFS";
let timeQuantum = 2;
let simResult = null;
let currentStep = 0;
let playTimer = null;

// DOM References
const procTbody = document.getElementById("proc-tbody");
const inputError = document.getElementById("input-error");
const algoTabs = document.querySelectorAll(".algo-tab");
const quantumBox = document.getElementById("quantum-box");
const quantumRange = document.getElementById("quantum-range");
const quantumNum = document.getElementById("quantum-num");
const quantumHint = document.getElementById("quantum-hint");
const algoExplain = document.getElementById("algo-explain");

const narratorTime = document.getElementById("narrator-time");
const narratorText = document.getElementById("narrator-text");
const timelineStatus = document.getElementById("timeline-status");
const timeScrubber = document.getElementById("time-scrubber");
const btnPlay = document.getElementById("btn-play");
const btnPrev = document.getElementById("btn-prev");
const btnNext = document.getElementById("btn-next");
const speedSelect = document.getElementById("speed-select");

const zoneFuture = document.getElementById("zone-future");
const zoneReady = document.getElementById("zone-ready");
const zoneCpu = document.getElementById("zone-cpu");
const zoneDone = document.getElementById("zone-done");
const cntFuture = document.getElementById("cnt-future");
const cntReady = document.getElementById("cnt-ready");
const cntDone = document.getElementById("cnt-done");
const cpuBadge = document.getElementById("cpu-badge");

const ganttTrack = document.getElementById("gantt-track");
const ganttTicks = document.getElementById("gantt-ticks");
const metricsGrid = document.getElementById("metrics-grid");
const resultTbody = document.getElementById("result-tbody");

const comparePanel = document.getElementById("compare-panel");
const compareInsight = document.getElementById("compare-insight");
const compareBody = document.getElementById("compare-body");

/* =========================================================
   Core Scheduling Simulation Engine (Tick-by-Tick)
   Generates exact Gantt segments, metrics, and per-tick snapshots
   ========================================================= */
function simulate(rawProcs, algo, quantum = 2) {
  const procs = rawProcs.map((p, idx) => ({
    id: p.id,
    at: Number(p.at),
    bt: Number(p.bt),
    rem: Number(p.bt),
    color: p.color || PALETTE[idx % PALETTE.length],
    order: idx,
    start: null,
    ct: null
  }));

  const n = procs.length;
  const readyQueue = [];
  const arrivedSet = new Set();
  const completed = [];
  const snapshots = []; // snapshots[t] describes state during [t, t+1), plus final snapshot at totalTime
  const rawTicks = [];  // per-tick running proc id or "IDLE"

  let t = 0;
  let running = null;
  let qUsed = 0;
  let contextSwitches = 0;
  let lastNonIdleId = null;

  // Helper: enqueue newly arrived processes at time t (in input order)
  function enqueueArrivals(now) {
    const newly = [];
    for (const p of procs) {
      if (p.at <= now && !arrivedSet.has(p.id)) {
        arrivedSet.add(p.id);
        readyQueue.push(p);
        newly.push(p.id);
      }
    }
    return newly;
  }

  // Pick next process from readyQueue according to algo
  function pickNext() {
    if (readyQueue.length === 0) return null;
    if (algo === "FCFS" || algo === "RR") {
      return readyQueue.shift();
    }
    if (algo === "SJF") {
      // Non-preemptive SJF: shortest BT, tie-break by AT then original order
      let bestIdx = 0;
      for (let i = 1; i < readyQueue.length; i++) {
        const a = readyQueue[i];
        const b = readyQueue[bestIdx];
        if (
          a.bt < b.bt ||
          (a.bt === b.bt && a.at < b.at) ||
          (a.bt === b.bt && a.at === b.at && a.order < b.order)
        ) {
          bestIdx = i;
        }
      }
      return readyQueue.splice(bestIdx, 1)[0];
    }
    return readyQueue.shift();
  }

  // Safety guard against huge inputs
  const MAX_TICKS = 5000;

  while (completed.length < n && t < MAX_TICKS) {
    const events = [];

    // 1. Enqueue arrivals at time t BEFORE re-enqueuing preempted RR process
    const newlyArrived = enqueueArrivals(t);
    if (newlyArrived.length > 0) {
      events.push(`${newlyArrived.join("、")} 到達並進入 Ready Queue`);
    }

    // 2. Check if currently running process finished or hit RR quantum at tick boundary t
    if (running !== null) {
      if (running.rem === 0) {
        running.ct = t;
        completed.push(running);
        events.push(`<strong>${running.id}</strong> 執行完畢 (CT = ${t})`);
        running = null;
        qUsed = 0;
      } else if (algo === "RR" && qUsed >= quantum) {
        if (readyQueue.length > 0) {
          events.push(`<strong>${running.id}</strong> 用完 Time Quantum (${quantum})，尚餘 ${running.rem}，退回 Ready Queue 尾端`);
          readyQueue.push(running);
          running = null;
          qUsed = 0;
        } else {
          events.push(`<strong>${running.id}</strong> 用完 Time Quantum (${quantum})，但 Ready Queue 無其他等待程序，直接續跑新時間片`);
          qUsed = 0;
        }
      }
    }

    // All done?
    if (completed.length === n) break;

    // 3. Dispatch next process if CPU is free
    let pickedReason = "";
    if (running === null) {
      const nextProc = pickNext();
      if (nextProc !== null) {
        if (lastNonIdleId !== null && lastNonIdleId !== nextProc.id) {
          contextSwitches++;
        }
        running = nextProc;
        lastNonIdleId = running.id;
        qUsed = 0;
        if (running.start === null) running.start = t;

        if (algo === "FCFS") {
          pickedReason = `依 FCFS 規則，挑選最早到達的 <strong>${running.id}</strong> 進入 CPU`;
        } else if (algo === "SJF") {
          pickedReason = `依非搶先 SJF 規則，從 Ready Queue 挑選 Burst Time 最短 (${running.bt}) 的 <strong>${running.id}</strong> 進入 CPU`;
        } else {
          pickedReason = `依 RR 規則，從 Ready Queue 隊頭取出 <strong>${running.id}</strong> 執行（配給 Quantum = ${quantum}）`;
        }
        events.push(pickedReason);
      } else {
        events.push("目前 Ready Queue 為空，CPU 處於 <strong>IDLE（閒置）</strong> 等待下一個程序到達");
      }
    } else if (events.length === 0) {
      if (algo === "RR") {
        events.push(`<strong>${running.id}</strong> 持續執行中（剩餘 Burst = ${running.rem}，本輪 Quantum 已用 ${qUsed}/${quantum}）`);
      } else {
        events.push(`<strong>${running.id}</strong> 持續執行中（非搶先模式，尚餘 Burst = ${running.rem}）`);
      }
    }

    // Sort visual display of Ready Queue for SJF so user sees who is shortest next
    const readyDisplay = readyQueue.map(p => ({ id: p.id, at: p.at, bt: p.bt, rem: p.rem, color: p.color }));
    if (algo === "SJF") {
      readyDisplay.sort((a, b) => a.bt - b.bt || a.at - b.at);
    }

    const futureDisplay = procs
      .filter(p => !arrivedSet.has(p.id))
      .sort((a, b) => a.at - b.at || a.order - b.order)
      .map(p => ({ id: p.id, at: p.at, bt: p.bt, rem: p.rem, color: p.color }));

    const doneDisplay = completed.map(p => ({ id: p.id, ct: p.ct, color: p.color }));

    snapshots.push({
      t,
      running: running
        ? { id: running.id, remBefore: running.rem, bt: running.bt, color: running.color, qUsed, quantum }
        : null,
      ready: readyDisplay,
      future: futureDisplay,
      done: doneDisplay,
      message: events.join("；") + "。"
    });

    // 4. Advance 1 time unit
    if (running !== null) {
      rawTicks.push({ id: running.id, color: running.color });
      running.rem -= 1;
      qUsed += 1;
    } else {
      rawTicks.push({ id: "IDLE", color: null });
    }
    t += 1;
  }

  // Final snapshot at t = totalTime (all completed)
  snapshots.push({
    t,
    running: null,
    ready: [],
    future: [],
    done: completed.map(p => ({ id: p.id, ct: p.ct, color: p.color })),
    message: `🎉 所有 ${n} 個程序皆已執行完畢（總耗時 ${t} 單位時間）！可點擊上方甘特圖任意區塊回顧決策過程。`
  });

  // Merge consecutive rawTicks into Gantt segments
  const segments = [];
  for (let i = 0; i < rawTicks.length; i++) {
    const cur = rawTicks[i];
    if (segments.length > 0 && segments[segments.length - 1].id === cur.id) {
      segments[segments.length - 1].end = i + 1;
    } else {
      segments.push({ id: cur.id, color: cur.color, start: i, end: i + 1 });
    }
  }

  // Compute per-process metrics
  const rows = procs.map(p => {
    const tat = p.ct - p.at;
    const wt = tat - p.bt;
    const rt = p.start - p.at;
    return {
      id: p.id,
      color: p.color,
      at: p.at,
      bt: p.bt,
      start: p.start,
      ct: p.ct,
      tat,
      wt,
      rt
    };
  });

  const totalTime = t;
  const busyTime = rawTicks.filter(x => x.id !== "IDLE").length;
  const avgWT = rows.reduce((s, r) => s + r.wt, 0) / n;
  const avgTAT = rows.reduce((s, r) => s + r.tat, 0) / n;
  const avgRT = rows.reduce((s, r) => s + r.rt, 0) / n;
  const cpuUtil = totalTime > 0 ? (busyTime / totalTime) * 100 : 0;

  return {
    algo,
    quantum,
    totalTime,
    segments,
    snapshots,
    rows,
    avgWT,
    avgTAT,
    avgRT,
    cpuUtil,
    contextSwitches
  };
}

/* =========================================================
   UI Rendering Functions
   ========================================================= */
function renderProcessTable() {
  procTbody.innerHTML = "";
  processes.forEach((p, idx) => {
    const tr = document.createElement("tr");
    tr.innerHTML = `
      <td>
        <span class="proc-dot" style="background:${p.color}"></span>
        <strong>${p.id}</strong>
      </td>
      <td>
        <input type="number" class="input-num" min="0" max="200" value="${p.at}" data-idx="${idx}" data-field="at" aria-label="${p.id} Arrival Time">
      </td>
      <td>
        <input type="number" class="input-num" min="1" max="100" value="${p.bt}" data-idx="${idx}" data-field="bt" aria-label="${p.id} Burst Time">
      </td>
      <td>
        <button class="btn btn-danger-ghost" data-del="${idx}" ${processes.length <= 1 ? "disabled" : ""}>刪除</button>
      </td>
    `;
    procTbody.appendChild(tr);
  });

  procTbody.querySelectorAll("input").forEach(inp => {
    inp.addEventListener("change", (e) => {
      const idx = Number(e.target.dataset.idx);
      const field = e.target.dataset.field;
      let val = parseInt(e.target.value, 10);
      if (isNaN(val)) val = field === "bt" ? 1 : 0;
      if (field === "at" && val < 0) val = 0;
      if (field === "bt" && val < 1) val = 1;
      if (field === "bt" && val > 100) val = 100;
      e.target.value = val;
      processes[idx][field] = val;
      runSimulation(false);
    });
  });

  procTbody.querySelectorAll("[data-del]").forEach(btn => {
    btn.addEventListener("click", (e) => {
      if (processes.length <= 1) return;
      const idx = Number(e.target.dataset.del);
      processes.splice(idx, 1);
      renderProcessTable();
      runSimulation(false);
    });
  });
}

function updateAlgoUI() {
  algoTabs.forEach(tab => {
    tab.classList.toggle("active", tab.dataset.algo === currentAlgo);
  });
  quantumBox.style.display = currentAlgo === "RR" ? "block" : "none";
  algoExplain.innerHTML = ALGO_INFO[currentAlgo];
  updateQuantumHint();
}

function updateQuantumHint() {
  if (currentAlgo !== "RR") return;
  const maxBt = Math.max(...processes.map(p => p.bt));
  if (timeQuantum === 1) {
    quantumHint.innerHTML = "⚡ <strong>Quantum = 1</strong>：反應最快，但 Context Switch 切換最頻繁！";
  } else if (timeQuantum >= maxBt) {
    quantumHint.innerHTML = `🐢 <strong>Quantum (${timeQuantum}) ≥ 最大 Burst Time (${maxBt})</strong>：所有程序都能一次跑完，此時 RR 已退化成 <strong>FCFS</strong>！`;
  } else {
    quantumHint.innerHTML = `⚖️ <strong>Quantum = ${timeQuantum}</strong>：介於 1 與最大 Burst (${maxBt}) 之間，平衡反應速度與切換成本。`;
  }
}

function renderGantt() {
  const { segments, totalTime } = simResult;
  ganttTrack.innerHTML = "";
  ganttTicks.innerHTML = "";

  const minWidth = Math.max(540, totalTime * 28);
  ganttTrack.style.minWidth = `${minWidth}px`;
  ganttTicks.style.minWidth = `${minWidth}px`;

  segments.forEach((seg, i) => {
    const dur = seg.end - seg.start;
    const pct = (dur / totalTime) * 100;

    const block = document.createElement("div");
    block.className = "gantt-block" + (seg.id === "IDLE" ? " idle" : "");
    block.style.width = `${pct}%`;
    if (seg.color) block.style.background = seg.color;
    block.dataset.start = seg.start;
    block.dataset.end = seg.end;
    block.title = `${seg.id}: t = ${seg.start} → ${seg.end} (耗時 ${dur})`;
    block.innerHTML = `<span>${seg.id}</span><small>${dur}</small>`;
    block.addEventListener("click", () => {
      stopPlay();
      currentStep = seg.start;
      renderStep();
    });
    ganttTrack.appendChild(block);

    const tickCell = document.createElement("div");
    tickCell.className = "gantt-tick-cell";
    tickCell.style.width = `${pct}%`;
    tickCell.innerHTML = `<span class="gantt-tick-start">${seg.start}</span>` +
      (i === segments.length - 1 ? `<span class="gantt-tick-end">${seg.end}</span>` : "");
    ganttTicks.appendChild(tickCell);
  });
}

function renderMetrics() {
  const r = simResult;
  metricsGrid.innerHTML = `
    <div class="metric-card" style="border-left:4px solid var(--primary);">
      <div class="metric-label">平均等待時間 (Avg WT)</div>
      <div class="metric-val">${r.avgWT.toFixed(2)}</div>
      <div class="metric-sub">越低代表排隊等待越少</div>
    </div>
    <div class="metric-card" style="border-left:4px solid var(--teal);">
      <div class="metric-label">平均周轉時間 (Avg TAT)</div>
      <div class="metric-val">${r.avgTAT.toFixed(2)}</div>
      <div class="metric-sub">到達至完成的平均時間</div>
    </div>
    <div class="metric-card" style="border-left:4px solid var(--purple);">
      <div class="metric-label">平均反應時間 (Avg RT)</div>
      <div class="metric-val">${r.avgRT.toFixed(2)}</div>
      <div class="metric-sub">首次輪到 CPU 的平均等待</div>
    </div>
    <div class="metric-card" style="border-left:4px solid var(--amber);">
      <div class="metric-label">Context Switches</div>
      <div class="metric-val">${r.contextSwitches}</div>
      <div class="metric-sub">程序切換次數 · CPU 利用率 ${r.cpuUtil.toFixed(1)}%</div>
    </div>
  `;

  resultTbody.innerHTML = r.rows.map(row => `
    <tr>
      <td><span class="proc-dot" style="background:${row.color}"></span><strong>${row.id}</strong></td>
      <td>${row.at}</td>
      <td>${row.bt}</td>
      <td>${row.start}</td>
      <td>${row.ct}</td>
      <td>${row.tat}</td>
      <td><strong>${row.wt}</strong></td>
      <td>${row.rt}</td>
    </tr>
  `).join("");
}

function renderStep() {
  const snap = simResult.snapshots[currentStep];
  const total = simResult.totalTime;

  timelineStatus.textContent = `t = ${snap.t} / ${total}`;
  narratorTime.textContent = `t = ${snap.t}`;
  narratorText.innerHTML = snap.message;
  timeScrubber.value = currentStep;
  btnPrev.disabled = currentStep <= 0;
  btnNext.disabled = currentStep >= total;

  // Future zone
  cntFuture.textContent = snap.future.length;
  zoneFuture.innerHTML = snap.future.length
    ? snap.future.map(p => `<div class="proc-chip muted">${p.id}<small>AT:${p.at} BT:${p.bt}</small></div>`).join("")
    : `<span style="font-size:12.5px;color:#94a3b8;">無</span>`;

  // Ready Queue zone
  cntReady.textContent = snap.ready.length;
  zoneReady.innerHTML = snap.ready.length
    ? snap.ready.map((p, i) => `
        <div class="proc-chip" style="background:${p.color}">
          ${i === 0 ? "★ " : ""}${p.id}
          <small>剩:${p.rem} (AT:${p.at})</small>
        </div>
      `).join("")
    : `<span style="font-size:12.5px;color:#94a3b8;">目前無排隊程序</span>`;

  // CPU zone
  if (snap.running) {
    const run = snap.running;
    cpuBadge.textContent = "RUNNING";
    cpuBadge.style.color = "var(--emerald)";
    const qHtml = currentAlgo === "RR"
      ? `<div class="q-meter">本輪 Quantum 進度：${run.qUsed + 1} / ${run.quantum}
           <div class="q-bar"><div class="q-bar-fill" style="width:${((run.qUsed + 1) / run.quantum) * 100}%"></div></div>
         </div>`
      : `<div class="q-meter">總 Burst：${run.bt} → 本秒結束後剩餘：${run.remBefore - 1}</div>`;
    zoneCpu.innerHTML = `
      <div class="cpu-active-card" style="background:${run.color}">
        <span>${run.id}</span>
        <span style="font-size:13px;font-weight:600;">剩餘 ${run.remBefore}</span>
      </div>
      ${qHtml}
    `;
  } else {
    cpuBadge.textContent = currentStep === total ? "DONE" : "IDLE";
    cpuBadge.style.color = "#64748b";
    zoneCpu.innerHTML = `<div class="cpu-idle-card">${currentStep === total ? "全部執行完成" : "CPU 閒置中 (IDLE)"}</div>`;
  }

  // Done zone
  cntDone.textContent = snap.done.length;
  zoneDone.innerHTML = snap.done.length
    ? snap.done.map(p => `<div class="proc-chip" style="background:${p.color};opacity:0.82;">${p.id}<small>CT:${p.ct}</small></div>`).join("")
    : `<span style="font-size:12.5px;color:#94a3b8;">尚無</span>`;

  // Highlight Gantt blocks
  ganttTrack.querySelectorAll(".gantt-block").forEach(b => {
    const s = Number(b.dataset.start);
    const e = Number(b.dataset.end);
    b.classList.remove("current", "future");
    if (currentStep < total) {
      if (currentStep >= s && currentStep < e) {
        b.classList.add("current");
      } else if (s > currentStep) {
        b.classList.add("future");
      }
    }
  });
}

function renderComparison() {
  if (!comparePanel.classList.contains("open")) return;
  const results = [
    { label: "FCFS（先到先服務）", res: simulate(processes, "FCFS", timeQuantum) },
    { label: "SJF（非搶先最短工作優先）", res: simulate(processes, "SJF", timeQuantum) },
    { label: `RR（時間輪轉，Q = ${timeQuantum}）`, res: simulate(processes, "RR", timeQuantum) }
  ];

  const minWT = Math.min(...results.map(x => x.res.avgWT));
  const winners = results.filter(x => Math.abs(x.res.avgWT - minWT) < 1e-9).map(x => x.label);

  const fcfsWT = results[0].res.avgWT;
  const sjfWT = results[1].res.avgWT;
  let insight = `<strong>🏆 平均等待時間最低：${winners.join("、")}（Avg WT = ${minWT.toFixed(2)}）</strong>。`;
  if (fcfsWT - sjfWT >= 2) {
    insight += ` 觀察到 FCFS 的 Avg WT (${fcfsWT.toFixed(2)}) 明顯高於 SJF (${sjfWT.toFixed(2)})，這正是長程序排在前面擋住短程序的 <strong>護衛效應 (Convoy Effect)</strong>！`;
  } else {
    insight += ` 你可以試著調整 RR 的 Time Quantum（目前 Q = ${timeQuantum}），觀察 RR 在平均等待時間、反應時間與 Context Switch 次數之間的取捨。`;
  }
  compareInsight.innerHTML = insight;

  compareBody.innerHTML = results.map(item => {
    const r = item.res;
    const isWin = Math.abs(r.avgWT - minWT) < 1e-9;
    const segsHtml = r.segments.map(seg => {
      const w = ((seg.end - seg.start) / r.totalTime) * 100;
      const cls = seg.id === "IDLE" ? "mini-seg idle" : "mini-seg";
      const bg = seg.color ? `background:${seg.color};` : "";
      return `<div class="${cls}" style="width:${w}%;${bg}" title="${seg.id}: ${seg.start}→${seg.end}">${seg.id}</div>`;
    }).join("");

    return `
      <div class="compare-row ${isWin ? "winner" : ""}">
        <div class="compare-head">
          <strong>${item.label} ${isWin ? '<span class="badge badge-green">最低 Avg WT</span>' : ""}</strong>
          <div style="font-size:13.5px;display:flex;gap:14px;flex-wrap:wrap;">
            <span>Avg WT: <strong>${r.avgWT.toFixed(2)}</strong></span>
            <span>Avg TAT: <strong>${r.avgTAT.toFixed(2)}</strong></span>
            <span>Avg RT: <strong>${r.avgRT.toFixed(2)}</strong></span>
            <span>Context Switches: <strong>${r.contextSwitches}</strong></span>
          </div>
        </div>
        <div class="mini-gantt">${segsHtml}</div>
      </div>
    `;
  }).join("");
}

/* =========================================================
   Playback & Event Handlers
   ========================================================= */
function stopPlay() {
  if (playTimer) {
    clearInterval(playTimer);
    playTimer = null;
  }
  btnPlay.textContent = "▶ 自動播放";
}

function togglePlay() {
  if (playTimer) {
    stopPlay();
    return;
  }
  if (currentStep >= simResult.totalTime) {
    currentStep = 0;
    renderStep();
  }
  btnPlay.textContent = "⏸ 暫停播放";
  const delay = Number(speedSelect.value);
  playTimer = setInterval(() => {
    if (currentStep < simResult.totalTime) {
      currentStep++;
      renderStep();
    } else {
      stopPlay();
    }
  }, delay);
}

function runSimulation(resetToZero = true) {
  stopPlay();
  if (processes.length === 0) {
    inputError.textContent = "請至少保留一個程序。";
    inputError.style.display = "block";
    return;
  }
  inputError.style.display = "none";

  simResult = simulate(processes, currentAlgo, timeQuantum);
  timeScrubber.max = simResult.totalTime;
  currentStep = resetToZero ? 0 : Math.min(currentStep, simResult.totalTime);

  updateQuantumHint();
  renderGantt();
  renderMetrics();
  renderStep();
  renderComparison();
}

// Wire up events
algoTabs.forEach(tab => {
  tab.addEventListener("click", () => {
    currentAlgo = tab.dataset.algo;
    updateAlgoUI();
    runSimulation(true);
  });
});

function setQuantum(val) {
  let q = parseInt(val, 10);
  if (isNaN(q) || q < 1) q = 1;
  if (q > 50) q = 50;
  timeQuantum = q;
  quantumNum.value = q;
  quantumRange.value = Math.min(10, q);
  runSimulation(true);
}
quantumRange.addEventListener("input", e => setQuantum(e.target.value));
quantumNum.addEventListener("change", e => setQuantum(e.target.value));

document.getElementById("btn-add-proc").addEventListener("click", () => {
  if (processes.length >= 8) {
    inputError.textContent = "為維持視覺化清晰度，最多可新增 8 個程序。";
    inputError.style.display = "block";
    return;
  }
  // Find next unused P number
  const used = new Set(processes.map(p => p.id));
  let num = 1;
  while (used.has(`P${num}`)) num++;
  const lastAt = processes.length ? Math.max(...processes.map(p => p.at)) : 0;
  processes.push({
    id: `P${num}`,
    at: lastAt + 1,
    bt: Math.floor(Math.random() * 6) + 2,
    color: PALETTE[(num - 1) % PALETTE.length]
  });
  renderProcessTable();
  runSimulation(true);
});

document.getElementById("btn-random").addEventListener("click", () => {
  const count = 4;
  processes = [];
  for (let i = 0; i < count; i++) {
    processes.push({
      id: `P${i + 1}`,
      at: i === 0 ? 0 : Math.floor(Math.random() * 6),
      bt: Math.floor(Math.random() * 9) + 1,
      color: PALETTE[i % PALETTE.length]
    });
  }
  renderProcessTable();
  runSimulation(true);
});

document.querySelectorAll("[data-preset]").forEach(btn => {
  btn.addEventListener("click", () => {
    const p = PRESETS[btn.dataset.preset];
    if (!p) return;
    processes = p.processes.map((item, i) => ({ ...item, color: PALETTE[i % PALETTE.length] }));
    currentAlgo = p.algo;
    timeQuantum = p.quantum;
    quantumNum.value = timeQuantum;
    quantumRange.value = Math.min(10, timeQuantum);
    renderProcessTable();
    updateAlgoUI();
    runSimulation(true);
  });
});

document.getElementById("btn-run").addEventListener("click", () => runSimulation(true));
document.getElementById("btn-jump-end").addEventListener("click", () => {
  stopPlay();
  currentStep = simResult.totalTime;
  renderStep();
});

btnPlay.addEventListener("click", togglePlay);
btnPrev.addEventListener("click", () => {
  stopPlay();
  if (currentStep > 0) {
    currentStep--;
    renderStep();
  }
});
btnNext.addEventListener("click", () => {
  stopPlay();
  if (currentStep < simResult.totalTime) {
    currentStep++;
    renderStep();
  }
});
timeScrubber.addEventListener("input", e => {
  stopPlay();
  currentStep = Number(e.target.value);
  renderStep();
});
speedSelect.addEventListener("change", () => {
  if (playTimer) {
    stopPlay();
    togglePlay();
  }
});

document.getElementById("btn-compare-toggle").addEventListener("click", () => {
  comparePanel.classList.toggle("open");
  if (comparePanel.classList.contains("open")) {
    renderComparison();
    comparePanel.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }
});
document.getElementById("btn-close-compare").addEventListener("click", () => {
  comparePanel.classList.remove("open");
});

// Initialize on load
renderProcessTable();
updateAlgoUI();
runSimulation(true);
