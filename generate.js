// Vercel serverless function: POST /api/generate
// Body: { mode: "prompt" | "skill", goal: "..." }
// Env:  LLM_API_KEY (required), LLM_MODEL (required),
//       LLM_BASE_URL (optional, default https://agentrouter.org/v1)

const SYSTEM = {
  prompt:
    "You write prompts for AI assistants. Turn the user's goal into one concise, excellent prompt they can paste into any AI chat. Structure: role, context, task, constraints, output format. Use [square brackets] for details the user must fill in. Keep it under 200 words. Output ONLY the prompt text, no preamble, no code fences.",
  skill:
    "You write Claude skills. A skill is a SKILL.md file: YAML frontmatter then markdown instructions. Output ONLY the file content, no code fences, no commentary. Format:\n---\nname: kebab-case-name\ndescription: One to three sentences saying what the skill does and exactly when it should trigger, including trigger phrases.\n---\n\n# Title\n\n## When to use\n## Steps\n## Output format\n## Rules and edge cases\n\nBe specific and actionable. Keep it under 400 words.",
};

const MAX_GOAL = 1200;
const WINDOW_MS = 60_000;
const MAX_PER_WINDOW = 6;
const hits = new Map(); // per-instance memory; use Upstash/Redis for strict limits

function limited(ip) {
  const now = Date.now();
  const recent = (hits.get(ip) || []).filter((t) => now - t < WINDOW_MS);
  if (recent.length >= MAX_PER_WINDOW) return true;
  recent.push(now);
  hits.set(ip, recent);
  return false;
}

module.exports = async (req, res) => {
  if (req.method !== "POST") return res.status(405).json({ error: "Use POST." });

  const ip = (req.headers["x-forwarded-for"] || "").split(",")[0].trim() || "unknown";
  if (limited(ip)) return res.status(429).json({ error: "Too many requests. Try again in a minute." });

  const { mode, goal } = req.body || {};
  if (!SYSTEM[mode]) return res.status(400).json({ error: "Invalid mode." });
  if (typeof goal !== "string" || !goal.trim()) return res.status(400).json({ error: "Describe what you want first." });
  if (goal.length > MAX_GOAL) return res.status(400).json({ error: `Keep it under ${MAX_GOAL} characters.` });

  try {
    const base = (process.env.LLM_BASE_URL || "https://agentrouter.org/v1").replace(/\/$/, "");
    const r = await fetch(`${base}/chat/completions`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${process.env.LLM_API_KEY}`,
      },
      body: JSON.stringify({
        model: process.env.LLM_MODEL,
        max_tokens: 1200,
        messages: [
          { role: "system", content: SYSTEM[mode] },
          { role: "user", content: goal.trim() },
        ],
      }),
    });
    if (!r.ok) {
      console.error("LLM provider error", r.status, await r.text());
      return res.status(502).json({ error: "The AI service had a problem. Try again." });
    }
    const data = await r.json();
    const text = (data.choices?.[0]?.message?.content || "").trim();
    if (!text) return res.status(502).json({ error: "Empty response. Try again." });
    return res.status(200).json({ text });
  } catch (e) {
    console.error(e);
    return res.status(500).json({ error: "Server error. Try again." });
  }
};
