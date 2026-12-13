/** Optional: turns the computed numbers into a plain-English summary using the Gemini API. */
export async function aiSummary(report) {
  const key = process.env.GEMINI_API_KEY;
  if (!key) return null;
  const model = process.env.GEMINI_MODEL || 'gemini-2.5-flash';
  const facts = {
    company: report.name, symbol: report.symbol, price: report.price, verdict: report.verdict.label,
    pros: report.pros.map((p) => `${p.title}: ${p.evidence}`), cons: report.cons.map((p) => `${p.title}: ${p.evidence}`),
  };
  const prompt =
    'You are a careful equity research assistant. Using ONLY the facts below, write a 150-200 word plain-English summary for a retail investor: ' +
    'the business quality, the biggest strength, the biggest risk, and what to monitor. Do not invent numbers. Do not give a buy/sell order. ' +
    `Facts: ${JSON.stringify(facts)}`;
  const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
    body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }], generationConfig: { temperature: 0.3, maxOutputTokens: 1500 } }),
  });
  if (!res.ok) throw new Error(`Gemini API ${res.status}: ${(await res.text()).slice(0, 200)}`);
  const j = await res.json();
  return j.candidates?.[0]?.content?.parts?.map((p) => p.text).join('').trim() || null;
}
