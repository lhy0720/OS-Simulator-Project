/* =========================================================
   Task 2: Process Synchronization & Race Condition Simulator
   Modes: No Lock vs. Mutex (with Waiting Queue & Blocking Wakeup)
   ========================================================= */

let mode = "nolock"; // "nolock" | "mutex"
let initCounter = 0;
let ops = { T1: 1, T2: 1 }; // +1 or -1

let state = null;
let historyStack = [];
let completedRuns = [];
let demoTimer = null;

// DOM Elements
const btnModeNoLock = document.getElementById("btn-mode-nolock");
const btnModeMutex = document.getElementById("btn-mode-mutex");
const initCounterInput = document.getElementById("init-counter");
const t1OpSelect = document.getElementById("t1-op");
const t2OpSelect = document.getElementById("t2-op");

const btnUndo = document.getElementById("btn-undo");
const btnReset = document.getElementById("btn-reset");
const btnStopDemo = document.getElementById("btn-stop-demo");
const demoSpeedSelect = document.getElementById("demo-speed");

const narratorBox = document.getElementById("narrator-box");
const narratorStep = document.getElementById("narrator-step");
const narratorText = document.getElementById("narrator-text");
const verdictBox = document.getElementById("verdict-box");

const sharedValEl = document.getElementById("shared-val");
const memCounterBox = document.getElementById("mem-counter-box");
const metaInitEl = document.getElementById("meta-init");
const metaExpectedEl = document.getElementById("meta-expected");
const busFlowEl = document.getElementById("bus-flow");

const mutexPanel = document.getElementById("mutex-panel");
const mutexTitle = document.getElementById("mutex-title");
const mutexValBadge = document.getElementById("mutex-val-badge");
const mutexDesc = document.getElementById("mutex-desc");
const waitQueueBox = document.getElementById("wait-queue-box");
const wqChips = document.getElementById("wq-chips");

const traceTbody = document.getElementById("trace-tbody");
const traceCount = document.getElementById("trace-count");
const runsTbody = document.getElementById("runs-tbody");

function buildProgram(tid, currentMode) {
  const reg = tid === "T1" ? "R1" : "R2";
  const delta = ops[tid];
  const arithCode = delta > 0 ? `ADD ${reg}, 1` : `SUB ${reg}, 1`;
  const arithOp = delta > 0 ? "ADD" : "SUB";

  if (currentMode === "nolock") {
    return [
      { op: "LOAD", label: `LOAD ${reg}, counter`, cs: true },
      { op: arithOp, label: arithCode, cs: true },
      { op: "STORE", label: `STORE counter, ${reg}`, cs: true }
    ];
  }
  return [
    { op: "LOCK", label: "acquire(mutex)", cs: false },
    { op: "LOAD", label: `LOAD ${reg}, counter`, cs: true },
    { op: arithOp, label: arithCode, cs: true },
    { op: "STORE", label: `STORE counter, ${reg}`, cs: true },
    { op: "UNLOCK", label: "release(mutex)", cs: false }
  ];
}

function createInitialState() {
  return {
    step: 0,
    sharedCounter: initCounter,
    memVersion: 0,
    mutexOwner: null, // null | "T1" | "T2"
    waitingQueue: [],
    lostUpdateHappened: false,
    runRecorded: false,
    lastFlow: { text: "等待執行指令…", cls: "" },
    lastFlashThread: null,
    lastFlashMem: "",
    narrator: {
      level: "info",
      text: mode === "nolock"
        ? "目前為 <strong>無鎖模式</strong>：試著交錯點擊 T1 與 T2 執行 LOAD，觀察暫存器複製到相同舊值後如何引發 <strong>Lost Update</strong>！"
        : "目前為 <strong>Mutex 模式</strong>：每個 Thread 進入 Critical Section 前都必須先 <code>acquire(mutex)</code>，若鎖被佔用就會進入 Waiting Queue 等待。"
    },
    threads: {
      T1: {
        id: "T1",
        regName: "R1",
        regVal: null,
        loadedVersion: null,
        loadedVal: null,
        pc: 0,
        state: "READY", // READY | BLOCKED | DONE
        program: buildProgram("T1", mode)
      },
      T2: {
        id: "T2",
        regName: "R2",
        regVal: null,
        loadedVersion: null,
        loadedVal: null,
        pc: 0,
        state: "READY",
        program: buildProgram("T2", mode)
      }
    },
    logs: []
  };
}

function cloneState(s) {
  return JSON.parse(JSON.stringify(s));
}

/* =========================================================
   Step Execution Engine (Core OS Synchronization Semantics)
   ========================================================= */
function executeStep(tid) {
  const th = state.threads[tid];
  if (!th || th.state === "DONE" || th.state === "BLOCKED") return false;

  // Save snapshot for Undo
  historyStack.push(cloneState(state));

  const inst = th.program[th.pc];
  const otherId = tid === "T1" ? "T2" : "T1";
  const other = state.threads[otherId];

  state.step += 1;
  state.lastFlashThread = null;
  state.lastFlashMem = "";
  let rowType = "";
  let eventMsg = "";

  if (inst.op === "LOCK") {
    if (state.mutexOwner === null) {
      state.mutexOwner = tid;
      th.pc += 1;
      eventMsg = `<strong>${tid}</strong> 成功取得 Mutex（mutex: 1 → 0），進入 Critical Section！`;
      state.lastFlow = { text: `🔑 ${tid} 取得 Mutex 鎖`, cls: "flow-store" };
      state.narrator = { level: "ok", text: eventMsg };
    } else {
      // Blocked! Put into Waiting Queue
      th.state = "BLOCKED";
      if (!state.waitingQueue.includes(tid)) {
        state.waitingQueue.push(tid);
      }
      rowType = "row-blocked";
      eventMsg = `🔒 <strong>${tid}</strong> 呼叫 acquire(mutex) 失敗（目前被 <strong>${state.mutexOwner}</strong> 佔用），狀態改為 <strong>BLOCKED</strong> 並進入 Waiting Queue 等待喚醒！`;
      state.lastFlow = { text: `⛔ ${tid} 被鎖擋下 → 移入 Waiting Queue`, cls: "flow-lost" };
      state.narrator = { level: "warn", text: eventMsg };
    }
  } else if (inst.op === "LOAD") {
    th.regVal = state.sharedCounter;
    th.loadedVersion = state.memVersion;
    th.loadedVal = state.sharedCounter;
    th.pc += 1;
    state.lastFlashThread = tid;

    const arrow = tid === "T1" ? `⬅ LOAD (${th.regVal})` : `LOAD (${th.regVal}) ➡`;
    state.lastFlow = { text: `${arrow} 複製至 ${th.regName}`, cls: "flow-load" };

    if (other.regVal !== null && other.state !== "DONE" && other.loadedVersion === th.loadedVersion) {
      eventMsg = `<strong>${tid}</strong> 讀取共享記憶體 <code>counter = ${state.sharedCounter}</code> 存入 ${th.regName}。⚠️ 注意：<strong>${otherId}</strong> 手上也握著同一個舊值 (${other.loadedVal})，兩邊即將發生交錯覆蓋！`;
      state.narrator = { level: "warn", text: eventMsg };
    } else {
      eventMsg = `<strong>${tid}</strong> 執行 LOAD，將目前共享值 <code>counter = ${state.sharedCounter}</code> 複製到區域暫存器 <strong>${th.regName} = ${th.regVal}</strong>。`;
      state.narrator = { level: "info", text: eventMsg };
    }
  } else if (inst.op === "ADD" || inst.op === "SUB") {
    const oldReg = th.regVal;
    const delta = ops[tid];
    th.regVal = oldReg + delta;
    th.pc += 1;
    state.lastFlashThread = tid;

    const opText = delta > 0 ? "+ 1" : "- 1";
    eventMsg = `<strong>${tid}</strong> 在 CPU 內部計算：<code>${th.regName}: ${oldReg} ${opText} → ${th.regVal}</code>（此時主記憶體的 counter 仍是 ${state.sharedCounter}，尚未寫回）。`;
    state.lastFlow = { text: `⚙️ ${tid} 內部運算：${th.regName} = ${th.regVal}`, cls: "" };
    state.narrator = { level: "info", text: eventMsg };
  } else if (inst.op === "STORE") {
    const prevCounter = state.sharedCounter;
    const isLostUpdate = (th.loadedVersion !== state.memVersion);
    state.sharedCounter = th.regVal;
    state.memVersion += 1;
    th.pc += 1;

    const arrow = tid === "T1" ? `STORE (${th.regVal}) ➡` : `⬅ STORE (${th.regVal})`;
    if (isLostUpdate) {
      state.lostUpdateHappened = true;
      state.lastFlashMem = "flash-err";
      rowType = "row-lost";
      state.lastFlow = { text: `⚠️ ${arrow} 覆蓋了剛更新的值！`, cls: "flow-lost" };
      eventMsg = `⚠️ <strong>偵測到 Lost Update（遺失更新）！</strong>${tid} 把過時計算出的 <strong>${th.regVal}</strong> 寫回主記憶體，直接覆蓋了先前已更新的 <code>counter = ${prevCounter}</code>！`;
      state.narrator = { level: "warn", text: eventMsg };
    } else {
      state.lastFlashMem = "flash-ok";
      state.lastFlow = { text: `${arrow} 寫回共享 counter`, cls: "flow-store" };
      eventMsg = `<strong>${tid}</strong> 執行 STORE，將 ${th.regName} 的值寫回主記憶體（<code>counter: ${prevCounter} → ${state.sharedCounter}</code>）。`;
      state.narrator = { level: "ok", text: eventMsg };
    }

    if (th.pc >= th.program.length) {
      th.state = "DONE";
    }
  } else if (inst.op === "UNLOCK") {
    th.pc += 1;
    th.state = "DONE";

    if (state.waitingQueue.length > 0) {
      // Blocking wakeup semantics (Ch06/Ch07): hand off lock to waiting thread and advance its PC past LOCK
      const wokenId = state.waitingQueue.shift();
      const woken = state.threads[wokenId];
      woken.state = "READY";
      woken.pc = 1; // woken thread resumes right after acquire(mutex), i.e., at LOAD
      state.mutexOwner = wokenId;
      eventMsg = `🔓 <strong>${tid}</strong> 離開臨界區並執行 release(mutex)，從 Waiting Queue 喚醒 <strong>${wokenId}</strong>！<strong>${wokenId}</strong> 接手 Mutex 準備執行 LOAD（不會重做 acquire）。`;
      state.lastFlow = { text: `🔓 ${tid} 釋放鎖 → 喚醒 ${wokenId} 進入臨界區`, cls: "flow-store" };
      state.narrator = { level: "ok", text: eventMsg };
    } else {
      state.mutexOwner = null;
      eventMsg = `🔓 <strong>${tid}</strong> 執行 release(mutex) 釋放鎖（mutex: 0 → 1），離開 Critical Section 並完成執行。`;
      state.lastFlow = { text: `🔓 ${tid} 釋放 Mutex（目前無人等待）`, cls: "flow-store" };
      state.narrator = { level: "ok", text: eventMsg };
    }
  }

  state.logs.push({
    step: state.step,
    tid,
    op: inst.label,
    r1: state.threads.T1.regVal === null ? "—" : state.threads.T1.regVal,
    r2: state.threads.T2.regVal === null ? "—" : state.threads.T2.regVal,
    counter: state.sharedCounter,
    owner: mode === "nolock" ? "無鎖" : (state.mutexOwner ? state.mutexOwner : "無 (Unlocked)"),
    msg: eventMsg,
    rowType
  });

  // Check if both threads are DONE -> record experiment run once
  if (state.threads.T1.state === "DONE" && state.threads.T2.state === "DONE" && !state.runRecorded) {
    state.runRecorded = true;
    const expected = initCounter + ops.T1 + ops.T2;
    const actual = state.sharedCounter;
    const isCorrect = (actual === expected && !state.lostUpdateHappened);
    const seqSummary = state.logs.map(l => `${l.tid}:${l.op.split(" ")[0]}`).join(" → ");
    completedRuns.unshift({
      id: completedRuns.length + 1,
      mode: mode === "nolock" ? "無鎖 (No Lock)" : "Mutex 互斥鎖",
      setup: `初值 ${initCounter} (${ops.T1 > 0 ? "+1" : "-1"}, ${ops.T2 > 0 ? "+1" : "-1"})`,
      seq: seqSummary,
      expected,
      actual,
      status: isCorrect
        ? (mode === "nolock" ? "lucky" : "ok")
        : "err"
    });
  }

  render();
  return true;
}

/* =========================================================
   UI Rendering
   ========================================================= */
function renderThread(tid) {
  const th = state.threads[tid];
  const card = document.getElementById(`card-${tid}`);
  const stateBadge = document.getElementById(`state-${tid}`);
  const lockPill = document.getElementById(`lock-pill-${tid}`);
  const regBox = document.getElementById(`reg-box-${tid}`);
  const regVal = document.getElementById(`reg-val-${tid}`);
  const instList = document.getElementById(`inst-list-${tid}`);
  const stepBtn = document.getElementById(`btn-step-${tid}`);

  const ownsLock = (mode === "mutex" && state.mutexOwner === tid);
  card.classList.toggle("has-lock", ownsLock);
  card.classList.toggle("is-blocked", th.state === "BLOCKED");
  card.classList.toggle("is-done", th.state === "DONE");

  lockPill.style.display = ownsLock ? "inline-flex" : "none";

  // State badge styling
  stateBadge.textContent = th.state;
  stateBadge.className = "badge " + (
    th.state === "DONE" ? "badge-green" :
    th.state === "BLOCKED" ? "badge-amber" :
    (tid === "T1" ? "badge-blue" : "badge-teal")
  );

  // Register value + flash
  regVal.textContent = th.regVal === null ? "—" : th.regVal;
  regBox.classList.toggle("flash", state.lastFlashThread === tid);

  // Instruction list
  instList.innerHTML = th.program.map((inst, idx) => {
    let cls = "inst-item";
    if (inst.cs) cls += " cs-line";
    let tagText = inst.cs ? "CS" : "SYNC";

    if (idx < th.pc) {
      cls += " done-inst";
      tagText = "✓ 已完成";
    } else if (idx === th.pc && th.state === "BLOCKED") {
      cls += " blocked-inst";
      tagText = "⏳ 等待鎖";
    } else if (idx === th.pc && th.state === "READY") {
      cls += " next-inst";
      tagText = "▶ 下一步";
    }

    return `<li class="${cls}"><span>${idx + 1}. ${inst.label}</span><span class="inst-tag">${tagText}</span></li>`;
  }).join("");

  // Step button text & state
  if (th.state === "DONE") {
    stepBtn.disabled = true;
    stepBtn.textContent = `✅ ${tid} 已執行完畢`;
  } else if (th.state === "BLOCKED") {
    stepBtn.disabled = true;
    stepBtn.textContent = `🔒 ${tid} 阻塞等待 Mutex 中…`;
  } else {
    stepBtn.disabled = false;
    const nextInst = th.program[th.pc];
    stepBtn.textContent = `▶ 讓 ${tid} 執行：${nextInst.op} (${nextInst.label})`;
  }
}

function render() {
  // Mode button visual states
  btnModeNoLock.className = "mode-btn" + (mode === "nolock" ? " active-nolock" : "");
  btnModeMutex.className = "mode-btn" + (mode === "mutex" ? " active-mutex" : "");

  // Narrator
  narratorStep.textContent = `Step ${state.step}`;
  narratorText.innerHTML = state.narrator.text;
  narratorBox.className = "narrator" + (state.narrator.level === "warn" ? " warn" : state.narrator.level === "ok" ? " ok" : "");

  // Shared memory
  const expected = initCounter + ops.T1 + ops.T2;
  sharedValEl.textContent = state.sharedCounter;
  metaInitEl.textContent = initCounter;
  metaExpectedEl.textContent = expected;
  memCounterBox.className = "mem-counter-box " + state.lastFlashMem;

  // Bus flow
  busFlowEl.textContent = state.lastFlow.text;
  busFlowEl.className = "bus-flow " + state.lastFlow.cls;

  // Mutex panel & Waiting Queue
  if (mode === "nolock") {
    mutexPanel.className = "mutex-panel disabled-panel";
    mutexTitle.textContent = "🔓 Mutex 未啟用（無鎖模式）";
    mutexValBadge.textContent = "OFF";
    mutexValBadge.className = "badge badge-gray";
    mutexDesc.textContent = "沒有互斥保護，T1 與 T2 可同時讀取舊值並交錯進入 Critical Section。";
    waitQueueBox.style.display = "none";
  } else {
    waitQueueBox.style.display = "block";
    if (state.mutexOwner) {
      mutexPanel.className = "mutex-panel locked";
      mutexTitle.textContent = `🔒 Mutex 已上鎖（持有者：${state.mutexOwner}）`;
      mutexValBadge.textContent = "mutex = 0";
      mutexValBadge.className = "badge badge-amber";
      mutexDesc.textContent = `${state.mutexOwner} 正在 Critical Section 內操作共享變數，其他 Thread 若嘗試上鎖會被擋下並排隊。`;
    } else {
      mutexPanel.className = "mutex-panel";
      mutexTitle.textContent = "🔓 Mutex 閒置中（無人持有）";
      mutexValBadge.textContent = "mutex = 1";
      mutexValBadge.className = "badge badge-green";
      mutexDesc.textContent = "Critical Section 目前空著，下一個呼叫 acquire(mutex) 的 Thread 可立即上鎖進入。";
    }
    wqChips.innerHTML = state.waitingQueue.length
      ? state.waitingQueue.map(id => `<span class="wq-chip">⏳ ${id} (BLOCKED)</span>`).join("")
      : `<span style="color:#94a3b8;">目前無人等待</span>`;
  }

  // Threads
  renderThread("T1");
  renderThread("T2");

  // Undo button
  btnUndo.disabled = historyStack.length === 0 || demoTimer !== null;

  // Final verdict banner
  if (state.threads.T1.state === "DONE" && state.threads.T2.state === "DONE") {
    const actual = state.sharedCounter;
    if (actual !== expected || state.lostUpdateHappened) {
      verdictBox.className = "verdict-box show err";
      verdictBox.innerHTML = `
        <strong>🚨 模擬完成 — 發生 Race Condition（Lost Update 遺失更新）！</strong><br>
        初值為 <code>${initCounter}</code>，預期最終結果應為 <code>${expected}</code>，但因為無鎖交錯執行，實際共享值卻變成 <strong><code>${actual}</code></strong>！
        <br>👉 <em>現在點選上方「🛡️ Mutex 互斥鎖模式」或「一鍵演示：啟用 Mutex 驗證」，看看加上互斥鎖後結果如何恢復正確！</em>
      `;
    } else if (mode === "mutex") {
      verdictBox.className = "verdict-box show ok";
      verdictBox.innerHTML = `
        <strong>✅ 模擬完成 — Mutex 互斥保護驗證成功！</strong><br>
        初值為 <code>${initCounter}</code>，在 Mutex 保護下同一時間僅有一個執行緒能讀寫 <code>counter</code>，最終共享值正確為 <strong><code>${actual}</code></strong>（與預期值 <code>${expected}</code> 相符）。
      `;
    } else {
      verdictBox.className = "verdict-box show lucky";
      verdictBox.innerHTML = `
        <strong>🍀 模擬完成 — 這次剛好得到正確值 <code>${actual}</code>，但程式仍有 Race Condition 隱患！</strong><br>
        因為這次剛好讓其中一個執行緒先 STORE 完另一個才 LOAD（沒有交錯），結果才湊巧正確。試著點擊「💥 重現 Lost Update」看看交錯執行時會發生什麼事！
      `;
    }
  } else {
    verdictBox.className = "verdict-box";
  }

  // Trace table
  traceCount.textContent = `${state.logs.length} 步`;
  if (state.logs.length === 0) {
    traceTbody.innerHTML = `<tr><td colspan="8" style="color:#94a3b8;padding:18px;">尚未開始執行，請點擊上方 T1 或 T2 執行第一步。</td></tr>`;
  } else {
    traceTbody.innerHTML = state.logs.map(l => `
      <tr class="${l.rowType}">
        <td><strong>#${l.step}</strong></td>
        <td><span class="badge ${l.tid === "T1" ? "badge-blue" : "badge-teal"}">${l.tid}</span></td>
        <td><code>${l.op}</code></td>
        <td>${l.r1}</td>
        <td>${l.r2}</td>
        <td><strong>${l.counter}</strong></td>
        <td>${l.owner}</td>
        <td class="left-cell">${l.msg}</td>
      </tr>
    `).join("");
    const wrap = traceTbody.closest(".trace-wrap");
    if (wrap) wrap.scrollTop = wrap.scrollHeight;
  }

  // Completed runs comparison table
  if (completedRuns.length === 0) {
    runsTbody.innerHTML = `<tr><td colspan="7" style="color:#94a3b8;padding:14px;">完成任一次雙執行緒模擬後，系統會自動在此記錄，方便比較「無鎖」與「Mutex」的差異。</td></tr>`;
  } else {
    runsTbody.innerHTML = completedRuns.map(r => {
      const badgeHtml = r.status === "err"
        ? `<span class="badge" style="background:#ffe4e6;color:#be123c;">⚠️ Lost Update</span>`
        : r.status === "ok"
          ? `<span class="badge badge-green">✅ Mutex 正確</span>`
          : `<span class="badge badge-amber">🍀 無鎖未交錯</span>`;
      return `
        <tr>
          <td>#${r.id}</td>
          <td><strong>${r.mode}</strong></td>
          <td>${r.setup}</td>
          <td style="text-align:left;font-size:12px;font-family:monospace;">${r.seq}</td>
          <td>${r.expected}</td>
          <td><strong>${r.actual}</strong></td>
          <td>${badgeHtml}</td>
        </tr>
      `;
    }).join("");
  }
}

/* =========================================================
   Guided Auto-Demo Scripts
   ========================================================= */
function stopDemo() {
  if (demoTimer) {
    clearInterval(demoTimer);
    demoTimer = null;
  }
  btnStopDemo.style.display = "none";
  btnUndo.disabled = historyStack.length === 0;
}

function playDemoScript(config, sequence) {
  stopDemo();
  mode = config.mode;
  initCounter = config.init;
  ops.T1 = config.t1Op;
  ops.T2 = config.t2Op;

  initCounterInput.value = initCounter;
  t1OpSelect.value = String(ops.T1);
  t2OpSelect.value = String(ops.T2);

  resetSimulation(false);
  btnStopDemo.style.display = "inline-flex";

  let idx = 0;
  const delay = Number(demoSpeedSelect.value);
  demoTimer = setInterval(() => {
    if (idx >= sequence.length) {
      stopDemo();
      return;
    }
    executeStep(sequence[idx]);
    idx++;
  }, delay);
}

function resetSimulation(stopActiveDemo = true) {
  if (stopActiveDemo) stopDemo();
  historyStack = [];
  state = createInitialState();
  render();
}

/* =========================================================
   Event Listeners
   ========================================================= */
btnModeNoLock.addEventListener("click", () => {
  if (mode === "nolock") return;
  mode = "nolock";
  resetSimulation();
});
btnModeMutex.addEventListener("click", () => {
  if (mode === "mutex") return;
  mode = "mutex";
  resetSimulation();
});

initCounterInput.addEventListener("change", () => {
  let v = parseInt(initCounterInput.value, 10);
  if (isNaN(v)) v = 0;
  v = Math.max(-99, Math.min(99, v));
  initCounterInput.value = v;
  initCounter = v;
  resetSimulation();
});
t1OpSelect.addEventListener("change", () => {
  ops.T1 = parseInt(t1OpSelect.value, 10);
  resetSimulation();
});
t2OpSelect.addEventListener("change", () => {
  ops.T2 = parseInt(t2OpSelect.value, 10);
  resetSimulation();
});

document.getElementById("btn-step-T1").addEventListener("click", () => {
  stopDemo();
  executeStep("T1");
});
document.getElementById("btn-step-T2").addEventListener("click", () => {
  stopDemo();
  executeStep("T2");
});

btnUndo.addEventListener("click", () => {
  if (historyStack.length === 0) return;
  stopDemo();
  state = historyStack.pop();
  render();
});
btnReset.addEventListener("click", () => resetSimulation());
btnStopDemo.addEventListener("click", stopDemo);
document.getElementById("btn-clear-runs").addEventListener("click", () => {
  completedRuns = [];
  render();
});

// Preset 1: Lost Update (0 -> 1)
document.getElementById("demo-lost").addEventListener("click", () => {
  playDemoScript(
    { mode: "nolock", init: 0, t1Op: 1, t2Op: 1 },
    ["T1", "T2", "T1", "T2", "T1", "T2"]
  );
});

// Preset 2: Mutex Protected (0 -> 2), deliberately tries T2 LOCK while T1 holds lock to demonstrate Waiting Queue!
document.getElementById("demo-mutex").addEventListener("click", () => {
  playDemoScript(
    { mode: "mutex", init: 0, t1Op: 1, t2Op: 1 },
    ["T1", "T1", "T2", "T1", "T1", "T1", "T2", "T2", "T2", "T2"]
  );
});

// Preset 3: No Lock sequential (lucky 2)
document.getElementById("demo-lucky").addEventListener("click", () => {
  playDemoScript(
    { mode: "nolock", init: 0, t1Op: 1, t2Op: 1 },
    ["T1", "T1", "T1", "T2", "T2", "T2"]
  );
});

// Preset 4: Textbook Ch06 Producer (+1) vs Consumer (-1), initial 5 -> result 4
document.getElementById("demo-ch06").addEventListener("click", () => {
  playDemoScript(
    { mode: "nolock", init: 5, t1Op: 1, t2Op: -1 },
    ["T1", "T1", "T2", "T2", "T1", "T2"]
  );
});

// Boot
resetSimulation();
