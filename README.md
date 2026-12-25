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

### Task 2：Process Synchronization（已完成）
- 支援兩個執行緒（`T1`、`T2`）共用全域變數 `counter`，可自訂初值與各自執行 `+1` 或 `-1`
- 提供手動單步控制，自由指定由 `T1` 或 `T2` 執行 `LOAD`、`ADD / SUB`、`STORE`（Mutex 模式下含 `acquire(mutex)` 與 `release(mutex)`）
- 即時顯示主記憶體共享值 `counter`、各執行緒區域暫存器 `R1` / `R2`、Mutex 鎖持有者與 Waiting Queue
- 提供 **無鎖 (No Lock)** 與 **Mutex 互斥鎖** 兩種模式與實驗對照紀錄表

### Task 3：Page Replacement（開發中）
- 預計實作：自訂 Reference String 與 Frame 數量、FIFO / LRU / Clock 演算法、Hit/Fault 統計與雙軌比較

## 3. 簡要操作方式
1. 開啟首頁 `index.html`（或 GitHub Pages 網址），點選欲體驗的模擬器卡片進入。
2. **Task 1 (CPU 排程)**：
   - 點選上方「經典情境」或在表格修改各程序的 Arrival / Burst Time，切換 `FCFS` / `SJF` / `RR`。
   - 使用播放器單步播放、拉動時間軸或點擊甘特圖區塊觀察排程決策，並可點擊「📊 三演算法同場比較」。
3. **Task 2 (程序同步)**：
   - 選擇「🔓 無鎖模式」或「🛡️ Mutex 互斥鎖模式」，可設定 `counter` 初值與操作。
   - 手動輪流點擊「▶ 讓 T1 / T2 執行下一步」自由測試交錯順序，也可按「↩ 撤銷上一步」倒帶重試。
   - 可點擊上方「💥 重現 Lost Update (0 → 1)」或「🛡️ 啟用 Mutex 驗證 (0 → 2)」一鍵自動演示。
4. 透過頁首導覽列「← 返回首頁」即可隨時切換回首頁或其他任務。

## 4. 創意設計（讓 OS 原理更容易理解）
- **白話決策解說條 (Live Narrator)**：每推進一步，畫面上方即時以中文白話說明 OS 或 CPU 剛才做了什麼動作及背後原因。
- **Task 1 — 四區即時狀態台＋護衛效應同場對照**：同步呈現「尚未到達 / Ready Queue / CPU 執行槽 / 已完成」，並列比較三演算法與 Context Switch 次數。
- **Task 2 — 資料流顯微鏡、Waiting Queue 與 Lost Update 即時偵測**：
  - 視覺化主記憶體 `counter` 與 `R1`、`R2` 之間的資料流向，並自動追蹤版本號：當執行緒寫回過時資料時，立即亮紅燈標示 **Lost Update**。
  - Mutex 模式下具象化 **鎖持有者徽章 (`🔑 持有 Mutex`)** 與 **Waiting Queue（阻塞佇列）**，完整呈現「搶鎖失敗 → BLOCKED 排隊 → 解鎖自動喚醒」流程。
  - 內建「實驗對照紀錄表」，自動累積無鎖與 Mutex 的執行結果方便對比。

## 5. 測試紀錄（每項至少兩組）

### Task 1：CPU Scheduling 測試紀錄

| 測試編號 | 測試情境與輸入參數 | 預期結果 (Avg WT / Gantt 重點) | 實際結果 | 驗證狀態 |
| :--- | :--- | :--- | :--- | :---: |
| **T1-1** | **護衛效應 (Convoy Effect)**<br>`P1(0,20), P2(0,2), P3(0,2), P4(0,2)`；RR `Q=2` | • FCFS: Avg WT = `16.50`（P1 擋路）<br>• SJF: Avg WT = `3.00`（短工作先跑）<br>• RR(Q=2): Avg WT = `4.50` | • FCFS: `16.50` (`P1[0-20]→P2→P3→P4`)<br>• SJF: `3.00` (`P2→P3→P4→P1`)<br>• RR(Q=2): `4.50` (`CS=4`) | ✅ 通過 |
| **T1-2** | **交錯到達＋CPU 閒置區間**<br>`P1(0,5), P2(1,6), P3(2,2), P4(16,2)`；RR `Q=2` | • 三者皆於 `t=13~16` 出現 `IDLE`<br>• FCFS: Avg WT = `3.25`<br>• SJF: `t=5` 時優先挑 `P3(BT=2)`，Avg WT = `2.25`<br>• RR(Q=2): Avg WT = `3.50` | • 三者皆正確顯示 `IDLE[13-16]`<br>• FCFS: `3.25`<br>• SJF: `2.25` (`P1→P3→P2→IDLE→P4`)<br>• RR(Q=2): `3.50` | ✅ 通過 |

### Task 2：Process Synchronization 測試紀錄

| 測試編號 | 測試情境與輸入參數 | 預期結果 | 實際結果 | 驗證狀態 |
| :--- | :--- | :--- | :--- | :---: |
| **T2-1** | **無鎖模式重現 Lost Update**<br>初值 `counter = 0`，`T1(+1), T2(+1)`<br>交錯順序：`T1 LOAD → T2 LOAD → T1 ADD → T2 ADD → T1 STORE → T2 STORE` | 兩者皆讀到舊值 `0`，`T2 STORE` 覆蓋 `T1` 結果，最終 `counter = 1`（應為 `2`）並觸發 Lost Update 警告 | `R1=1, R2=1`，`Step 6` 偵測到 Lost Update，最終 `counter = 1` | ✅ 通過 |
| **T2-2** | **Mutex 模式驗證互斥保護**<br>初值 `counter = 0`，`T1(+1), T2(+1)`<br>順序：`T1 LOCK → T1 LOAD → T2 LOCK(被擋進 Waiting Queue) → T1 ADD/STORE/UNLOCK(喚醒 T2) → T2 LOAD/ADD/STORE/UNLOCK` | `T2` 於 `T1` 持有鎖時進入 `BLOCKED` 狀態與 Waiting Queue；`T1` 釋放鎖後喚醒 `T2` 讀到 `1`，最終 `counter = 2` | `T2` 正確阻塞並於 `Step 6` 被喚醒，`T2 LOAD` 讀到 `1`，最終 `counter = 2` | ✅ 通過 |
| **T2-3** | **課本 Ch06 案例（+1 與 -1 交錯）**<br>無鎖模式，初值 `counter = 5`，`T1(+1), T2(-1)`<br>順序：`T1 LOAD/ADD → T2 LOAD/SUB → T1 STORE(6) → T2 STORE(4)` | `T2` 寫回 `4` 覆蓋 `T1` 寫回的 `6`，最終 `counter = 4`（預期應為 `5`） | `Step 6` 偵測到 Lost Update，最終 `counter = 4` | ✅ 通過 |

*(Task 3 測試紀錄將於完成對應模擬器後補齊)*

## 6. AI 使用說明
- **使用工具**：Google Gemini
- **使用用途**：協助規劃專案架構、撰寫初始 HTML/CSS/JavaScript 程式碼與設計互動教學元件。
- **自行修改與驗證內容**：
  - Task 1：以手工計算驗證 FCFS、非搶先 SJF 與 Round Robin 的甘特圖與等待時間，並修正護衛效應預設資料。
  - Task 2：驗證無鎖模式之 Lost Update（`0 → 1` 與課本 `5 → 4` 案例）及 Mutex 阻塞喚醒流程（確認被喚醒的執行緒不會重做 `acquire`，而是直接進入臨界區執行 `LOAD`），並測試 Undo 與重置功能無狀態殘留。

## 7. 參考網站與來源
- 介面互動與功能概念參考：NITK OS Simulator（僅作教學功能參考，本專案程式碼皆重新獨立撰寫，未複製原始碼）。
- 演算法與同步機制定義參考：Silberschatz, Galvin, Gagne, *Operating System Concepts (10th Edition)*。
