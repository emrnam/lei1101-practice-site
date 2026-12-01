/* global window */
(function (global) {
  "use strict";

  const C = function () { return global.LEI_CONTENT; };

  function safe(v) {
    if (v === null || v === undefined) return "";
    return String(v);
  }

  function block(v, emptyHint) {
    const s = safe(v).trim();
    return s ? s : (emptyHint || "（尚未填寫）");
  }

  function fence(v) {
    return "```\n" + safe(v).replace(/```/g, "``\u200b`") + "\n```";
  }

  function quoteBlock(v) {
    const s = safe(v).trim() || "（無）";
    return s.split(/\n/).map(function (line) { return "> " + line; }).join("\n");
  }

  function statusLabel(status) {
    if (status === "completed") return "已完成";
    if (status === "in_progress") return "進行中";
    return "未開始";
  }

  function frameworkLabel(unit) {
    if (!unit || !unit.chosenFramework) return "（未選擇）";
    const fw = (unit.frameworks || []).find(function (f) { return f.id === unit.chosenFramework; });
    if (!fw) return "框架 " + unit.chosenFramework;
    return "框架 " + fw.id + "：" + (fw.name || "");
  }

  function socraticMarkdown(unit) {
    if (!unit.socratic || !unit.socratic.length) return "";
    const lines = ["### 蘇格拉底提問與回答", ""];
    unit.socratic.forEach(function (q, idx) {
      lines.push("#### 問題" + (idx + 1) + "（" + (q.layer || "") + "）");
      lines.push("");
      lines.push(block(q.question, "（未設問題）"));
      lines.push("");
      const ans = (unit.answers && unit.answers[q.id]) || {};
      (q.fields || []).forEach(function (f) {
        lines.push("**" + f.label + "：**");
        lines.push("");
        lines.push(block(ans[f.key]));
        lines.push("");
      });
    });
    return lines.join("\n");
  }

  function frameworksMarkdown(unit) {
    if (!unit.frameworks || !unit.frameworks.length) return "";
    const lines = ["### 切入框架", ""];
    unit.frameworks.forEach(function (fw) {
      lines.push("#### 框架 " + fw.id + (fw.name ? "：" + fw.name : ""));
      lines.push("");
      lines.push("- **核心命題**：" + block(fw.proposition));
      lines.push("- **強項**：" + block(fw.strengths));
      lines.push("- **盲點**：" + block(fw.blinds));
      lines.push("");
    });
    lines.push("**我選：** " + frameworkLabel(unit));
    lines.push("");
    return lines.join("\n");
  }

  function diagnosisMarkdown(unit) {
    const lines = [];
    const runs = unit.diagnosisRuns || [];
    if (!runs.length && !(unit.pastedDiagnosis && unit.pastedDiagnosis.rawReply)) {
      lines.push("- **診斷 Prompt（原文）：**");
      lines.push("");
      lines.push(fence("（尚未進行診斷）"));
      lines.push("");
      lines.push("- **AI 原始回覆：**");
      lines.push("");
      lines.push(quoteBlock("（尚未進行診斷）"));
      lines.push("");
    } else {
      runs.forEach(function (run, i) {
        const n = runs.length > 1 ? "（第 " + (i + 1) + " 次，" + safe(run.at) + "，模型：" + safe(run.model) + "）" : "";
        lines.push("- **診斷 Prompt 原文**" + n + "：");
        lines.push("");
        lines.push(fence(run.prompt || ""));
        lines.push("");
        lines.push("- **AI 原始回覆**" + n + "：");
        lines.push("");
        lines.push("> [!quote]- 點開查看原始輸出");
        safe(run.rawReply || "").split(/\n/).forEach(function (line) {
          lines.push("> " + line);
        });
        if (run.reasoning) {
          lines.push(">");
          lines.push("> 〔模型推理過程〕");
          safe(run.reasoning).split(/\n/).forEach(function (line) {
            lines.push("> " + line);
          });
        }
        lines.push("");
      });
      if (unit.pastedDiagnosis && unit.pastedDiagnosis.rawReply) {
        lines.push("- **另行貼上的診斷 Prompt：**");
        lines.push("");
        lines.push(fence(unit.pastedDiagnosis.prompt || "（未貼上 Prompt）"));
        lines.push("");
        lines.push("- **另行貼上的 AI 原始回覆：**");
        lines.push("");
        lines.push(quoteBlock(unit.pastedDiagnosis.rawReply));
        lines.push("");
      }
    }
    lines.push("- **我接受的診斷：**");
    lines.push("");
    lines.push(block(unit.acceptedDiagnosis));
    lines.push("");
    lines.push("- **我不接受的診斷，以及原因：**");
    lines.push("");
    lines.push(block(unit.rejectedDiagnosis));
    lines.push("");
    lines.push("> [!tip] 這一段是加分位");
    lines.push("> 敢於反駁 AI 的診斷，比全盤接受更能證明你在思考。");
    lines.push("");
    return lines.join("\n");
  }

  function writingScoreTable(unit) {
    const dims = C().WRITING_DIMENSIONS;
    const lines = [
      "| 維度 | 分數 | 具體證據（引用自己的句子） |",
      "| :--- | :--- | :--- |",
    ];
    dims.forEach(function (d) {
      const row = (unit.selfScores && unit.selfScores[d.key]) || {};
      lines.push("| " + d.label + " | " + (row.score || "") + " | " + safe(row.evidence).replace(/\|/g, "\\|") + " |");
    });
    return lines.join("\n");
  }

  function toolEvalTable(unit) {
    const dims = C().TOOL_DIMENSIONS;
    const lines = [
      "| 維度 | 星級 | 理由與實例 |",
      "| :--- | :--- | :--- |",
    ];
    dims.forEach(function (d) {
      const row = (unit.toolEval && unit.toolEval[d.key]) || {};
      const stars = Number(row.stars) || 0;
      const starStr = "★".repeat(stars) + "☆".repeat(Math.max(0, 5 - stars));
      lines.push("| " + d.label + " " + d.en + " | " + starStr + " | " + safe(row.reason).replace(/\|/g, "\\|") + " |");
    });
    return lines.join("\n");
  }

  function reflectionReviewTable(unit) {
    const dims = C().REFLECTION_REVIEW_DIMENSIONS;
    const lines = [
      "| 維度 | 分數（1–5） | 我的證據／理由 |",
      "| :--- | :--- | :--- |",
    ];
    dims.forEach(function (d) {
      const row = (unit.selfReview && unit.selfReview[d.key]) || {};
      lines.push("| " + d.label + " | " + (row.score || "") + " | " + safe(row.evidence).replace(/\|/g, "\\|").replace(/\n/g, "<br>") + " |");
    });
    return lines.join("\n");
  }

  function beforeAfterTable(unit) {
    const lines = [
      "| 分題 | Before（原句） | After（我的修訂） |",
      "| :--- | :--- | :--- |",
    ];
    (unit.revisions || []).forEach(function (r) {
      lines.push(
        "| " +
          [r.label || r.dimension, r.before, r.after]
            .map(function (x) { return safe(x).replace(/\|/g, "\\|").replace(/\n/g, "<br>"); })
            .join(" | ") +
          " |"
      );
    });
    return lines.join("\n");
  }

  function comparisonMarkdown(unit) {
    const runs = unit.comparisonRuns || [];
    if (!runs.length) return "- （尚未進行 AI 對比評分。）";
    const run = runs[runs.length - 1];
    const lines = [];
    lines.push("**AI 對比評論：**");
    lines.push("");
    lines.push(block(run.commentary || run.rawReply));
    lines.push("");
    if (run.scores) {
      lines.push("| 五維度 | 初稿 v1.0 | 修訂稿 v2.0 |");
      lines.push("| :--- | :---: | :---: |");
      C().WRITING_DIMENSIONS.forEach(function (d) {
        lines.push("| " + d.label + " | " + run.scores.draft[d.key] + " | " + run.scores.revised[d.key] + " |");
      });
    } else {
      lines.push("AI 回覆未能讀取為五維分數。");
    }
    lines.push("");
    lines.push("**AI 原始回覆：**");
    lines.push("");
    lines.push(fence(run.rawReply || ""));
    lines.push("");
    return lines.join("\n");
  }

  function promptIterationMarkdown(unit) {
    const rows = unit.promptIterations || [];
    const lines = ["### 2.2 提示詞迭代紀錄", ""];
    const labels = ["第一輪（效果不理想）", "第二輪（優化後）", "第三輪（如有）"];
    rows.forEach(function (row, i) {
      lines.push("#### " + (labels[i] || ("第 " + (row.round || i + 1) + " 輪")));
      lines.push("");
      if (i === 1 && row.changed) {
        lines.push("- **我改了什麼：** " + block(row.changed));
        lines.push("");
      }
      lines.push("- **輸入原文：**");
      lines.push("");
      lines.push(fence(row.input || ""));
      lines.push("");
      lines.push("- **AI 的反應 / 實際輸出：**");
      lines.push("");
      lines.push(fence(row.reaction || ""));
      lines.push("");
      if (row.improved) {
        lines.push("- **輸出改善之處：** " + block(row.improved));
        lines.push("");
      }
      if (row.stillWeak) {
        lines.push("- **仍然不足之處：** " + block(row.stillWeak));
        lines.push("");
      }
      lines.push("- **問題歸因（我問得差／AI 局限）：** " + block(row.attribution));
      lines.push("");
    });
    lines.push("> [!warning] 判斷「AI 局限」與「我問得差」的分界");
    lines.push("> - AI 局限：資料過時、無法查證本地新聞、預設中庸立場、虛構數據。");
    lines.push("> - 我問得差：指令模糊、一次要求太多、沒有指定角色與限制、沒有提供例子。");
    lines.push("");
    return lines.join("\n");
  }

  function extraAiTranscripts(unit) {
    const lines = [];
    if (unit.guideChat && unit.guideChat.length) {
      lines.push("### 破題階段的引導／追問原文");
      lines.push("");
      unit.guideChat.forEach(function (m, i) {
        lines.push("#### " + (m.role === "user" ? "我的提問" : "AI 回覆") + "（" + safe(m.at) + "）");
        lines.push("");
        if (m.prompt && m.role !== "user") {
          lines.push("所用 Prompt：");
          lines.push("");
          lines.push(fence(m.prompt));
          lines.push("");
        }
        lines.push(fence(m.content || ""));
        lines.push("");
      });
    }
    if (unit.answerHelpRuns && unit.answerHelpRuns.length) {
      lines.push("### 破題回答的 AI 思考提示");
      lines.push("");
      unit.answerHelpRuns.forEach(function (run, i) {
        lines.push("#### 第 " + (i + 1) + " 次（" + safe(run.questionId) + "）");
        lines.push("");
        lines.push("問題：" + block(run.question));
        lines.push("");
        lines.push("所用 Prompt：");
        lines.push("");
        lines.push(fence(run.prompt || ""));
        lines.push("");
        lines.push("AI 回覆：");
        lines.push("");
        lines.push(fence(run.rawReply || ""));
        lines.push("");
      });
    }
    if (unit.sentenceCritiques && unit.sentenceCritiques.length) {
      lines.push("### 局部精修：單句評論原文");
      lines.push("");
      unit.sentenceCritiques.forEach(function (c, i) {
        lines.push("#### 第 " + (i + 1) + " 次（" + safe(c.at) + "，維度：" + safe(c.dimension) + "）");
        lines.push("");
        lines.push("原句：");
        lines.push("");
        lines.push(fence(c.sentence || ""));
        lines.push("");
        lines.push("所用 Prompt：");
        lines.push("");
        lines.push(fence(c.prompt || ""));
        lines.push("");
        lines.push("AI 原始回覆：");
        lines.push("");
        lines.push(fence(c.rawReply || ""));
        lines.push("");
      });
    }
    if (unit.unitDraftRaw) {
      lines.push("### 本單元材料的 AI 草擬原文（若有）");
      lines.push("");
      lines.push("> 以下內容曾標示為未經核實，僅作紀錄保留。");
      lines.push("");
      lines.push(fence(unit.unitDraftRaw));
      lines.push("");
    }
    return lines.join("\n");
  }

  function unitToMarkdown(unit) {
    const topic = unit.title || unit.topicName || "〔議題名稱〕";
    const date = unit.completedAt || unit.createdAt || "";
    const tools = [];
    if (unit.toolNotes) {
      if (unit.toolNotes.deepseek && (unit.toolNotes.deepseek.usedFor || unit.toolNotes.chosenTool === "DeepSeek")) tools.push("DeepSeek");
      if (unit.toolNotes.claude && (unit.toolNotes.claude.usedFor || unit.toolNotes.chosenTool === "Claude")) tools.push("Claude (via Claudian)");
      if (unit.toolNotes.otherName) tools.push(unit.toolNotes.otherName);
    }
    if (!tools.length) tools.push("DeepSeek");

    const lines = [];
    lines.push("---");
    lines.push("course: LEI1101");
    lines.push("type: 時事評論AI協作日誌");
    lines.push("unit: " + safe(unit.id));
    lines.push("date: " + safe(date));
    lines.push("ai_tools: [" + tools.join(", ") + "]");
    lines.push("focus_weakness: " + safe(unit.focusWeakness));
    lines.push("status: " + statusLabel(unit.status));
    lines.push("---");
    lines.push("");
    lines.push("# 時事評論 AI 協作練習：" + topic);
    lines.push("");
    lines.push("> [!info] 填寫原則");
    lines.push("> 只記錄**真實發生**的互動。未經使用的工具、未出現過的 AI 回覆、未實際採用的修改，一律不寫。");
    lines.push("> 寧可紀錄一次失敗的 Prompt，也不要編造一次漂亮的迭代。");
    lines.push("");

    if (unit.abstract) {
      lines.push("> [!abstract] 本單元命題");
      lines.push("> " + safe(unit.abstract).replace(/\n/g, "\n> "));
      lines.push("");
    }

    lines.push("## 1. 目標設定與弱項診斷");
    lines.push("");
    lines.push("### 1.1 新聞背景");
    lines.push("");
    lines.push("- **事件**：" + block(unit.backgroundMeta && unit.backgroundMeta.event));
    lines.push("- **時間**：" + block(unit.backgroundMeta && unit.backgroundMeta.time));
    lines.push("- **關鍵事實（附來源）：**");
    lines.push("");
    if (unit.timeline && unit.timeline.length) {
      lines.push("| 時間 | 事實 |");
      lines.push("| :--- | :--- |");
      unit.timeline.forEach(function (row) {
        if (!(row.date || row.fact)) return;
        lines.push("| " + safe(row.date) + " | " + safe(row.fact).replace(/\|/g, "\\|") + " |");
      });
      lines.push("");
    }
    if (unit.focusWarnings && unit.focusWarnings.some(function (w) { return safe(w).trim(); })) {
      lines.push("**兩個容易失焦的細節：**");
      lines.push("");
      unit.focusWarnings.forEach(function (w, i) {
        if (!safe(w).trim()) return;
        lines.push((i + 1) + ". " + safe(w));
      });
      lines.push("");
    }
    if (unit.sources && unit.sources.length) {
      lines.push("**一手資料／來源：**");
      lines.push("");
      unit.sources.forEach(function (s) {
        if (!s.title && !s.url) return;
        lines.push("- " + safe(s.title) + (s.url ? "：" + s.url : ""));
      });
      lines.push("");
    }
    if (unit.aiGeneratedDraft && !unit.contentVerified) {
      lines.push("> [!warning] 本單元背景由 AI 草擬，學生尚未確認已核實事實。");
      lines.push("");
    } else if (unit.aiGeneratedDraft && unit.contentVerified) {
      lines.push("> 本單元背景最初由 AI 草擬，並經學生覆核確認。");
      lines.push("");
    }

    lines.push(socraticMarkdown(unit));
    lines.push(frameworksMarkdown(unit));

    lines.push("### 1.2 我的初步觀點（人類初稿 v1.0）");
    lines.push("");
    lines.push("- **初稿全文**：");
    lines.push("");
    lines.push(quoteBlock(unit.draftV1 || "〔在此貼上親手所寫的第一版。保留所有缺點，不要修飾。〕"));
    lines.push("");

    lines.push("### 1.3 AI 診斷結果");
    lines.push("");
    lines.push(diagnosisMarkdown(unit));

    lines.push("## 2. 工具探索與互動過程");
    lines.push("");
    lines.push("### 2.1 工具比較");
    lines.push("");
    const tn = unit.toolNotes || {};
    const ds = tn.deepseek || {};
    const cl = tn.claude || {};
    const ot = tn.other || {};
    lines.push("| 工具 | 我實際用它做什麼 | 表現（具體例子） | 局限（具體例子） |");
    lines.push("| :--- | :--- | :--- | :--- |");
    lines.push("| DeepSeek | " + safe(ds.usedFor).replace(/\|/g, "\\|") + " | " + safe(ds.performance).replace(/\|/g, "\\|") + " | " + safe(ds.limits).replace(/\|/g, "\\|") + " |");
    lines.push("| Claude | " + safe(cl.usedFor).replace(/\|/g, "\\|") + " | " + safe(cl.performance).replace(/\|/g, "\\|") + " | " + safe(cl.limits).replace(/\|/g, "\\|") + " |");
    lines.push("| 其他：" + safe(tn.otherName) + " | " + safe(ot.usedFor).replace(/\|/g, "\\|") + " | " + safe(ot.performance).replace(/\|/g, "\\|") + " | " + safe(ot.limits).replace(/\|/g, "\\|") + " |");
    lines.push("");
    lines.push("- **最後選用哪一個？為什麼？** " + block((tn.chosenTool || "") + (tn.chosenReason ? "。" + tn.chosenReason : "")));
    lines.push("");
    lines.push("## 3. 學習成果展示：Before / After");
    lines.push("");
    lines.push(beforeAfterTable(unit));
    lines.push("");
    lines.push("> [!important] After 必須是我寫的");
    lines.push("> AI 只評論 Before，不代寫全文；After 由學生自行修訂。");
    lines.push("");
    lines.push("### 3.1 最終定稿段落（v2.0）");
    lines.push("");
    lines.push(quoteBlock(unit.draftV2 || "〔貼上經自己消化重寫的段落〕"));
    lines.push("");

    lines.push("## 4. AI 五維評分與對比");
    lines.push("");
    lines.push(comparisonMarkdown(unit));

    const extra = extraAiTranscripts(unit);
    if (extra.trim()) {
      lines.push("## 5. 其餘 AI 原文存檔");
      lines.push("");
      lines.push(extra);
    }

    const attempts = unit.attempts || [];
    if (attempts.length) {
      lines.push("");
      lines.push("## 過往練習紀錄（已封存）");
      lines.push("");
      lines.push("本單元曾重複練習。以下為較早一輪的完整紀錄，按時間由舊到新排列。");
      lines.push("");
      attempts.forEach(function (att, i) {
        const merged = Object.assign({}, unit, att, { attempts: [] });
        lines.push("### 過往練習 " + (i + 1) + (att.archivedAt ? "（封存於 " + att.archivedAt + "）" : ""));
        lines.push("");
        lines.push(unitToMarkdown(merged));
        lines.push("");
      });
    }

    return lines.join("\n").replace(/\n{3,}/g, "\n\n");
  }

  function combinedMarkdown(data) {
    const lines = [];
    lines.push("---");
    lines.push("course: LEI1101");
    lines.push("type: 五單元學習日誌彙編");
    lines.push("---");
    lines.push("");
    lines.push("# 時事評論 AI 協作：五單元學習日誌");
    lines.push("");
    lines.push("## 累積弱項清單");
    lines.push("");
    const weak = (data && data.weaknesses) || [];
    if (!weak.length) lines.push("- （尚無）");
    else weak.forEach(function (w) { lines.push("- " + w); });
    lines.push("");
    lines.push("## 進度總表");
    lines.push("");
    lines.push("| 單元 | 議題 | 主攻弱項 | 狀態 |");
    lines.push("| :--- | :--- | :--- | :--- |");
    for (let i = 1; i <= 5; i++) {
      const u = data.units[String(i)] || {};
      lines.push(
        "| " + i + " | " +
          (u.title || u.topicName || "（待定）") + " | " +
          safe(u.focusWeakness) + " | " +
          statusLabel(u.status) + " |"
      );
    }
    lines.push("");
    lines.push("---");
    lines.push("");
    for (let i = 1; i <= 5; i++) {
      const u = data.units[String(i)];
      if (!u || (!u.title && !u.topicName && !u.draftV1 && !(u.attempts && u.attempts.length))) {
        lines.push("## 單元 " + i + "（尚未開始）");
        lines.push("");
        continue;
      }
      lines.push(unitToMarkdown(u));
      lines.push("");
      lines.push("---");
      lines.push("");
    }
    return lines.join("\n").replace(/\n{3,}/g, "\n\n");
  }

  function reportMaterials(data) {
    const lines = [];
    lines.push("# 小組報告素材（原始紀錄整理，非正式文稿）");
    lines.push("");
    lines.push("> 本檔只整理你在五個練習單元裡留下的**真實紀錄**，對應評估一須涵蓋的五項核心內容。");
    lines.push("> 請自行改寫、取捨、補上口頭報告所需要的分析；不要把這份素材直接當成報告交出去。");
    lines.push("> 未發生過的互動不會被編造進來。");
    lines.push("");

    lines.push("## （1）目標設定與弱項診斷");
    lines.push("");
    lines.push("### 累積弱項清單");
    lines.push("");
    const weak = (data && data.weaknesses) || [];
    if (!weak.length) lines.push("- （尚無。可在各單元反思中加入「下一個要練的弱項」。）");
    else weak.forEach(function (w) { lines.push("- " + w); });
    lines.push("");
    for (let i = 1; i <= 5; i++) {
      const u = data.units[String(i)];
      if (!u || (!u.title && !u.topicName && !u.draftV1)) continue;
      lines.push("### 單元 " + i + "：" + (u.title || u.topicName));
      lines.push("");
      lines.push("- **本單元主攻弱項：** " + block(u.focusWeakness));
      lines.push("- **我接受的診斷：**");
      lines.push("");
      lines.push(block(u.acceptedDiagnosis));
      lines.push("");
      lines.push("- **我不接受的診斷，以及原因：**");
      lines.push("");
      lines.push(block(u.rejectedDiagnosis));
      lines.push("");
    }

    lines.push("## （2）AI 工具的探索與選擇");
    lines.push("");
    for (let i = 1; i <= 5; i++) {
      const u = data.units[String(i)];
      if (!u || !u.toolNotes) continue;
      const tn = u.toolNotes;
      const has =
        (tn.deepseek && (tn.deepseek.usedFor || tn.deepseek.performance || tn.deepseek.limits)) ||
        (tn.claude && (tn.claude.usedFor || tn.claude.performance || tn.claude.limits)) ||
        tn.chosenTool ||
        tn.chosenReason;
      if (!has) continue;
      lines.push("### 單元 " + i + "：" + (u.title || u.topicName || ""));
      lines.push("");
      lines.push("| 工具 | 我實際用它做什麼 | 表現 | 局限 |");
      lines.push("| :--- | :--- | :--- | :--- |");
      const ds = tn.deepseek || {};
      const cl = tn.claude || {};
      const ot = tn.other || {};
      lines.push("| DeepSeek | " + safe(ds.usedFor) + " | " + safe(ds.performance) + " | " + safe(ds.limits) + " |");
      lines.push("| Claude | " + safe(cl.usedFor) + " | " + safe(cl.performance) + " | " + safe(cl.limits) + " |");
      if (tn.otherName || ot.usedFor) {
        lines.push("| 其他：" + safe(tn.otherName) + " | " + safe(ot.usedFor) + " | " + safe(ot.performance) + " | " + safe(ot.limits) + " |");
      }
      lines.push("");
      lines.push("- **最後選用：** " + block(tn.chosenTool));
      lines.push("- **原因：** " + block(tn.chosenReason));
      lines.push("");
    }

    lines.push("## （3）學習方案與執行過程（含 Prompt 迭代）");
    lines.push("");
    for (let i = 1; i <= 5; i++) {
      const u = data.units[String(i)];
      if (!u || (!u.title && !u.topicName && !u.draftV1)) continue;
      lines.push("### 單元 " + i + "：" + (u.title || u.topicName));
      lines.push("");
      lines.push("- **狀態：** " + statusLabel(u.status) + "；目前步驟 " + (u.currentStep || 1));
      lines.push("- **診斷次數：** " + ((u.diagnosisRuns && u.diagnosisRuns.length) || 0));
      lines.push("");
      (u.promptIterations || []).forEach(function (row) {
        if (!(row.input || row.reaction || row.attribution || row.changed)) return;
        lines.push("#### 第 " + (row.round || "") + " 輪");
        lines.push("");
        if (row.changed) lines.push("- **我改了什麼：** " + row.changed);
        lines.push("- **我的輸入原文：**");
        lines.push("");
        lines.push(fence(row.input || ""));
        lines.push("");
        lines.push("- **AI 的反應：**");
        lines.push("");
        lines.push(fence(row.reaction || ""));
        lines.push("");
        lines.push("- **問題歸因：** " + block(row.attribution));
        if (row.improved) lines.push("- **改善之處：** " + row.improved);
        if (row.stillWeak) lines.push("- **仍然不足：** " + row.stillWeak);
        lines.push("");
      });
    }

    lines.push("## （4）AI 五維評分與對比");
    lines.push("");
    for (let i = 1; i <= 5; i++) {
      const u = data.units[String(i)];
      if (!u || !(u.comparisonRuns && u.comparisonRuns.length)) continue;
      lines.push("### 單元 " + i + "：" + (u.title || u.topicName || ""));
      lines.push("");
      lines.push(comparisonMarkdown(u));
      lines.push("");
    }

    lines.push("## （5）學習成果展示：Before / After 證據");
    lines.push("");
    for (let i = 1; i <= 5; i++) {
      const u = data.units[String(i)];
      if (!u) continue;
      const hasRev = (u.revisions || []).some(function (r) { return r.before || r.after; });
      if (!hasRev && !u.draftV2) continue;
      lines.push("### 單元 " + i + "：" + (u.title || u.topicName || ""));
      lines.push("");
      if (hasRev) {
        lines.push(beforeAfterTable(u));
        lines.push("");
      }
      lines.push("");
    }

    return lines.join("\n").replace(/\n{3,}/g, "\n\n");
  }

  function backupPayload(data) {
    const copy = JSON.parse(JSON.stringify(data || {}));
    if (copy.settings) {
      delete copy.settings.apiKey;
      delete copy.settings.api_key;
      delete copy.settings.DEEPSEEK_API_KEY;
    }
    return {
      version: 1,
      exportedAt: new Date().toISOString(),
      app: "lei1101-practice-site",
      data: copy,
    };
  }

  global.LEI_EXPORT = {
    unitToMarkdown: unitToMarkdown,
    combinedMarkdown: combinedMarkdown,
    reportMaterials: reportMaterials,
    backupPayload: backupPayload,
    statusLabel: statusLabel,
    frameworkLabel: frameworkLabel,
  };
})(window);
