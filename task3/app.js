/* =========================================================
   Task 3: Page Replacement Simulator Engine & UI Controller
   Algorithms: FIFO, LRU, Clock (Second-Chance) + Belady Checker
   ========================================================= */

const PRESETS = {
  textbook: {
    name: "課本 Ch10 經典案例",
    refs: [7, 0, 1, 2, 0, 3, 0, 4, 2, 3, 0, 3, 2, 1, 2, 0, 1, 7, 0, 1],
    frames: 3,
    algo: "FIFO"
  },
  belady: {
    name: "Belady's Anomaly 異常案例",
    refs: [1, 2, 3, 4, 1, 2, 5, 1, 2, 3, 4, 5],
    frames: 3,
    algo: "FIFO"
  },
  clock: {
    name: "Clock 第二次機會示範",
    refs: [2, 3, 2, 1, 5, 2, 4, 5, 3, 2, 5, 2],
    frames: 3,
    algo: "CLOCK"
  }
};

const ALGO_INFO = {
  FIFO: "<strong>FIFO（先進先出）</strong>：永遠淘汰「最早進入記憶體」的分頁，不考慮它近期有沒有被使用。實作最簡單，但可能發生 <strong>Belady's Anomaly</strong>（增加 Frame 數反而造成更多 Page Fault）。",
  LRU: "<strong>LRU（最近最少使用）</strong>：淘汰「最久沒有被存取過」的分頁。利用時間局部性 (Temporal Locality)，實務效果佳且具備 Stack Property，<strong>絕不會發生 Belady's Anomaly</strong>。",
  CLOCK: "<strong>Clock / Second-Chance（時鐘第二次機會）</strong>：FIFO 的改良版！每個 Frame 附帶一個 <code>Reference Bit (R)</code>，命中或載入時設為 1。需要置換時，指針遇到 <code>R=1</code> 會將其清為 <code>0</code> 並給予第二次機會，直到找到 <code>R=0</code> 才置換。"
};

// State
let refString = [...PRESETS.textbook.refs];
let numFrames = 3;
let currentAlgo = "FIFO";
let simResult = null;
let currentStep = 0; // 0 .. refString.length - 1
let playTimer = null;

// DOM Refs
const refInput = document.getElementById("ref-input");
const refError = document.getElementById("ref-error");
const frameRange = document.getElementById("frame-range");
const frameNum = document.getElementById("frame-num");
const frameHint = document.getElementById("frame-hint");
const algoTabs = document.querySelectorAll(".algo-tab");
const algoExplain = document.getElementById("algo-explain");

const comparePanel = document.getElementById("compare-panel");
const compareCards = document.getElementById("compare-cards");
const compareDivergeBox = document.getElementById("compare-diverge-box");

const beladyPanel = document.getElementById("belady-panel");
const beladySummary = document.getElementById("belady-summary");
const beladyBars = document.getElementById("belady-bars");

const stepStatus = document.getElementById("step-status");
const narratorBox = document.getElementById("narrator-box");
const narratorStep = document.getElementById("narrator-step");
const narratorText = document.getElementById("narrator-text");

const btnPrev = document.getElementById("btn-prev");
const btnPlay = document.getElementById("btn-play");
const btnNext = document.getElementById("btn-next");
const stepScrubber = document.getElementById("step-scrubber");
const speedSelect = document.getElementById("speed-select");

const refStrip = document.getElementById("ref-strip");
const framesGrid = document.getElementById("frames-grid");
const stageBadge = document.getElementById("stage-badge");
const insightTitle = document.getElementById("insight-title");
const insightSub = document.getElementById("insight-sub");
const insightBody = document.getElementById("insight-body");
const metricsGrid = document.getElementById("metrics-grid");
const matrixTable = document.getElementById("matrix-table");

/* =========================================================
   Core Page Replacement Simulation Engine
   ========================================================= */
function simulateReplacement(refs, nf, algo) {
  const frames = Array(nf).fill(null);
  const steps = [];
  let hits = 0;
  let faults = 0;

  // Algo-specific state
  const fifoQueue = [];     // frame indices in arrival order
  const enteredAt = Array(nf).fill(null); // step index (1-based) when current page entered frame
  const lastUsed = new Map(); // page -> step index (1-based)
  const lruStack = [];      // MRU at index 0, LRU at end
  const refBits = Array(nf).fill(0);
  let clockPtr = 0;

  for (let i = 0; i < refs.length; i++) {
    const stepNo = i + 1;
    const pg = refs[i];
    const hitIdx = frames.indexOf(pg);
    let result = "FAULT";
    let targetIdx = -1;
    let victim = null;
    let reason = "";
    let clockScans = [];

    if (hitIdx !== -1) {
      result = "HIT";
      hits += 1;
      targetIdx = hitIdx;

      if (algo === "FIFO") {
        reason = `存取 <strong>Page ${pg}</strong>：已存在於 <strong>Frame ${hitIdx}</strong>，發生 <strong>Page Hit</strong>！（FIFO 不會改變它的排隊順序，仍為第 ${fifoQueue.indexOf(hitIdx) + 1} 順位）。`;
      } else if (algo === "LRU") {
        lastUsed.set(pg, stepNo);
        const pos = lruStack.indexOf(pg);
        if (pos !== -1) lruStack.splice(pos, 1);
        lruStack.unshift(pg);
        reason = `存取 <strong>Page ${pg}</strong>：已存在於 <strong>Frame ${hitIdx}</strong>，發生 <strong>Page Hit</strong>！更新「上次使用時間 = t${stepNo}」，並將它移回 <strong>MRU 最頂端</strong>。`;
      } else {
        const oldR = refBits[hitIdx];
        refBits[hitIdx] = 1;
        reason = `存取 <strong>Page ${pg}</strong>：已存在於 <strong>Frame ${hitIdx}</strong>，發生 <strong>Page Hit</strong>！將 Reference Bit 設為 <code>R = 1</code>${oldR === 0 ? "（0 → 1，重新獲得第二次機會）" : "（維持 1）"}。`;
      }
    } else {
      result = "FAULT";
      faults += 1;
      const emptyIdx = frames.indexOf(null);

      if (emptyIdx !== -1) {
        targetIdx = emptyIdx;
        frames[emptyIdx] = pg;
        enteredAt[emptyIdx] = stepNo;

        if (algo === "FIFO") {
          fifoQueue.push(emptyIdx);
          reason = `存取 <strong>Page ${pg}</strong>：不在記憶體中（<strong>Page Fault</strong>）。直接載入空閒的 <strong>Frame ${emptyIdx}</strong>，並加入 FIFO 佇列尾端。`;
        } else if (algo === "LRU") {
          lastUsed.set(pg, stepNo);
          lruStack.unshift(pg);
          reason = `存取 <strong>Page ${pg}</strong>：不在記憶體中（<strong>Page Fault</strong>）。直接載入空閒的 <strong>Frame ${emptyIdx}</strong>，記錄使用時間 <code>t${stepNo}</code> 並置於 MRU 頂端。`;
        } else {
          refBits[emptyIdx] = 1;
          clockPtr = (emptyIdx + 1) % nf;
          reason = `存取 <strong>Page ${pg}</strong>：不在記憶體中（<strong>Page Fault</strong>）。載入空閒的 <strong>Frame ${emptyIdx}</strong>，設 <code>R = 1</code>，指針移至 Frame ${clockPtr}。`;
        }
      } else {
        // Memory is full -> Eviction required!
        if (algo === "FIFO") {
          const vIdx = fifoQueue.shift();
          victim = frames[vIdx];
          const vEntered = enteredAt[vIdx];
          frames[vIdx] = pg;
          enteredAt[vIdx] = stepNo;
          fifoQueue.push(vIdx);
          targetIdx = vIdx;
          reason = `存取 <strong>Page ${pg}</strong>：記憶體已滿（<strong>Page Fault</strong>）。依 FIFO 選出最早載入（於 t${vEntered} 進入）的 <strong>Page ${victim}（Frame ${vIdx}）</strong> 作為 Victim 移出，換入 Page ${pg}。`;
        } else if (algo === "LRU") {
          const lruPage = lruStack.pop();
          const vIdx = frames.indexOf(lruPage);
          const vLast = lastUsed.get(lruPage);
          victim = lruPage;
          frames[vIdx] = pg;
          enteredAt[vIdx] = stepNo;
          lastUsed.set(pg, stepNo);
          lruStack.unshift(pg);
          targetIdx = vIdx;
          reason = `存取 <strong>Page ${pg}</strong>：記憶體已滿（<strong>Page Fault</strong>）。比較所有頁面，<strong>Page ${victim}（Frame ${vIdx}）</strong> 最久沒使用（上次用是 t${vLast}），將其置換為 Page ${pg}。`;
        } else {
          // Clock (Second-Chance) scan
          let guard = 0;
          while (refBits[clockPtr] === 1 && guard <= nf) {
            clockScans.push(`Frame ${clockPtr} (Page ${frames[clockPtr]}): R=1 → 清為 0，給第二次機會，跳過！`);
            refBits[clockPtr] = 0;
            clockPtr = (clockPtr + 1) % nf;
            guard++;
          }
          const vIdx = clockPtr;
          victim = frames[vIdx];
          clockScans.push(`Frame ${vIdx} (Page ${victim}): R=0 → 選為 Victim，置換為 Page ${pg} (R=1)`);
          frames[vIdx] = pg;
          enteredAt[vIdx] = stepNo;
          refBits[vIdx] = 1;
          clockPtr = (vIdx + 1) % nf;
          targetIdx = vIdx;

          const skipNote = clockScans.length > 1
            ? `指針依序給予 ${clockScans.length - 1} 個頁面第二次機會（R: 1→0）後，`
            : "指針當下所指的頁面剛好為 R=0，";
          reason = `存取 <strong>Page ${pg}</strong>：記憶體已滿（<strong>Page Fault</strong>）。${skipNote}淘汰 <strong>Page ${victim}（Frame ${vIdx}）</strong>，換入 Page ${pg}（設 R=1），指針移至 Frame ${clockPtr}。`;
        }
      }
    }

    // Determine who would be the NEXT victim if a fault happens next (for visual cue)
    let nextVictimIdx = null;
    if (frames.every(f => f !== null)) {
      if (algo === "FIFO") {
        nextVictimIdx = fifoQueue[0];
      } else if (algo === "LRU") {
        const nextLruPage = lruStack[lruStack.length - 1];
        nextVictimIdx = frames.indexOf(nextLruPage);
      } else {
        nextVictimIdx = clockPtr;
      }
    }

    // Snapshot metadata per frame
    const frameMeta = frames.map((p, idx) => {
      if (p === null) return null;
      return {
        page: p,
        enteredAt: enteredAt[idx],
        fifoRank: algo === "FIFO" ? fifoQueue.indexOf(idx) + 1 : null,
        lastUsed: algo === "LRU" ? lastUsed.get(p) : null,
        refBit: algo === "CLOCK" ? refBits[idx] : null
      };
    });

    steps.push({
      stepNo,
      page: pg,
      result,
      targetIdx,
      victim,
      reason,
      frames: [...frames],
      frameMeta,
      fifoOrder: fifoQueue.map(idx => ({ frameIdx: idx, page: frames[idx], enteredAt: enteredAt[idx] })),
      lruOrder: lruStack.map(p => ({ page: p, frameIdx: frames.indexOf(p), lastUsed: lastUsed.get(p) })),
      clockPtr,
      refBits: [...refBits],
      clockScans,
      nextVictimIdx,
      cumHits: hits,
      cumFaults: faults
    });
  }

  return {
    algo,
    refs: [...refs],
    numFrames: nf,
    steps,
    totalHits: hits,
    totalFaults: faults,
    hitRate: refs.length > 0 ? (hits / refs.length) * 100 : 0,
    faultRate: refs.length > 0 ? (faults / refs.length) * 100 : 0
  };
}

/* =========================================================
   UI Rendering
   ========================================================= */
function updateAlgoUI() {
  algoTabs.forEach(t => t.classList.toggle("active", t.dataset.algo === currentAlgo));
  algoExplain.innerHTML = ALGO_INFO[currentAlgo];
}

function renderRefStrip() {
  refStrip.innerHTML = simResult.steps.map((st, idx) => {
    let cls = "ref-pill";
    let resText = "·";
    if (idx < currentStep) {
      cls += st.result === "HIT" ? " past-hit" : " past-fault";
      resText = st.result === "HIT" ? "H" : "F";
    } else if (idx === currentStep) {
      cls += " current " + (st.result === "HIT" ? "past-hit" : "past-fault");
      resText = st.result === "HIT" ? "HIT" : "FAULT";
    } else {
      cls += " future";
    }
    return `
      <div class="${cls}" data-step="${idx}" title="Step ${st.stepNo}: Page ${st.page} (${st.result})">
        <span class="rp-idx">t${st.stepNo}</span>
        <span class="rp-num">${st.page}</span>
        <span class="rp-res">${resText}</span>
      </div>
    `;
  }).join("");

  refStrip.querySelectorAll(".ref-pill").forEach(el => {
    el.addEventListener("click", () => {
      stopPlay();
      currentStep = Number(el.dataset.step);
      renderStep();
    });
  });

  // Auto-scroll active pill into view smoothly
  const activeEl = refStrip.querySelector(".ref-pill.current");
  if (activeEl) {
    activeEl.scrollIntoView({ behavior: "smooth", inline: "center", block: "nearest" });
  }
}

function renderClockSvg(st) {
  const nf = simResult.numFrames;
  const cx = 130, cy = 118, r = 74;
  let nodesHtml = "";

  for (let i = 0; i < nf; i++) {
    const angle = (-Math.PI / 2) + (2 * Math.PI * i) / nf;
    const x = cx + r * Math.cos(angle);
    const y = cy + r * Math.sin(angle);
    const p = st.frames[i];
    const rb = st.refBits[i];
    const isPtr = st.clockPtr === i;
    const isTarget = st.targetIdx === i;

    const fill = p === null ? "#f1f5f9"
      : isTarget ? (st.result === "HIT" ? "#dcfce7" : "#ffe4e6")
      : rb === 1 ? "#eff6ff" : "#fffbeb";
    const stroke = isPtr ? "#7c3aed" : (isTarget ? (st.result === "HIT" ? "#059669" : "#e11d48") : "#94a3b8");
    const strokeW = isPtr || isTarget ? 3 : 1.5;

    nodesHtml += `
      <g>
        <circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="25" fill="${fill}" stroke="${stroke}" stroke-width="${strokeW}"></circle>
        <text x="${x.toFixed(1)}" y="${(y - 7).toFixed(1)}" text-anchor="middle" font-size="9.5" fill="#64748b" font-weight="700">F${i}</text>
        <text x="${x.toFixed(1)}" y="${(y + 7).toFixed(1)}" text-anchor="middle" font-size="14" fill="#0f172a" font-weight="800">${p === null ? "—" : p}</text>
        <text x="${x.toFixed(1)}" y="${(y + 19).toFixed(1)}" text-anchor="middle" font-size="9.5" fill="${rb === 1 ? "#2563eb" : "#d97706"}" font-weight="800">${p === null ? "" : "R=" + rb}</text>
      </g>
    `;
  }

  // Clock hand pointing to current clockPtr (next scan position)
  const ptrAngle = (-Math.PI / 2) + (2 * Math.PI * st.clockPtr) / nf;
  const hx = cx + (r - 30) * Math.cos(ptrAngle);
  const hy = cy + (r - 30) * Math.sin(ptrAngle);

  const scanHtml = st.clockScans.length > 0
    ? `<div class="clock-scan-log"><strong>本步指針掃描紀錄：</strong><br>${st.clockScans.map(s => `• ${s}`).join("<br>")}</div>`
    : `<div class="clock-scan-log">紫框與指針指向 <strong>Frame ${st.clockPtr}</strong>（下一次 Page Fault 時從這裡開始掃描）。</div>`;

  return `
    <div class="clock-svg-wrap">
      <svg viewBox="0 0 260 236" width="248" height="224" aria-label="Clock 時鐘環狀示意圖">
        <circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="#cbd5e1" stroke-width="2" stroke-dasharray="4 4"></circle>
        <line x1="${cx}" y1="${cy}" x2="${hx.toFixed(1)}" y2="${hy.toFixed(1)}" stroke="#7c3aed" stroke-width="3.5" stroke-linecap="round"></line>
        <circle cx="${cx}" cy="${cy}" r="6" fill="#7c3aed"></circle>
        ${nodesHtml}
      </svg>
      ${scanHtml}
    </div>
  `;
}

function renderInsightPanel(st) {
  if (currentAlgo === "FIFO") {
    insightTitle.textContent = "📋 FIFO 佇列順序（最老 → 最新）";
    insightSub.textContent = "最上方為下一個 Victim";
    if (st.fifoOrder.length === 0) {
      insightBody.innerHTML = `<span style="color:#94a3b8;font-size:13px;">尚無資料</span>`;
      return;
    }
    insightBody.innerHTML = `<div class="order-list">` + st.fifoOrder.map((item, i) => `
      <div class="order-row ${i === 0 ? "is-victim-cand" : ""}">
        <div>
          <strong>#${i + 1} · Page ${item.page}</strong>
          <small style="color:#64748b;margin-left:6px;">(Frame ${item.frameIdx}, t${item.enteredAt} 載入)</small>
        </div>
        ${i === 0 ? '<span class="badge badge-amber">下一個 Victim</span>' : (i === st.fifoOrder.length - 1 ? '<span class="badge badge-blue">最新</span>' : '')}
      </div>
    `).join("") + `</div>`;
  } else if (currentAlgo === "LRU") {
    insightTitle.textContent = "📚 LRU 使用順序條（MRU → LRU）";
    insightSub.textContent = "最底端為下一個 Victim";
    if (st.lruOrder.length === 0) {
      insightBody.innerHTML = `<span style="color:#94a3b8;font-size:13px;">尚無資料</span>`;
      return;
    }
    insightBody.innerHTML = `<div class="order-list">` + st.lruOrder.map((item, i) => {
      const isTop = i === 0;
      const isBot = i === st.lruOrder.length - 1 && st.lruOrder.length === simResult.numFrames;
      return `
        <div class="order-row ${isTop ? "is-mru" : ""} ${isBot ? "is-victim-cand" : ""}">
          <div>
            <strong>Page ${item.page}</strong>
            <small style="color:#64748b;margin-left:6px;">(Frame ${item.frameIdx} · 上次用 t${item.lastUsed})</small>
          </div>
          ${isTop ? '<span class="badge badge-green">MRU 最近用</span>' : (isBot ? '<span class="badge badge-amber">LRU 下個 Victim</span>' : '')}
        </div>
      `;
    }).join("") + `</div>`;
  } else {
    insightTitle.textContent = "🕒 Clock 環狀指針與 Reference Bit";
    insightSub.textContent = `目前指針：Frame ${st.clockPtr}`;
    insightBody.innerHTML = renderClockSvg(st);
  }
}

function renderStep() {
  const st = simResult.steps[currentStep];
  const total = simResult.steps.length;

  stepStatus.textContent = `Step ${st.stepNo} / ${total}`;
  narratorStep.textContent = `t${st.stepNo} · 存取 ${st.page}`;
  narratorText.innerHTML = st.reason;
  narratorBox.className = "narrator " + (st.result === "HIT" ? "is-hit" : "is-fault");

  stepScrubber.value = currentStep;
  btnPrev.disabled = currentStep <= 0;
  btnNext.disabled = currentStep >= total - 1;

  stageBadge.textContent = st.result === "HIT"
    ? "✅ PAGE HIT"
    : (st.victim !== null ? `🔄 PAGE FAULT (踢出 ${st.victim})` : "📥 PAGE FAULT (載入空框)");
  stageBadge.className = "badge " + (st.result === "HIT" ? "badge-green" : "badge-amber");
  if (st.result === "FAULT") {
    stageBadge.style.background = "#ffe4e6";
    stageBadge.style.color = "#be123c";
  } else {
    stageBadge.style.background = "";
    stageBadge.style.color = "";
  }

  // Render Frames Grid
  framesGrid.innerHTML = st.frames.map((pg, idx) => {
    const meta = st.frameMeta[idx];
    const isTarget = st.targetIdx === idx;
    const isNextVic = st.nextVictimIdx === idx && !isTarget;
    let cls = "frame-card";
    if (pg === null) cls += " empty";
    else if (isTarget) cls += (st.result === "HIT" ? " hit-flash" : " fault-flash");
    else if (isNextVic) cls += " next-victim";

    let metaText = "空白可用";
    if (meta) {
      if (currentAlgo === "FIFO") metaText = `排隊 #${meta.fifoRank}（t${meta.enteredAt} 進）`;
      else if (currentAlgo === "LRU") metaText = `上次使用：t${meta.lastUsed}`;
      else metaText = `Ref Bit: R = ${meta.refBit}` + (st.clockPtr === idx ? " 👈 指針" : "");
    }

    let actionPill = "";
    if (isTarget) {
      if (st.result === "HIT") actionPill = `<span class="fc-hit-note">✓ 命中 HIT</span>`;
      else if (st.victim !== null) actionPill = `<span class="fc-evict-note">取代 Page ${st.victim}</span>`;
      else actionPill = `<span class="fc-evict-note" style="background:#dbeafe;color:#1d4ed8;">新載入</span>`;
    } else if (isNextVic) {
      actionPill = `<span class="badge badge-amber" style="margin-top:5px;font-size:10.5px;">${currentAlgo === "CLOCK" ? "指針所指" : "下個 Victim"}</span>`;
    }

    return `
      <div class="${cls}">
        <div class="fc-head">
          <span>Frame ${idx}</span>
          ${currentAlgo === "CLOCK" && meta ? `<span class="badge ${meta.refBit === 1 ? "badge-blue" : "badge-amber"}" style="font-size:10px;padding:1px 6px;">R=${meta.refBit}</span>` : ""}
        </div>
        <div class="fc-page">${pg === null ? "空" : pg}</div>
        <div class="fc-meta">${metaText}</div>
        ${actionPill}
      </div>
    `;
  }).join("");

  renderInsightPanel(st);
  renderRefStrip();
  renderMetrics(st);
  highlightMatrixColumn();
}

function renderMetrics(st) {
  const doneCount = st.stepNo;
  const hitRateCur = ((st.cumHits / doneCount) * 100).toFixed(1);
  const faultRateCur = ((st.cumFaults / doneCount) * 100).toFixed(1);
  metricsGrid.innerHTML = `
    <div class="metric-card" style="border-left:4px solid var(--rose);">
      <div class="metric-label">累計 Page Faults（缺頁）</div>
      <div class="metric-val">${st.cumFaults} <small style="font-size:13px;color:#64748b;font-weight:600;">/ 總計 ${simResult.totalFaults}</small></div>
      <div class="metric-sub">至本步缺頁率 ${faultRateCur}%（全序列 ${simResult.faultRate.toFixed(1)}%）</div>
    </div>
    <div class="metric-card" style="border-left:4px solid var(--emerald);">
      <div class="metric-label">累計 Page Hits（命中）</div>
      <div class="metric-val">${st.cumHits} <small style="font-size:13px;color:#64748b;font-weight:600;">/ 總計 ${simResult.totalHits}</small></div>
      <div class="metric-sub">至本步命中率 ${hitRateCur}%（全序列 ${simResult.hitRate.toFixed(1)}%）</div>
    </div>
    <div class="metric-card" style="border-left:4px solid var(--purple);">
      <div class="metric-label">目前設定</div>
      <div class="metric-val">${currentAlgo}</div>
      <div class="metric-sub">${simResult.numFrames} Frames · 序列長度 ${simResult.refs.length}</div>
    </div>
  `;
}

function renderMatrix() {
  const { steps, numFrames: nf } = simResult;
  let thead = `<thead><tr><th class="sticky-col">步驟 / 頁面</th>`;
  steps.forEach((st, idx) => {
    thead += `<th class="col-clickable" data-col="${idx}"><div style="font-size:10px;color:#94a3b8;">t${st.stepNo}</div><div style="font-size:15px;color:#0f172a;">${st.page}</div></th>`;
  });
  thead += `</tr></thead>`;

  let tbody = `<tbody>`;
  for (let f = 0; f < nf; f++) {
    tbody += `<tr><td class="sticky-col">Frame ${f}</td>`;
    steps.forEach((st, idx) => {
      const val = st.frames[f];
      let cls = "col-clickable";
      if (st.targetIdx === f) {
        if (st.result === "HIT") cls += " cell-hit";
        else if (st.victim !== null) cls += " cell-replaced";
        else cls += " cell-fault";
      }
      const rSuffix = (currentAlgo === "CLOCK" && val !== null)
        ? `<sub style="font-size:9px;color:#64748b;">(${st.refBits[f]})</sub>`
        : "";
      tbody += `<td class="${cls}" data-col="${idx}">${val === null ? "—" : val + rSuffix}</td>`;
    });
    tbody += `</tr>`;
  }

  // Result row (H / F)
  tbody += `<tr><td class="sticky-col">結果 (H/F)</td>`;
  steps.forEach((st, idx) => {
    const cls = "col-clickable " + (st.result === "HIT" ? "cell-hit" : "cell-fault");
    tbody += `<td class="${cls}" data-col="${idx}">${st.result === "HIT" ? "H" : "F"}</td>`;
  });
  tbody += `</tr>`;

  // Victim row
  tbody += `<tr><td class="sticky-col">被踢出頁</td>`;
  steps.forEach((st, idx) => {
    tbody += `<td class="col-clickable" data-col="${idx}" style="font-size:12px;color:#64748b;">${st.victim !== null ? st.victim : "·"}</td>`;
  });
  tbody += `</tr></tbody>`;

  matrixTable.innerHTML = thead + tbody;

  matrixTable.querySelectorAll("[data-col]").forEach(cell => {
    cell.addEventListener("click", () => {
      stopPlay();
      currentStep = Number(cell.dataset.col);
      renderStep();
    });
  });
}

function highlightMatrixColumn() {
  matrixTable.querySelectorAll(".col-current").forEach(el => el.classList.remove("col-current"));
  matrixTable.querySelectorAll(`[data-col="${currentStep}"]`).forEach(el => el.classList.add("col-current"));
}

/* =========================================================
   Comparison Panel (FIFO vs. LRU vs. Clock)
   ========================================================= */
function renderComparePanel() {
  if (!comparePanel.classList.contains("open")) return;
  const rFifo = simulateReplacement(refString, numFrames, "FIFO");
  const rLru = simulateReplacement(refString, numFrames, "LRU");
  const rClk = simulateReplacement(refString, numFrames, "CLOCK");
  const list = [
    { name: "FIFO（先進先出）", color: "#2563eb", res: rFifo },
    { name: "LRU（最近最少使用）", color: "#059669", res: rLru },
    { name: "Clock（第二次機會）", color: "#7c3aed", res: rClk }
  ];

  const minFault = Math.min(...list.map(x => x.res.totalFaults));
  const total = refString.length;

  compareCards.innerHTML = list.map(item => {
    const isWin = item.res.totalFaults === minFault;
    const faultPct = (item.res.totalFaults / total) * 100;
    return `
      <div class="cmp-card ${isWin ? "winner" : ""}">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;">
          <strong>${item.name}</strong>
          ${isWin ? '<span class="badge badge-green">最少缺頁</span>' : ''}
        </div>
        <div style="margin-top:8px;font-size:20px;font-weight:900;">
          ${item.res.totalFaults} <small style="font-size:13px;font-weight:600;color:#64748b;">Faults ｜ ${item.res.totalHits} Hits</small>
        </div>
        <div class="bar-track"><div class="bar-fill" style="width:${faultPct}%;background:${item.color};"></div></div>
        <div style="font-size:12px;color:#64748b;">Hit Rate：<strong>${item.res.hitRate.toFixed(1)}%</strong> ｜ Fault Rate：${item.res.faultRate.toFixed(1)}%</div>
      </div>
    `;
  }).join("");

  // Find divergence steps between FIFO and LRU
  const diffs = [];
  for (let i = 0; i < total; i++) {
    const f = rFifo.steps[i];
    const l = rLru.steps[i];
    if (f.result !== l.result) {
      diffs.push({ idx: i, stepNo: i + 1, page: refString[i], fifo: f.result, lru: l.result });
    }
  }

  if (diffs.length === 0) {
    compareDivergeBox.innerHTML = `在目前序列與 ${numFrames} Frames 下，FIFO 與 LRU 每一步的 Hit/Fault 結果完全相同。試著點上方「📚 課本 Ch10」或調整 Frame 數來觀察兩者差異！`;
  } else {
    const diffSummary = rLru.totalFaults < rFifo.totalFaults
      ? `<strong>LRU 比 FIFO 少了 ${rFifo.totalFaults - rLru.totalFaults} 次 Page Fault！</strong>`
      : rFifo.totalFaults < rLru.totalFaults
        ? `有趣的是，在此序列下 FIFO 反而比 LRU 少了 ${rLru.totalFaults - rFifo.totalFaults} 次 Fault！`
        : `兩者總缺頁數相同，但在以下步驟做出了不同判斷：`;
    const btns = diffs.map(d =>
      `<button class="diverge-btn" data-jump="${d.idx}">t${d.stepNo} (頁 ${d.page})：FIFO ${d.fifo} vs LRU ${d.lru}</button>`
    ).join("");
    compareDivergeBox.innerHTML = `${diffSummary} 點擊下方分歧點可直接跳轉至該步檢視原因：<div class="diverge-chips">${btns}</div>`;
    compareDivergeBox.querySelectorAll("[data-jump]").forEach(btn => {
      btn.addEventListener("click", () => {
        stopPlay();
        currentStep = Number(btn.dataset.jump);
        renderStep();
      });
    });
  }
}

/* =========================================================
   Belady's Anomaly Checker (Frames 1..6 for FIFO vs LRU)
   ========================================================= */
function renderBeladyPanel() {
  if (!beladyPanel.classList.contains("open")) return;
  const maxF = 6;
  const rows = [];
  for (let f = 1; f <= maxF; f++) {
    const rf = simulateReplacement(refString, f, "FIFO");
    const rl = simulateReplacement(refString, f, "LRU");
    rows.push({ f, fifo: rf.totalFaults, lru: rl.totalFaults });
  }

  const anomalies = [];
  for (let i = 1; i < rows.length; i++) {
    if (rows[i].fifo > rows[i - 1].fifo) {
      anomalies.push({ fromF: rows[i - 1].f, fromVal: rows[i - 1].fifo, toF: rows[i].f, toVal: rows[i].fifo });
      rows[i].isAnomaly = true;
    }
  }

  if (anomalies.length > 0) {
    const a = anomalies[0];
    beladySummary.style.borderLeftColor = "var(--rose)";
    beladySummary.style.background = "#fff1f2";
    beladySummary.innerHTML = `🚨 <strong>偵測到 Belady's Anomaly（貝拉迪異常）！</strong>在目前序列下，FIFO 從 <strong>${a.fromF} Frames（${a.fromVal} 次 Fault）</strong> 增加到 <strong>${a.toF} Frames（${a.toVal} 次 Fault）</strong> 時，記憶體變大卻反而產生更多缺頁！反觀 <strong>LRU</strong> 因具備 Stack Property，Page Fault 始終單調遞減（不會異常）。`;
  } else {
    beladySummary.style.borderLeftColor = "var(--primary)";
    beladySummary.style.background = "#eff6ff";
    beladySummary.innerHTML = `目前這組序列在 1～6 Frames 內未出現 Belady 異常。點擊右上角「<strong>載入經典 Belady 序列</strong>」（<code>1,2,3,4,1,2,5,1,2,3,4,5</code>），即可親眼見證 FIFO 在 F=3 (9次) → F=4 (10次) 缺頁不降反升！`;
  }

  const maxVal = Math.max(...rows.map(r => Math.max(r.fifo, r.lru)), 1);
  beladyBars.innerHTML = rows.map(r => {
    const hFifo = Math.max(12, Math.round((r.fifo / maxVal) * 86));
    const hLru = Math.max(12, Math.round((r.lru / maxVal) * 86));
    return `
      <div class="belady-col ${r.isAnomaly ? "anomaly" : ""}">
        <div style="font-weight:800;font-size:13px;">${r.f} Frames ${r.isAnomaly ? '<span style="color:#e11d48;">⚠️異常</span>' : ''}</div>
        <div class="belady-pair">
          <div class="b-bar-wrap" style="color:#2563eb;">
            <span>${r.fifo}</span>
            <div class="b-bar" style="height:${hFifo}px;background:${r.isAnomaly ? "#e11d48" : "#2563eb"};"></div>
            <span style="font-size:10.5px;">FIFO</span>
          </div>
          <div class="b-bar-wrap" style="color:#059669;">
            <span>${r.lru}</span>
            <div class="b-bar" style="height:${hLru}px;background:#059669;"></div>
            <span style="font-size:10.5px;">LRU</span>
          </div>
        </div>
      </div>
    `;
  }).join("");
}

/* =========================================================
   Playback & Controls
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
  if (currentStep >= simResult.steps.length - 1) {
    currentStep = 0;
    renderStep();
  }
  btnPlay.textContent = "⏸ 暫停播放";
  const delay = Number(speedSelect.value);
  playTimer = setInterval(() => {
    if (currentStep < simResult.steps.length - 1) {
      currentStep++;
      renderStep();
    } else {
      stopPlay();
    }
  }, delay);
}

function runSimulation(resetStep = true) {
  stopPlay();
  simResult = simulateReplacement(refString, numFrames, currentAlgo);
  stepScrubber.max = Math.max(0, simResult.steps.length - 1);
  currentStep = resetStep ? 0 : Math.min(currentStep, simResult.steps.length - 1);

  frameHint.textContent = `目前 ${numFrames} 個 Frames`;
  renderMatrix();
  renderStep();
  renderComparePanel();
  renderBeladyPanel();
}

function parseRefInput() {
  const raw = refInput.value.trim();
  if (!raw) {
    refError.textContent = "請輸入至少 1 個頁面編號（非負整數）。";
    refError.style.display = "block";
    return false;
  }
  const tokens = raw.split(/[\s,，]+/).filter(Boolean);
  const nums = [];
  for (const tk of tokens) {
    if (!/^\d+$/.test(tk)) {
      refError.textContent = `「${tk}」不是有效的非負整數，請以空白或逗號分隔數字。`;
      refError.style.display = "block";
      return false;
    }
    const v = parseInt(tk, 10);
    if (v > 99) {
      refError.textContent = "單一頁面編號請介於 0 ～ 99。";
      refError.style.display = "block";
      return false;
    }
    nums.push(v);
  }
  if (nums.length > 40) {
    refError.textContent = "為保持表格清晰，建議輸入不超過 40 個存取步驟。";
    refError.style.display = "block";
    return false;
  }
  refError.style.display = "none";
  refString = nums;
  refInput.value = nums.join(", ");
  return true;
}

// Wire events
document.getElementById("btn-apply-ref").addEventListener("click", () => {
  if (parseRefInput()) runSimulation(true);
});
refInput.addEventListener("keydown", e => {
  if (e.key === "Enter" && parseRefInput()) runSimulation(true);
});

function setFrames(val) {
  let n = parseInt(val, 10);
  if (isNaN(n) || n < 1) n = 1;
  if (n > 7) n = 7;
  numFrames = n;
  frameRange.value = n;
  frameNum.value = n;
  runSimulation(true);
}
frameRange.addEventListener("input", e => setFrames(e.target.value));
frameNum.addEventListener("change", e => setFrames(e.target.value));

algoTabs.forEach(tab => {
  tab.addEventListener("click", () => {
    currentAlgo = tab.dataset.algo;
    updateAlgoUI();
    runSimulation(false);
  });
});

document.querySelectorAll("[data-preset]").forEach(btn => {
  btn.addEventListener("click", () => {
    const p = PRESETS[btn.dataset.preset];
    if (!p) return;
    refString = [...p.refs];
    numFrames = p.frames;
    currentAlgo = p.algo;
    refInput.value = refString.join(", ");
    frameRange.value = numFrames;
    frameNum.value = numFrames;
    refError.style.display = "none";
    updateAlgoUI();
    runSimulation(true);
  });
});

document.getElementById("btn-random-ref").addEventListener("click", () => {
  const len = 15;
  const maxPage = 6;
  const arr = [];
  for (let i = 0; i < len; i++) {
    arr.push(Math.floor(Math.random() * (maxPage + 1)));
  }
  refString = arr;
  refInput.value = arr.join(", ");
  refError.style.display = "none";
  runSimulation(true);
});

document.getElementById("btn-restart").addEventListener("click", () => {
  currentStep = 0;
  renderStep();
  togglePlay();
});
document.getElementById("btn-jump-end").addEventListener("click", () => {
  stopPlay();
  currentStep = simResult.steps.length - 1;
  renderStep();
});

btnPlay.addEventListener("click", togglePlay);
btnPrev.addEventListener("click", () => {
  stopPlay();
  if (currentStep > 0) { currentStep--; renderStep(); }
});
btnNext.addEventListener("click", () => {
  stopPlay();
  if (currentStep < simResult.steps.length - 1) { currentStep++; renderStep(); }
});
stepScrubber.addEventListener("input", e => {
  stopPlay();
  currentStep = Number(e.target.value);
  renderStep();
});
speedSelect.addEventListener("change", () => {
  if (playTimer) { stopPlay(); togglePlay(); }
});

document.getElementById("btn-compare-toggle").addEventListener("click", () => {
  comparePanel.classList.toggle("open");
  if (comparePanel.classList.contains("open")) {
    renderComparePanel();
    comparePanel.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }
});
document.getElementById("btn-close-compare").addEventListener("click", () => comparePanel.classList.remove("open"));

document.getElementById("btn-belady-toggle").addEventListener("click", () => {
  beladyPanel.classList.toggle("open");
  if (beladyPanel.classList.contains("open")) {
    renderBeladyPanel();
    beladyPanel.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }
});
document.getElementById("btn-close-belady").addEventListener("click", () => beladyPanel.classList.remove("open"));
document.getElementById("btn-load-belady-seq").addEventListener("click", () => {
  const p = PRESETS.belady;
  refString = [...p.refs];
  numFrames = 3;
  currentAlgo = "FIFO";
  refInput.value = refString.join(", ");
  frameRange.value = 3;
  frameNum.value = 3;
  updateAlgoUI();
  runSimulation(true);
});

// Boot
updateAlgoUI();
runSimulation(true);
