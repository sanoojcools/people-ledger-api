// api/extract-review.js
// Vercel Serverless Function - extracts structured data from performance reviews
// Endpoint: POST /api/extract-review
// Body: { "text": "performance review text here" }

export default async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");

  if (req.method === "OPTIONS") return res.status(200).end();
  if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed" });

  const { text } = req.body;
  if (!text || text.trim().length < 20) {
    return res.status(400).json({ error: "Review text too short (min 20 chars)" });
  }

  try {
    const response = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": process.env.ANTHROPIC_API_KEY,
        "anthropic-version": "2023-06-01"
      },
      body: JSON.stringify({
        model: "claude-sonnet-5",  // or "claude-haiku-4-5" for cheaper option
        max_tokens: 1024,
        system: `You are a precise performance review extractor. Extract structured data and return ONLY valid JSON. No markdown, no explanation, no code fences.`,
        messages: [
          {
            role: "user",
            content: `Extract structured data from this performance review and return JSON with exactly these fields:
{
  "rating": "Overall rating: Exceeds Expectations, Meets Expectations, or Needs Improvement",
  "tenure": years_at_company_number_or_null,
  "teamSize": team_size_number_or_null,
  "skills": ["technical and leadership skills mentioned"],
  "highlights": ["key achievements as bullet points"],
  "level": "inferred level like L3, L4, L5, L6+, Staff, Principal",
  "promotionReady": true_or_false,
  "summary": "one sentence summary"
}

Performance review text:
${text}`
          }
        ]
      })
    });

    if (!response.ok) {
      const err = await response.text();
      console.error("Claude API error:", err);
      return res.status(502).json({ error: "AI service error", detail: err.slice(0, 200) });
    }

    const data = await response.json();
    const raw = data.content[0].text;

    let jsonStr = raw;
    const fenceMatch = raw.match(/```json\s*([\s\S]*?)```/);
    if (fenceMatch) jsonStr = fenceMatch[1];
    else {
      const firstBrace = raw.indexOf("{");
      const lastBrace = raw.lastIndexOf("}");
      if (firstBrace !== -1 && lastBrace !== -1) jsonStr = raw.slice(firstBrace, lastBrace + 1);
    }

    const parsed = JSON.parse(jsonStr);
    return res.status(200).json(parsed);

  } catch (err) {
    console.error("Extract error:", err);
    return res.status(500).json({ error: "Failed to extract review data", detail: err.message });
  }
}
