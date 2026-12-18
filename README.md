# 《微文明：帝國崛起》(Micro Civilization)

一款使用純前端 HTML5 Canvas / JavaScript 打造的簡化版文明帝國回合制策略網頁遊戲，並附帶可選的本機 Node.js + SQLite 帳號與存檔伺服器。

## 線上試玩
- GitHub Pages：`https://casperyean.github.io/micro-civilization/`
  > 線上靜態版本會自動使用瀏覽器 `localStorage` 儲存遊戲進度。

## 主要特色
- **7 大時代科技樹＋制度／政策分支**：從遠古到未來，涵蓋科技研發與現代／未來治理政策。
- **六角格循環地圖**：支援左右循環、近海／深海分色、加成／奢侈品／戰略資源與特色建築。
- **城市經營與國家面板**：人口上限、出生率、壽命、擁擠度、污染治理、官員任命、世界奇觀與各文明專屬特色建築。
- **軍事與外交系統**：駐守、轟炸、經驗升級與英雄系統、自動貿易與資源共享。

## 本機完整版（含 SQLite 帳號與存檔管理）
需要 Node.js 22+（使用內建 `node:sqlite`，無須額外安裝 npm 套件）：

```bash
node server.js
```

或於 Windows 直接雙擊 `start_game.bat`，然後開啟 `http://localhost:3000`。

## 音樂與音效授權（CC0 無版權）
- 背景音樂採用 **CC0 (Public Domain)** 無版權音樂，來源 [OpenGameArt.org](https://opengameart.org/)：
  - *Medieval: Exploration* / *Medieval: Market Day* / *Medieval: King's Feast* — RandomMind (CC0)
  - *Battle Theme A* — cynicmusic (CC0)
- 遊戲內操作、行軍、戰鬥、建城、科技突破與回合鼓聲採用瀏覽器 Web Audio API 即時合成音效。
