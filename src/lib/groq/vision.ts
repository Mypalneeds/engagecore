import "server-only";

/**
 * Groq Vision client (OpenAI-compatible chat completions). The model is configurable with
 * GROQ_VISION_MODEL so it can be swapped without code changes (PRD §10.1). Default verified
 * against Groq's vision docs in Dec 2026.
 */
export const DEFAULT_GROQ_VISION_MODEL = "qwen/qwen3.8-27b";

export function groqModel(): string {
  return process.env.GROQ_VISION_MODEL?.trim() || DEFAULT_GROQ_VISION_MODEL;
}

export function groqConfigured(): boolean {
  return Boolean(process.env.GROQ_API_KEY);
}

export class GroqError extends Error {
  constructor(message: string, readonly retryable: boolean) {
    super(message);
  }
}

export async function groqVisionJson(opts: {
  system: string;
  prompt: string;
  imageDataUrl: string;
  timeoutMs?: number;
}): Promise<unknown> {
  const key = process.env.GROQ_API_KEY;
  if (!key) throw new GroqError("Groq API key not configured", false);

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), opts.timeoutMs ?? 30_000);
  let res: Response;
  try {
    res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      signal: controller.signal,
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: groqModel(),
        temperature: 0,
        max_completion_tokens: 800,
        response_format: { type: "json_object" },
        messages: [
          { role: "system", content: opts.system },
          {
            role: "user",
            content: [
              { type: "text", text: opts.prompt },
              { type: "image_url", image_url: { url: opts.imageDataUrl } },
            ],
          },
        ],
      }),
    });
  } catch (e) {
    throw new GroqError(e instanceof Error && e.name === "AbortError" ? "Groq request timed out" : "Could not reach Groq", true);
  } finally {
    clearTimeout(timer);
  }

  if (!res.ok) {
    const body = await res.text().catch(() => "");
    const retryable = res.status === 429 || res.status >= 500;
    const detail = res.status === 429 ? "rate limit or quota reached" : body.slice(0, 200);
    throw new GroqError(`Groq returned ${res.status}: ${detail}`, retryable);
  }

  const json = (await res.json()) as { choices?: { message?: { content?: string } }[] };
  const content = json.choices?.[0]?.message?.content ?? "";
  const cleaned = content.replace(/<think>[\s\S]*?<\/think>/g, "").trim();
  const start = cleaned.indexOf("{");
  const end = cleaned.lastIndexOf("}");
  if (start < 0 || end < start) throw new GroqError("AI returned no JSON", false);
  try {
    return JSON.parse(cleaned.slice(start, end + 1));
  } catch {
    throw new GroqError("AI returned malformed JSON", false);
  }
}
