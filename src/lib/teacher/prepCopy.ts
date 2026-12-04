export type PrepPhase =
  | "understanding"
  | "planning"
  | "verifying"
  | "voicing"
  | "ready"
  | "failed"
  | "scanning"
  | "explaining";

export function mapStatusToPhase(status: string): PrepPhase {
  const s = status.toUpperCase();
  if (s === "FAILED" || s === "REFUNDED") return "failed";
  if (s === "COMPLETED") return "ready";
  if (s === "VERIFYING") return "verifying";
  if (s === "VOICING" || s === "RECORDING" || s === "RENDERING" || s === "UPLOADING") {
    return "voicing";
  }
  if (s === "PLANNING" || s === "PROCESSING") return "planning";
  if (s === "QUEUED") return "understanding";
  return "understanding";
}

const EN: Record<PrepPhase, string[]> = {
  understanding: [
    "Grabbing my chalk…",
    "Reading your question carefully…",
    "Hmm, let me see what you're asking…",
  ],
  planning: [
    "Sketching the storyboard…",
    "Drawing the scenes in my head…",
    "Planning the perfect walkthrough…",
  ],
  verifying: [
    "Double-checking every number ✓",
    "Balancing both sides…",
    "Making sure the answer is solid…",
  ],
  voicing: [
    "Recording my voice — ahem 🎤",
    "Warming up the mic…",
    "Narrating scene by scene…",
  ],
  ready: ["Your lesson is ready!", "Curtain up — let's learn!", "All set for you!"],
  failed: [
    "Oops — that one slipped. Let's try again.",
    "I'm sorry — credits are back. Retry when ready.",
  ],
  scanning: [
    "Scanning your page…",
    "Finding every question…",
    "Reading the worksheet carefully…",
  ],
  explaining: [
    "Writing clear steps for you…",
    "Putting it in simple words…",
    "Almost ready to teach…",
  ],
};

const UR: Record<PrepPhase, string[]> = {
  understanding: [
    "چاک پکڑ رہی ہوں…",
    "آپ کا سوال غور سے پڑھ رہی ہوں…",
    "دیکھتی ہوں آپ کیا پوچھ رہے ہیں…",
  ],
  planning: [
    "سبق کے منظر بنا رہی ہوں…",
    "کہانی بورڈ پر سکیچ…",
    "بہترین واک تھرو سوچ رہی ہوں…",
  ],
  verifying: [
    "ہر نمبر چیک کر رہی ہوں ✓",
    "دونوں طرف برابر کر رہی ہوں…",
    "جواب مضبوط بنا رہی ہوں…",
  ],
  voicing: [
    "آواز ریکارڈ کر رہی ہوں 🎤",
    "مائک گرم کر رہی ہوں…",
    "ہر منظر بیان کر رہی ہوں…",
  ],
  ready: ["آپ کا سبق تیار ہے!", "پردہ اٹھ رہا ہے!", "چلیں سیکھتے ہیں!"],
  failed: [
    "معذرت — ایک بار پھر کوشش کریں۔",
    "کریڈٹس واپس ہیں — دوبارہ آزمائیں۔",
  ],
  scanning: [
    "آپ کا صفحہ اسکین کر رہی ہوں…",
    "ہر سوال ڈھونڈ رہی ہوں…",
  ],
  explaining: [
    "آسان الفاظ میں لکھ رہی ہوں…",
    "قدم بہ قدم تیار کر رہی ہوں…",
  ],
};

export function prepLines(phase: PrepPhase, language: "en" | "ur" = "en"): string[] {
  return language === "ur" ? UR[phase] : EN[phase];
}

export function funFacts(
  subject: string,
  language: "en" | "ur" = "en",
): string[] {
  const s = subject.toLowerCase();
  if (language === "ur") {
    if (/account|partner|debit/.test(s)) {
      return [
        "کیا آپ جانتے ہیں؟ ڈیبٹ اور کریڈٹ ہمیشہ برابر رہتے ہیں۔",
        "پارٹنرشپ میں منافع کا تناسب معاہدے سے آتا ہے۔",
      ];
    }
    if (/photo|bio|chloro/.test(s)) {
      return [
        "پتوں میں کلوروپلاسٹ سورج کی روشنی پکڑتے ہیں۔",
        " پودے کاربن ڈائی آکسائیڈ لے کر آکسیجن دیتے ہیں۔",
      ];
    }
    return [
      "چھوٹے قدم بڑے جواب بناتے ہیں۔",
      "غلطی سیکھنے کا حصہ ہے — مس عائشہ ساتھ ہے۔",
    ];
  }
  if (/account|partner|debit/.test(s)) {
    return [
      "Did you know? Debits and credits must always balance.",
      "Partnership ratios are like team score shares — agreed in advance.",
      "Interest on capital is like a fee the business pays partners.",
    ];
  }
  if (/math|algebra|equation|solve/.test(s)) {
    return [
      "A balance scale is the same idea as an equation — keep both sides equal.",
      "Did you know? Checking by plugging x back in catches slips fast.",
      "Like cricket: every run (step) counts toward the total.",
    ];
  }
  if (/photo|bio|chloro|science/.test(s)) {
    return [
      "Chloroplasts are tiny solar panels inside leaves.",
      "Plants take in CO₂ and give us the O₂ we breathe.",
      "ATP is like the cell's rechargeable battery.",
    ];
  }
  return [
    "Tiny steps make big answers.",
    "Mistakes are practice — ClassMate AI's got you.",
    "Like gaming: clear one level, then the next.",
  ];
}

export function sceneIconEmoji(type: string): string {
  switch (type) {
    case "equationSteps":
    case "equation_steps":
      return "∑";
    case "balanceScale":
      return "⚖";
    case "journalEntry":
    case "tAccount":
      return "📒";
    case "calcTable":
      return "🧮";
    case "processFlow":
    case "labeledDiagram":
    case "diagram":
      return "🌿";
    case "quiz":
      return "❓";
    case "splitBar":
    case "pieSplit":
      return "📊";
    case "graph":
      return "📈";
    default:
      return "✦";
  }
}
