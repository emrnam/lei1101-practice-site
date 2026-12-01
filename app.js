/* global LEI_CONTENT, LEI_PROMPTS, LEI_EXPORT */
(function () {
  "use strict";

  const STORAGE_DATA = "lei1101.practice.data.v1";
  const STORAGE_KEY = "lei1101.practice.apiKey";
  const STORAGE_MODEL = "lei1101.practice.model";
  const STORAGE_PROVIDER = "lei1101.practice.provider";
  const STORAGE_BASE_URL = "lei1101.practice.baseUrl";
  const STORAGE_REMEMBER = "lei1101.practice.rememberKey";

  const PROVIDERS = {
    deepseek: {
      label: "DeepSeek（預設）",
      baseUrl: "https://api.deepseek.com",
      defaultModel: "deepseek-chat",
      models: ["deepseek-chat", "deepseek-reasoner"],
      keyPlaceholder: "sk-…",
      docsUrl: "https://platform.deepseek.com/",
      docsLabel: "取得 DeepSeek API Key",
    },
    openai: {
      label: "OpenAI",
      baseUrl: "https://api.openai.com/v1",
      defaultModel: "gpt-4o-mini",
      models: ["gpt-4o-mini", "gpt-4o", "o3-mini"],
      keyPlaceholder: "sk-…",
      docsUrl: "https://platform.openai.com/api-keys",
      docsLabel: "取得 OpenAI API Key",
    },
    openrouter: {
      label: "OpenRouter",
      baseUrl: "https://openrouter.ai/api/v1",
      defaultModel: "deepseek/deepseek-chat",
      models: ["deepseek/deepseek-chat", "deepseek/deepseek-r1", "openai/gpt-4o-mini"],
      keyPlaceholder: "sk-or-v1-…",
      docsUrl: "https://openrouter.ai/keys",
      docsLabel: "取得 OpenRouter API Key",
    },
    custom: {
      label: "自訂（OpenAI 相容 API）",
      baseUrl: "",
      defaultModel: "",
      models: [],
      keyPlaceholder: "sk-…",
      docsUrl: "",
      docsLabel: "",
    },
  };

  const state = {
    view: "dashboard",
    unitId: null,
    data: null,
    provider: "deepseek",
    baseUrl: "https://api.deepseek.com",
    apiKey: "",
    model: "deepseek-chat",
    rememberKey: true,
    lastSaved: null,
    saveState: "idle",
    toastTimer: null,
    modal: null,
    timer: { running: false, remaining: 25 * 60, handle: null, unitId: null },
    busy: {},
    testResult: null,
    setupTopic: "",
  };

  let saveTimer = null;

  function esc(v) {
    return String(v == null ? "" : v)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function countChars(s) {
    return String(s || "").replace(/\s/g, "").length;
  }

  function formatHK(ts, withDate) {
    if (!ts) return "";
    const d = ts instanceof Date ? ts : new Date(ts);
    if (isNaN(d.getTime())) return "";
    const opts = {
      timeZone: "Asia/Hong_Kong",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    };
    if (withDate) {
      opts.year = "numeric";
      opts.month = "2-digit";
      opts.day = "2-digit";
    }
    return new Intl.DateTimeFormat("zh-HK", opts).format(d);
  }

  function nowIso() {
    return new Date().toISOString();
  }

  function todayDate() {
    return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Hong_Kong" }).format(new Date());
  }

  function getByPath(obj, path) {
    return String(path).split(".").reduce(function (acc, key) {
      if (acc == null) return undefined;
      return acc[key];
    }, obj);
  }

  function setByPath(obj, path, value) {
    const parts = String(path).split(".");
    let cur = obj;
    for (let i = 0; i < parts.length - 1; i++) {
      const p = parts[i];
      if (cur[p] == null || typeof cur[p] !== "object") {
        cur[p] = /^\d+$/.test(parts[i + 1]) ? [] : {};
      }
      cur = cur[p];
    }
    cur[parts[parts.length - 1]] = value;
  }

  function unitOf(id) {
    return state.data && state.data.units ? state.data.units[String(id)] : null;
  }

  function isUnitOpen(u) {
    if (!u) return false;
    if (String(u.id) === "1") return true;
    return !!(String(u.title || "").trim() || String(u.topicName || "").trim());
  }

  function displayTitle(u) {
    if (!u) return "（未開設）";
    return u.title || u.topicName || "（待定議題）";
  }

  function statusLabel(s) {
    if (s === "completed") return "已完成";
    if (s === "in_progress") return "進行中";
    return "未開始";
  }

  function statusClass(s) {
    if (s === "completed") return "is-done";
    if (s === "in_progress") return "is-progress";
    return "";
  }

  function step1Done(u) {
    return !!(u && String(u.chosenFramework || "").trim());
  }
  function step2Done(u) {
    return !!(u && String(u.draftV1 || "").trim());
  }
  function step3Done(u) {
    if (!u) return false;
    if (u.diagnosisRuns && u.diagnosisRuns.length) return true;
    return !!(u.pastedDiagnosis && String(u.pastedDiagnosis.rawReply || "").trim());
  }
  function step4Done(u) {
    if (!u) return false;
    if (String(u.draftV2 || "").trim()) return true;
    return (u.revisions || []).some(function (r) { return String(r.after || "").trim(); });
  }

  function maxReachedStep(u) {
    if (!isUnitOpen(u)) return 1;
    let max = 1;
    if (step1Done(u)) max = 2;
    if (step2Done(u)) max = 3;
    if (step3Done(u)) max = 4;
    if (step4Done(u)) max = 5;
    return max;
  }

  function touchUnit(u) {
    if (!u) return;
    if (u.status !== "completed") u.status = "in_progress";
  }

  function hasKey() {
    return !!String(state.apiKey || "").trim();
  }

  function unitHasPractice(u) {
    if (!u) return false;
    if (step1Done(u) || step2Done(u) || step3Done(u) || step4Done(u)) return true;
    if (u.status === "completed") return true;
    if (String(u.acceptedDiagnosis || "").trim() || String(u.rejectedDiagnosis || "").trim()) return true;
    if ((u.guideChat || []).length || (u.answerHelpRuns || []).length ||
        (u.sentenceCritiques || []).length || (u.comparisonRuns || []).length) return true;
    const rf = u.reflection || {};
    if (String(rf.aiHelped || "").trim() || String(rf.aiFailed || "").trim() || String(rf.redo || "").trim()) return true;
    const selfReview = u.selfReview || {};
    for (const dimension in selfReview) {
      if (!Object.prototype.hasOwnProperty.call(selfReview, dimension)) continue;
      const row = selfReview[dimension] || {};
      if (String(row.score || "").trim() || String(row.evidence || "").trim()) return true;
    }
    const answers = u.answers || {};
    for (const qid in answers) {
      if (!Object.prototype.hasOwnProperty.call(answers, qid)) continue;
      const fields = answers[qid] || {};
      for (const k in fields) {
        if (!Object.prototype.hasOwnProperty.call(fields, k)) continue;
        if (String(fields[k] || "").trim()) return true;
      }
    }
    return false;
  }

  function attemptLabel(att, index) {
    const when = att && att.archivedAt ? formatHK(att.archivedAt, true) : "";
    return "第 " + (index + 1) + " 次練習" + (when ? " · 封存於 " + when : "") + " · " + statusLabel(att && att.status);
  }

  function snapshotPractice(u) {
    const copy = JSON.parse(JSON.stringify(u));
    delete copy.attempts;
    copy.archivedAt = nowIso();
    copy.archiveId = "att-" + Date.now().toString(36);
    return copy;
  }

  function stopTimerIfUnit(id) {
    const t = state.timer;
    if (!t || String(t.unitId) !== String(id)) return;
    t.running = false;
    t.remaining = 25 * 60;
    if (t.handle) {
      clearInterval(t.handle);
      t.handle = null;
    }
  }

  function resetPracticeKeepBackground(u) {
    const id = String(u.id);
    const attempts = Array.isArray(u.attempts) ? u.attempts : [];
    const kept = {};
    [
      "title", "topicName", "focusWeakness", "contentVerified", "aiGeneratedDraft",
      "abstract", "backgroundMeta", "timeline", "focusWarnings", "sources",
      "socratic", "frameworks", "unitDraftRaw", "createdAt"
    ].forEach(function (k) {
      if (u[k] !== undefined) kept[k] = u[k];
    });
    const fresh = id === "1" ? LEI_CONTENT.seedUnit1() : LEI_CONTENT.createEmptyUnit(id);
    Object.keys(u).forEach(function (k) { delete u[k]; });
    Object.assign(u, fresh, kept);
    u.id = id;
    u.attempts = attempts;
    u.answers = LEI_CONTENT.emptyAnswersFor(u.socratic);
    u.status = "not_started";
    u.currentStep = 1;
    u.completedAt = "";
  }

  function restartUnit(opts) {
    opts = opts || {};
    const id = opts.unitId || state.unitId;
    const u = unitOf(id);
    if (!u) return;
    if (!Array.isArray(u.attempts)) u.attempts = [];
    if (opts.archive && unitHasPractice(u)) u.attempts.push(snapshotPractice(u));
    stopTimerIfUnit(u.id);
    resetPracticeKeepBackground(u);
    scheduleSave();
    render();
    showToast(opts.archive ? "已把本輪紀錄存入過往練習，並重新開始。" : "已刪除本輪練習紀錄，可重新開始。", "ok");
  }

  function restoreUnits(ids) {
    const restoreIds = (ids || []).map(String).filter(function (id, index, arr) {
      return state.data.units[id] && arr.indexOf(id) === index;
    });
    if (!restoreIds.length) return;
    const snapshots = {};
    restoreIds.forEach(function (id) {
      snapshots[id] = JSON.parse(JSON.stringify(state.data.units[id]));
      stopTimerIfUnit(id);
    });
    state.data.lastRestore = {
      at: nowIso(),
      ids: restoreIds,
      units: snapshots,
    };
    restoreIds.forEach(function (id) {
      state.data.units[id] = id === "1" ? LEI_CONTENT.seedUnit1() : LEI_CONTENT.createEmptyUnit(id);
    });
    if (restoreIds.length > 1) {
      state.view = "dashboard";
      state.unitId = null;
    }
    scheduleSave();
    render();
    showToast("已還原" + (restoreIds.length > 1 ? "全部單元" : "單元 " + restoreIds[0]) + "。", "ok");
  }

  function undoLastRestore() {
    const last = state.data.lastRestore;
    if (!last || !last.units) return;
    Object.keys(last.units).forEach(function (id) {
      state.data.units[id] = JSON.parse(JSON.stringify(last.units[id]));
    });
    state.data.lastRestore = null;
    scheduleSave();
    render();
    showToast("已撤銷上一次還原。", "ok");
  }

  function maskedKey(key) {
    const k = String(key || "");
    if (k.length < 8) return k ? "已儲存（字元較短，請確認是否完整）" : "";
    return k.slice(0, 3) + "····" + k.slice(-4);
  }

  function normalizeSocraticAnswers(unit) {
    if (!unit) return;
    const originalQuestions = Array.isArray(unit.socratic) ? unit.socratic : [];
    const originalAnswers = unit.answers || {};
    const questions = [];
    const answers = {};
    for (let i = 0; i < 3; i++) {
      const source = originalQuestions[i] || {};
      const id = source.id || ("q" + (i + 1));
      const oldAnswer = originalAnswers[id] || {};
      let response = String(oldAnswer.response || "").trim();
      if (!response) {
        response = Object.keys(oldAnswer).filter(function (key) {
          return key !== "response" && String(oldAnswer[key] == null ? "" : oldAnswer[key]).trim();
        }).map(function (key) {
          const field = (source.fields || []).find(function (f) { return f.key === key; });
          const label = field && field.label ? field.label : "舊有內容";
          return label + "：" + String(oldAnswer[key]).trim();
        }).join("\n\n");
      }
      questions.push({
        id: id,
        layer: source.layer || ["事實層", "機制層", "制度／價值層"][i],
        question: String(source.question || ""),
        fields: [{ key: "response", label: "我的回答", rows: 6 }],
      });
      answers[id] = { response: response };
    }
    unit.socratic = questions;
    unit.answers = answers;
  }

  function hydrate(raw) {
    const base = LEI_CONTENT.defaultData();
    if (!raw || typeof raw !== "object") return base;
    if (Array.isArray(raw.weaknesses)) base.weaknesses = raw.weaknesses.map(function (w) { return String(w); });
    if (raw.lastRestore && raw.lastRestore.units) base.lastRestore = raw.lastRestore;
    base.lastSaved = raw.lastSaved || null;
    for (let i = 1; i <= 5; i++) {
      const id = String(i);
      const fallback = id === "1" ? LEI_CONTENT.seedUnit1() : LEI_CONTENT.createEmptyUnit(id);
      const saved = raw.units && raw.units[id];
      if (!saved) {
        base.units[id] = fallback;
        continue;
      }
      const merged = Object.assign(fallback, saved);
      merged.id = id;
      if (!merged.answers) merged.answers = LEI_CONTENT.emptyAnswersFor(merged.socratic);
      if (!merged.revisions || !merged.revisions.length) merged.revisions = fallback.revisions;
      if (!merged.selfScores) merged.selfScores = fallback.selfScores;
      if (!merged.selfReview) merged.selfReview = fallback.selfReview;
      else {
        LEI_CONTENT.REFLECTION_REVIEW_DIMENSIONS.forEach(function (d) {
          if (!merged.selfReview[d.key]) merged.selfReview[d.key] = { score: "", evidence: "" };
          if (merged.selfReview[d.key].score === undefined) merged.selfReview[d.key].score = "";
          if (merged.selfReview[d.key].evidence === undefined) merged.selfReview[d.key].evidence = "";
        });
      }
      if (!merged.toolEval) merged.toolEval = fallback.toolEval;
      if (!merged.toolNotes) merged.toolNotes = fallback.toolNotes;
      if (!merged.reflection) merged.reflection = fallback.reflection;
      if (!merged.promptIterations || !merged.promptIterations.length) {
        merged.promptIterations = fallback.promptIterations;
      }
      if (!merged.diagnosisRuns) merged.diagnosisRuns = [];
      if (!Array.isArray(merged.answerHelpRuns)) merged.answerHelpRuns = [];
      if (!Array.isArray(merged.comparisonRuns)) merged.comparisonRuns = [];
      if (!merged.guideChat) merged.guideChat = [];
      if (!merged.sentenceCritiques) merged.sentenceCritiques = [];
      if (!merged.pastedDiagnosis) merged.pastedDiagnosis = { prompt: "", rawReply: "" };
      if (!Array.isArray(merged.attempts)) merged.attempts = [];
      if (!merged.differences || merged.differences.length < 3) {
        merged.differences = (merged.differences || []).concat(["", "", ""]).slice(0, 3);
      }
      if (id === "1") {
        const seed = LEI_CONTENT.seedUnit1();
        if (!merged.title) merged.title = seed.title;
        if (!merged.topicName) merged.topicName = seed.topicName;
        if (!merged.abstract) merged.abstract = seed.abstract;
        if (!merged.timeline || !merged.timeline.length) merged.timeline = seed.timeline;
        if (!merged.socratic || !merged.socratic.length) merged.socratic = seed.socratic;
        if (!merged.frameworks || !merged.frameworks.length) merged.frameworks = seed.frameworks;
        if (!merged.sources || !merged.sources.length) merged.sources = seed.sources;
        if (!merged.focusWarnings || !merged.focusWarnings.filter(Boolean).length) {
          merged.focusWarnings = seed.focusWarnings;
        }
        if (!merged.backgroundMeta || !(merged.backgroundMeta.event || merged.backgroundMeta.time)) {
          merged.backgroundMeta = seed.backgroundMeta;
        }
      }
      normalizeSocraticAnswers(merged);
      repairGeneratedFrameworks(merged);
      base.units[id] = merged;
    }
    return base;
  }

  function loadLocal() {
    try {
      const raw = localStorage.getItem(STORAGE_DATA);
      state.data = hydrate(raw ? JSON.parse(raw) : null);
    } catch (err) {
      console.warn("讀取瀏覽器資料失敗，改用空白資料。", err);
      state.data = LEI_CONTENT.defaultData();
    }
    try {
      const remember = localStorage.getItem(STORAGE_REMEMBER);
      state.rememberKey = remember === null ? true : remember === "1";
      const savedProvider = localStorage.getItem(STORAGE_PROVIDER) || "deepseek";
      state.provider = PROVIDERS[savedProvider] ? savedProvider : "deepseek";
      const preset = PROVIDERS[state.provider];
      const savedBase = (localStorage.getItem(STORAGE_BASE_URL) || "").trim();
      state.baseUrl = state.provider === "custom" ? savedBase : (savedBase || preset.baseUrl);
      if (state.rememberKey) state.apiKey = localStorage.getItem(STORAGE_KEY) || "";
      const savedModel = (localStorage.getItem(STORAGE_MODEL) || "").trim();
      state.model = savedModel || preset.defaultModel || "deepseek-chat";
    } catch (err) { /* private mode */ }
    state.lastSaved = state.data.lastSaved || null;
  }

  function persistKey() {
    try {
      localStorage.setItem(STORAGE_REMEMBER, state.rememberKey ? "1" : "0");
      localStorage.setItem(STORAGE_PROVIDER, state.provider);
      localStorage.setItem(STORAGE_BASE_URL, state.baseUrl || "");
      localStorage.setItem(STORAGE_MODEL, state.model || "");
      if (state.rememberKey && state.apiKey) localStorage.setItem(STORAGE_KEY, state.apiKey);
      else localStorage.removeItem(STORAGE_KEY);
    } catch (err) { /* ignore */ }
  }

  function saveLocal() {
    state.saveState = "saving";
    updateSaveIndicator();
    try {
      const payload = JSON.parse(JSON.stringify(state.data));
      payload.lastSaved = nowIso();
      if (payload.settings) {
        delete payload.settings.apiKey;
        delete payload.settings.api_key;
      }
      localStorage.setItem(STORAGE_DATA, JSON.stringify(payload));
      persistKey();
      state.data.lastSaved = payload.lastSaved;
      state.lastSaved = payload.lastSaved;
      state.saveState = "saved";
    } catch (err) {
      state.saveState = "error";
      console.warn("瀏覽器儲存失敗", err);
    }
    updateSaveIndicator();
  }

  function scheduleSave() {
    if (saveTimer) clearTimeout(saveTimer);
    saveTimer = setTimeout(saveLocal, 400);
  }

  function showToast(msg, type) {
    let el = document.getElementById("toast");
    if (!el) {
      el = document.createElement("div");
      el.id = "toast";
      el.className = "toast";
      document.body.appendChild(el);
    }
    el.textContent = msg;
    el.className = "toast is-on" + (type === "error" ? " is-error" : type === "ok" ? " is-ok" : "");
    if (state.toastTimer) clearTimeout(state.toastTimer);
    state.toastTimer = setTimeout(function () { el.classList.remove("is-on"); }, 3800);
  }

  function updateSaveIndicator() {
    const el = document.getElementById("save-indicator");
    if (!el) return;
    el.classList.remove("is-saving", "is-error");
    if (state.saveState === "saving") {
      el.classList.add("is-saving");
      el.textContent = "儲存中…";
    } else if (state.saveState === "error") {
      el.classList.add("is-error");
      el.textContent = "儲存失敗（請檢查瀏覽器是否允許本機儲存）";
    } else if (state.lastSaved) {
      el.textContent = "已儲存於 " + formatHK(state.lastSaved, true) + "（香港時間）";
    } else {
      el.textContent = "尚未儲存";
    }
  }

  function downloadText(filename, text, mime) {
    const blob = new Blob([text], { type: mime || "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
  }

  function formatApiError(err) {
    let msg = err && err.message ? err.message : "請求失敗。";
    if (err && err.detail) msg += "\n\n上游回覆：\n" + err.detail;
    return msg;
  }

  function resolveEndpointUrl() {
    const preset = PROVIDERS[state.provider] || PROVIDERS.deepseek;
    let base = String(state.baseUrl || preset.baseUrl || "").trim();
    if (!base) return "";
    base = base.replace(/\/+$/, "");
    if (/\/chat\/completions$/i.test(base)) return base;
    return base + "/chat/completions";
  }

  function buildDirectMessages(opts) {
    if (Array.isArray(opts.messages) && opts.messages.length) {
      const out = [];
      opts.messages.forEach(function (m) {
        if (!m || m.content == null) return;
        const role = (m.role === "system" || m.role === "assistant" || m.role === "user") ? m.role : "user";
        out.push({ role: role, content: String(m.content) });
      });
      if (out.length) return out;
      throw new Error("messages 不可為空。");
    }
    const P = LEI_PROMPTS.get();
    const kind = opts.kind;
    const payload = opts.payload || {};
    if (kind === "diagnosis") {
      return [
        { role: "system", content: P.diagnosisSystem },
        { role: "user", content: LEI_PROMPTS.buildDiagnosisUser(payload) },
      ];
    }
    if (kind === "guide") {
      return [
        { role: "system", content: P.guideSystem },
        { role: "user", content: LEI_PROMPTS.buildGuideUser(payload) },
      ];
    }
    if (kind === "sentence") {
      return [
        { role: "system", content: P.sentenceSystem },
        { role: "user", content: LEI_PROMPTS.buildSentenceUser(payload) },
      ];
    }
    if (kind === "answerHelp") {
      return [
        { role: "system", content: P.answerHelpSystem },
        { role: "user", content: LEI_PROMPTS.buildAnswerHelpUser(payload) },
      ];
    }
    if (kind === "comparison") {
      return [
        { role: "system", content: P.comparisonSystem },
        { role: "user", content: LEI_PROMPTS.buildComparisonUser(payload) },
      ];
    }
    if (kind === "unitDraft") {
      return [
        { role: "system", content: P.unitDraftSystem },
        { role: "user", content: LEI_PROMPTS.buildUnitDraftUser(payload) },
      ];
    }
    if (kind === "test") {
      return [{ role: "user", content: "請只回覆三個字：連線成功。不要附加其他內容。" }];
    }
    throw new Error("未指定有效的請求類型。");
  }

  function friendlyUpstreamError(status, bodyText) {
    const lowered = String(bodyText || "").toLowerCase();
    if (status === 401 || (lowered.indexOf("invalid") !== -1 && lowered.indexOf("key") !== -1) || lowered.indexOf("authentication") !== -1) {
      return "認證失敗（401）。請檢查 API Key 是否正確、是否已啟用。";
    }
    if (status === 402 || lowered.indexOf("insufficient") !== -1 || lowered.indexOf("balance") !== -1 || lowered.indexOf("quota") !== -1) {
      return "餘額或配額不足（402）。請到服務商平台檢查帳戶餘額。";
    }
    if (status === 429) {
      return "請求過於頻繁（429）。請稍後再試。";
    }
    if (status >= 500) {
      return "AI 服務暫時無法使用（HTTP " + status + "）。請稍後再試。";
    }
    return "API 回傳錯誤（HTTP " + status + "）。";
  }

  function extractUpstreamMsg(data, rawText) {
    if (data && typeof data === "object") {
      const err = data.error;
      if (err && typeof err === "object") return String(err.message || err.code || "");
      if (err) return String(err);
      if (data.message) return String(data.message);
    }
    return String(rawText || "").slice(0, 800);
  }

  function isReasoningModel(modelName) {
    const m = String(modelName || "").toLowerCase();
    return m.indexOf("reasoner") !== -1 || m.indexOf("-r1") !== -1 || /^o\d/.test(m);
  }

  async function apiChat(opts) {
    const key = String(state.apiKey || "").trim();
    if (!key) {
      const e = new Error("尚未設定 API Key。請先按右上角「設定 API Key」貼上你自己的金鑰（BYOK）。");
      e.code = "missing_key";
      throw e;
    }
    const endpoint = resolveEndpointUrl();
    if (!endpoint) {
      const e = new Error("尚未設定 API Base URL。請在設定頁填寫正確的 OpenAI 相容端點。");
      e.code = "missing_url";
      throw e;
    }
    const model = String(opts.model || state.model || "").trim();
    if (!model) {
      const e = new Error("尚未填寫模型名稱。請在設定頁選擇或輸入模型。");
      e.code = "missing_model";
      throw e;
    }
    const messages = buildDirectMessages(opts);
    const upstream = { model: model, messages: messages, stream: false };
    if (typeof opts.temperature === "number" && !isReasoningModel(model)) {
      upstream.temperature = opts.temperature;
    }
    const headers = {
      "Content-Type": "application/json",
      Accept: "application/json",
      Authorization: "Bearer " + key,
    };
    const controller = typeof AbortController !== "undefined" ? new AbortController() : null;
    const timeoutMs = opts.timeoutMs || 180000;
    const timerId = controller ? setTimeout(function () { controller.abort(); }, timeoutMs) : null;
    let res;
    try {
      res = await fetch(endpoint, {
        method: "POST",
        headers: headers,
        body: JSON.stringify(upstream),
        signal: controller ? controller.signal : undefined,
      });
    } catch (err) {
      if (timerId) clearTimeout(timerId);
      if (err && err.name === "AbortError") {
        const te = new Error("等候 AI 回應逾時。請稍後再試，或改用較快的模型（例如 deepseek-chat）。");
        te.code = "timeout";
        throw te;
      }
      const ne = new Error("無法直接連線至 API 端點（" + endpoint + "）。請檢查網路連線、Base URL 是否正確，以及該服務商是否允許瀏覽器直接存取。");
      ne.code = "network";
      throw ne;
    }
    if (timerId) clearTimeout(timerId);

    const rawText = await res.text();
    let data = null;
    try { data = rawText ? JSON.parse(rawText) : null; } catch (err) { data = null; }

    if (!res.ok) {
      const upstreamMsg = extractUpstreamMsg(data, rawText);
      const e = new Error(friendlyUpstreamError(res.status, rawText || upstreamMsg));
      e.detail = (upstreamMsg || rawText).slice(0, 1200);
      e.code = "upstream";
      e.status = res.status;
      throw e;
    }

    let content = "";
    let reasoning = "";
    if (data && Array.isArray(data.choices) && data.choices.length) {
      const msg = (data.choices[0] && data.choices[0].message) || {};
      content = msg.content || "";
      reasoning = msg.reasoning_content || "";
    }
    if (!String(content).trim() && !String(reasoning).trim()) {
      const e = new Error("模型沒有回傳內容。可稍後再試，或檢查該模型名稱是否可用。");
      e.detail = rawText.slice(0, 1200);
      e.code = "empty";
      throw e;
    }
    return {
      ok: true,
      model: model,
      content: content,
      reasoning: reasoning,
      usage: data ? data.usage : null,
    };
  }

  async function testConnection() {
    const data = await apiChat({ kind: "test", timeoutMs: 30000 });
    const sample = String(data.content || data.reasoning || "").trim().slice(0, 80);
    return {
      ok: true,
      model: data.model,
      message: "連線成功（模型：" + data.model + "）。",
      sample: sample,
    };
  }

  function composeRawReply(data) {
    const content = (data && data.content) || "";
    const reasoning = (data && data.reasoning) || "";
    if (reasoning && content) return "〔模型推理過程〕\n" + reasoning + "\n\n〔回覆正文〕\n" + content;
    if (reasoning && !content) return "〔模型推理過程〕\n" + reasoning;
    return content;
  }

  function frameworkSummary(u) {
    if (!u || !u.chosenFramework) return "（未選擇）";
    const fw = (u.frameworks || []).find(function (f) { return f.id === u.chosenFramework; });
    if (!fw) return "框架 " + u.chosenFramework;
    return "框架 " + fw.id + "：" + (fw.name || "") + "\n核心命題：" + (fw.proposition || "");
  }

  function socraticSummary(u) {
    if (!u) return "";
    const chunks = [];
    (u.socratic || []).forEach(function (q, i) {
      const ans = (u.answers && u.answers[q.id]) || {};
      const bits = (q.fields || []).map(function (f) {
        return f.label + "：" + (ans[f.key] || "（空白）");
      }).join("\n");
      chunks.push("問題" + (i + 1) + "（" + (q.layer || "") + "）\n" + (q.question || "") + "\n" + bits);
    });
    return chunks.join("\n\n");
  }

  function questionsText(u) {
    return (u.socratic || []).map(function (q, i) {
      return "問題" + (i + 1) + "（" + (q.layer || "") + "）：" + (q.question || "（未設）");
    }).join("\n\n");
  }

  function render() {
    const root = document.getElementById("app");
    if (!root) return;
    const scrollY = window.scrollY;
    root.innerHTML = renderTopbar() + '<main class="page">' + renderMain() + "</main>" + renderModal();
    updateSaveIndicator();
    window.scrollTo(0, scrollY);
  }

  function renderTopbar() {
    const keyReady = hasKey();
    return (
      '<header class="topbar">' +
        '<div class="brand" data-action="nav" data-view="dashboard" role="link" tabindex="0">' +
          '<span class="brand-mark">LEI1101</span>' +
          '<span class="brand-title">時事評論 AI 協作練習</span>' +
        "</div>" +
        '<div class="topbar-right">' +
          '<span class="save-indicator" id="save-indicator"></span>' +
          '<button type="button" class="key-pill ' + (keyReady ? "is-ready" : "is-missing") + '" data-action="nav" data-view="settings">' +
            (keyReady ? "BYOK 已設定" : "設定 API Key") +
          "</button>" +
        "</div>" +
      "</header>"
    );
  }

  function renderMain() {
    if (state.view === "settings") return renderSettings();
    if (state.view === "unit") return renderUnit();
    return renderDashboard();
  }

  function renderDashboard() {
    const cards = [];
    for (let i = 1; i <= 5; i++) {
      const u = unitOf(i);
      const open = isUnitOpen(u);
      const title = open ? displayTitle(u) : "新增單元 " + i;
      const sub = open
        ? (u.topicName && u.title && u.topicName !== u.title ? esc(u.topicName) + " · " : "") +
          (u.focusWeakness ? "主攻：" + esc(u.focusWeakness) : "可開始破題")
        : "輸入議題";
      const attemptCount = (u && u.attempts && u.attempts.length) || 0;
      cards.push(
        '<div class="unit-card-wrap">' +
        '<button type="button" class="unit-card" data-action="open-unit" data-id="' + i + '">' +
          '<div class="unit-index">' + i + "</div>" +
          "<div><h3>" + esc(title) + "</h3><p>" + sub +
            (attemptCount ? " · 已保存 " + attemptCount + " 次過往練習" : "") +
          "</p></div>" +
          '<div class="unit-meta"><span class="status ' + statusClass(u && u.status) + '">' + statusLabel(u && u.status) + "</span></div>" +
        "</button>" +
        (open
          ? '<div class="unit-card-actions">' +
              '<button type="button" class="btn" data-action="ask-restore-unit" data-id="' + i + '">還原此單元</button>' +
            "</div>"
          : "") +
        "</div>"
      );
    }

    return (
      '<div class="page-head">' +
        '<p class="page-kicker">LEI1101</p>' +
        '<h1 class="page-title">五個單元</h1>' +
        '<p class="page-lead">選擇單元，或新增議題。</p>' +
      "</div>" +
      '<div class="unit-list">' + cards.join("") + "</div>" +
      '<details class="advanced-block dashboard-tools"><summary>匯出與備份</summary><div class="advanced-body">' +
        '<div class="export-row">' +
          '<button type="button" class="btn" data-action="export-combined">下載五單元學習日誌</button>' +
          '<button type="button" class="btn" data-action="export-json">下載 JSON 備份</button>' +
          '<button type="button" class="btn" data-action="import-json">匯入備份</button>' +
          '<button type="button" class="btn btn-danger" data-action="ask-restore-all">還原全部單元</button>' +
          (state.data.lastRestore
            ? '<button type="button" class="btn" data-action="undo-restore">撤銷上一次還原</button>'
            : "") +
          '<input type="file" accept="application/json,.json" data-role="import-file" hidden>' +
        "</div>" +
      "</div></details>"
    );
  }

  function renderSettings() {
    const test = state.testResult;
    const preset = PROVIDERS[state.provider] || PROVIDERS.deepseek;
    let testHtml = "";
    if (test) {
      testHtml = '<div class="callout ' + (test.ok ? "ok" : "warn") + '"><strong>' +
        (test.ok ? "連線成功。" : "連線失敗。") + "</strong> " + esc(test.message).replace(/\n/g, "<br>") + "</div>";
    }
    const keyVal = state.apiKey ? maskedKey(state.apiKey) : "";
    const providerOptions = Object.keys(PROVIDERS).map(function (k) {
      return '<option value="' + esc(k) + '"' + (state.provider === k ? " selected" : "") + ">" + esc(PROVIDERS[k].label) + "</option>";
    }).join("");

    let modelFieldHtml = "";
    if (preset.models && preset.models.length) {
      const hasPresetModel = preset.models.indexOf(state.model) !== -1;
      const modelOptions = preset.models.map(function (m) {
        return '<option value="' + esc(m) + '"' + (state.model === m ? " selected" : "") + ">" + esc(m) + "</option>";
      }).join("") + '<option value="__custom__"' + (!hasPresetModel ? " selected" : "") + ">自訂模型名稱…</option>";
      modelFieldHtml =
        '<div class="field"><label for="model">模型</label>' +
          '<select id="model" data-role="model">' + modelOptions + "</select>" +
        "</div>" +
        (!hasPresetModel
          ? '<div class="field"><label for="custom-model">自訂模型名稱</label>' +
              '<input id="custom-model" type="text" autocomplete="off" spellcheck="false" data-role="custom-model" value="' + esc(state.model) + '" placeholder="例如：deepseek-chat"></div>'
          : "");
    } else {
      modelFieldHtml =
        '<div class="field"><label for="custom-model">模型名稱</label>' +
          '<input id="custom-model" type="text" autocomplete="off" spellcheck="false" data-role="custom-model" value="' + esc(state.model) + '" placeholder="例如：deepseek-chat / gpt-4o-mini"></div>';
    }

    const baseUrlReadonly = state.provider !== "custom";
    return (
      '<div class="page-head">' +
        '<button type="button" class="btn btn-ghost" data-action="nav" data-view="dashboard">← 返回總覽</button>' +
        '<p class="page-kicker" style="margin-top:.8rem;">BYOK 設定</p>' +
        '<h1 class="page-title">自備 API Key（Bring Your Own Key）</h1>' +
        '<p class="page-lead">此為純前端網頁版，毋須本機伺服器。貼上你自己的 API Key 即可直接在瀏覽器呼叫 AI。</p>' +
      "</div>" +
      '<section class="paper"><h2>API 連線設定</h2>' +
        '<div class="callout info"><strong>隱私說明：</strong>你的 API Key 只會保存在你自己的瀏覽器（勾選「記住金鑰」時存在 localStorage，不勾選則只暫存於目前分頁，關閉即清除），並由瀏覽器直接傳送至所選的 AI 服務商，絕不會傳送給任何第三方中轉伺服器，亦不會寫入匯出的 Markdown 或 JSON 備份。</div>' +
        '<div class="field"><label for="provider">AI 服務商</label>' +
          '<select id="provider" data-role="provider">' + providerOptions + "</select>" +
        "</div>" +
        '<div class="field"><label for="base-url">API Base URL' + (baseUrlReadonly ? "（預設端點）" : "（OpenAI 相容端點）") + "</label>" +
          '<input id="base-url" type="url" autocomplete="off" spellcheck="false" data-role="base-url" value="' + esc(state.baseUrl) + '" placeholder="https://api.deepseek.com"' + (baseUrlReadonly ? " readonly" : "") + ">" +
        "</div>" +
        (state.apiKey
          ? '<p class="muted small">目前已設定金鑰：<code>' + esc(keyVal) + "</code>（" + (state.rememberKey ? "已記住於瀏覽器" : "僅本次分頁有效") + "）</p>"
          : '<p class="muted small">尚未設定金鑰。沒有金鑰時仍可寫作、填表與匯出，只是無法呼叫 AI 功能。</p>') +
        '<div class="field"><label for="api-key">API Key</label>' +
          '<input id="api-key" type="password" autocomplete="off" spellcheck="false" data-role="api-key" placeholder="' + esc(preset.keyPlaceholder || "sk-…") + '">' +
        "</div>" +
        '<label class="small" style="display:flex;gap:.45rem;align-items:center;margin:.4rem 0 1rem;">' +
          '<input type="checkbox" data-role="remember-key"' + (state.rememberKey ? " checked" : "") + "> 記住金鑰於此瀏覽器（共用電腦請取消勾選）" +
        "</label>" +
        modelFieldHtml +
        '<div class="btn-row">' +
          '<button type="button" class="btn btn-primary" data-action="save-key">儲存設定</button>' +
          '<button type="button" class="btn" data-action="test-key"' + (state.busy.test ? " disabled" : "") + ">" +
            (state.busy.test ? "測試中…" : "測試連線") + "</button>" +
          '<button type="button" class="btn btn-ghost" data-action="clear-key">清除金鑰</button>' +
        "</div>" + testHtml +
        (preset.docsUrl
          ? '<p class="hint"><a href="' + esc(preset.docsUrl) + '" target="_blank" rel="noopener noreferrer">' + esc(preset.docsLabel) + "</a> · 計費由所選服務商直接向你的帳戶收取。</p>"
          : '<p class="hint">請輸入支援瀏覽器直連（CORS）的 OpenAI 相容 API 端點（例如 DeepSeek、OpenAI、OpenRouter 或自架代理）。</p>') +
      "</section>"
    );
  }

  function renderUnit() {
    const u = unitOf(state.unitId);
    if (!u) return "<p>找不到此單元。</p>";
    if (!isUnitOpen(u)) return renderUnitSetup(u);

    const step = u.currentStep || 1;
    const max = maxReachedStep(u);
    const steps = LEI_CONTENT.STEPS.map(function (s) {
      const locked = s.id > max;
      const cls = ["step-btn", s.id === step ? "is-current" : "", s.id < step && s.id <= max ? "is-done" : ""]
        .filter(Boolean).join(" ");
      return (
        '<button type="button" class="' + cls + '" data-action="goto-step" data-step="' + s.id + '"' +
          (locked ? " disabled" : "") + '">' +
          '<span class="step-num">0' + s.id + "</span>" +
          '<span class="step-label">' + esc(s.label) + "</span></button>"
      );
    }).join("");

    const unverified =
      u.aiGeneratedDraft && !u.contentVerified
        ? '<div class="banner-unverified"><strong>破題背景、問題與框架由 AI 生成，未經核實。</strong> AI 可能虛構新聞時間、數字、機構名稱或問題預設。三個回答框仍然留空，請由你自己作答。覆核資料後，再按「我已覆核事實，確認採用」。' +
          '<div class="btn-row mt"><button type="button" class="btn btn-primary" data-action="confirm-facts">我已覆核事實，確認採用</button></div></div>'
        : "";

    let body = "";
    if (step === 1) body = renderStep1(u);
    else if (step === 2) body = renderStep2(u);
    else if (step === 3) body = renderStep3(u);
    else if (step === 4) body = renderStep4(u);
    else body = renderStep5(u);
    return (
      '<div class="unit-shell">' +
        '<div class="unit-top"><div>' +
          '<button type="button" class="btn btn-ghost" data-action="nav" data-view="dashboard">← 返回總覽</button>' +
          '<p class="page-kicker" style="margin-top:.6rem;">單元 ' + esc(u.id) + "</p>" +
          '<h1 class="page-title">' + esc(displayTitle(u)) + "</h1>" +
        "</div>" +
        '<div class="btn-row">' +
          '<button type="button" class="btn" data-action="ask-restore-unit" data-id="' + esc(u.id) + '">還原此單元</button>' +
          (u.status === "completed" ? '<span class="status is-done">已完成</span>' : "") +
        "</div></div>" +
        unverified +
        '<nav class="stepper" aria-label="練習步驟">' + steps + "</nav>" +
        body +
        renderAttemptList(u) +
      "</div>"
    );
  }

  function renderUnitSetup(u) {
    return (
      '<div class="page-head">' +
        '<button type="button" class="btn btn-ghost" data-action="nav" data-view="dashboard">← 返回總覽</button>' +
        '<p class="page-kicker" style="margin-top:.8rem;">單元 ' + esc(u.id) + "</p>" +
        '<h1 class="page-title">新增單元</h1>' +
        '<p class="page-lead">輸入議題，生成背景、三條問題及三個框架。回答由你自己填。</p>' +
      "</div>" +
      '<section class="paper">' +
        '<div class="field"><label for="new-topic">議題名稱（只需填這一項）</label>' +
          '<input id="new-topic" type="text" data-role="setup-topic" value="' + esc(state.setupTopic) + '" placeholder="例如：蔡天鳳案"></div>' +
        '<div class="btn-row">' +
          '<button type="button" class="btn btn-primary" data-action="create-ai"' + (!hasKey() || state.busy.unitDraft ? " disabled" : "") + ">" +
            (state.busy.unitDraft ? "正在生成背景、問題與框架…" : "AI 一鍵生成背景、三問與框架") + "</button>" +
        "</div>" +
        (!hasKey()
          ? '<p class="hint">要使用一鍵生成，請先到設定頁貼上 API Key。</p>'
          : "") +
      "</section>"
    );
  }

  function renderBackground(u, editable, omitAbstract) {
    let html = "";
    if (u.abstract && !omitAbstract) html += '<p class="lede">' + esc(u.abstract) + "</p>";
    else if (editable && !omitAbstract) {
      html += '<div class="field"><label>背景摘要</label><textarea class="ui-sans" rows="4" data-path="abstract">' + esc(u.abstract) + "</textarea></div>";
    }
    if (editable) {
      html +=
        '<div class="field"><label>事件</label><input type="text" data-path="backgroundMeta.event" value="' + esc(u.backgroundMeta && u.backgroundMeta.event) + '"></div>' +
        '<div class="field"><label>時間</label><input type="text" data-path="backgroundMeta.time" value="' + esc(u.backgroundMeta && u.backgroundMeta.time) + '"></div>';
      if (u.abstract && !omitAbstract) {
        html += '<div class="field"><label>背景摘要（可改）</label><textarea class="ui-sans" rows="4" data-path="abstract">' + esc(u.abstract) + "</textarea></div>";
      }
    } else if (u.backgroundMeta && (u.backgroundMeta.event || u.backgroundMeta.time)) {
      html += '<p class="small muted">事件：' + esc(u.backgroundMeta.event || "—") + "<br>時間：" + esc(u.backgroundMeta.time || "—") + "</p>";
    }

    if (u.timeline && u.timeline.length) {
      html += '<div class="table-wrap"><table class="data"><thead><tr><th>時間</th><th>事實</th></tr></thead><tbody>';
      u.timeline.forEach(function (row, i) {
        if (editable) {
          html += "<tr><td><input type=\"text\" data-path=\"timeline." + i + ".date\" value=\"" + esc(row.date) + "\"></td>" +
            "<td><textarea class=\"ui-sans\" rows=\"2\" data-path=\"timeline." + i + ".fact\">" + esc(row.fact) + "</textarea></td></tr>";
        } else {
          html += '<tr><td class="date">' + esc(row.date) + "</td><td>" + esc(row.fact) + "</td></tr>";
        }
      });
      html += "</tbody></table></div>";
      if (editable) html += '<p><button type="button" class="btn" data-action="add-timeline">新增一列時間線</button></p>';
    } else if (editable) {
      html += '<p><button type="button" class="btn" data-action="add-timeline">新增時間線</button></p>';
    }

    if ((u.focusWarnings && u.focusWarnings.length) || editable) {
      html += "<h3>兩個容易失焦的細節</h3>";
      (u.focusWarnings && u.focusWarnings.length ? u.focusWarnings : ["", ""]).forEach(function (w, i) {
        if (editable) {
          html += '<div class="field"><label>提醒 ' + (i + 1) + "</label><textarea class=\"ui-sans\" rows=\"3\" data-path=\"focusWarnings." + i + "\">" + esc(w) + "</textarea></div>";
        } else if (String(w || "").trim()) {
          html += '<div class="callout warn">' + esc(w) + "</div>";
        }
      });
    }

    if ((u.sources && u.sources.length) || editable) {
      html += "<h3>一手資料</h3>";
      if (editable) {
        (u.sources || []).forEach(function (s, i) {
          html += '<div class="btn-row" style="margin-bottom:.45rem;">' +
            '<input type="text" placeholder="來源名稱" data-path="sources.' + i + '.title" value="' + esc(s.title) + '">' +
            '<input type="text" placeholder="https://" data-path="sources.' + i + '.url" value="' + esc(s.url) + '"></div>';
        });
        html += '<button type="button" class="btn" data-action="add-source">新增來源</button>';
      } else {
        html += '<ul class="source-list">';
        (u.sources || []).forEach(function (s) {
          if (!s.title && !s.url) return;
          const label = esc(s.title || s.url);
          html += "<li>" + (s.url ? '<a href="' + esc(s.url) + '" target="_blank" rel="noopener noreferrer">' + label + "</a>" : label) + "</li>";
        });
        html += "</ul>";
      }
    }
    if (String(u.id) === "1" && !editable) {
      html += '<p class="hint">以上事實已核實過一輪，仍建議你自行覆核原文後再下筆。</p>';
    }
    return html;
  }

  function renderStep1(u) {
    const editableMeta = false;
    const background = u.abstract
      ? '<p class="lede">' + esc(u.abstract) + "</p>" +
        '<details class="advanced-block"><summary>展開完整背景、時間線及一手資料</summary><div class="advanced-body">' +
          renderBackground(u, editableMeta, true) + "</div></details>"
      : renderBackground(u, editableMeta, false);
    let qHtml = "";
    (u.socratic || []).forEach(function (q, qi) {
      const ans = (u.answers && u.answers[q.id]) || {};
      const helpRuns = (u.answerHelpRuns || []).filter(function (run) { return run.questionId === q.id; });
      const latestHelp = helpRuns.length ? helpRuns[helpRuns.length - 1] : null;
      let fields = "";
      (q.fields || []).forEach(function (f) {
        fields += '<div class="field"><label>' + esc(f.label) + "</label>" +
          '<textarea rows="' + (f.rows || 4) + '" data-path="answers.' + q.id + "." + f.key + '">' +
          esc(ans[f.key] || "") + "</textarea></div>";
      });
      const qEdit = editableMeta
        ? '<div class="field"><label>問題正文（可改）</label><textarea class="ui-sans" rows="3" data-path="socratic.' + qi + '.question">' + esc(q.question) + "</textarea></div>"
        : '<p class="q-text">' + esc(q.question) + "</p>";
      qHtml += '<div class="q-block"><div class="q-layer">問題' + (qi + 1) + " · " + esc(q.layer || "") + "</div>" + qEdit + fields +
        '<div class="btn-row"><button type="button" class="btn" data-action="help-answer" data-index="' + qi + '"' +
          (!hasKey() || state.busy["answerHelp" + qi] ? " disabled" : "") + ">" +
          (state.busy["answerHelp" + qi] ? "AI 思考中…" : "AI 幫助回答") + "</button></div>" +
        (latestHelp
          ? '<details class="advanced-block" open><summary>AI 思考提示</summary><div class="advanced-body">' +
              '<div class="bubble bubble-ai">' + esc(latestHelp.rawReply) + "</div></div></details>"
          : "") +
      "</div>";
    });

    let fwHtml = '<div class="frameworks">';
    (u.frameworks || []).forEach(function (fw, fi) {
      if (editableMeta) {
        fwHtml +=
          '<div class="fw-card' + (u.chosenFramework === fw.id ? " is-selected" : "") + '">' +
            '<div class="fw-id">框架 ' + esc(fw.id) + "</div>" +
            '<div class="field"><label>名稱</label><input type="text" data-path="frameworks.' + fi + '.name" value="' + esc(fw.name) + '"></div>' +
            '<div class="field"><label>核心命題</label><textarea class="ui-sans" rows="3" data-path="frameworks.' + fi + '.proposition">' + esc(fw.proposition) + "</textarea></div>" +
            '<div class="field"><label>強項</label><textarea class="ui-sans" rows="2" data-path="frameworks.' + fi + '.strengths">' + esc(fw.strengths) + "</textarea></div>" +
            '<div class="field"><label>盲點</label><textarea class="ui-sans" rows="2" data-path="frameworks.' + fi + '.blinds">' + esc(fw.blinds) + "</textarea></div>" +
            '<button type="button" class="btn' + (u.chosenFramework === fw.id ? " btn-primary" : "") + '" data-action="pick-fw" data-id="' + esc(fw.id) + '">' +
              (u.chosenFramework === fw.id ? "已選擇此框架" : "選擇框架 " + esc(fw.id)) + "</button></div>";
      } else {
        fwHtml +=
          '<button type="button" class="fw-card' + (u.chosenFramework === fw.id ? " is-selected" : "") + '" data-action="pick-fw" data-id="' + esc(fw.id) + '">' +
            '<div class="fw-id">框架 ' + esc(fw.id) + "</div><h3>" + esc(fw.name || "切入角度 " + fw.id) + "</h3>" +
            "<p>" + esc(fw.proposition || "（未生成）") + "</p>" +
            '<p class="fw-meta"><b>強項</b>　' + esc(fw.strengths || "（未生成）") + "</p>" +
            '<p class="fw-meta"><b>盲點</b>　' + esc(fw.blinds || "（未生成）") + "</p></button>";
      }
    });
    fwHtml += "</div>";

    return (
      '<section class="paper"><div class="part-heading"><span>Part 1</span><h2>新聞背景</h2></div>' + background +
        (u.unitDraftRaw
          ? '<details class="advanced-block"><summary>查看 AI 一次生成的原始回覆（未核實）</summary><div class="advanced-body">' +
              '<pre class="raw-block">' + esc(u.unitDraftRaw) + "</pre></div></details>"
          : "") +
      "</section>" +
      '<section class="paper"><div class="part-heading"><span>Part 2</span><h2>三層提問：我的回答</h2></div>' +
        qHtml + "</section>" +
      '<section class="paper"><div class="part-heading"><span>Part 3</span><h2>選擇切入框架</h2></div>' + fwHtml +
      "</section>" +
      renderStepNav(u, 1)
    );
  }

  function renderStep2(u) {
    const n = countChars(u.draftV1);
    const cls = n === 0 ? "" : (n < 400 || n > 600 ? "is-warn" : "is-ok");
    const msg =
      n === 0 ? "建議 400–600 字（含標點，不含空白）。" :
      n < 400 ? "目前少於 400 字。仍可進入下一步，但請留意課程建議字數。" :
      n > 600 ? "目前多於 600 字。仍可進入下一步，但請考慮刪削。" :
      "字數落在建議範圍。";
    const t = state.timer;
    const mm = String(Math.floor(Math.max(0, t.remaining) / 60)).padStart(2, "0");
    const ss = String(Math.max(0, t.remaining) % 60).padStart(2, "0");
    const selectedFramework = (u.frameworks || []).find(function (fw) { return fw.id === u.chosenFramework; });
    return (
      '<section class="paper"><div class="part-heading"><span>Part 1</span><h2>初稿設定</h2></div>' +
        (selectedFramework
          ? '<div class="selected-framework"><div class="fw-id">已選框架 ' + esc(selectedFramework.id) + "</div>" +
              "<h3>" + esc(selectedFramework.name || "切入角度 " + selectedFramework.id) + "</h3>" +
              "<p>" + esc(selectedFramework.proposition || "（未填寫）") + "</p>" +
              '<p class="fw-meta"><b>強項</b>　' + esc(selectedFramework.strengths || "（未填寫）") + "</p>" +
              '<p class="fw-meta"><b>盲點</b>　' + esc(selectedFramework.blinds || "（未填寫）") + "</p></div>"
          : '<p class="muted small">未選擇框架。</p>') +
        '<div class="timer"><span class="timer-face">' + mm + ":" + ss + "</span>" +
          '<button type="button" class="btn" data-action="timer-toggle">' + (t.running ? "暫停計時" : "開始 25 分鐘計時") + "</button>" +
          '<button type="button" class="btn btn-ghost" data-action="timer-reset">重設</button>' +
        "</div>" +
      "</section>" +
      '<section class="paper"><div class="part-heading"><span>Part 2</span><h2>親手寫初稿 v1.0</h2></div>' +
        '<div class="field"><label for="draft-v1">初稿全文</label>' +
          '<textarea id="draft-v1" class="writing-area" data-path="draftV1" placeholder="在此親手寫下第一版。保留所有缺點，不要先修飾。">' + esc(u.draftV1) + "</textarea>" +
          '<div class="char-count ' + cls + '" data-role="char-v1"><span>現時字數（含標點、不含空白）：' + n + "</span><span>" + msg + "</span></div>" +
        "</div>" +
      "</section>" +
      renderStepNav(u, 2, "完成初稿")
    );
  }

  function renderStep3(u) {
    let history = "";
    const runs = u.diagnosisRuns || [];
    if (runs.length) {
      history += "<h3>診斷紀錄（共 " + runs.length + " 次，較新的在上）</h3>";
      runs.slice().reverse().forEach(function (run, idx) {
        const realIndex = runs.length - idx;
        history +=
          '<div class="history-item"><div class="history-head"><span>第 ' + realIndex + " 次 · " +
          esc(formatHK(run.at, true)) + "（香港時間） · " + esc(run.model || "") + "</span></div>" +
          '<details class="raw-ai"><summary>查看此次送出的 Prompt 原文</summary><pre class="raw-block">' + esc(run.prompt) + "</pre></details>" +
          '<details class="raw-ai" open><summary>AI 原文</summary><pre class="raw-block">' + esc(run.rawReply) + "</pre></details></div>";
      });
    }
    return (
      '<section class="paper"><div class="part-heading"><span>Part 1</span><h2>AI 診斷（禁止改寫全文）</h2></div>' +
        '<div class="btn-row">' +
          '<button type="button" class="btn btn-primary" data-action="run-diagnosis"' + (!hasKey() || state.busy.diagnosis ? " disabled" : "") + ">" +
            (state.busy.diagnosis ? "診斷進行中，請稍候…" : (runs.length ? "再跑一次診斷" : "請 DeepSeek 診斷")) +
          "</button></div>" +
        (!hasKey()
          ? '<p class="hint">請先設定 API Key。</p>'
          : "") +
        (history ? '<details class="advanced-block"><summary>查看 ' + runs.length + ' 次診斷原文</summary><div class="advanced-body">' + history + "</div></details>" : "") +
      "</section>" +
      '<section class="paper"><div class="part-heading"><span>Part 2</span><h2>保存或貼入 AI 原文</h2></div>' +
        '<details class="advanced-block"' + ((u.pastedDiagnosis && u.pastedDiagnosis.rawReply) ? " open" : "") + '><summary>貼入外部診斷原文</summary><div class="advanced-body">' +
          '<div class="field"><label>診斷 Prompt（原文）</label><textarea class="ui-sans" rows="5" data-path="pastedDiagnosis.prompt">' + esc(u.pastedDiagnosis && u.pastedDiagnosis.prompt) + "</textarea></div>" +
          '<div class="field"><label>AI 原始回覆（原文保留，包括你認為它說錯的部分）</label><textarea class="ui-sans" rows="8" data-path="pastedDiagnosis.rawReply">' + esc(u.pastedDiagnosis && u.pastedDiagnosis.rawReply) + "</textarea></div>" +
        "</div></details>" +
      "</section>" +
      '<section class="paper"><div class="part-heading"><span>Part 3</span><h2>我對診斷的取捨</h2></div>' +
        '<div class="reflection-narrative-grid">' +
          '<div class="field"><label>我接受的診斷</label><textarea rows="5" data-path="acceptedDiagnosis">' + esc(u.acceptedDiagnosis) + "</textarea></div>" +
          '<div class="field"><label>我不接受的診斷，以及原因</label><textarea rows="5" data-path="rejectedDiagnosis">' + esc(u.rejectedDiagnosis) + "</textarea></div>" +
        "</div>" +
      "</section>" + renderStepNav(u, 3)
    );
  }

  function renderStep4(u) {
    let rows = "";
    (u.revisions || []).forEach(function (r, i) {
      const matches = (u.sentenceCritiques || []).filter(function (critique) {
        return critique.revisionIndex === i ||
          (critique.revisionIndex == null && critique.dimension === r.label);
      });
      const latest = matches.length ? matches[matches.length - 1] : null;
      rows +=
        '<div class="revision-simple">' +
          "<h3>" + esc(r.label || ("修訂 " + (i + 1))) + "</h3>" +
          '<div class="revision-grid">' +
            '<div class="field"><label>Before（原句）</label><textarea rows="4" data-path="revisions.' + i + '.before">' + esc(r.before) + "</textarea></div>" +
            '<div class="field"><label>After（你的修訂）</label><textarea rows="4" data-path="revisions.' + i + '.after">' + esc(r.after) + "</textarea></div>" +
          "</div>" +
          '<div class="btn-row">' +
            '<button type="button" class="btn" data-action="critique-sentence" data-index="' + i + '"' + (!hasKey() || state.busy["sent" + i] ? " disabled" : "") + ">" +
              (state.busy["sent" + i] ? "評論中…" : "請 AI 評論這句 Before（不代寫全文）") +
            "</button>" +
          "</div>" +
          (latest
            ? '<details class="advanced-block"' + (i === 0 ? " open" : "") + '><summary>AI 評論</summary><div class="advanced-body">' +
                '<div class="bubble bubble-ai">' + esc(latest.rawReply) + "</div></div></details>"
            : "") +
        "</div>";
    });

    const n = countChars(u.draftV2);
    return (
      '<section class="paper"><div class="part-heading"><span>Part 1</span><h2>精修三句</h2></div>' +
        rows +
      "</section>" +
      '<section class="paper"><div class="part-heading"><span>Part 2</span><h2>定稿 v2.0</h2></div>' +
        '<textarea class="writing-area" data-path="draftV2" placeholder="貼上經自己消化重寫的段落或全文。">' + esc(u.draftV2) + "</textarea>" +
        '<div class="char-count" data-role="char-v2"><span>現時字數（含標點、不含空白）：' + n + "</span><span></span></div>" +
      "</section>" +
      renderStepNav(u, 4)
    );
  }

  function reflectionTriangle(u) {
    const center = { x: 120, y: 101 };
    const vertices = [
      { x: 120, y: 18 },
      { x: 27, y: 162 },
      { x: 213, y: 162 },
    ];
    const dims = LEI_CONTENT.REFLECTION_REVIEW_DIMENSIONS;
    const rows = dims.map(function (d) {
      return (u.selfReview && u.selfReview[d.key]) || {};
    });
    const scores = rows.map(function (row) {
      const score = Number(row.score);
      return Number.isFinite(score) ? Math.max(0, Math.min(5, score)) : 0;
    });
    const point = function (vertex, ratio) {
      const amount = ratio == null ? 0 : ratio;
      return {
        x: center.x + (vertex.x - center.x) * amount,
        y: center.y + (vertex.y - center.y) * amount,
      };
    };
    const pointsFor = function (ratio) {
      return vertices.map(function (vertex) {
        const p = point(vertex, ratio);
        return p.x.toFixed(1) + "," + p.y.toFixed(1);
      }).join(" ");
    };
    const valuePoints = scores.map(function (score, i) {
      const p = point(vertices[i], score / 5);
      return p.x.toFixed(1) + "," + p.y.toFixed(1);
    }).join(" ");
    const scored = scores.map(function (score, i) {
      return { score: score, label: dims[i].label, index: i };
    }).filter(function (item) { return item.score > 0; });
    const average = scored.length
      ? (scored.reduce(function (sum, item) { return sum + item.score; }, 0) / scored.length).toFixed(1)
      : "—";
    const strongest = scored.slice().sort(function (a, b) { return b.score - a.score || a.index - b.index; })[0];
    const weakest = scored.slice().sort(function (a, b) { return a.score - b.score || a.index - b.index; })[0];
    const summary = scored.length
      ? "平均 " + average + " / 5 · 最強：" + strongest.label + " " + strongest.score + " 分 · 優先補強：" + weakest.label
      : "未評分：按下面三個維度各選 1–5 分，三角圖會即時顯示形狀。";
    const labelPositions = [
      { x: 120, y: 11, anchor: "middle" },
      { x: 18, y: 176, anchor: "start" },
      { x: 222, y: 176, anchor: "end" },
    ];
    return (
      '<div class="reflection-triangle-card">' +
        '<svg class="reflection-triangle" viewBox="0 0 240 190" role="img" aria-labelledby="triangle-title triangle-desc">' +
          '<title id="triangle-title">結構、亮點、字眼三角評分圖</title>' +
          '<desc id="triangle-desc">' + esc(summary) + "</desc>" +
          '<polygon class="triangle-ring" points="' + pointsFor(1) + '"></polygon>' +
          '<polygon class="triangle-ring" points="' + pointsFor(0.75) + '"></polygon>' +
          '<polygon class="triangle-ring" points="' + pointsFor(0.5) + '"></polygon>' +
          '<polygon class="triangle-ring" points="' + pointsFor(0.25) + '"></polygon>' +
          vertices.map(function (vertex) {
            return '<line class="triangle-axis" x1="' + center.x + '" y1="' + center.y + '" x2="' + vertex.x + '" y2="' + vertex.y + '"></line>';
          }).join("") +
          '<polygon class="triangle-value" points="' + valuePoints + '"></polygon>' +
          scores.map(function (score, i) {
            const p = point(vertices[i], score / 5);
            return score > 0 ? '<circle class="triangle-dot" cx="' + p.x.toFixed(1) + '" cy="' + p.y.toFixed(1) + '" r="3.5"></circle>' : "";
          }).join("") +
          dims.map(function (d, i) {
            const pos = labelPositions[i];
            return '<text class="triangle-label" x="' + pos.x + '" y="' + pos.y + '" text-anchor="' + pos.anchor + '">' +
              esc(d.label) + " " + (scores[i] || "–") + "</text>";
          }).join("") +
        "</svg>" +
        '<div class="triangle-summary"><strong>作品三角</strong><span>' + esc(summary) + "</span></div>" +
      "</div>"
    );
  }

  function renderLegacyStep5(u) {
    const reviewRows = LEI_CONTENT.REFLECTION_REVIEW_DIMENSIONS.map(function (d) {
      const row = (u.selfReview && u.selfReview[d.key]) || {};
      const picker = [1, 2, 3, 4, 5].map(function (n) {
        const selected = Number(row.score) === n;
        return '<button type="button" class="score-choice' + (selected ? " is-on" : "") + '" data-action="set-reflection-score" data-dim="' +
          d.key + '" data-n="' + n + '" aria-pressed="' + (selected ? "true" : "false") + '">' + n + "</button>";
      }).join("");
      return (
        '<div class="review-dimension">' +
          '<div class="review-dimension-head"><div><strong>' + esc(d.label) + '</strong><p>' + esc(d.hint) + "</p></div>" +
            '<span class="review-score-value">' + (row.score || "–") + " / 5</span></div>" +
          '<div class="score-picker" role="group" aria-label="' + esc(d.label) + '評分">' + picker + "</div>" +
          '<textarea class="ui-sans" rows="2" placeholder="引用一句自己的文字，說明這個分數。" data-path="selfReview.' +
            d.key + '.evidence">' + esc(row.evidence) + "</textarea>" +
        "</div>"
      );
    }).join("");

    const scoreRows = LEI_CONTENT.WRITING_DIMENSIONS.map(function (d) {
      const row = (u.selfScores && u.selfScores[d.key]) || {};
      return (
        '<div class="score-row"><div class="label" style="padding-top:.45rem;">' + esc(d.label) + "</div>" +
          '<input type="number" min="1" max="5" placeholder="1–5" data-path="selfScores.' + d.key + '.score" value="' + esc(row.score) + '">' +
          '<textarea class="ui-sans" rows="2" placeholder="引用自己的句子作為證據" data-path="selfScores.' + d.key + '.evidence">' + esc(row.evidence) + "</textarea></div>"
      );
    }).join("");

    const starRows = LEI_CONTENT.TOOL_DIMENSIONS.map(function (d) {
      const row = (u.toolEval && u.toolEval[d.key]) || { stars: 0, reason: "" };
      const stars = [1, 2, 3, 4, 5].map(function (n) {
        return '<button type="button" class="star' + (n <= (row.stars || 0) ? " is-on" : "") + '" data-action="set-star" data-dim="' + d.key + '" data-n="' + n + '" aria-label="' + n + ' 星">★</button>';
      }).join("");
      return '<div class="field"><label>' + esc(d.label) + " " + esc(d.en) + "</label>" +
        '<div class="star-row">' + stars + "</div>" +
        '<textarea class="ui-sans mt" rows="2" placeholder="理由與實例" data-path="toolEval.' + d.key + '.reason">' + esc(row.reason) + "</textarea></div>";
    }).join("");

    const tn = u.toolNotes || {};
    function toolFields(prefix, label) {
      const t = tn[prefix] || {};
      return "<tr><th>" + label + "</th>" +
        '<td><textarea class="ui-sans" rows="2" data-path="toolNotes.' + prefix + '.usedFor">' + esc(t.usedFor) + "</textarea></td>" +
        '<td><textarea class="ui-sans" rows="2" data-path="toolNotes.' + prefix + '.performance">' + esc(t.performance) + "</textarea></td>" +
        '<td><textarea class="ui-sans" rows="2" data-path="toolNotes.' + prefix + '.limits">' + esc(t.limits) + "</textarea></td></tr>";
    }

    const iter = (u.promptIterations || []).map(function (row, i) {
      return (
        '<details class="advanced-block iteration-block"' + (i === 0 ? " open" : "") + '>' +
          '<summary>第 ' + (row.round || i + 1) + " 輪" + (row.changed ? " · 已記錄調整" : "") + "</summary>" +
          '<div class="advanced-body">' +
            (i > 0 ? '<div class="field"><label>我改了什麼</label><textarea class="ui-sans" rows="2" data-path="promptIterations.' + i + '.changed">' + esc(row.changed) + "</textarea></div>" : "") +
            '<div class="field"><label>我的輸入原文</label><textarea class="ui-sans" rows="4" data-path="promptIterations.' + i + '.input">' + esc(row.input) + "</textarea></div>" +
            '<div class="field"><label>AI 的反應</label><textarea class="ui-sans" rows="4" data-path="promptIterations.' + i + '.reaction">' + esc(row.reaction) + "</textarea></div>" +
            '<div class="field"><label>問題歸因（我問得差／AI 局限）</label><textarea class="ui-sans" rows="2" data-path="promptIterations.' + i + '.attribution">' + esc(row.attribution) + "</textarea></div>" +
            (i > 0
              ? '<div class="field"><label>輸出改善之處</label><textarea class="ui-sans" rows="2" data-path="promptIterations.' + i + '.improved">' + esc(row.improved) + "</textarea></div>" +
                '<div class="field"><label>仍然不足之處</label><textarea class="ui-sans" rows="2" data-path="promptIterations.' + i + '.stillWeak">' + esc(row.stillWeak) + "</textarea></div>"
              : "") +
          "</div></details>"
      );
    }).join("");

    const redoN = countChars(u.reflection && u.reflection.redo);
    return (
      '<section class="paper reflection-focus"><div class="part-heading"><span>Part 1</span><h2>作品三角自評</h2></div>' +
        '<div class="reflection-review-layout">' +
          '<div class="review-dimensions">' + reviewRows + "</div>" +
          reflectionTriangle(u) +
        "</div>" +
        '<details class="advanced-block"><summary>進階：查看課程原有五維度自評</summary><div class="advanced-body">' +
          '<p class="muted small">五維度資料仍然保留並會匯出；上方三角圖是新增的作品摘要。</p>' +
          '<div class="score-grid">' + scoreRows + "</div>" +
        "</div></details>" +
      "</section>" +
      '<section class="paper"><div class="part-heading"><span>Part 2</span><h2>人機協作反思</h2></div>' +
        '<div class="reflection-narrative-grid">' +
          '<div class="field"><label>AI 幫到我的地方（實例）</label><textarea rows="4" data-path="reflection.aiHelped">' + esc(u.reflection.aiHelped) + "</textarea></div>" +
          '<div class="field"><label>AI 出錯或不足的地方（實例）</label><textarea rows="4" data-path="reflection.aiFailed">' + esc(u.reflection.aiFailed) + "</textarea></div>" +
          '<div class="field"><label>我的應對策略</label><textarea rows="3" data-path="reflection.strategy">' + esc(u.reflection.strategy) + "</textarea></div>" +
          '<div class="field"><label>我下次會改的 Prompt 寫法</label><textarea rows="3" data-path="reflection.nextPrompt">' + esc(u.reflection.nextPrompt) + "</textarea></div>" +
        "</div>" +
        '<details class="advanced-block"><summary>下一步與「重來一次」補充</summary><div class="advanced-body">' +
          '<div class="field"><label>這一篇之後，我要練的下一個弱項</label>' +
            '<div class="btn-row">' +
              '<input type="text" data-path="reflection.nextWeakness" value="' + esc(u.reflection.nextWeakness) + '">' +
              '<button type="button" class="btn" data-action="add-next-weak">加入總覽弱項清單</button></div></div>' +
          '<div class="field"><label>若重來一次，我會怎做（100 字內，含標點）</label>' +
            '<textarea rows="3" data-path="reflection.redo">' + esc(u.reflection.redo) + "</textarea>" +
            '<div class="char-count' + (redoN > 100 ? " is-warn" : "") + '" data-role="char-redo"><span>' + redoN + " / 100 字</span><span></span></div></div>" +
        "</div></details>" +
      "</section>" +
      '<section class="paper"><div class="part-heading"><span>Part 3</span><h2>迭代與工具紀錄</h2></div>' +
        '<details class="advanced-block"><summary>Prompt 迭代紀錄（' + (u.promptIterations || []).length + ' 輪）</summary><div class="advanced-body">' +
          '<p class="muted small">寧可紀錄一次失敗的 Prompt，也不要編造一次漂亮的迭代。</p>' + iter +
        "</div></details>" +
        '<details class="advanced-block"><summary>工具選擇與工具五維評估（可選）</summary><div class="advanced-body">' +
          '<div class="table-wrap"><table class="data"><thead><tr><th>工具</th><th>我實際用它做什麼</th><th>表現（具體例子）</th><th>局限（具體例子）</th></tr></thead><tbody>' +
            toolFields("deepseek", "DeepSeek") + toolFields("claude", "Claude") + toolFields("other", "其他") +
          "</tbody></table></div>" +
          '<div class="field mt"><label>其他工具名稱</label><input type="text" data-path="toolNotes.otherName" value="' + esc(tn.otherName) + '"></div>' +
          '<div class="field"><label>最後選用哪一個？</label><input type="text" data-path="toolNotes.chosenTool" value="' + esc(tn.chosenTool) + '"></div>' +
          '<div class="field"><label>為什麼？</label><textarea class="ui-sans" rows="3" data-path="toolNotes.chosenReason">' + esc(tn.chosenReason) + "</textarea></div>" +
          '<h3>對 AI 工具的五維度評估</h3>' + starRows +
        "</div></details>" +
        '<div class="btn-row mt">' +
          '<button type="button" class="btn" data-action="prev-step">← 返回精修</button>' +
          '<button type="button" class="btn btn-primary" data-action="mark-complete">' +
            (u.status === "completed" ? "已標記為完成（仍可繼續修改）" : "標記本單元為已完成") + "</button>" +
          '<button type="button" class="btn" data-action="export-unit">下載本單元 Markdown</button>' +
        "</div>" +
      "</section>"
    );
  }

  function normalizeComparisonScoreGroup(raw) {
    if (!raw || typeof raw !== "object") return null;
    const result = {};
    for (const dim of LEI_CONTENT.WRITING_DIMENSIONS) {
      const score = Number(raw[dim.key]);
      if (!Number.isFinite(score) || score < 1 || score > 5) return null;
      result[dim.key] = Math.round(score);
    }
    return result;
  }

  function parseComparisonScores(text) {
    const source = String(text || "");
    const fenced = source.match(/```json\s*([\s\S]*?)```/i);
    let jsonText = fenced ? fenced[1] : "";
    if (!jsonText) {
      const ratingAt = source.search(/##\s*評分/);
      const start = source.indexOf("{", ratingAt >= 0 ? ratingAt : 0);
      const end = source.lastIndexOf("}");
      if (start >= 0 && end > start) jsonText = source.slice(start, end + 1);
    }
    if (!jsonText) return null;
    try {
      const parsed = JSON.parse(jsonText.trim());
      const draft = normalizeComparisonScoreGroup(parsed.draft || parsed.v1 || parsed["初稿"]);
      const revised = normalizeComparisonScoreGroup(parsed.revised || parsed.v2 || parsed["修訂稿"]);
      return draft && revised ? { draft: draft, revised: revised } : null;
    } catch (err) {
      return null;
    }
  }

  function comparisonPentagon(title, scores, tone) {
    const center = { x: 132, y: 118 };
    const radius = 78;
    const shortLabels = ["立意", "論證", "論據", "駁論", "語言"];
    const dims = LEI_CONTENT.WRITING_DIMENSIONS;
    const vertices = dims.map(function (dim, i) {
      const angle = (-90 + i * 72) * Math.PI / 180;
      return { x: center.x + radius * Math.cos(angle), y: center.y + radius * Math.sin(angle), angle: angle };
    });
    const ratioPoints = function (ratio) {
      return vertices.map(function (vertex) {
        return (center.x + (vertex.x - center.x) * ratio).toFixed(1) + "," +
          (center.y + (vertex.y - center.y) * ratio).toFixed(1);
      }).join(" ");
    };
    const values = dims.map(function (dim) {
      return scores ? Number(scores[dim.key]) || 0 : 0;
    });
    const valuePoints = vertices.map(function (vertex, i) {
      const ratio = values[i] / 5;
      return (center.x + (vertex.x - center.x) * ratio).toFixed(1) + "," +
        (center.y + (vertex.y - center.y) * ratio).toFixed(1);
    }).join(" ");
    const average = scores
      ? (values.reduce(function (sum, value) { return sum + value; }, 0) / values.length).toFixed(1)
      : "—";
    return (
      '<article class="pentagon-card ' + (tone || "") + '">' +
        "<h3>" + esc(title) + "</h3>" +
        '<svg class="pentagon-chart" viewBox="0 0 264 236" role="img" aria-label="' + esc(title) + '五維圖">' +
          [0.2, 0.4, 0.6, 0.8, 1].map(function (ratio) {
            return '<polygon class="pentagon-ring" points="' + ratioPoints(ratio) + '"></polygon>';
          }).join("") +
          vertices.map(function (vertex) {
            return '<line class="pentagon-axis" x1="' + center.x + '" y1="' + center.y + '" x2="' + vertex.x + '" y2="' + vertex.y + '"></line>';
          }).join("") +
          '<polygon class="pentagon-value" points="' + valuePoints + '"></polygon>' +
          vertices.map(function (vertex, i) {
            const ratio = values[i] / 5;
            const dotX = center.x + (vertex.x - center.x) * ratio;
            const dotY = center.y + (vertex.y - center.y) * ratio;
            const labelX = center.x + (radius + 25) * Math.cos(vertex.angle);
            const labelY = center.y + (radius + 25) * Math.sin(vertex.angle) + 4;
            const anchor = labelX > center.x + 8 ? "start" : labelX < center.x - 8 ? "end" : "middle";
            return (values[i] > 0 ? '<circle class="pentagon-dot" cx="' + dotX.toFixed(1) + '" cy="' + dotY.toFixed(1) + '" r="3"></circle>' : "") +
              '<text class="pentagon-label" x="' + labelX.toFixed(1) + '" y="' + labelY.toFixed(1) + '" text-anchor="' + anchor + '">' +
                shortLabels[i] + " " + (values[i] || "–") + "</text>";
          }).join("") +
        "</svg>" +
        '<div class="pentagon-average">平均 <strong>' + average + "</strong> / 5</div>" +
      "</article>"
    );
  }

  function renderStep5(u) {
    const runs = u.comparisonRuns || [];
    const latest = runs.length ? runs[runs.length - 1] : null;
    const scores = latest && latest.scores ? latest.scores : null;
    const commentary = latest ? (latest.commentary || latest.rawReply || "") : "";
    const canCompare = !!(String(u.draftV1 || "").trim() && String(u.draftV2 || "").trim());
    return (
      '<section class="paper"><div class="part-heading"><span>Part 1</span><h2>AI 五維評分</h2></div>' +
        '<div class="btn-row">' +
          '<button type="button" class="btn btn-primary" data-action="run-comparison"' +
            (!hasKey() || state.busy.comparison || !canCompare ? " disabled" : "") + ">" +
            (state.busy.comparison ? "AI 評分中…" : "請 AI 比較及評分") +
          "</button>" +
        "</div>" +
        (!hasKey() ? '<p class="hint">請先設定 API Key。</p>' : "") +
        (latest ? '<p class="hint">最近評分：' + esc(formatHK(latest.at, true)) + "</p>" : "") +
      "</section>" +
      '<section class="paper"><div class="part-heading"><span>Part 2</span><h2>AI 對比評論</h2></div>' +
        (commentary
          ? '<div class="comparison-commentary">' + esc(commentary) + "</div>"
          : '<p class="muted">尚未產生對比評論。</p>') +
        (latest
          ? '<details class="advanced-block"><summary>查看 AI 原文</summary><div class="advanced-body">' +
              '<pre class="raw-block">' + esc(latest.rawReply) + "</pre></div></details>"
          : "") +
      "</section>" +
      '<section class="paper"><div class="part-heading"><span>Part 3</span><h2>初稿與修訂稿五邊形圖</h2></div>' +
        '<div class="comparison-pentagons">' +
          comparisonPentagon("初稿 v1.0", scores && scores.draft, "is-draft") +
          comparisonPentagon("修訂稿 v2.0", scores && scores.revised, "is-revised") +
        "</div>" +
        (latest && !scores ? '<p class="hint">AI 評分格式未能讀取，請再按一次「請 AI 比較及評分」。</p>' : "") +
        '<div class="btn-row mt">' +
          '<button type="button" class="btn" data-action="prev-step">← 上一步</button>' +
          '<button type="button" class="btn btn-primary" data-action="mark-complete">' +
            (u.status === "completed" ? "已標記完成" : "標記完成") + "</button>" +
        "</div>" +
      "</section>"
    );
  }

  function renderStepNav(u, step, title) {
    const max = maxReachedStep(u);
    const canNext = max >= step + 1;
    return (
      '<section class="paper">' +
        (title ? '<div class="part-heading"><span>Part 3</span><h2>' + esc(title) + "</h2></div>" : "") +
        '<div class="btn-row">' +
        (step > 1 ? '<button type="button" class="btn" data-action="prev-step">← 上一步</button>' : "") +
        '<button type="button" class="btn btn-primary" data-action="next-step"' + (canNext ? "" : " disabled") + ">下一步 →</button>" +
      "</div></section>"
    );
  }

  function renderAttemptList(u) {
    const attempts = (u && u.attempts) || [];
    if (!attempts.length) return "";
    return (
      '<section class="paper" style="margin-top:1rem;">' +
        "<h2>過往練習</h2>" +
        '<p class="muted small">重新練習時可選擇先把本輪存到這裡。刪除單次紀錄後無法還原，建議先下載 Markdown。</p>' +
        '<ul class="attempt-list">' +
        attempts.map(function (att, i) {
          const chars = String(att.draftV1 || "").trim() ? ("已有初稿 · " + countChars(att.draftV1) + " 字") : "尚未寫初稿";
          const fw = att.chosenFramework ? " · 框架 " + att.chosenFramework : "";
          return (
            '<li class="attempt-item"><div><strong>' + esc(attemptLabel(att, i)) + "</strong><p>" +
              esc(chars + fw) +
            '</p></div><div class="btn-row">' +
              '<button type="button" class="btn" data-action="export-attempt" data-index="' + i + '">下載此次 Markdown</button>' +
              '<button type="button" class="btn btn-danger" data-action="ask-delete-attempt" data-index="' + i + '">刪除此紀錄</button>' +
            "</div></li>"
          );
        }).join("") +
        "</ul></section>"
    );
  }

  function renderModal() {
    if (!state.modal) return "";
    if (state.modal.type === "confirm-restore-units") {
      const ids = (state.modal.ids || []).map(String);
      const label = ids.length > 1 ? "全部單元" : "單元 " + ids[0];
      return (
        '<div class="modal-backdrop" data-action="close-modal">' +
          '<div class="modal" role="dialog" aria-modal="true">' +
            "<h2>還原" + esc(label) + "？</h2>" +
            "<p>單元一會回到預載教材；單元二至五會回到空白狀態。其他單元不受影響。</p>" +
            '<div class="btn-row mt">' +
              '<button type="button" class="btn" data-action="export-json">先下載備份</button>' +
              '<button type="button" class="btn btn-danger" data-action="confirm-restore-units">確定還原</button>' +
              '<button type="button" class="btn btn-ghost" data-action="close-modal">取消</button>' +
            "</div>" +
          "</div></div>"
      );
    }
    if (state.modal.type === "confirm-restart") {
      const unit = unitOf(state.modal.unitId);
      const has = unitHasPractice(unit);
      return (
        '<div class="modal-backdrop" data-action="close-modal">' +
          '<div class="modal" role="dialog" aria-modal="true" data-stop="1">' +
            "<h2>重新練習這個單元？</h2>" +
            "<p>會清空目前的答題、初稿、診斷、精修與反思，然後由破題重新開始。新聞背景與切入框架會保留。</p>" +
            '<p class="hint">直接刪除後無法還原。若這份紀錄要交學習日誌，請先下載 Markdown，或選擇「先保存本輪」。</p>' +
            '<div class="btn-row mt">' +
              (has ? '<button type="button" class="btn btn-primary" data-action="restart-archive">先保存本輪，再重新開始</button>' : "") +
              '<button type="button" class="btn btn-danger" data-action="restart-delete">直接刪除本輪紀錄</button>' +
              '<button type="button" class="btn" data-action="export-unit">先下載本單元 Markdown</button>' +
              '<button type="button" class="btn btn-ghost" data-action="close-modal">取消</button>' +
            "</div></div></div>"
      );
    }
    if (state.modal.type === "confirm-delete-attempt") {
      const idx = Number(state.modal.index);
      const unit = unitOf(state.modal.unitId);
      const att = unit && unit.attempts ? unit.attempts[idx] : null;
      return (
        '<div class="modal-backdrop" data-action="close-modal">' +
          '<div class="modal" role="dialog" aria-modal="true" data-stop="1">' +
            "<h2>刪除這次過往練習？</h2>" +
            "<p>將刪除「" + esc(attemptLabel(att, isNaN(idx) ? 0 : idx)) + "」。刪除後無法還原。</p>" +
            '<div class="btn-row mt">' +
              '<button type="button" class="btn" data-action="export-attempt" data-index="' + idx + '">先下載此次 Markdown</button>' +
              '<button type="button" class="btn btn-danger" data-action="delete-attempt">確定刪除</button>' +
              '<button type="button" class="btn btn-ghost" data-action="close-modal">取消</button>' +
            "</div></div></div>"
      );
    }
    return "";
  }

  function sectionAfter(text, heading) {
    const re = new RegExp("##\\s*" + heading + "\\s*\\n([\\s\\S]*?)(?=\\n##\\s+|$)", "i");
    const m = text.match(re);
    return m ? m[1].trim() : "";
  }

  function subAfter(text, heading) {
    const re = new RegExp("###\\s*" + heading + "[^\\n]*\\n([\\s\\S]*?)(?=\\n###\\s+|\\n##\\s+|$)", "i");
    const m = text.match(re);
    return m ? m[1].trim() : "";
  }

  function stripGeneratedAnswers(text) {
    let skipping = false;
    return String(text || "").split("\n").map(function (line) {
      if (/^\s*#{2,6}\s/.test(line)) skipping = false;
      const marker = line.search(/(?:參考回答|建議回答|答題方向|我的回答)(?:（[^）]*）)?\s*[：:]/i);
      if (marker >= 0) {
        skipping = true;
        return line.slice(0, marker).trimEnd();
      }
      return skipping ? null : line;
    }).filter(function (line) {
      return line !== null;
    }).join("\n");
  }

  function parseFrameworkBody(body) {
    const plain = String(body || "").replace(/\*\*/g, "").trim();
    const propMatch = plain.match(/(?:^|\n)\s*(?:[-*]\s*)?核心命題\s*[：:]\s*([\s\S]*?)(?=\n\s*(?:[-*]\s*)?(?:強項|盲點)\s*[：:]|$)/i);
    const strengthMatch = plain.match(/(?:^|\n)\s*(?:[-*]\s*)?強項\s*[：:]\s*([\s\S]*?)(?=\n\s*(?:[-*]\s*)?盲點\s*[：:]|$)/i);
    const blindMatch = plain.match(/(?:^|\n)\s*(?:[-*]\s*)?盲點\s*[：:]\s*([\s\S]*)$/i);
    const nameMatch = plain.match(/(?:^|\n)\s*(?:[-*]\s*)?名稱\s*[：:]\s*([^\n]+)/i);
    const firstLine = plain.split("\n").map(function (line) { return line.trim(); }).filter(Boolean)[0] || "";
    const proposition = propMatch ? propMatch[1].trim() : "";
    let name = nameMatch ? nameMatch[1].trim() : "";
    if (!name && firstLine && !/^(?:核心命題|強項|盲點)\s*[：:]/i.test(firstLine)) name = firstLine;
    if (!name && proposition) name = proposition.split(/[，。；、]/)[0].slice(0, 36).trim();
    return {
      name: name,
      proposition: proposition,
      strengths: strengthMatch ? strengthMatch[1].trim() : "",
      blinds: blindMatch ? blindMatch[1].trim() : "",
    };
  }

  function repairGeneratedFrameworks(unit) {
    if (!unit || !unit.unitDraftRaw || !Array.isArray(unit.frameworks)) return;
    ["A", "B", "C"].forEach(function (id, i) {
      if (!unit.frameworks[i]) return;
      const body = subAfter(unit.unitDraftRaw, "框架 " + id) || subAfter(unit.unitDraftRaw, "框架" + id);
      if (!body) return;
      const parsed = parseFrameworkBody(body);
      if (!unit.frameworks[i].name || /核心命題|強項|盲點/.test(unit.frameworks[i].name)) {
        unit.frameworks[i].name = parsed.name;
      }
      if (!unit.frameworks[i].proposition) unit.frameworks[i].proposition = parsed.proposition;
      if (!unit.frameworks[i].strengths) unit.frameworks[i].strengths = parsed.strengths;
      if (!unit.frameworks[i].blinds) unit.frameworks[i].blinds = parsed.blinds;
    });
  }

  function applyUnitDraft(unit, text) {
    unit.unitDraftRaw = stripGeneratedAnswers(text);
    unit.aiGeneratedDraft = true;
    unit.contentVerified = false;
    const title = sectionAfter(text, "建議標題");
    if (title) {
      unit.title = title.split("\n")[0]
        .replace(/^[#*\-\s]+/, "")
        .replace(/\*\*/g, "")
        .trim() || unit.title;
    }
    const abs = sectionAfter(text, "背景摘要");
    if (abs) unit.abstract = abs;
    const bgTime = sectionAfter(text, "背景時間");
    if (bgTime && unit.backgroundMeta) unit.backgroundMeta.time = bgTime;
    const tl = sectionAfter(text, "時間線");
    if (tl) {
      const rows = [];
      tl.split("\n").forEach(function (line) {
        const s = line.replace(/^\s*[-*]\s*/, "").replace(/^\|\s*/, "").trim();
        if (!s || /時間\s*\|\s*事實/.test(s) || /^[-|:]+$/.test(s.replace(/\s/g, ""))) return;
        const parts = s.split(/[|：:]/);
        if (parts.length >= 2) {
          rows.push({ date: parts[0].replace(/\|/g, "").trim(), fact: parts.slice(1).join("：").replace(/\|/g, "").trim() });
        } else if (s) {
          rows.push({ date: "", fact: s });
        }
      });
      if (rows.length) unit.timeline = rows;
    }
    const warn = sectionAfter(text, "失焦提醒");
    if (warn) {
      const items = warn.split(/\n+/).map(function (l) {
        return l.replace(/^\s*\d+[\.、]\s*/, "").replace(/^\s*[-*]\s*/, "").trim();
      }).filter(Boolean);
      if (items.length) unit.focusWarnings = items.slice(0, 2);
    }
    const src = sectionAfter(text, "建議查核的來源");
    if (src) {
      unit.sources = src.split("\n").map(function (l) {
        const s = l.replace(/^\s*[-*]\s*/, "").trim();
        if (!s) return null;
        const m = s.match(/https?:\/\/\S+/);
        return { title: s.replace(m ? m[0] : "", "").replace(/[：:]\s*$/, "").trim() || s, url: m ? m[0] : "" };
      }).filter(Boolean);
    }
    ["一", "二", "三"].forEach(function (ch, i) {
      const body = subAfter(text, "問題" + ch) || subAfter(text, "問題 " + ch) || "";
      if (!body || !unit.socratic[i]) return;
      const plainBody = body.replace(/\*\*/g, "");
      const answerMarker = plainBody.search(/(?:^|\n)\s*(?:參考回答|建議回答|我的回答|回答)(?:（[^）]*）)?\s*[：:]/i);
      const questionBody = (answerMarker >= 0 ? plainBody.slice(0, answerMarker) : plainBody).trim();
      const questionMatch = questionBody.match(/(?:^|\n)\s*(?:問題|提問)(?:（[^）]*）)?\s*[：:]\s*([\s\S]*)/i);
      unit.socratic[i].question = (questionMatch ? questionMatch[1] : questionBody).trim();
      unit.socratic[i].fields = [{ key: "response", label: "我的回答", rows: 6 }];
      if (!unit.answers) unit.answers = {};
      unit.answers[unit.socratic[i].id] = {
        response: "",
      };
    });
    ["A", "B", "C"].forEach(function (id, i) {
      const body = subAfter(text, "框架 " + id) || subAfter(text, "框架" + id) || "";
      if (!body || !unit.frameworks[i]) return;
      unit.frameworks[i] = Object.assign({ id: id }, parseFrameworkBody(body));
    });
    normalizeSocraticAnswers(unit);
    if (!unit.backgroundMeta) unit.backgroundMeta = { event: "", time: "" };
    if (!unit.backgroundMeta.event) unit.backgroundMeta.event = unit.topicName || unit.title;
  }

  function currentUnit() {
    return unitOf(state.unitId);
  }

  function gotoView(view) {
    state.view = view;
    if (view !== "unit") state.unitId = null;
    render();
    window.scrollTo(0, 0);
  }

  function openUnit(id) {
    state.view = "unit";
    state.unitId = String(id);
    const u = unitOf(id);
    if (u && isUnitOpen(u) && !u.currentStep) u.currentStep = 1;
    render();
    window.scrollTo(0, 0);
  }

  function addWeakness(text) {
    const w = String(text || "").trim();
    if (!w) return;
    if (!state.data.weaknesses) state.data.weaknesses = [];
    if (state.data.weaknesses.indexOf(w) === -1) state.data.weaknesses.push(w);
    scheduleSave();
  }

  function setupValuesFromDOM() {
    return {
      topic: (document.querySelector("[data-role=setup-topic]") || {}).value || "",
    };
  }

  function createBlankUnit() {
    const vals = setupValuesFromDOM();
    const topic = vals.topic.trim();
    if (!topic) {
      showToast("請先填寫議題名稱。", "error");
      return;
    }
    const u = unitOf(state.unitId);
    state.setupTopic = "";
    u.topicName = topic;
    u.title = topic;
    u.backgroundMeta.event = topic;
    u.status = "in_progress";
    u.createdAt = todayDate();
    u.currentStep = 1;
    u.contentVerified = true;
    u.aiGeneratedDraft = false;
    scheduleSave();
    render();
  }

  async function createAiUnit() {
    const vals = setupValuesFromDOM();
    const topic = vals.topic.trim();
    if (!topic) {
      showToast("請先填寫議題名稱。", "error");
      return;
    }
    if (!hasKey()) {
      showToast("請先在設定頁貼上 API Key。", "error");
      return;
    }
    const u = unitOf(state.unitId);
    state.setupTopic = topic;
    state.busy.unitDraft = true;
    render();
    try {
      const payload = { topic: topic };
      const user = LEI_PROMPTS.buildUnitDraftUser(payload);
      const data = await apiChat({
        kind: "unitDraft",
        payload: payload,
        messages: [
          { role: "system", content: LEI_PROMPTS.get().unitDraftSystem },
          { role: "user", content: user },
        ],
      });
      const text = composeRawReply(data);
      if (!String(text || "").trim()) throw new Error("AI 沒有回覆可用內容，請再試一次。");
      u.topicName = topic;
      u.title = topic;
      u.createdAt = todayDate();
      applyUnitDraft(u, text);
      u.status = "in_progress";
      u.currentStep = 1;
      state.setupTopic = "";
      scheduleSave();
      showToast("背景、三條問題與三個框架已生成；回答欄保持空白。", "ok");
    } catch (err) {
      showToast(formatApiError(err), "error");
    } finally {
      state.busy.unitDraft = false;
      render();
    }
  }

  let bound = false;
  function bind() {
    if (bound) return;
    bound = true;
    document.addEventListener("click", onClick);
    document.addEventListener("input", onInput);
    document.addEventListener("change", onChange);
    document.addEventListener("keydown", function (ev) {
      if (ev.target && ev.target.closest && ev.target.closest(".brand") && (ev.key === "Enter" || ev.key === " ")) {
        ev.preventDefault();
        gotoView("dashboard");
      }
    });
  }

  function onClick(ev) {
    const t = ev.target;
    if (!t || !t.closest) return;
    // 點在對話框內部時，不要讓事件冒泡到背景而關閉。
    if (t.closest(".modal") && !t.closest("[data-action]")) return;
    const btn = t.closest("[data-action]");
    if (!btn) return;
    if (btn.classList.contains("modal-backdrop") && t.closest(".modal") && t.closest(".modal") !== btn) return;
    const action = btn.getAttribute("data-action");
    const u = currentUnit();

    if (action === "nav") { gotoView(btn.getAttribute("data-view")); return; }
    if (action === "open-unit") { openUnit(btn.getAttribute("data-id")); return; }
    if (action === "ask-restore-unit") {
      const id = String(btn.getAttribute("data-id") || state.unitId || "");
      if (!id) return;
      state.modal = { type: "confirm-restore-units", ids: [id] };
      render();
      return;
    }
    if (action === "ask-restore-all") {
      state.modal = { type: "confirm-restore-units", ids: ["1", "2", "3", "4", "5"] };
      render();
      return;
    }
    if (action === "confirm-restore-units") {
      const ids = (state.modal && state.modal.ids) || [];
      state.modal = null;
      restoreUnits(ids);
      return;
    }
    if (action === "undo-restore") {
      undoLastRestore();
      return;
    }
    if (action === "ask-restart") {
      const id = String(btn.getAttribute("data-id") || state.unitId || "");
      if (!id) return;
      state.modal = { type: "confirm-restart", unitId: id };
      render();
      return;
    }
    if (action === "restart-archive" || action === "restart-delete") {
      const id = (state.modal && state.modal.unitId) || state.unitId;
      state.modal = null;
      restartUnit({ unitId: id, archive: action === "restart-archive" });
      return;
    }
    if (action === "ask-delete-attempt") {
      const id = String(state.unitId || (state.modal && state.modal.unitId) || "");
      state.modal = { type: "confirm-delete-attempt", unitId: id, index: Number(btn.getAttribute("data-index")) };
      render();
      return;
    }
    if (action === "delete-attempt") {
      const id = (state.modal && state.modal.unitId) || state.unitId;
      const idx = state.modal ? Number(state.modal.index) : Number(btn.getAttribute("data-index"));
      const unit = unitOf(id);
      state.modal = null;
      if (unit && Array.isArray(unit.attempts) && idx >= 0 && idx < unit.attempts.length) {
        unit.attempts.splice(idx, 1);
        scheduleSave();
        showToast("已刪除該次過往練習。", "ok");
      }
      render();
      return;
    }
    if (action === "export-attempt") {
      const id = (state.modal && state.modal.unitId) || state.unitId;
      const idx = Number(btn.getAttribute("data-index"));
      const unit = unitOf(id);
      const att = unit && unit.attempts ? unit.attempts[idx] : null;
      if (!att) return;
      const merged = Object.assign({}, unit, att, { attempts: [] });
      downloadText(
        "LEI1101_單元" + unit.id + "_過往練習" + (idx + 1) + ".md",
        LEI_EXPORT.unitToMarkdown(merged),
        "text/markdown;charset=utf-8"
      );
      showToast("已開始下載此次過往練習。", "ok");
      return;
    }
    if (action === "add-weak") {
      const input = document.querySelector("[data-role=new-weak]");
      addWeakness(input && input.value);
      if (input) input.value = "";
      render();
      return;
    }
    if (action === "del-weak") {
      const idx = Number(btn.getAttribute("data-index"));
      state.data.weaknesses.splice(idx, 1);
      scheduleSave();
      render();
      return;
    }
    if (action === "export-combined") {
      downloadText("LEI1101_五單元學習日誌.md", LEI_EXPORT.combinedMarkdown(state.data), "text/markdown;charset=utf-8");
      showToast("已開始下載五單元學習日誌。", "ok");
      return;
    }
    if (action === "export-report") {
      downloadText("LEI1101_小組報告素材.md", LEI_EXPORT.reportMaterials(state.data), "text/markdown;charset=utf-8");
      showToast("已開始下載小組報告素材。", "ok");
      return;
    }
    if (action === "export-json") {
      const payload = LEI_EXPORT.backupPayload(state.data);
      downloadText("LEI1101_練習備份.json", JSON.stringify(payload, null, 2), "application/json;charset=utf-8");
      showToast("已開始下載 JSON 備份（不含 API Key）。", "ok");
      return;
    }
    if (action === "import-json") {
      const file = document.querySelector("[data-role=import-file]");
      if (file) file.click();
      return;
    }
    if (action === "save-key") {
      const input = document.querySelector("[data-role=api-key]");
      const baseInput = document.querySelector("[data-role=base-url]");
      const customModelInput = document.querySelector("[data-role=custom-model]");
      const val = (input && input.value ? input.value : "").trim();
      if (val) state.apiKey = val;
      if (baseInput && !baseInput.readOnly) state.baseUrl = baseInput.value.trim();
      if (customModelInput) state.model = customModelInput.value.trim();
      persistKey();
      if (input) input.value = "";
      render();
      showToast(state.apiKey ? "已儲存 BYOK 設定。" : "已儲存設定（尚未輸入 API Key）。", "ok");
      return;
    }
    if (action === "clear-key") {
      state.apiKey = "";
      state.testResult = null;
      persistKey();
      render();
      showToast("已從瀏覽器清除 API Key。", "ok");
      return;
    }
    if (action === "test-key") { runTest(); return; }
    if (action === "create-blank") { createBlankUnit(); return; }
    if (action === "create-ai") { createAiUnit(); return; }
    if (action === "close-modal") { state.modal = null; render(); return; }
    if (action === "confirm-facts") {
      if (u) { u.contentVerified = true; touchUnit(u); scheduleSave(); render(); showToast("已標記為經你覆核。", "ok"); }
      return;
    }
    if (action === "goto-step") {
      const step = Number(btn.getAttribute("data-step"));
      if (u && step <= maxReachedStep(u)) {
        u.currentStep = step;
        scheduleSave();
        render();
        window.scrollTo(0, 0);
      }
      return;
    }
    if (action === "next-step") {
      if (!u) return;
      const max = maxReachedStep(u);
      if (max >= (u.currentStep || 1) + 1) {
        u.currentStep = (u.currentStep || 1) + 1;
        scheduleSave();
        render();
        window.scrollTo(0, 0);
      }
      return;
    }
    if (action === "prev-step") {
      if (!u) return;
      u.currentStep = Math.max(1, (u.currentStep || 1) - 1);
      scheduleSave();
      render();
      window.scrollTo(0, 0);
      return;
    }
    if (action === "pick-fw") {
      if (!u) return;
      u.chosenFramework = btn.getAttribute("data-id");
      touchUnit(u);
      scheduleSave();
      render();
      return;
    }
    if (action === "ask-guide") { runGuide(); return; }
    if (action === "help-answer") { runAnswerHelp(Number(btn.getAttribute("data-index"))); return; }
    if (action === "run-diagnosis") { runDiagnosis(); return; }
    if (action === "critique-sentence") { runSentence(Number(btn.getAttribute("data-index"))); return; }
    if (action === "run-comparison") { runComparison(); return; }
    if (action === "timer-toggle") { toggleTimer(); return; }
    if (action === "timer-reset") { resetTimer(); return; }
    if (action === "add-timeline") {
      if (!u.timeline) u.timeline = [];
      u.timeline.push({ date: "", fact: "" });
      scheduleSave();
      render();
      return;
    }
    if (action === "add-source") {
      if (!u.sources) u.sources = [];
      u.sources.push({ title: "", url: "" });
      scheduleSave();
      render();
      return;
    }
    if (action === "set-reflection-score") {
      if (!u) return;
      const dim = btn.getAttribute("data-dim");
      const n = Number(btn.getAttribute("data-n"));
      if (!u.selfReview) u.selfReview = LEI_CONTENT.emptySelfReview();
      if (!u.selfReview[dim]) u.selfReview[dim] = { score: "", evidence: "" };
      u.selfReview[dim].score = n;
      touchUnit(u);
      scheduleSave();
      render();
      return;
    }
    if (action === "set-star") {
      if (!u) return;
      const dim = btn.getAttribute("data-dim");
      const n = Number(btn.getAttribute("data-n"));
      if (!u.toolEval[dim]) u.toolEval[dim] = { stars: 0, reason: "" };
      u.toolEval[dim].stars = n;
      touchUnit(u);
      scheduleSave();
      render();
      return;
    }
    if (action === "add-next-weak") {
      if (!u) return;
      addWeakness(u.reflection && u.reflection.nextWeakness);
      showToast("已加入總覽弱項清單。", "ok");
      return;
    }
    if (action === "export-unit") {
      const target = unitOf((state.modal && state.modal.unitId) || state.unitId) || u;
      if (!target) return;
      const name = "LEI1101_單元" + target.id + "_" + (target.topicName || target.title || "練習") + ".md";
      downloadText(name.replace(/\s+/g, ""), LEI_EXPORT.unitToMarkdown(target), "text/markdown;charset=utf-8");
      showToast("已開始下載本單元日誌。", "ok");
      return;
    }
    if (action === "mark-complete") {
      if (!u) return;
      u.status = "completed";
      u.completedAt = todayDate();
      scheduleSave();
      render();
      showToast("已標記為完成。你仍可隨時回來修改。", "ok");
      return;
    }
  }

  function onInput(ev) {
    const t = ev.target;
    if (!t.getAttribute) return;
    if (t.matches("[data-role=api-key]")) return;
    if (t.matches("[data-role=setup-topic]")) {
      state.setupTopic = t.value;
      return;
    }
    if (t.matches("[data-role=guide-note], [data-role=new-weak]")) return;
    const path = t.getAttribute("data-path");
    if (!path) return;
    const u = currentUnit();
    if (!u && state.view === "unit") return;
    const target = state.view === "unit" ? u : state.data;
    if (!target) return;
    let val = t.type === "checkbox" ? t.checked : t.value;
    if (t.getAttribute("data-bool") === "1") val = t.checked;
    setByPath(target, path, val);
    if (u) touchUnit(u);
    scheduleSave();

    if (path === "draftV1") updateCharBox("[data-role=char-v1]", countChars(val), "v1");
    if (path === "draftV2") updateCharBox("[data-role=char-v2]", countChars(val), "v2");
    if (path === "reflection.redo") {
      const n = countChars(val);
      const box = document.querySelector("[data-role=char-redo]");
      if (box) {
        box.classList.toggle("is-warn", n > 100);
        box.querySelector("span").textContent = n + " / 100 字";
      }
    }
    if (/^revisions\.\d+\.usedAISentence$/.test(path)) render();
  }

  function updateCharBox(sel, n, kind) {
    const box = document.querySelector(sel);
    if (!box) return;
    box.classList.remove("is-warn", "is-ok");
    let msg = "";
    if (kind === "v1") {
      if (n === 0) msg = "建議 400–600 字（含標點，不含空白）。";
      else if (n < 400) { msg = "目前少於 400 字。仍可進入下一步，但請留意課程建議字數。"; box.classList.add("is-warn"); }
      else if (n > 600) { msg = "目前多於 600 字。仍可進入下一步，但請考慮刪削。"; box.classList.add("is-warn"); }
      else { msg = "字數落在建議範圍。"; box.classList.add("is-ok"); }
    }
    box.querySelector("span").textContent = "現時字數（含標點、不含空白）：" + n;
    if (box.querySelectorAll("span")[1]) box.querySelectorAll("span")[1].textContent = msg;
  }

  function onChange(ev) {
    const t = ev.target;
    if (!t.matches) return;
    if (t.matches("[data-role=remember-key]")) {
      state.rememberKey = t.checked;
      persistKey();
      render();
      return;
    }
    if (t.matches("[data-role=provider]")) {
      const next = PROVIDERS[t.value] ? t.value : "deepseek";
      const preset = PROVIDERS[next];
      state.provider = next;
      state.baseUrl = preset.baseUrl;
      if (preset.defaultModel) state.model = preset.defaultModel;
      state.testResult = null;
      persistKey();
      render();
      return;
    }
    if (t.matches("[data-role=base-url]")) {
      state.baseUrl = t.value.trim();
      persistKey();
      return;
    }
    if (t.matches("[data-role=model]")) {
      if (t.value === "__custom__") {
        state.model = "";
        persistKey();
        render();
        const cm = document.querySelector("[data-role=custom-model]");
        if (cm) cm.focus();
      } else {
        state.model = t.value;
        persistKey();
        render();
      }
      return;
    }
    if (t.matches("[data-role=custom-model]")) {
      state.model = t.value.trim();
      persistKey();
      return;
    }
    if (t.matches("[data-role=import-file]")) {
      const file = t.files && t.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = function () {
        try {
          const parsed = JSON.parse(String(reader.result || ""));
          const raw = parsed.data && parsed.data.units ? parsed.data : parsed;
          state.data = hydrate(raw);
          saveLocal();
          gotoView("dashboard");
          showToast("已還原備份。API Key 不會從備份讀入。", "ok");
        } catch (err) {
          showToast("無法讀取此備份檔，請確認是本站匯出的 JSON。", "error");
        }
      };
      reader.readAsText(file, "utf-8");
      t.value = "";
    }
  }

  async function runTest() {
    const input = document.querySelector("[data-role=api-key]");
    const baseInput = document.querySelector("[data-role=base-url]");
    const customModelInput = document.querySelector("[data-role=custom-model]");
    const typed = (input && input.value ? input.value : "").trim();
    if (typed) state.apiKey = typed;
    if (baseInput && !baseInput.readOnly) state.baseUrl = baseInput.value.trim();
    if (customModelInput && customModelInput.value.trim()) state.model = customModelInput.value.trim();
    persistKey();
    state.busy.test = true;
    state.testResult = null;
    render();
    try {
      const data = await testConnection();
      state.testResult = { ok: true, message: (data.message || "連線成功。") + (data.sample ? " 模型回覆：" + data.sample : "") };
      showToast("連線成功。", "ok");
    } catch (err) {
      state.testResult = { ok: false, message: formatApiError(err) };
      showToast("連線失敗。", "error");
    } finally {
      state.busy.test = false;
      render();
    }
  }

  async function runGuide() {
    const u = currentUnit();
    if (!u) return;
    const noteEl = document.querySelector("[data-role=guide-note]");
    const note = noteEl ? noteEl.value : "";
    const payload = {
      title: displayTitle(u),
      abstract: u.abstract || "",
      questions: questionsText(u),
      answers: socraticSummary(u),
      framework: frameworkSummary(u),
      userNote: note,
    };
    const user = LEI_PROMPTS.buildGuideUser(payload);
    u.guideChat.push({ role: "user", content: note || "（請就我目前的破題思考追問）", at: nowIso(), prompt: user });
    state.busy.guide = true;
    touchUnit(u);
    scheduleSave();
    render();
    try {
      const data = await apiChat({
        kind: "guide",
        payload: payload,
        messages: [
          { role: "system", content: LEI_PROMPTS.get().guideSystem },
          { role: "user", content: user },
        ],
      });
      u.guideChat.push({ role: "assistant", content: composeRawReply(data), at: nowIso(), prompt: user });
    } catch (err) {
      u.guideChat.push({ role: "assistant", content: "（請求失敗）\n" + formatApiError(err), at: nowIso(), prompt: user });
      showToast(formatApiError(err), "error");
    } finally {
      state.busy.guide = false;
      scheduleSave();
      render();
    }
  }

  async function runAnswerHelp(index) {
    const u = currentUnit();
    const q = u && u.socratic ? u.socratic[index] : null;
    if (!q) return;
    const answer = ((u.answers && u.answers[q.id]) || {}).response || "";
    const payload = {
      title: displayTitle(u),
      abstract: u.abstract || "",
      framework: frameworkSummary(u),
      layer: q.layer || "",
      question: q.question || "",
      answer: answer,
    };
    const user = LEI_PROMPTS.buildAnswerHelpUser(payload);
    const system = LEI_PROMPTS.get().answerHelpSystem;
    const fullPrompt = "【系統提示】\n" + system + "\n\n【使用者提示】\n" + user;
    const busyKey = "answerHelp" + index;
    state.busy[busyKey] = true;
    touchUnit(u);
    render();
    try {
      const data = await apiChat({
        kind: "answerHelp",
        payload: payload,
        messages: [
          { role: "system", content: system },
          { role: "user", content: user },
        ],
      });
      if (!Array.isArray(u.answerHelpRuns)) u.answerHelpRuns = [];
      u.answerHelpRuns.push({
        at: nowIso(),
        questionId: q.id,
        question: q.question,
        prompt: fullPrompt,
        rawReply: composeRawReply(data),
      });
      showToast("已加入 AI 思考提示；答案仍由你自己填寫。", "ok");
    } catch (err) {
      showToast(formatApiError(err), "error");
    } finally {
      state.busy[busyKey] = false;
      scheduleSave();
      render();
    }
  }

  async function runDiagnosis() {
    const u = currentUnit();
    if (!u) return;
    if (!String(u.draftV1 || "").trim()) {
      showToast("請先寫好初稿 v1.0。", "error");
      return;
    }
    const payload = {
      title: displayTitle(u),
      abstract: u.abstract || "",
      framework: frameworkSummary(u),
      socraticSummary: socraticSummary(u),
      draft: u.draftV1,
    };
    const user = LEI_PROMPTS.buildDiagnosisUser(payload);
    const system = LEI_PROMPTS.get().diagnosisSystem;
    const fullPrompt = "【系統提示】\n" + system + "\n\n【使用者提示】\n" + user;
    state.busy.diagnosis = true;
    touchUnit(u);
    render();
    try {
      const data = await apiChat({
        kind: "diagnosis",
        payload: payload,
        messages: [
          { role: "system", content: system },
          { role: "user", content: user },
        ],
      });
      u.diagnosisRuns.push({
        at: nowIso(),
        model: data.model || state.model,
        prompt: fullPrompt,
        rawReply: composeRawReply(data),
      });
      showToast("診斷已完成，原文已保存。", "ok");
    } catch (err) {
      showToast(formatApiError(err), "error");
    } finally {
      state.busy.diagnosis = false;
      scheduleSave();
      render();
    }
  }

  async function runComparison() {
    const u = currentUnit();
    if (!u) return;
    if (!String(u.draftV1 || "").trim() || !String(u.draftV2 || "").trim()) {
      showToast("請先完成初稿及修訂稿。", "error");
      return;
    }
    const payload = {
      title: displayTitle(u),
      draftV1: u.draftV1,
      draftV2: u.draftV2,
    };
    const user = LEI_PROMPTS.buildComparisonUser(payload);
    const system = LEI_PROMPTS.get().comparisonSystem;
    const fullPrompt = "【系統提示】\n" + system + "\n\n【使用者提示】\n" + user;
    state.busy.comparison = true;
    touchUnit(u);
    render();
    try {
      const data = await apiChat({
        kind: "comparison",
        payload: payload,
        messages: [
          { role: "system", content: system },
          { role: "user", content: user },
        ],
      });
      const rawReply = composeRawReply(data);
      const scores = parseComparisonScores(rawReply);
      if (!Array.isArray(u.comparisonRuns)) u.comparisonRuns = [];
      u.comparisonRuns.push({
        at: nowIso(),
        model: data.model || state.model,
        prompt: fullPrompt,
        rawReply: rawReply,
        commentary: sectionAfter(rawReply, "對比評論") || rawReply,
        scores: scores,
      });
      showToast(scores ? "AI 對比及五維評分已完成。" : "對比已完成，但評分格式未讀取。", scores ? "ok" : "error");
    } catch (err) {
      showToast(formatApiError(err), "error");
    } finally {
      state.busy.comparison = false;
      scheduleSave();
      render();
    }
  }

  async function runSentence(index) {
    const u = currentUnit();
    if (!u || !u.revisions[index]) return;
    const sentence = u.revisions[index].before;
    if (!String(sentence || "").trim()) {
      showToast("請先在 Before 欄貼上要評論的原句。", "error");
      return;
    }
    const payload = {
      sentence: sentence,
      dimension: u.revisions[index].label,
      context: (u.draftV1 || "").slice(0, 1200),
    };
    const user = LEI_PROMPTS.buildSentenceUser(payload);
    const system = LEI_PROMPTS.get().sentenceSystem;
    state.busy["sent" + index] = true;
    render();
    try {
      const data = await apiChat({
        kind: "sentence",
        payload: payload,
        messages: [
          { role: "system", content: system },
          { role: "user", content: user },
        ],
      });
      u.sentenceCritiques.push({
        at: nowIso(),
        revisionIndex: index,
        dimension: u.revisions[index].label,
        sentence: sentence,
        prompt: "【系統提示】\n" + system + "\n\n【使用者提示】\n" + user,
        rawReply: composeRawReply(data),
      });
      showToast("單句評論已完成，原文已保存。請自行改寫 After。", "ok");
    } catch (err) {
      showToast(formatApiError(err), "error");
    } finally {
      state.busy["sent" + index] = false;
      scheduleSave();
      render();
    }
  }

  function toggleTimer() {
    const t = state.timer;
    if (t.running) {
      t.running = false;
      if (t.handle) clearInterval(t.handle);
      t.handle = null;
      render();
      return;
    }
    t.running = true;
    t.unitId = state.unitId;
    if (t.handle) clearInterval(t.handle);
    t.handle = setInterval(function () {
      if (!state.timer.running) return;
      state.timer.remaining -= 1;
      if (state.timer.remaining <= 0) {
        state.timer.remaining = 0;
        state.timer.running = false;
        clearInterval(state.timer.handle);
        state.timer.handle = null;
        showToast("25 分鐘到了。初稿仍可繼續寫，不強制提交。", "ok");
      }
      const face = document.querySelector(".timer-face");
      if (face) {
        const r = Math.max(0, state.timer.remaining);
        const mm = String(Math.floor(r / 60)).padStart(2, "0");
        const ss = String(r % 60).padStart(2, "0");
        face.textContent = mm + ":" + ss;
      }
      const toggle = document.querySelector("[data-action=timer-toggle]");
      if (toggle && !state.timer.running) render();
    }, 1000);
    render();
  }

  function resetTimer() {
    const t = state.timer;
    t.running = false;
    t.remaining = 25 * 60;
    if (t.handle) clearInterval(t.handle);
    t.handle = null;
    render();
  }

  function boot() {
    loadLocal();
    render();
    bind();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot);
  } else {
    boot();
  }
})();
