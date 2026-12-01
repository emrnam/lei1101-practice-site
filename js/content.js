/* global window */
(function (global) {
  "use strict";

  const UNIT1 = {
    id: "1",
    title: "一根香煙與一座城市的採購制度",
    topicName: "宏福苑大火與樓宇維修圍標刑事化",
    focusWeakness: "立意深度、駁論",
    contentVerified: true,
    aiGeneratedDraft: false,
    abstract:
      "大埔宏福苑大火造成逾160人死亡。獨立委員會認為火災「很可能由一根香煙引致」，但真正值得評論的，不是那根煙，而是一套長期容許「低價中標、劣料施工、授權票被操縱」的樓宇維修採購制度。",
    backgroundMeta: {
      event: "大埔宏福苑大火，及其後樓宇維修圍標刑事化、成立樓宇維修支援及服務局等改革",
      time: "大火：2025-11-26；獨立委員會報告：2026-10-22；政府公布改革：2026-10-29",
    },
    timeline: [
      { date: "2025-11-26", fact: "大埔宏福苑發生五級大火，逾160人罹難" },
      {
        date: "2026-03",
        fact: "競委會入稟競爭事務審裁處（案件 CTEA1/2026），起訴樓宇維修圍標集團，涉案屋苑包括宏福苑",
      },
      {
        date: "2026-10-22",
        fact: "獨立委員會（主席陸啟康，成員陳健波、歐陽伯權）向行政長官提交報告，逾十個章節，點名四個監管部門",
      },
      {
        date: "2026-10-29",
        fact: "政府公布改革：圍標刑事化、成立「樓宇維修支援及服務局」、設督導委員會、預留3億元",
      },
      {
        date: "2026-11-01",
        fact: "大律師公會原則上支持刑事化，但質疑罪行定義、犯罪意圖、舉證責任及「一罪兩審」",
      },
      {
        date: "2026年底 → 2027-04",
        fact: "擬提交條例草案並爭取通過；最高刑罰10年監禁、罰款1,000萬元／得益三倍／年營業額50%",
      },
    ],
    focusWarnings: [
      "「起火原因」與「傷亡成因」是兩件事。委員會說起火很可能源於一根香煙，但重大傷亡涉及人為過失或疏忽。評論若只追問「誰掉煙」，就會錯過真正的題目。",
      "政府方案是「刑事化 + 代辦招標」的組合。前者是事後懲罰，後者是事前權力重構，兩者理論基礎不同。",
    ],
    sources: [
      {
        title: "獨立委員會報告全文（重點讀「圍標」與「授權票」章節）",
        url: "https://www.ic-wangfukcourtfire.gov.hk/pdf/IC_Report_1_TC.pdf",
      },
      {
        title: "政府改革措施說明",
        url: "https://www.news.gov.hk/chi/2026/10/20261030/20261030_153129_783.html",
      },
      {
        title: "立法會問答（圍標損失估算）",
        url: "https://www.info.gov.hk/gia/general/202602/25/P2026022500564.htm",
      },
    ],
    socratic: [
      {
        id: "q1",
        layer: "事實層",
        question:
          "如果起火只是一根香煙，為什麼會死逾160人？請列出至少三個「令一根煙變成災難」的中間環節。然後回答：我的評論要追究的是「誰掉了那根煙」，還是「什麼制度讓那根煙必然致命」？",
        fields: [{ key: "response", label: "我的回答", rows: 6 }],
      },
      {
        id: "q2",
        layer: "機制層",
        question:
          "圍標在香港不是新聞，2015年《競爭條例》已生效，立法會十多年來反覆辯論。為什麼一個公開、持續、有受害人、有法例的問題，可以長期停留在「民事罰款」？誰獲利？誰承擔成本？誰有能力改變卻沒有誘因？",
        fields: [{ key: "response", label: "我的回答", rows: 6 }],
      },
      {
        id: "q3",
        layer: "制度設計層",
        question:
          "政府同時做兩件事：把圍標刑事化，以及成立支援局代辦招標。① 刑事化處理的是「誘因」還是「後果」？② 代辦招標是消滅尋租空間，還是把尋租權力轉移到一個新機構？③ 若只能保留一項，我保留哪一項？理由要能說服反對者。",
        fields: [{ key: "response", label: "我的回答", rows: 6 }],
      },
    ],
    frameworks: [
      {
        id: "A",
        name: "起點錯置——把「意外」還原為「制度必然」",
        proposition:
          "一根香煙只是扳機，真正的死因是採購制度把「最低標、最省料、最無問責」變成常態。",
        strengths: "破題有力，立刻擺脫「加強監管」的空話。",
        blinds: "易變成「一切都是制度錯」的決定論，忽略具體過失。",
      },
      {
        id: "B",
        name: "懲罰的邊際效應——刑事化的局限",
        proposition:
          "把圍標由民事變刑事，是把舉證門檻推得更高的一步；真正改變行為的是壓縮尋租空間，不是加重刑罰。",
        strengths: "有反直覺張力，可展示讀過大律師公會的專業意見。",
        blinds: "必須回應「沒有刑事化就沒有阻嚇」的反駁，否則顯得為反而反。",
      },
      {
        id: "C",
        name: "受害者的雙重身分——小業主是受害人，也是決策者",
        proposition:
          "授權票制度、專業知識不足與資訊不對稱，令小業主形式上「自己決定」、實質上「被人決定」。",
        strengths: "最具人文關懷，最少人寫。",
        blinds: "極易滑向「譴責受害者」，須處理「結構限制下的選擇」。",
      },
    ],
  };

  const WRITING_DIMENSIONS = [
    { key: "thesis", label: "立意與破題" },
    { key: "logic", label: "論證邏輯" },
    { key: "evidence", label: "論據支撐" },
    { key: "rebuttal", label: "駁論與思辨" },
    { key: "language", label: "語言與修辭" },
  ];

  const TOOL_DIMENSIONS = [
    { key: "accuracy", label: "準確性", en: "Accuracy" },
    { key: "encouragement", label: "鼓勵性", en: "Encouragement" },
    { key: "feasibility", label: "可行性", en: "Feasibility" },
    { key: "practicality", label: "實用性", en: "Practicality" },
    { key: "personalization", label: "個性化適配度", en: "Personalization" },
  ];

  const REVISION_DIMENSIONS = [
    { key: "thesis", label: "破題立意" },
    { key: "argument", label: "論證與駁論" },
    { key: "language", label: "語言精煉" },
  ];

  const REFLECTION_REVIEW_DIMENSIONS = [
    {
      key: "structure",
      label: "結構",
      hint: "段落次序、論證層次、首尾是否收得完整。",
    },
    {
      key: "highlight",
      label: "亮點",
      hint: "最有力嘅觀察、例子或句子是否突出。",
    },
    {
      key: "wording",
      label: "字眼",
      hint: "用詞是否準確、克制，並能支撐你的判斷。",
    },
  ];

  const STEPS = [
    {
      id: 1,
      key: "break",
      label: "破題",
      minutes: 15,
      parts: ["先讀背景", "再答三問", "揀一個框架"],
    },
    {
      id: 2,
      key: "draft",
      label: "初稿",
      minutes: 25,
      parts: ["看清任務", "親手寫稿", "檢查後前進"],
    },
    {
      id: 3,
      key: "diagnosis",
      label: "診斷",
      minutes: 10,
      parts: ["跑 AI 診斷", "保存原文", "寫出取捨"],
    },
    {
      id: 4,
      key: "revise",
      label: "精修",
      minutes: 15,
      parts: ["三個分題", "完成定稿"],
    },
    {
      id: 5,
      key: "reflect",
      label: "反思",
      minutes: 10,
      parts: ["AI 五維評分", "AI 對比評論", "雙五邊形圖"],
    },
  ];

  const IRON_RULES = [
    {
      title: "Before 必須是自己寫的。",
      body: "哪怕語病百出、論證鬆散，那才是證據。AI 代筆的初稿不能叫 Before。",
    },
    {
      title: "AI 的原始回覆要原文保留。",
      body: "包括它答錯、離題、編造數據的那一刻。報告裡最有說服力的一句，往往是你當初沒有察覺的錯誤。",
    },
    {
      title: "結論必須由自己下。",
      body: "AI 可提供框架、質疑、詞彙選項；不可替你決定立場。",
    },
  ];

  function emptyAnswersFor(socratic) {
    const answers = {};
    (socratic || []).forEach(function (q) {
      answers[q.id] = {};
      (q.fields || []).forEach(function (f) {
        answers[q.id][f.key] = "";
      });
    });
    return answers;
  }

  function blankSocratic() {
    return [
      {
        id: "q1",
        layer: "事實層",
        question: "",
        fields: [{ key: "response", label: "我的回答", rows: 5 }],
      },
      {
        id: "q2",
        layer: "機制層",
        question: "",
        fields: [{ key: "response", label: "我的回答", rows: 5 }],
      },
      {
        id: "q3",
        layer: "制度／價值層",
        question: "",
        fields: [{ key: "response", label: "我的回答", rows: 5 }],
      },
    ];
  }

  function blankFrameworks() {
    return ["A", "B", "C"].map(function (id) {
      return { id: id, name: "", proposition: "", strengths: "", blinds: "" };
    });
  }

  function emptySelfScores() {
    const o = {};
    WRITING_DIMENSIONS.forEach(function (d) {
      o[d.key] = { score: "", evidence: "" };
    });
    return o;
  }

  function emptyToolEval() {
    const o = {};
    TOOL_DIMENSIONS.forEach(function (d) {
      o[d.key] = { stars: 0, reason: "" };
    });
    return o;
  }

  function emptySelfReview() {
    const o = {};
    REFLECTION_REVIEW_DIMENSIONS.forEach(function (d) {
      o[d.key] = { score: "", evidence: "" };
    });
    return o;
  }

  function createEmptyUnit(id, opts) {
    opts = opts || {};
    const socratic = opts.socratic || blankSocratic();
    return {
      id: String(id),
      title: opts.title || "",
      topicName: opts.topicName || "",
      status: "not_started",
      focusWeakness: opts.focusWeakness || "",
      contentVerified: !!opts.contentVerified,
      aiGeneratedDraft: !!opts.aiGeneratedDraft,
      abstract: opts.abstract || "",
      backgroundMeta: opts.backgroundMeta || { event: "", time: "" },
      timeline: opts.timeline ? opts.timeline.map(function (r) { return { date: r.date, fact: r.fact }; }) : [],
      focusWarnings: opts.focusWarnings ? opts.focusWarnings.slice() : ["", ""],
      sources: opts.sources ? opts.sources.map(function (s) { return { title: s.title, url: s.url }; }) : [],
      socratic: socratic,
      frameworks: opts.frameworks || blankFrameworks(),
      answers: emptyAnswersFor(socratic),
      chosenFramework: "",
      currentStep: 1,
      maxReachedStep: 1,
      draftV1: "",
      diagnosisRuns: [],
      answerHelpRuns: [],
      pastedDiagnosis: { prompt: "", rawReply: "" },
      acceptedDiagnosis: "",
      rejectedDiagnosis: "",
      revisions: REVISION_DIMENSIONS.map(function (d) {
        return {
          dimension: d.key,
          label: d.label,
          before: "",
          why: "",
          after: "",
          how: "",
          usedAISentence: false,
          whyAI: "",
        };
      }),
      draftV2: "",
      differences: ["", "", ""],
      comparisonRuns: [],
      selfScores: emptySelfScores(),
      selfReview: emptySelfReview(),
      toolEval: emptyToolEval(),
      toolNotes: {
        deepseek: { usedFor: "", performance: "", limits: "" },
        claude: { usedFor: "", performance: "", limits: "" },
        otherName: "",
        other: { usedFor: "", performance: "", limits: "" },
        chosenTool: "",
        chosenReason: "",
      },
      reflection: {
        aiHelped: "",
        aiFailed: "",
        nextPrompt: "",
        nextWeakness: "",
        strategy: "",
        redo: "",
      },
      promptIterations: [
        { round: 1, input: "", reaction: "", attribution: "", changed: "", improved: "", stillWeak: "" },
        { round: 2, input: "", reaction: "", attribution: "", changed: "", improved: "", stillWeak: "" },
        { round: 3, input: "", reaction: "", attribution: "", changed: "", improved: "", stillWeak: "" },
      ],
      guideChat: [],
      sentenceCritiques: [],
      unitDraftRaw: "",
      createdAt: opts.createdAt || "",
      completedAt: "",
      attempts: [],
    };
  }

  function seedUnit1() {
    const unit = createEmptyUnit("1", {
      title: UNIT1.title,
      topicName: UNIT1.topicName,
      focusWeakness: UNIT1.focusWeakness,
      contentVerified: true,
      aiGeneratedDraft: false,
      abstract: UNIT1.abstract,
      backgroundMeta: UNIT1.backgroundMeta,
      timeline: UNIT1.timeline,
      focusWarnings: UNIT1.focusWarnings,
      sources: UNIT1.sources,
      socratic: UNIT1.socratic,
      frameworks: UNIT1.frameworks,
      createdAt: "2026-11-04",
    });
    unit.status = "not_started";
    return unit;
  }

  function defaultData() {
    const units = {};
    units["1"] = seedUnit1();
    for (let i = 2; i <= 5; i++) {
      units[String(i)] = createEmptyUnit(String(i));
    }
    return {
      version: 1,
      weaknesses: [],
      units: units,
      lastRestore: null,
      lastSaved: null,
    };
  }

  global.LEI_CONTENT = {
    UNIT1: UNIT1,
    WRITING_DIMENSIONS: WRITING_DIMENSIONS,
    TOOL_DIMENSIONS: TOOL_DIMENSIONS,
    REVISION_DIMENSIONS: REVISION_DIMENSIONS,
    REFLECTION_REVIEW_DIMENSIONS: REFLECTION_REVIEW_DIMENSIONS,
    STEPS: STEPS,
    IRON_RULES: IRON_RULES,
    createEmptyUnit: createEmptyUnit,
    seedUnit1: seedUnit1,
    defaultData: defaultData,
    emptyAnswersFor: emptyAnswersFor,
    blankSocratic: blankSocratic,
    blankFrameworks: blankFrameworks,
    emptySelfReview: emptySelfReview,
  };
})(window);
