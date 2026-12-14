// sahlahaly — AI marking for written answers
// Called from the teacher app after a student hands in a written answer.
// The Gemini key lives only in this function's environment; it is never sent to a browser.
import { serve } from "https://deno.land/std@0.224.0/http/server.ts";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function out(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS, "Content-Type": "application/json" },
  });
}

const SCHEMA = {
  type: "object",
  properties: {
    mark: { type: "number" },
    confidence: { type: "string", enum: ["high", "low"] },
    reason: { type: "string" },
    flag: { type: "string", enum: ["ok", "unreadable", "no_model", "unsure"] },
  },
  required: ["mark", "confidence", "reason", "flag"],
};

serve(async (req) => {
  if (req.method === "OPTIONS") return out({ ok: true });
  const key = Deno.env.get("GEMINI_API_KEY");
  if (!key) return out({ error: "no_key" }, 500);

  let payload: any;
  try {
    payload = await req.json();
  } catch {
    return out({ error: "bad_json" }, 400);
  }

  const question = String(payload.question || "").trim();
  const modelAnswer = String(payload.modelAnswer || "").trim();
  const answer = String(payload.answer || "").trim();
  const max = Number(payload.max || 0);
  if (!question || !max) return out({ error: "missing_question_or_max" }, 400);

  // nothing to mark, and nothing to invent
  if (!answer) {
    return out({ mark: 0, confidence: "high", reason: "الطالب ماسلّمش إجابة.", flag: "ok" });
  }
  if (!modelAnswer) {
    return out({
      mark: null,
      confidence: "low",
      reason: "مفيش إجابة نموذجية للسؤال ده، فمش هحط درجة من غير مراجعتك.",
      flag: "no_model",
    });
  }

  const prompt = [
    "انت بتصحح إجابة طالب في امتحان بالعربي، وبتشتغل مساعد لمدرس.",
    `درجة السؤال من ${max}.`,
    `نص السؤال: ${question}`,
    `الإجابة النموذجية اللي المدرس كتبها: ${modelAnswer}`,
    `إجابة الطالب: ${answer}`,
    "",
    "قواعد لازم تلتزم بيها:",
    `1. mark رقم من 0 لـ ${max}، ويقدر يكون بكسور (.5) لو السؤال يستاهل.`,
    "2. قارن إجابة الطالب بالإجابة النموذجية في المعنى مش في اللفظ. الإجابة الصح بصياغة تانية خدها كاملة.",
    "3. لو إجابة الطالب ناقصة، اديها نسبة من الدرجة اللي تغطي الجزء اللي جاوبه بس.",
    "4. لو الإجابة مش مفهومة أو مش عارف تقراها، حط flag: unreadable وconfidence: low، وmark 0، وقول في reason إنها محتاجة مراجعة.",
    "5. لو مش متأكد من الدرجة، confidence: low وflag: unsure، وبرضه حط الدرجة اللي شايفها.",
    "6. reason جملة واحدة قصيرة بالعربي المصري، تقول للمدرس سبب الدرجة.",
    "7. ممنوع تخترع محتوى مش في إجابة الطالب.",
    "ارجع JSON بس.",
  ].join("\n");

  const MODELS = ["gemini-flash-latest", "gemini-flash-lite-latest", "gemini-flash-latest", "gemini-flash-lite-latest", "gemini-3.8-flash"];
  let gRes: Response | null = null;
  let lastErr = "";
  for (const mdl of MODELS) {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${mdl}:generateContent?key=${key}`;
    try {
      const r = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: AbortSignal.timeout(12000),
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: { temperature: 0, responseMimeType: "application/json", responseSchema: SCHEMA },
        }),
      });
      if (r.ok) { gRes = r; break; }
      await new Promise((z) => setTimeout(z, 1200));
      lastErr += " | " + mdl + " " + r.status + " " + (await r.text()).slice(0, 120).replace(/\s+/g, " ");
    } catch (e) {
      lastErr += " | " + mdl + " " + String(e).slice(0, 80);
    }
  }
  if (!gRes) return out({ error: "gemini_error", detail: lastErr }, 502);

  if (!gRes.ok) {
    const t = await gRes.text();
    return out({ error: "gemini_error", status: gRes.status, detail: t.slice(0, 400) }, 502);
  }

  const gj = await gRes.json();
  const text = gj?.candidates?.[0]?.content?.parts?.[0]?.text || "";
  let parsed: any = null;
  try {
    parsed = JSON.parse(text);
  } catch {
    return out({ mark: null, confidence: "low", reason: "الرد مش مقروء.", flag: "unsure" });
  }

  let mark = parsed.mark === null ? null : Number(parsed.mark);
  if (mark !== null) {
    if (!isFinite(mark)) mark = 0;
    mark = Math.max(0, Math.min(max, mark));
  }
  const confidence = parsed.confidence === "high" ? "high" : "low";
  const flag = ["ok", "unreadable", "no_model", "unsure"].includes(parsed.flag) ? parsed.flag : "unsure";
  return out({
    mark,
    confidence,
    reason: String(parsed.reason || "").slice(0, 300),
    flag,
  });
});
