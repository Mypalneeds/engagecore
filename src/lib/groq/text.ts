import "server-only";

import { GroqError, groqModel } from "./vision";

/** Writing uses the same Groq model as verification unless GROQ_TEXT_MODEL is set, so only one model needs checking. */

export async function groqTextJson(opts: { system: string; prompt: string; maxTokens?: number }): Promise<unknown> {
  const key = process.env.GROQ_API_KEY;
  if (!key) throw new GroqError("Groq API key not configured", false);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 30_000);
  let res: Response;
  try {
    res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      signal: controller.signal,
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: process.env.GROQ_TEXT_MODEL?.trim() || groqModel(),
        temperature: 0.7,
        max_completion_tokens: opts.maxTokens ?? 1200,
        response_format: { type: "json_object" },
        messages: [
          { role: "system", content: opts.system },
          { role: "user", content: opts.prompt },
        ],
      }),
    });
  } catch (e) {
    throw new GroqError(e instanceof Error && e.name === "AbortError" ? "Groq request timed out" : "Could not reach Groq", true);
  } finally {
    clearTimeout(timer);
  }
  if (!res.ok) throw new GroqError(`Groq returned ${res.status}`, res.status === 429 || res.status >= 500);
  const json = (await res.json()) as { choices?: { message?: { content?: string } }[] };
  const content = (json.choices?.[0]?.message?.content ?? "").replace(/<think>[\s\S]*?<\/think>/g, "").trim();
  const start = content.indexOf("{");
  const end = content.lastIndexOf("}");
  if (start < 0 || end < start) throw new GroqError("AI returned no JSON", false);
  try {
    return JSON.parse(content.slice(start, end + 1));
  } catch {
    throw new GroqError("AI returned malformed JSON", false);
  }
}
