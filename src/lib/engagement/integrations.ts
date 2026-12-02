import "server-only";

import { publicEnv } from "@/lib/env";
import { createAdminClient } from "@/lib/supabase/admin";

/** Slack incoming webhooks only. */
export function isSlackWebhook(url: string): boolean {
  try {
    const u = new URL(url);
    return u.protocol === "https:" && u.hostname === "hooks.slack.com" && u.pathname.startsWith("/services/");
  } catch {
    return false;
  }
}

/** Teams incoming webhooks and Workflows (Power Automate) URLs. Other hosts are refused, so this can't be used to reach internal services. */
export function isTeamsWebhook(url: string): boolean {
  try {
    const u = new URL(url);
    if (u.protocol !== "https:" || u.port) return false;
    return [".webhook.office.com", ".logic.azure.com", ".powerplatform.com", ".powerautomate.com"].some((s) => u.hostname.endsWith(s));
  } catch {
    return false;
  }
}

export type IntegrationMessage = { title: string; text: string; path?: string };

async function post(url: string, body: unknown) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000);
  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      redirect: "error",
      signal: controller.signal,
    });
    return res.ok;
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}

/** Sends one message to the given webhooks. Returns which ones accepted it. */
export async function sendToWebhooks(hooks: { slack?: string | null; teams?: string | null }, msg: IntegrationMessage) {
  const link = msg.path ? `${publicEnv().NEXT_PUBLIC_SITE_URL.replace(/\/$/, "")}${msg.path}` : null;
  const result = { slack: false, teams: false };
  const jobs: Promise<void>[] = [];
  if (hooks.slack && isSlackWebhook(hooks.slack)) {
    jobs.push(
      post(hooks.slack, { text: `*${msg.title}*\n${msg.text}${link ? `\n<${link}|Open in EngageCore>` : ""}` }).then((ok) => {
        result.slack = ok;
      }),
    );
  }
  if (hooks.teams && isTeamsWebhook(hooks.teams)) {
    jobs.push(
      post(hooks.teams, {
        type: "message",
        attachments: [
          {
            contentType: "application/vnd.microsoft.card.adaptive",
            content: {
              $schema: "http://adaptivecards.io/schemas/adaptive-card.json",
              type: "AdaptiveCard",
              version: "1.4",
              body: [
                { type: "TextBlock", text: msg.title, weight: "Bolder", size: "Medium", wrap: true },
                { type: "TextBlock", text: msg.text, wrap: true },
              ],
              actions: link ? [{ type: "Action.OpenUrl", title: "Open in EngageCore", url: link }] : [],
            },
          },
        ],
      }).then((ok) => {
        result.teams = ok;
      }),
    );
  }
  await Promise.all(jobs);
  return result;
}

/**
 * Posts an organisation event to its Slack/Teams channels. Webhook URLs are read with the service-role
 * client because the people who trigger events (e.g. marketing managers) can't read them. Never throws.
 */
export async function notifyOrgChannels(orgId: string, msg: IntegrationMessage): Promise<void> {
  try {
    const admin = createAdminClient();
    if (!admin) return;
    const { data } = await admin.from("org_integrations").select("slack_webhook_url, teams_webhook_url").eq("organisation_id", orgId).maybeSingle();
    if (!data) return;
    await sendToWebhooks({ slack: data.slack_webhook_url as string | null, teams: data.teams_webhook_url as string | null }, msg);
  } catch {
    // Channel alerts are best-effort; the in-app notification already went out.
  }
}
