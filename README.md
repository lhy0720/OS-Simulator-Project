# Operating System Lab — 創意作業系統互動模擬器

> **GitHub Pages 線上展示網址**：👉 **[點此開啟 Operating System Lab 線上互動模擬器](https://lhy0720.github.io/OS-Simulator-Project/)**

---

## 1. 專題介紹
本專題為作業系統課程彈性學習週實作專案，透過純前端網頁技術（HTML / CSS / Vanilla JavaScript）實作三個可互動、具視覺化與白話決策解說的 OS 模擬器，旨在將抽象的 **CPU 排程**、**程序同步** 與 **頁面置換** 轉化為可單步操作、一眼看懂原理的互動實驗室。

## 2. 三項任務已實作功能

### Task 1：CPU Scheduling（CPU 排程透視器）
- 自訂程序清單（新增、刪除、隨機產生），自由調整 `Arrival Time` 與 `Burst Time`
- 支援 **FCFS**、**SJF（非搶先）**、**Round Robin（可調 Time Quantum）**
- 動態產生 **Gantt Chart**（含 CPU `IDLE` 區間）與完整效能統計（`CT`、`TAT`、`WT`、`RT`、平均 Waiting Time、CPU 利用率、Context Switch 次數）

### Task 2：Process Synchronization（程序同步與經典同步實驗室）
- **實驗一：Race Condition 顯微鏡（必備功能）**
  - 支援雙執行緒（`T1`、`T2`）共用共享變數 `counter`，可自訂初值與 `+1 / -1` 操作
  - 手動逐步控制執行 `LOAD`、`ADD / SUB`、`STORE`，對照 **無鎖 (No Lock)** 與 **Mutex 互斥鎖** 模式
  - 即時顯示主記憶體共享值、區域暫存器 `R1 / R2`、Mutex 鎖持有者與阻塞等待佇列（Waiting Queue）
- **實驗二：Producer-Consumer 有限緩衝區（加分擴充）**
  - 可調整緩衝區容量（`n = 2 ~ 6`），以 3 個 Blocking Semaphore（`empty`、`full`、`mutex`）控制生產者與消費者
  - 支援切換「正確順序（先同步、再互斥）」與「寫反順序（先互斥、再同步）」以親眼驗證死結成因

### Task 3：Page Replacement（分頁置換決策透視器）
- 自訂 `Reference String`（支援空白／逗號分隔與隨機產生）與 `Frame` 數量（`1 ~ 7` 框）
- 支援 **FIFO**、**LRU** 與進階加分演算法 **Clock（Second-Chance）**
- 即時呈現每一步的 Frame 內容、完整分頁置換矩陣表、累計與總計 **Page Hit / Page Fault 次數與命中率**

## 3. 簡要操作方式
1. 開啟 GitHub Pages 首頁 `index.html`，點選任一張任務卡片進入模擬器；各頁面頂部皆設有「← 返回首頁」與跨任務切換導覽列。
2. **Task 1 (CPU 排程)**：點選經典情境或編輯表格數值，切換 `FCFS / SJF / RR` 並調整 Quantum；使用時間軸播放器單步檢視 Ready Queue 與甘特圖，並可點「📊 三演算法同場比較」。
3. **Task 2 (程序同步)**：在上方分頁切換「實驗一：counter++」或「實驗二：Producer-Consumer」；可手動交錯點擊各執行緒下一步、按「↩ 撤銷上一步」，或直接點擊一鍵教學劇本自動演示。
4. **Task 3 (頁面置換)**：輸入序列與 Frame 數（或選經典情境），切換 `FIFO / LRU / Clock` 並使用播放器單步檢視，或點擊「📊 FIFO vs. LRU vs. Clock 比較」與「🤯 Belady 異常檢驗」。

## 4. 創意設計（讓 OS 原理更容易理解）
- **白話決策解說條 (Live Narrator)**：三個模擬器每推進一步，頂部皆以白話中文即時解釋 OS 剛才為什麼做出該選擇。
- **Task 1 — 四區即時狀態台＋護衛效應偵測**：同步呈現「尚未到達 / Ready Queue / CPU 執行槽（含 RR 時間片倒數條）/ 已完成」，並提供三演算法同場對照與護衛效應主動提示。
- **Task 2 — 雙實驗遞進設計＋死結陷阱開關**：
  - 實驗一自動偵測 **Lost Update**，並以鎖持有者徽章、Waiting Queue 與自動累計的「無鎖 vs. Mutex 實驗紀錄表」呈現同步差異。
  - 實驗二以「手搖飲出餐檯」視覺化 `in / out` 循環緩衝區與 3 個 Semaphore，並設計「**正確順序 vs. 寫反順序**」開關，讓使用者親眼看見為何把 `wait(mutex)` 寫在 `wait(empty)` 前面會導致 **Deadlock**。
- **Task 3 — 置換理由視覺化＋分歧點跳轉＋Belady 異常圖表**：
  - 依據演算法動態切換專屬透視圖：**FIFO 排隊順位**、**LRU 的 MRU→LRU 使用順序條**、**Clock 環狀指針與 Reference Bit 掃描紀錄**。
  - 比較面板自動揪出 **FIFO 與 LRU 做出不同判斷的分歧步驟**（點擊可直接跳轉檢視）；內建 **Belady's Anomaly 檢驗圖表**，同場比較 1～6 Frames 下 FIFO 異常上升與 LRU 單調遞減的對比。
### 系統畫面預覽

**Task 1：CPU Scheduling（動態 Ready Queue 與三演算法同場比較）**
![Task 1 模擬器畫面](./assets/task1.png)

**Task 2：Process Synchronization（Race Condition 與 Producer-Consumer 死結展示）**
![Task 2 模擬器畫面](./assets/task2.png)

**Task 3：Page Replacement（FIFO / LRU / Clock 與 Belady's Anomaly 檢驗）**
![Task 3 模擬器畫面](./assets/task3.png)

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
| **T2-3** | **Producer-Consumer 正確順序（滿載阻塞與喚醒）**<br>正確順序、`n = 2`，填滿 2 格後第 3 次 `wait(empty)`，接著 Consumer 消費 1 輪 | 第 3 次 `wait(empty)` 時 `empty = -1`、Producer 阻塞（不佔 `mutex`）；Consumer 取出 `#1` 並喚醒 Producer 放入 `#3` | Producer 於 `Step 11` 阻塞，Consumer 於 `Step 16` 喚醒 Producer，最終檯面存有 `#3` 與 `#2` | ✅ 通過 |
| **T2-4** | **Producer-Consumer 錯誤順序（Deadlock 驗證）**<br>錯誤順序、`n = 2`，填滿緩衝區後 Producer 先 `wait(mutex)` 再 `wait(empty)`，Consumer 執行 `wait(mutex)` | Producer 持有 `mutex` 卻阻塞於 `empty = -1`；Consumer 阻塞於 `mutex = -1`，雙方同時 BLOCKED 觸發死結 | `Step 13` 雙方皆進入 `BLOCKED`，系統正確顯示 🚨 DEADLOCK 警報 | ✅ 通過 |

### Task 3：Page Replacement 測試紀錄

| 測試編號 | 測試情境與輸入參數 | 預期結果 (Page Faults / Hits) | 實際結果 | 驗證狀態 |
| :--- | :--- | :--- | :--- | :---: |
| **T3-1** | **課本 Ch10 經典案例（FIFO vs. LRU 差異）**<br>`7,0,1,2,0,3,0,4,2,3,0,3,2,1,2,0,1,7,0,1`（共 20 次），`Frames = 3` | • FIFO: `15 Faults / 5 Hits (25.0%)`<br>• LRU: `12 Faults / 8 Hits (40.0%)`<br>• Clock: `14 Faults / 6 Hits (30.0%)`<br>• FIFO 與 LRU 於 `t7, t15, t16, t19, t20` 出現分歧 | • FIFO: `15 Faults / 5 Hits`<br>• LRU: `12 Faults / 8 Hits`<br>• Clock: `14 Faults / 6 Hits`<br>• 比較面板正確標出 5 個分歧步驟 | ✅ 通過 |
| **T3-2** | **Belady's Anomaly 異常驗證**<br>`1,2,3,4,1,2,5,1,2,3,4,5`（共 12 次），比較 `Frames = 3` 與 `Frames = 4` | • FIFO (F=3): `9 Faults` → FIFO (F=4): `10 Faults`（觸發 Belady 異常！）<br>• LRU (F=3): `10 Faults` → LRU (F=4): `8 Faults`（無異常） | • FIFO 於 `F=3 → F=4` 從 `9` 升至 `10`，檢驗面板亮出 ⚠️ 異常提示<br>• LRU 從 `10` 降至 `8` | ✅ 通過 |
| **T3-3** | **Clock 第二次機會差異測試**<br>`2,3,2,1,5,2,4,5,3,2,5,2`（共 12 次），`Frames = 3` | • FIFO: `9 Faults`<br>• Clock: `8 Faults`（給予近期命中的 Page 2 第二次機會）<br>• LRU: `7 Faults` | • FIFO: `9 Faults`、Clock: `8 Faults`、LRU: `7 Faults`，時鐘掃描紀錄正確顯示 `R: 1 → 0` | ✅ 通過 |

## 6. AI 使用說明
- **使用工具**：Google Gemini
- **使用用途**：協助規劃三項模擬器的專案架構、介面排版與 HTML / CSS / JavaScript 程式碼撰寫，並協助設計白話教學解說機制。
- **自行修改與驗證內容**：
  - **Task 1**：以手工計算驗證 FCFS、非搶先 SJF 與 Round Robin 的甘特圖與等待時間，修正護衛效應預設資料，並確認時間片到期與新程序到達之排隊順序。
  - **Task 2**：親手操作驗證無鎖 Lost Update (`0 → 1`)、Mutex 阻塞喚醒 (`0 → 2`) 及 Producer-Consumer 滿載喚醒與錯誤順序死結偵測，測試 Undo 與分頁切換不殘留狀態。
  - **Task 3**：對照作業系統課本第 10 章投影片（p.45 FIFO=15、p.47 Belady F=3→9 / F=4→10、p.52 LRU=12）逐格驗算完整矩陣表，確認 Clock 指針在 Hit 時不移動、在 Fault 置換後才前移一格之正確實作。

## 7. 參考網站與來源
## 7. 參考網站與來源
- 介面互動與功能規格參考：[NITK OS Simulator v2 線上展示](https://rvbilimagga.github.io/OS-simulator-v2/)（[GitHub Repository](https://github.com/RVBilimagga/OS-simulator-v2)）——僅作教學功能與介面設計概念參考，本專案所有程式碼皆獨立重新撰寫，未複製外部原始碼。
- 演算法與同步機制定義參考：Silberschatz, Galvin, Gagne, *Operating System Concepts (10th Edition)*。
