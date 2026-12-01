# 時事評論 AI 協作練習網站 · LEI1101（純前端網頁 BYOK 版）

呢個版本已經移除原本嘅 Python 本機後端（`server.py`），改為**純靜態網頁 + BYOK（Bring Your Own Key）**架構，可以直接擺上任何免費靜態網站託管平台運作。

## 改動重點

- **零伺服器依賴**：所有頁面、教材、Prompt 模板與匯出功能全部在瀏覽器內執行，唔使裝 Python，亦唔使開 `127.0.0.1`。
- **BYOK 直接連線**：每位使用者打開網站後，按右上角「設定 API Key」輸入自己嘅 API Key（預設 DeepSeek，同時支援 OpenAI、OpenRouter 或自訂 OpenAI 相容端點）。
- **私隱與安全**：API Key 只存於使用者自己嘅瀏覽器（勾選「記住金鑰」時存在 `localStorage`；共用電腦可取消勾選，關掉分頁即清除），直接由瀏覽器發送至所選 AI 服務商，絕唔會寫入 Markdown 或 JSON 備份。
- **資料儲存**：練習紀錄自動儲存於瀏覽器 `localStorage`，可隨時在總覽頁下載 JSON 備份或 Markdown 學習日誌。

## 快速擺上網方法（全部免費）

### 方法 1：Netlify Drop（最快，30 秒搞掂）
1. 打開 [https://app.netlify.com/drop](https://app.netlify.com/drop)。
2. 直接將解壓後嘅整個資料夾拖入去，即刻會生成一條公開網址（`https://xxx.netlify.app`）。

### 方法 2：GitHub Pages（最穩陣，方便之後更新）
1. 在 GitHub 開一個新 Repository（例如 `lei1101-practice-site`）。
2. 將呢個資料夾入面嘅全部檔案（`index.html`、`styles.css`、`js/`）上載去 Repository 根目錄。
3. 去 Repository 嘅 **Settings → Pages → Source** 揀 **Deploy from a branch** → `main` / `/(root)` → **Save**。
4. 等約 1 分鐘就會有網址：`https://<你的用戶名>.github.io/lei1101-practice-site/`。

### 方法 3：Cloudflare Pages / Vercel
1. 登入 Cloudflare Pages 或 Vercel，匯入同一個 GitHub Repository（或直接上載資料夾）。
2. Build command 留空、Output directory 填 `.`（或根目錄），部署完成即可使用。
