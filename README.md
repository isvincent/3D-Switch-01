# 🔀 交換器 Switch 立體拆解教室

> 互動式 3D 網路交換器教學網頁：拆解交換器內部零件、模擬 MAC 位址學習與訊框轉送、**語音導覽**、隨堂測驗。
> 支援 **RWD**（手機／平板／桌機）與 **PWA**（可安裝到主畫面、離線使用）。

![icon](icons/icon-192.png)

**線上展示：** `https://<你的帳號>.github.io/<專案名稱>/`（部署到 GitHub Pages 後填入）

---

## ✨ 功能特色

| 類別 | 內容 |
|---|---|
| 🧩 3D 拆解 | 24 埠 Gigabit 交換器，15 個零件可拆解／組合、透視外殼、點選看說明 |
| 📦 封包模擬 | 學習、泛洪、轉送、過濾、老化五大動作；交換器／集線器模式對照 |
| 🗣️ 語音導覽 | 15 步驟語音導覽，可暫停、上一步、下一步；字幕進度條同步顯示 |
| 🔊 語音朗讀 | 「朗讀本頁」、零件說明、人物對話（不同音高）、測驗題目與答題回饋 |
| 🎚️ 語音設定 | 自動挑選臺灣華語（zh-TW）聲音，可切換聲音與調整語速，設定會記住 |
| 📝 隨堂測驗 | 7 題選擇題，即時回饋與語音講解 |
| 📱 RWD | 桌機、平板、手機直向（底部抽屜面板）、手機橫向，支援瀏海安全區域 |
| 📲 PWA | 可安裝、離線使用、新版本提示、iOS 加入主畫面教學 |
| ⚡ 效能 | 自動調整解析度、共用幾何體與材質、背景分頁暫停運算、音效函式庫延遲載入 |
| ♿ 無障礙 | ARIA 標籤、鍵盤快捷鍵、支援「減少動態效果」 |

## ⌨️ 鍵盤快捷鍵

| 按鍵 | 功能 | 按鍵 | 功能 |
|---|---|---|---|
| `T` | 開始／結束導覽 | `V` | 語音開關 |
| `E` | 拆解／組合 | `M` | 音效開關 |
| `F` | 聚焦交換器 | `P` | 教學面板 |
| `H` | 全景 | `X` | 透視外殼 |
| `Space` | 隨機傳送封包 | `←` `→` | 導覽上一步／下一步 |
| `Esc` | 關閉說明／結束導覽 | | |

## 📁 專案結構

```
switch-3d-classroom/
├── index.html               # 首頁（HTML 結構）
├── manifest.webmanifest     # PWA 應用程式資訊
├── sw.js                    # Service Worker（離線快取）—必須放在根目錄
├── css/
│   └── style.css            # 樣式與 RWD 斷點
├── js/
│   ├── app.js               # 主程式：3D 場景、模擬、導覽、測驗
│   ├── voice.js             # 語音導讀模組（Web Speech API）
│   └── pwa.js               # SW 註冊、安裝按鈕、更新提示
├── icons/
│   ├── icon.svg             # 向量圖示（favicon）
│   ├── icon-192.png         # PWA 圖示
│   ├── icon-512.png
│   ├── icon-maskable-512.png# Android 自適應圖示
│   ├── apple-touch-icon.png # iOS 主畫面圖示
│   └── favicon-32.png
├── .nojekyll                # 讓 GitHub Pages 不經 Jekyll 處理
├── .gitignore
└── README.md
```

## 🚀 本機執行

PWA 與 ES Module 需要透過 **http(s)** 開啟，不能直接雙擊 `index.html`。

```bash
# 方法一：Python
python -m http.server 8790

# 方法二：Node.js
npx serve .
```

然後開啟瀏覽器前往 <http://localhost:8790>。

## 🌐 上傳到 GitHub 並部署 GitHub Pages

```bash
git init
git add .
git commit -m "交換器 Switch 立體拆解教室"
git branch -M main
git remote add origin https://github.com/<你的帳號>/<專案名稱>.git
git push -u origin main
```

1. 到 GitHub 專案頁 → **Settings** → **Pages**
2. **Source** 選 `Deploy from a branch`，Branch 選 `main`、資料夾選 `/ (root)` → **Save**
3. 約 1 分鐘後即可在 `https://<你的帳號>.github.io/<專案名稱>/` 開啟

> 所有路徑皆為相對路徑，放在子目錄（例如 `/<專案名稱>/`）也能正常運作。GitHub Pages 預設為 HTTPS，符合 PWA 的要求。

## 📲 安裝成 App（PWA）

- **Chrome / Edge（電腦、Android）：** 工具列出現「📲 安裝」按鈕，或網址列右側的安裝圖示
- **iPhone / iPad（Safari）：** 點「分享」→「加入主畫面」
- 第一次開啟需要網路；之後所有程式與 3D 函式庫都會快取，**沒有網路也能使用**

### 更新版本

修改程式後，請把 `sw.js` 最上方的版本號加一，例如：

```js
const VERSION = 'v1.0.1';
```

使用者下次開啟時會看到「🆕 教室有新版本可用 → 立即更新」。若新增了檔案，也請加入 `sw.js` 的 `SHELL` 清單。

## 🗣️ 語音功能說明

使用瀏覽器內建的 **Web Speech API**（SpeechSynthesis），不需要任何金鑰或付費服務。

| 瀏覽器 | 支援 | 建議聲音 |
|---|---|---|
| Edge（Windows） | ✅ 最佳 | Microsoft HsiaoChen / HsiaoYu Online (Natural) 自然語音 |
| Chrome（Windows / macOS） | ✅ | Microsoft Hanhan / Yating、Google 國語（臺灣） |
| Safari（iOS / macOS） | ✅ | Meijia（美佳） |
| Chrome（Android） | ✅ | Google 中文（臺灣） |
| Firefox | ⚠️ 依作業系統聲音而定 | — |

- 瀏覽器規定**使用者點擊後**才能發聲，所以開始畫面提供「🎬 開始語音導覽」按鈕
- 若沒有聽到聲音：確認裝置音量、在面板的「聲音」選單換一個 zh-TW 聲音
- 部分「線上 / 自然」聲音需要網路；離線時請改選本機聲音
- 若瀏覽器不支援語音，導覽會自動改為字幕模式並延長每步停留時間

## 🛠️ 使用技術

- [Three.js r160](https://threejs.org/) — 3D 繪圖（OrbitControls、CSS2DRenderer、RoomEnvironment）
- [GSAP 3](https://gsap.com/) — 動畫補間
- [Tone.js 14](https://tonejs.github.io/) — 音效合成（開啟音效時才載入）
- Web Speech API — 語音導讀
- Service Worker + Web App Manifest — PWA 離線與安裝

所有 3D 模型皆以程式碼即時產生，無外部模型檔。

## 🌏 瀏覽器需求

支援 WebGL 與 ES Module 的現代瀏覽器：Chrome / Edge 90+、Safari 15+、Firefox 90+。

## 📄 授權

請自行選擇授權方式（例如 MIT）並新增 `LICENSE` 檔案。
