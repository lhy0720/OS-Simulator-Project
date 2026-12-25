/* =========================================================
   Task 2 (Tab 2): Producer-Consumer (Bounded-Buffer) Simulator
   Blocking Semaphore semantics (Ch06/Ch07) + Deadlock trap mode
   ========================================================= */
(function () {
  // Tab Switching Controller (coordinates both Task 2 panes)
  const tabBtns = document.querySelectorAll(".lab-tab");
  const tabPanes = document.querySelectorAll(".tab-pane");

  tabBtns.forEach(btn => {
    btn.addEventListener("click", () => {
      const targetId = btn.dataset.target;
      tabBtns.forEach(b => b.classList.toggle("active", b === btn));
      tabPanes.forEach(p => p.classList.toggle("active", p.id === targetId));
      // Stop any running demos cleanly when switching tabs
      stopPcDemo();
      if (typeof stopDemo === "function") stopDemo();
    });
  });

  // State
  let capacity = 4;
  let orderMode = "safe"; // "safe" | "deadlock"
  let pcState = null;
  let pcHistory = [];
  let pcDemoTimer = null;

  // DOM References
  const btnModeSafe = document.getElementById("pc-mode-safe");
  const btnModeDeadlock = document.getElementById("pc-mode-deadlock");
  const capSelect = document.getElementById("pc-capacity");
  const btnUndo = document.getElementById("pc-btn-undo");
  const btnReset = document.getElementById("pc-btn-reset");
  const btnStop = document.getElementById("pc-btn-stop");
  const speedSelect = document.getElementById("pc-speed");

  const narratorBox = document.getElementById("pc-narrator-box");
  const narratorStep = document.getElementById("pc-narrator-step");
  const narratorText = document.getElementById("pc-narrator-text");
  const alertBox = document.getElementById("pc-alert-box");

  const bufCountEl = document.getElementById("pc-buf-count");
  const inIdxEl = document.getElementById("pc-in-idx");
  const outIdxEl = document.getElementById("pc-out-idx");
  const bufSlotsEl = document.getElementById("pc-buffer-slots");
  const flowEl = document.getElementById("pc-flow");

  const traceCountEl = document.getElementById("pc-trace-count");
  const traceTbody = document.getElementById("pc-trace-tbody");

  function buildPcProgram(actorId, mode) {
    if (actorId === "P") {
      if (mode === "safe") {
        return [
          { op: "WAIT", target: "empty", label: "wait(empty)", cs: false, danger: false },
          { op: "WAIT", target: "mutex", label: "wait(mutex)", cs: false, danger: false },
          { op: "PUT",  target: null,    label: "buffer[in] = item", cs: true, danger: false },
          { op: "SIGNAL", target: "mutex", label: "signal(mutex)", cs: false, danger: false },
          { op: "SIGNAL", target: "full",  label: "signal(full)",  cs: false, danger: false }
        ];
      }
      // Reversed wait order -> Deadlock trap!
      return [
        { op: "WAIT", target: "mutex", label: "wait(mutex)  [寫反!]", cs: false, danger: true },
        { op: "WAIT", target: "empty", label: "wait(empty)  [寫反!]", cs: false, danger: true },
        { op: "PUT",  target: null,    label: "buffer[in] = item", cs: true, danger: false },
        { op: "SIGNAL", target: "mutex", label: "signal(mutex)", cs: false, danger: false },
        { op: "SIGNAL", target: "full",  label: "signal(full)",  cs: false, danger: false }
      ];
    } else {
      if (mode === "safe") {
        return [
          { op: "WAIT", target: "full",  label: "wait(full)",  cs: false, danger: false },
          { op: "WAIT", target: "mutex", label: "wait(mutex)", cs: false, danger: false },
          { op: "GET",  target: null,    label: "item = buffer[out]", cs: true, danger: false },
          { op: "SIGNAL", target: "mutex", label: "signal(mutex)", cs: false, danger: false },
          { op: "SIGNAL", target: "empty", label: "signal(empty)", cs: false, danger: false }
        ];
      }
      return [
        { op: "WAIT", target: "mutex", label: "wait(mutex)  [寫反!]", cs: false, danger: true },
        { op: "WAIT", target: "full",  label: "wait(full)   [寫反!]", cs: false, danger: true },
        { op: "GET",  target: null,    label: "item = buffer[out]", cs: true, danger: false },
        { op: "SIGNAL", target: "mutex", label: "signal(mutex)", cs: false, danger: false },
        { op: "SIGNAL", target: "empty", label: "signal(empty)", cs: false, danger: false }
      ];
    }
  }

  function createInitialPcState() {
    return {
      step: 0,
      capacity,
      orderMode,
      buffer: Array(capacity).fill(null),
      inIdx: 0,
      outIdx: 0,
      nextItemId: 1,
      producedCount: 0,
      consumedCount: 0,
      lastConsumed: "—",
      lastFlashSlot: null,
      lastFlashActor: null,
      deadlocked: false,
      flow: { text: "等待 Producer 或 Consumer 執行…", cls: "" },
      narrator: {
        level: orderMode === "safe" ? "info" : "warn",
        text: orderMode === "safe"
          ? `目前為 <strong>✅ 正確順序模式</strong>（先確認 <code>empty/full</code>，再搶 <code>mutex</code>），緩衝區容量 <strong>${capacity}</strong> 格。請操作 Producer 與 Consumer 觀察同步機制！`
          : `⚠️ 目前為 <strong>💀 錯誤順序模式</strong>（先搶 <code>mutex</code>，再等 <code>empty/full</code>）！試著在緩衝區全滿或全空時操作，看看雙方如何互鎖陷入 <strong>Deadlock</strong>。`
      },
      sem: {
        empty: { value: capacity, queue: [] },
        full:  { value: 0, queue: [] },
        mutex: { value: 1, queue: [], owner: null }
      },
      actors: {
        P: { id: "P", name: "Producer", pc: 0, state: "READY", blockedOn: null, program: buildPcProgram("P", orderMode) },
        C: { id: "C", name: "Consumer", pc: 0, state: "READY", blockedOn: null, program: buildPcProgram("C", orderMode) }
      },
      logs: []
    };
  }

  function clone(obj) {
    return JSON.parse(JSON.stringify(obj));
  }

  function pcStep(actorId) {
    const actor = pcState.actors[actorId];
    if (!actor || actor.state === "BLOCKED") return false;

    pcHistory.push(clone(pcState));
    const inst = actor.program[actor.pc];

    pcState.step += 1;
    pcState.lastFlashSlot = null;
    pcState.lastFlashActor = null;
    let rowType = "";
    let msg = "";

    if (inst.op === "WAIT") {
      const sName = inst.target;
      const sem = pcState.sem[sName];
      const oldVal = sem.value;
      sem.value -= 1;

      if (sem.value < 0) {
        actor.state = "BLOCKED";
        actor.blockedOn = sName;
        sem.queue.push(actorId);
        rowType = "row-blocked";

        const holdNote = pcState.sem.mutex.owner === actorId
          ? ` <strong>⚠️ 危險：${actor.name} 手上還死握著 mutex 鎖沒放！</strong>`
          : "";
        msg = `⛔ <strong>${actor.name}</strong> 執行 <code>wait(${sName})</code>（${oldVal} → ${sem.value} &lt; 0），資源不足而 <strong>BLOCKED</strong>，排入 <code>${sName}</code> 等待佇列。${holdNote}`;
        pcState.flow = { text: `⛔ ${actor.name} 阻塞於 wait(${sName})`, cls: "flow-lost" };
        pcState.narrator = { level: "warn", text: msg };
      } else {
        if (sName === "mutex") sem.owner = actorId;
        actor.pc = (actor.pc + 1) % 5;
        msg = `<strong>${actor.name}</strong> 執行 <code>wait(${sName})</code>（${oldVal} → ${sem.value}），成功通過！` +
              (sName === "mutex" ? " 已鎖住出餐檯進入 Critical Section。" : "");
        pcState.flow = { text: `✅ ${actor.name} 通過 wait(${sName})`, cls: "flow-load" };
        pcState.narrator = { level: "info", text: msg };
      }
    } else if (inst.op === "PUT") {
      const itemLabel = `🧋#${pcState.nextItemId}`;
      const slot = pcState.inIdx;
      pcState.buffer[slot] = itemLabel;
      pcState.inIdx = (pcState.inIdx + 1) % pcState.capacity;
      pcState.nextItemId += 1;
      pcState.producedCount += 1;
      pcState.lastFlashSlot = slot;
      pcState.lastFlashActor = "P";
      actor.pc = (actor.pc + 1) % 5;

      msg = `<strong>Producer</strong> 將商品 <strong>${itemLabel}</strong> 放入 <code>buffer[${slot}]</code>，指標 <code>in</code> 更新為 <code>${pcState.inIdx}</code>。`;
      pcState.flow = { text: `PUT ${itemLabel} ➡ 放入槽位 [${slot}]`, cls: "flow-store" };
      pcState.narrator = { level: "ok", text: msg };
    } else if (inst.op === "GET") {
      const slot = pcState.outIdx;
      const itemLabel = pcState.buffer[slot];
      pcState.buffer[slot] = null;
      pcState.outIdx = (pcState.outIdx + 1) % pcState.capacity;
      pcState.consumedCount += 1;
      pcState.lastConsumed = itemLabel;
      pcState.lastFlashSlot = slot;
      pcState.lastFlashActor = "C";
      actor.pc = (actor.pc + 1) % 5;

      msg = `<strong>Consumer</strong> 從 <code>buffer[${slot}]</code> 取出商品 <strong>${itemLabel}</strong>，指標 <code>out</code> 更新為 <code>${pcState.outIdx}</code>。`;
      pcState.flow = { text: `⬅ GET ${itemLabel} 從槽位 [${slot}] 取出`, cls: "flow-store" };
      pcState.narrator = { level: "ok", text: msg };
    } else if (inst.op === "SIGNAL") {
      const sName = inst.target;
      const sem = pcState.sem[sName];
      const oldVal = sem.value;
      sem.value += 1;
      if (sName === "mutex" && sem.owner === actorId) {
        sem.owner = null;
      }
      actor.pc = (actor.pc + 1) % 5;

      if (sem.value <= 0 && sem.queue.length > 0) {
        const wokenId = sem.queue.shift();
        const woken = pcState.actors[wokenId];
        woken.state = "READY";
        woken.blockedOn = null;
        woken.pc = (woken.pc + 1) % 5; // Blocking Semaphore: resume AFTER wait()
        if (sName === "mutex") sem.owner = wokenId;

        msg = `🔔 <strong>${actor.name}</strong> 執行 <code>signal(${sName})</code>（${oldVal} → ${sem.value} ≤ 0），從佇列喚醒 <strong>${woken.name}</strong>！${woken.name} 恢復 READY 並從 wait 之後繼續執行。`;
        pcState.flow = { text: `🔔 signal(${sName}) → 喚醒 ${woken.name}！`, cls: "flow-store" };
        pcState.narrator = { level: "ok", text: msg };
      } else {
        msg = `<strong>${actor.name}</strong> 執行 <code>signal(${sName})</code>（${oldVal} → ${sem.value}），` +
              (sName === "mutex" ? "釋放出餐檯互斥鎖。" : `通知對方已有可用的 ${sName === "full" ? "商品" : "空位"}。`);
        pcState.flow = { text: `📢 ${actor.name} 執行 signal(${sName})`, cls: "flow-load" };
        pcState.narrator = { level: "info", text: msg };
      }
    }

    // Check Deadlock!
    if (pcState.actors.P.state === "BLOCKED" && pcState.actors.C.state === "BLOCKED") {
      pcState.deadlocked = true;
      rowType = "row-lost";
      const holder = pcState.sem.mutex.owner === "P" ? "Producer" : "Consumer";
      const waiter = pcState.sem.mutex.owner === "P" ? "Consumer" : "Producer";
      const holderWaitSem = pcState.actors[pcState.sem.mutex.owner].blockedOn;
      msg += ` <strong>🚨 雙方同時 BLOCKED，系統發生 DEADLOCK！</strong>`;
      pcState.flow = { text: `💀 DEADLOCK！${holder} 持鎖等 ${holderWaitSem}，${waiter} 等 mutex`, cls: "flow-lost" };
      pcState.narrator = {
        level: "warn",
        text: `🚨 <strong>發生死結 (Deadlock)！</strong>${holder} 拿著 <code>mutex</code> 卻卡在 <code>wait(${holderWaitSem})</code>；而能執行 <code>signal(${holderWaitSem})</code> 的 ${waiter} 卻卡在 <code>wait(mutex)</code>，雙方永久互等！`
      };
    }

    const filledCount = pcState.buffer.filter(x => x !== null).length;
    pcState.logs.push({
      step: pcState.step,
      actorId,
      actorName: actor.name,
      op: inst.label,
      empty: pcState.sem.empty.value,
      full: pcState.sem.full.value,
      mutex: pcState.sem.mutex.value,
      bufUsed: `${filledCount}/${pcState.capacity}`,
      msg,
      rowType
    });

    renderPc();
    return true;
  }

  // Run one actor until it finishes its current 5-step loop (pc returns to 0) OR becomes blocked
  function runOneCycle(actorId) {
    stopPcDemo();
    const actor = pcState.actors[actorId];
    if (actor.state === "BLOCKED") return;
    let guard = 0;
    do {
      if (!pcStep(actorId)) break;
      guard++;
    } while (pcState.actors[actorId].pc !== 0 && pcState.actors[actorId].state === "READY" && guard < 6);
  }

  function renderPcActor(actorId) {
    const actor = pcState.actors[actorId];
    const card = document.getElementById(`pc-card-${actorId}`);
    const stateBadge = document.getElementById(`pc-state-${actorId}`);
    const lockPill = document.getElementById(`pc-lock-${actorId}`);
    const box = document.getElementById(`pc-box-${actorId}`);
    const valEl = document.getElementById(`pc-val-${actorId}`);
    const instList = document.getElementById(`pc-inst-${actorId}`);
    const stepBtn = document.getElementById(`pc-step-${actorId}`);
    const cycleBtn = document.getElementById(`pc-cycle-${actorId}`);

    const ownsLock = pcState.sem.mutex.owner === actorId;
    card.classList.toggle("has-lock", ownsLock && !pcState.deadlocked);
    card.classList.toggle("is-blocked", actor.state === "BLOCKED" && !pcState.deadlocked);
    card.classList.toggle("is-deadlock", pcState.deadlocked);
    lockPill.style.display = ownsLock ? "inline-flex" : "none";

    stateBadge.textContent = pcState.deadlocked ? "DEADLOCK" : actor.state;
    stateBadge.className = "badge " + (
      pcState.deadlocked ? "badge-gray" :
      actor.state === "BLOCKED" ? "badge-amber" :
      (actorId === "P" ? "badge-purple" : "badge-amber")
    );
    if (pcState.deadlocked) {
      stateBadge.style.background = "#ffe4e6";
      stateBadge.style.color = "#be123c";
    } else {
      stateBadge.style.background = "";
      stateBadge.style.color = "";
    }

    box.classList.toggle("flash", pcState.lastFlashActor === actorId);
    if (actorId === "P") {
      valEl.innerHTML = `🧋#${pcState.nextItemId} <small style="font-size:12px;color:#64748b;">(已產 ${pcState.producedCount})</small>`;
    } else {
      valEl.innerHTML = `${pcState.lastConsumed} <small style="font-size:12px;color:#64748b;">(已拿 ${pcState.consumedCount})</small>`;
    }

    instList.innerHTML = actor.program.map((inst, idx) => {
      let cls = "inst-item";
      if (inst.cs) cls += " cs-line";
      if (inst.danger) cls += " danger-line";
      let tag = inst.cs ? "CS" : (inst.op === "WAIT" ? "WAIT" : "SIGNAL");

      if (idx < actor.pc) {
        cls += " done-inst";
        tag = "✓ 本輪已做";
      } else if (idx === actor.pc && actor.state === "BLOCKED") {
        cls += " blocked-inst";
        tag = `⏳ 卡在 ${actor.blockedOn}`;
      } else if (idx === actor.pc && actor.state === "READY") {
        cls += " next-inst";
        tag = "▶ 下一步";
      }
      return `<li class="${cls}"><span>${idx + 1}. ${inst.label}</span><span class="inst-tag">${tag}</span></li>`;
    }).join("");

    if (actor.state === "BLOCKED") {
      stepBtn.disabled = true;
      cycleBtn.disabled = true;
      stepBtn.textContent = pcState.deadlocked
        ? `💀 死結中（卡在 ${actor.blockedOn}）`
        : `⏳ 等待 ${actor.blockedOn} 喚醒中…`;
    } else {
      stepBtn.disabled = false;
      cycleBtn.disabled = false;
      const nxt = actor.program[actor.pc];
      stepBtn.textContent = `▶ ${actor.name}：${nxt.label.replace("  [寫反!]", "")}`;
    }
  }

  function renderSemCard(name) {
    const sem = pcState.sem[name];
    const card = document.getElementById(`sem-card-${name}`);
    const valEl = document.getElementById(`sem-val-${name}`);
    const qEl = document.getElementById(`sem-q-${name}`);

    valEl.textContent = sem.value;
    card.classList.toggle("sem-neg", sem.value < 0);
    card.classList.toggle("sem-locked", name === "mutex" && sem.owner !== null && sem.value >= 0);

    if (name === "mutex") {
      const ownerStr = sem.owner ? (sem.owner === "P" ? "🔑 Producer" : "🔑 Consumer") : "無";
      const qStr = sem.queue.length
        ? `<div class="wq-chips" style="justify-content:center;">${sem.queue.map(id => `<span class="wq-chip">等:${id === "P" ? "Producer" : "Consumer"}</span>`).join("")}</div>`
        : "";
      qEl.innerHTML = `持有：<strong>${ownerStr}</strong>${qStr}`;
    } else {
      qEl.innerHTML = sem.queue.length
        ? `<div class="wq-chips" style="justify-content:center;">${sem.queue.map(id => `<span class="wq-chip">⏳ ${id === "P" ? "Producer" : "Consumer"}</span>`).join("")}</div>`
        : "佇列：空";
    }
  }

  function renderPc() {
    btnModeSafe.className = "mode-btn" + (orderMode === "safe" ? " active-mutex" : "");
    btnModeDeadlock.className = "mode-btn" + (orderMode === "deadlock" ? " active-nolock" : "");

    narratorStep.textContent = `Step ${pcState.step}`;
    narratorText.innerHTML = pcState.narrator.text;
    narratorBox.className = "narrator" + (pcState.narrator.level === "warn" ? " warn" : pcState.narrator.level === "ok" ? " ok" : "");

    // Buffer visual
    const used = pcState.buffer.filter(x => x !== null).length;
    bufCountEl.textContent = `${used} / ${pcState.capacity}`;
    inIdxEl.textContent = pcState.inIdx;
    outIdxEl.textContent = pcState.outIdx;

    bufSlotsEl.innerHTML = pcState.buffer.map((item, i) => {
      const isFilled = item !== null;
      const isFlash = pcState.lastFlashSlot === i;
      const ptrs = [];
      if (pcState.inIdx === i) ptrs.push(`<span class="ptr-badge ptr-in">IN</span>`);
      if (pcState.outIdx === i) ptrs.push(`<span class="ptr-badge ptr-out">OUT</span>`);
      return `
        <div class="buf-slot ${isFilled ? "filled" : ""} ${isFlash ? "flash-slot" : ""}">
          <span class="slot-idx">Slot ${i}</span>
          <span class="slot-val">${isFilled ? item : "空"}</span>
          <div class="slot-ptrs">${ptrs.join("")}</div>
        </div>
      `;
    }).join("");

    flowEl.textContent = pcState.flow.text;
    flowEl.className = "bus-flow " + pcState.flow.cls;

    renderSemCard("empty");
    renderSemCard("full");
    renderSemCard("mutex");

    renderPcActor("P");
    renderPcActor("C");

    btnUndo.disabled = pcHistory.length === 0 || pcDemoTimer !== null;

    if (pcState.deadlocked) {
      const holderId = pcState.sem.mutex.owner;
      const holderName = holderId === "P" ? "Producer" : "Consumer";
      const waiterName = holderId === "P" ? "Consumer" : "Producer";
      const blockedSem = pcState.actors[holderId].blockedOn;
      alertBox.className = "verdict-box show err";
      alertBox.innerHTML = `
        <strong>🚨 DEADLOCK（死結）偵測警報！</strong><br>
        因為把 <code>wait(mutex)</code> 寫在 <code>wait(${blockedSem})</code> 前面：<strong>${holderName}</strong> 先搶到了 <code>mutex</code>，接著卡在 <code>wait(${blockedSem})</code>（Hold and Wait）；而唯一能幫忙 <code>signal(${blockedSem})</code> 解套的 <strong>${waiterName}</strong> 又卡在 <code>wait(mutex)</code>，形成循環等待（Circular Wait）！<br>
        👉 <em>解法：切回「✅ 正確順序（先同步，再互斥）」，保證進入等待佇列前絕不持有 <code>mutex</code> 鎖。</em>
      `;
    } else {
      alertBox.className = "verdict-box";
    }

    // Trace log
    traceCountEl.textContent = `${pcState.logs.length} 步`;
    if (pcState.logs.length === 0) {
      traceTbody.innerHTML = `<tr><td colspan="8" style="color:#94a3b8;padding:18px;">尚未開始執行，請點擊上方 Producer / Consumer 或任一教學劇本。</td></tr>`;
    } else {
      traceTbody.innerHTML = pcState.logs.map(l => `
        <tr class="${l.rowType}">
          <td><strong>#${l.step}</strong></td>
          <td><span class="badge ${l.actorId === "P" ? "badge-purple" : "badge-amber"}">${l.actorName}</span></td>
          <td><code>${l.op}</code></td>
          <td><strong>${l.empty}</strong></td>
          <td><strong>${l.full}</strong></td>
          <td><strong>${l.mutex}</strong></td>
          <td>${l.bufUsed}</td>
          <td class="left-cell">${l.msg}</td>
        </tr>
      `).join("");
      const wrap = traceTbody.closest(".trace-wrap");
      if (wrap) wrap.scrollTop = wrap.scrollHeight;
    }
  }

  function stopPcDemo() {
    if (pcDemoTimer) {
      clearInterval(pcDemoTimer);
      pcDemoTimer = null;
    }
    btnStop.style.display = "none";
    btnUndo.disabled = pcHistory.length === 0;
  }

  function resetPc(stopActive = true) {
    if (stopActive) stopPcDemo();
    pcHistory = [];
    pcState = createInitialPcState();
    renderPc();
  }

  function playPcDemo(cfg, sequence) {
    stopPcDemo();
    orderMode = cfg.mode;
    capacity = cfg.capacity;
    capSelect.value = String(capacity);
    resetPc(false);
    btnStop.style.display = "inline-flex";

    let i = 0;
    const delay = Number(speedSelect.value);
    pcDemoTimer = setInterval(() => {
      if (i >= sequence.length || pcState.deadlocked) {
        stopPcDemo();
        return;
      }
      pcStep(sequence[i]);
      i++;
    }, delay);
  }

  // Event wiring
  btnModeSafe.addEventListener("click", () => {
    if (orderMode === "safe") return;
    orderMode = "safe";
    resetPc();
  });
  btnModeDeadlock.addEventListener("click", () => {
    if (orderMode === "deadlock") return;
    orderMode = "deadlock";
    resetPc();
  });
  capSelect.addEventListener("change", () => {
    capacity = parseInt(capSelect.value, 10);
    resetPc();
  });

  document.getElementById("pc-step-P").addEventListener("click", () => { stopPcDemo(); pcStep("P"); });
  document.getElementById("pc-step-C").addEventListener("click", () => { stopPcDemo(); pcStep("C"); });
  document.getElementById("pc-cycle-P").addEventListener("click", () => runOneCycle("P"));
  document.getElementById("pc-cycle-C").addEventListener("click", () => runOneCycle("C"));

  btnUndo.addEventListener("click", () => {
    if (pcHistory.length === 0) return;
    stopPcDemo();
    pcState = pcHistory.pop();
    renderPc();
  });
  btnReset.addEventListener("click", () => resetPc());
  btnStop.addEventListener("click", stopPcDemo);

  // Demo 1: Full buffer blocks Producer safely, then Consumer consumes 1 and wakes Producer! (n=2)
  document.getElementById("pc-demo-full").addEventListener("click", () => {
    playPcDemo(
      { mode: "safe", capacity: 2 },
      [
        "P","P","P","P","P", // Fill slot 0 (#1)
        "P","P","P","P","P", // Fill slot 1 (#2) -> Buffer FULL!
        "P",                 // 3rd wait(empty): empty 0 -> -1, Producer BLOCKED (no lock held!)
        "C","C","C","C","C", // Consumer takes #1 & signals empty (-1 -> 0) -> Wakes Producer!
        "P","P","P","P"      // Woken Producer resumes at wait(mutex) & puts #3 into slot 0!
      ]
    );
  });

  // Demo 2: Reversed wait order triggers Deadlock when buffer is full! (n=2)
  document.getElementById("pc-demo-deadlock").addEventListener("click", () => {
    playPcDemo(
      { mode: "deadlock", capacity: 2 },
      [
        "P","P","P","P","P", // Fill slot 0 (#1)
        "P","P","P","P","P", // Fill slot 1 (#2) -> Buffer FULL!
        "P",                 // wait(mutex) -> Producer grabs mutex!
        "P",                 // wait(empty) -> empty 0 -> -1, Producer BLOCKED while holding mutex!
        "C"                  // wait(mutex) -> mutex 0 -> -1, Consumer BLOCKED -> DEADLOCK!
      ]
    );
  });

  // Demo 3: Empty buffer blocks Consumer safely, then Producer produces 1 and wakes Consumer! (n=2)
  document.getElementById("pc-demo-empty").addEventListener("click", () => {
    playPcDemo(
      { mode: "safe", capacity: 2 },
      [
        "C",                 // wait(full) -> full 0 -> -1, Consumer BLOCKED
        "P","P","P","P","P", // Producer puts #1 & signals full (-1 -> 0) -> Wakes Consumer!
        "C","C","C","C"      // Woken Consumer resumes at wait(mutex) & consumes #1!
      ]
    );
  });

  // Boot Tab 2
  resetPc();
})();
