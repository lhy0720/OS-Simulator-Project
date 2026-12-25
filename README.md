# Operating System Lab — 創意作業系統互動模擬器

> **GitHub Pages 線上展示網址**：`https://<你的GitHub帳號>.github.io/<Repository名稱>/` *(發布 GitHub Pages 後請替換為實際網址)*

---

## 1. 專題介紹
本專題為作業系統課程彈性學習週實作專案，透過純前端網頁技術（HTML / CSS / Vanilla JavaScript）實作三個可互動、具視覺化與白話決策解說的 OS 模擬器，幫助初學者直觀理解 **CPU 排程**、**程序同步** 與 **頁面置換** 的核心原理。

## 2. 三項任務已實作功能

### Task 1：CPU Scheduling（已完成）
- 自訂程序清單（新增、刪除、隨機產生），自由調整 `Arrival Time` 與 `Burst Time`
- 支援 **FCFS**、**SJF（非搶先）**、**Round Robin（可調 Time Quantum）**
- 動態產生 **Gantt Chart**（含 CPU `IDLE` 區間）與詳細效能指標（`CT`、`TAT`、`WT`、`RT`、平均 Waiting Time、CPU 利用率、Context Switch 次數）

### Task 2：Process Synchronization（開發中）
- 預計實作：雙執行緒共用 `counter`、逐步選擇 `LOAD / ADD / STORE`、無鎖 vs. Mutex 比較、Waiting Queue 與 Lost Update 偵測

### Task 3：Page Replacement（開發中）
- 預計實作：自訂 Reference String 與 Frame 數量、FIFO / LRU / Clock 演算法、Hit/Fault 統計與雙軌比較

## 3. 簡要操作方式
1. 開啟首頁 `index.html`（或 GitHub Pages 網址），點選欲體驗的模擬器卡片進入。
2. **Task 1 (CPU 排程)**：
   - 可直接點選上方「經典情境」按鈕，或在表格修改各程序的 Arrival / Burst Time。
   - 選擇 `FCFS`、`SJF (非搶先)` 或 `Round Robin`（可拖動 Time Quantum 拉桿）。
   - 使用播放器「▶ 自動播放」、「⏮ 上一步 / 下一步 ⏭」或直接點擊甘特圖區塊，逐步觀察每個時間點 `t` 的排程決策。
   - 點擊右上角「📊 三演算法同場比較」，可並列觀察三種演算法在相同輸入下的效能差異。
3. 透過頁首導覽列「← 返回首頁」即可隨時切換回首頁或其他任務。

## 4. 創意設計（讓 OS 原理更容易理解）
- **白話決策解說條 (Live Narrator)**：時間軸每推進一秒，畫面上方以中文白話說明 OS 剛才做了什麼決定及原因（例如誰剛到達、為何選某程序、RR 時間片耗盡退回隊尾）。
- **四區即時狀態透視台**：同步呈現「尚未到達」、「Ready Queue（排隊中，SJF 自動標記下一個最短工作）」、「CPU 執行槽（含 RR 時間片倒數進度條）」與「已完成」，讓排隊與切換過程不再抽象。
- **三演算法同場對照與護衛效應偵測**：將 FCFS、SJF、RR 並列視覺化，自動標記平均等待時間最低者，並在偵測到長程序擋路時主動點出 **Convoy Effect（護衛效應）**。

## 5. 測試紀錄（每項至少兩組）

### Task 1：CPU Scheduling 測試紀錄

| 測試編號 | 測試情境與輸入參數 | 預期結果 (Avg WT / Gantt 重點) | 實際結果 | 驗證狀態 |
| :--- | :--- | :--- | :--- | :---: |
| **T1-1** | **護衛效應 (Convoy Effect)**<br>`P1(0,20), P2(0,2), P3(0,2), P4(0,2)`；RR `Q=2` | • FCFS: Avg WT = `16.50`（P1 擋路）<br>• SJF: Avg WT = `3.00`（短工作先跑）<br>• RR(Q=2): Avg WT = `4.50` | • FCFS: `16.50` (`P1[0-20]→P2→P3→P4`)<br>• SJF: `3.00` (`P2→P3→P4→P1`)<br>• RR(Q=2): `4.50` (`CS=4`) | ✅ 通過 |
| **T1-2** | **交錯到達＋CPU 閒置區間**<br>`P1(0,5), P2(1,6), P3(2,2), P4(16,2)`；RR `Q=2` | • 三者皆於 `t=13~16` 出現 `IDLE`<br>• FCFS: Avg WT = `3.25`<br>• SJF: `t=5` 時優先挑 `P3(BT=2)`，Avg WT = `2.25`<br>• RR(Q=2): Avg WT = `3.50` | • 三者皆正確顯示 `IDLE[13-16]`<br>• FCFS: `3.25`<br>• SJF: `2.25` (`P1→P3→P2→IDLE→P4`)<br>• RR(Q=2): `3.50` | ✅ 通過 |

*(Task 2 與 Task 3 測試紀錄將於完成對應模擬器後補齊)*

## 6. AI 使用說明
- **使用工具**：Google Gemini
- **使用用途**：協助規劃專案架構、撰寫初始 HTML/CSS/JavaScript 程式碼與設計互動教學元件。
- **自行修改與驗證內容**：
  - 以手工計算與對照案例驗證 FCFS、非搶先 SJF 與 Round Robin 的甘特圖與等待時間公式。
  - 調整預設「護衛效應」測試資料（將四個程序改為同於 `t=0` 到達），使 FCFS 與非搶先 SJF 的差異能清楚呈現，而非因 `P1` 單獨早到導致兩者結果重疊。
  - 確認 Round Robin 在時間片到期且同時有新程序到達時，依課本慣例讓新到達程序先排入 Ready Queue，再將被搶先程序放回隊尾。

## 7. 參考網站與來源
- 介面互動與功能概念參考：NITK OS Simulator（僅作教學功能參考，本專案程式碼皆重新獨立撰寫，未複製原始碼）。
- 演算法定義參考：Silberschatz, Galvin, Gagne, *Operating System Concepts (10th Edition)*。
