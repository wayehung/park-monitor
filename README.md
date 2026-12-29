# 產業園區災害監控中心（Park Monitor）

大武崙・瑞芳園區監控中心 PWA，監控產業園區工廠火災、爆炸、化學品洩漏、空污、廢水及異味等事故資訊，並提供事故推播通知與公安通報單產生器，方便各單位同仁使用。

- 網站：https://park-monitor-332de.web.app（GitHub 備用：https://wayehung.github.io/park-monitor/）
- 作者：wayehung lin

## 功能

- 監控園區資訊與官方災害資訊連結（消防署、中央氣象署、環境部，及依監控區域顯示之該縣市政府連結）
- 重大事故新聞查詢與自訂事故搜尋
- 事故推播通知：Cloudflare Worker 每 5 分鐘巡查消防署災情訊息與民生示警公開資料（依訂閱裝置所選園區縣市），符合所選監控區域關鍵字的事故通報即推播到訂閱裝置（iPhone 需 iOS 16.4+ 並加入主畫面）
- 公安通報單產生器：依工研院區域聯防通報欄位產生初報／續報／結報文字，監控區域為全台產業園區及工業區下拉式選單（依縣市分組，含科技產業園區與科學園區，另有「其他」自填），可一鍵複製
- 污水廠每日值班日誌：自動帶入加藥機 A／B 啟停、放流水異常與恢復時間及最後水質數值，可依日期查詢與一鍵複製（後端保留 90 天，GitHub／Firebase 兩網址同步）
- PWA：可加入手機主畫面，離線可開啟

> 注意：本站為資訊查詢平台，非即時警報系統。官方來源公布可能落後，推播為「官方一公布就盡快通知」。正式公安通報請以工研院公安通報系統為準，重大事故請以主管機關公告為準。

## 技術架構

- 前端：Firebase Hosting＋GitHub Pages 靜態網站（兩邊同步）（`index.html`、`manifest.json`、`sw.js`、圖示）
- 推播後端：Cloudflare Worker（`worker.js`、`wrangler.toml`），Workers Builds 連接本 repo 自動部署
  - Cron 每 5 分鐘巡查事故來源，KV（`SUBSCRIPTIONS`）儲存訂閱與去重紀錄
  - Web Push（VAPID + aes128gcm）無外部相依，VAPID 金鑰自動產生並存於 KV

## 版本更新說明

版本更新說明放在網站頁尾，點「版本更新說明」即可在本頁展開查看，不放在 GitHub README。

## 作者

wayehung lin
