# Operating System Lab — 創意作業系統互動模擬器

> **GitHub Pages 線上展示網址**：`https://lhy0720.github.io/OS-Simulator-Project/` *(發布後請確認可正常點擊開啟)*

---

## 1. 專題介紹
本專題為作業系統課程彈性學習週實作專案，透過純前端網頁技術（HTML / CSS / Vanilla JavaScript）實作三個可互動、具視覺化與白話決策解說的 OS 模擬器，幫助初學者直觀理解 **CPU 排程**、**程序同步** 與 **頁面置換** 的核心原理。

## 2. 三項任務已實作功能

### Task 1：CPU Scheduling（已完成）
- 自訂程序清單（新增、刪除、隨機產生），自由調整 `Arrival Time` 與 `Burst Time`
- 支援 **FCFS**、**SJF（非搶先）**、**Round Robin（可調 Time Quantum）**
- 動態產生 **Gantt Chart**（含 CPU `IDLE` 區間）與詳細效能指標（`CT`、`TAT`、`WT`、`RT`、平均 Waiting Time、CPU 利用率、Context Switch 次數）

### Task 2：Process Synchronization（已完成，雙實驗架構）
- **實驗一：Race Condition 顯微鏡（基本必備）**
  - 支援雙執行緒（`T1`、`T2`）共用 `counter`，自訂初值與 `+1 / -1` 操作
  - 逐步控制執行 `LOAD`、`ADD / SUB`、`STORE`，對照 **無鎖 (No Lock)** 與 **Mutex 互斥鎖** 模式
  - 即時顯示共享值 `counter`、暫存器 `R1 / R2`、Mutex 鎖持有者與 Waiting Queue
- **實驗二：Producer-Consumer 有限緩衝區（進階加分）**
  - 可調整緩衝區容量（`n = 2 ~ 6`），以 3 個 Blocking Semaphore（`empty`、`full`、`mutex`）控制生產者與消費者同步與互斥
  - 支援切換「✅ 正確順序（先同步、再互斥）」與「💀 錯誤順序（先互斥、再同步）」以親眼驗證死結成因

### Task 3：Page Replacement（開發中）
- 預計實作：自訂 Reference String 與 Frame 數量、FIFO / LRU / Clock 演算法、Hit/Fault 統計與雙軌比較

## 3. 簡要操作方式
1. 開啟首頁 `index.html`（或 GitHub Pages 網址），點選欲體驗的模擬器卡片進入。
2. **Task 1 (CPU 排程)**：點選「經典情境」或修改表格參數，切換 `FCFS / SJF / RR`，利用播放器單步檢視 Ready Queue 與甘特圖，並可點「📊 三演算法同場比較」。
3. **Task 2 (程序同步)**：
   - **實驗一**：切換「無鎖」或「Mutex」模式，手動輪流點擊 `T1 / T2` 下一步或點一鍵劇本（`0 → 1` Lost Update / `0 → 2` Mutex 驗證）。
   - **實驗二**：切換至上方「🧋 實驗二：Producer-Consumer」分頁，手動單步或跑完本輪操作 Producer / Consumer，或點「🚧 滿了阻塞 → 消費喚醒」與「💀 寫反順序：觸發 Deadlock！」。
4. 透過頁首導覽列「← 返回首頁」即可隨時切換回首頁或其他任務。

## 4. 創意設計（讓 OS 原理更容易理解）
- **白話決策解說條 (Live Narrator)**：每推進一步，畫面上方即時以中文白話說明 OS 或 CPU 剛才做了什麼動作及背後原因。
- **Task 1 — 四區即時狀態台＋護衛效應同場對照**：同步呈現「尚未到達 / Ready Queue / CPU 執行槽 / 已完成」，並列比較三演算法與 Context Switch 次數。
- **Task 2 — 雙實驗遞進設計（從互斥到同步＋死結陷阱）**：
  - 實驗一以版本號追蹤即時偵測 **Lost Update**，並以鎖持有者徽章與 **Waiting Queue** 具象化 Mutex 阻塞喚醒流程。
  - 實驗二採用課堂「手搖飲出餐檯」隱喻呈現 `in / out` 循環緩衝區與 3 個 Blocking Semaphore（負值絕對值即排隊人數），更獨創**「正確順序 vs. 寫反順序」切換開關**，讓使用者親眼見證把 `wait(mutex)` 寫在 `wait(empty)` 前面為何會造成 **Deadlock**。

## 5. 測試紀錄（每項至少兩組）

### Task 1：CPU Scheduling 測試紀錄

| 測試編號 | 測試情境與輸入參數 | 預期結果 (Avg WT / Gantt 重點) | 實際結果 | 驗證狀態 |
| :--- | :--- | :--- | :--- | :---: |
| **T1-1** | **護衛效應 (Convoy Effect)**<br>`P1(0,20), P2(0,2), P3(0,2), P4(0,2)`；RR `Q=2` | • FCFS: Avg WT = `16.50`（P1 擋路）<br>• SJF: Avg WT = `3.00`（短工作先跑）<br>• RR(Q=2): Avg WT = `4.50` | • FCFS: `16.50` (`P1[0-20]→P2→P3→P4`)<br>• SJF: `3.00` (`P2→P3→P4→P1`)<br>• RR(Q=2): `4.50` (`CS=4`) | ✅ 通過 |
| **T1-2** | **交錯到達＋CPU 閒置區間**<br>`P1(0,5), P2(1,6), P3(2,2), P4(16,2)`；RR `Q=2` | • 三者皆於 `t=13~16` 出現 `IDLE`<br>• FCFS: Avg WT = `3.25`<br>• SJF: `t=5` 時優先挑 `P3(BT=2)`，Avg WT = `2.25`<br>• RR(Q=2): Avg WT = `3.50` | • 三者皆正確顯示 `IDLE[13-16]`<br>• FCFS: `3.25`<br>• SJF: `2.25` (`P1→P3→P2→IDLE→P4`)<br>• RR(Q=2): `3.50` | ✅ 通過 |

### Task 2：Process Synchronization 測試紀錄

| 測試編號 | 測試情境與輸入參數 | 預期結果 | 實際結果 | 驗證狀態 |
| :--- | :--- | :--- | :--- | :---: |
| **T2-1** | **無鎖模式重現 Lost Update**<br>初值 `counter = 0`，`T1(+1), T2(+1)`<br>交錯：`T1 LOAD → T2 LOAD → T1 ADD → T2 ADD → T1 STORE → T2 STORE` | 兩者皆讀到舊值 `0`，`T2 STORE` 覆蓋 `T1` 結果，最終 `counter = 1` 並觸發 Lost Update 警告 | `R1=1, R2=1`，`Step 6` 偵測到 Lost Update，最終 `counter = 1` | ✅ 通過 |
| **T2-2** | **Mutex 模式驗證互斥保護**<br>初值 `counter = 0`，`T1(+1), T2(+1)`<br>`T1` 持鎖期間 `T2` 嘗試 `acquire(mutex)` | `T2` 進入 `BLOCKED` 與 Waiting Queue；`T1` 解鎖後喚醒 `T2` 讀到 `1`，最終 `counter = 2` | `T2` 正確阻塞並於 `Step 6` 被喚醒，`T2 LOAD` 讀到 `1`，最終 `counter = 2` | ✅ 通過 |
| **T2-3** | **Producer-Consumer 正確順序（滿載阻塞與喚醒）**<br>正確順序、`n = 2`，Producer 連做 2 輪填滿後第 3 次 `wait(empty)`，接著 Consumer 消費 1 輪 | 第 3 次 `wait(empty)` 時 `empty = -1`、Producer 阻塞（不佔 `mutex`）；Consumer 順利取出 `#1` 並 `signal(empty)` 將 `empty` 變回 `0` 且喚醒 Producer 放入 `#3` | Producer 於 `Step 11` 阻塞，Consumer 於 `Step 16` 喚醒 Producer，最終檯面正確存有 `#3` 與 `#2` | ✅ 通過 |
| **T2-4** | **Producer-Consumer 錯誤順序（Deadlock 驗證）**<br>錯誤順序、`n = 2`，填滿緩衝區後 Producer 先 `wait(mutex)` 再 `wait(empty)`，接著 Consumer 執行 `wait(mutex)` | Producer 持有 `mutex` 卻阻塞於 `empty = -1`；Consumer 執行 `wait(mutex)` 阻塞於 `mutex = -1`，雙方同時 BLOCKED 觸發 Deadlock 警報 | `Step 13` 雙方皆進入 `BLOCKED`，系統正確顯示 🚨 DEADLOCK 警報並指出循環等待成因 | ✅ 通過 |

*(Task 3 測試紀錄將於完成對應模擬器後補齊)*

## 6. AI 使用說明
- **使用工具**：Google Gemini
- **使用用途**：協助規劃專案架構、撰寫初始 HTML/CSS/JavaScript 程式碼與設計互動教學元件。
- **自行修改與驗證內容**：
  - Task 1：以手工計算驗證 FCFS、非搶先 SJF 與 Round Robin 的甘特圖與等待時間，並修正護衛效應預設資料。
  - Task 2：驗證無鎖 Lost Update（`0 → 1`）、Mutex 阻塞喚醒（`0 → 2`）以及 Producer-Consumer 三組 Semaphore 劇本（滿載阻塞喚醒、空緩衝阻塞喚醒、錯誤順序死結偵測），確認被喚醒者從 `wait()` 之後續跑且 Undo/Tab 切換無計時器殘留。

## 7. 參考網站與來源
- 介面互動與功能概念參考：NITK OS Simulator（僅作教學功能參考，本專案程式碼皆重新獨立撰寫，未複製原始碼）。
- 演算法與同步機制定義參考：Silberschatz, Galvin, Gagne, *Operating System Concepts (10th Edition)*。
