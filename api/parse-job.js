// api/parse-job.js
// Vercel Serverless Function - parses job descriptions using Claude AI
// Endpoint: POST /api/parse-job
// Body: { "text": "job description here" }

export default async function handler(req, res) {
  // CORS headers
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");

  if (req.method === "OPTIONS") return res.status(200).end();
  if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed" });

  const { text } = req.body;
  if (!text || text.trim().length < 20) {
    return res.status(400).json({ error: "Job description too short (min 20 chars)" });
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
        system: `You are a precise job description parser. Extract structured data and return ONLY valid JSON. No markdown, no explanation, no code fences.`,
        messages: [
          {
            role: "user",
            content: `Parse this job description and return JSON with exactly these fields:
{
  "level": "estimated level like L3, L4, L5, L6+, Staff, Principal",
  "skills": ["array of required technical skills"],
  "tenure": minimum_years_number,
  "teamSize": minimum_team_size_number_or_null,
  "summary": "one sentence summary of the role",
  "requirements": ["array of key requirements"]
}

Job description:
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

    // Extract JSON from response (handle markdown fences if any)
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
    console.error("Parse error:", err);
    return res.status(500).json({ error: "Failed to parse job description", detail: err.message });
  }
}
