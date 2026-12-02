# Prompt & Skill Studio

Static frontend (`index.html`) + one serverless function (`api/generate.js`).

## Deploy on Vercel
1. Put these files in a GitHub repo and import it at vercel.com (no build settings needed).
2. In Project Settings > Environment Variables, add `LLM_API_KEY` and `LLM_MODEL`.
3. Redeploy. Done.

## Run locally
    npm i -g vercel
    cp .env.example .env     # add your key
    vercel dev

## Notes
- The API key lives only on the server. Never put it in index.html. The backend speaks the OpenAI-compatible chat format, so it also works with other gateways by setting `LLM_BASE_URL`.
- The built-in rate limit (6 requests/minute/IP) is per serverless instance. For strict limits, back it with Upstash Redis.
- Set a spend limit with your provider as a safety net.
