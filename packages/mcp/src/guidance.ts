import { getSettings, loadAiFacts } from "@pagewell/core";
import { BUSINESS_GUIDE, composeInstructions } from "@pagewell/knowledge";
import type { McpSiteInfoPart } from "@pagewell/schemas";
import { siteInfo, siteNameOf } from "./internal/site-info.js";
import type { McpCall } from "./tool.js";

// Instructions, prompts and resources: guidance for the AI app, never rights. Still stateless.

/** The site's public address, or the admin's while no other is known. */
export const siteUrlOf = ({ siteOrigin, deps }: Pick<McpCall, "siteOrigin" | "deps">): string =>
  siteOrigin ?? new URL(deps.config.adminOrigin).origin;

/** Composed per site on every connect: one query (`loadAiFacts`) plus the settings cache. */
export async function instructionsFor(call: McpCall): Promise<string> {
  const [{ settings }, facts] = await Promise.all([
    getSettings(call.deps),
    loadAiFacts(call.deps, call.actor),
  ]);
  return composeInstructions({ siteName: siteNameOf(settings), siteUrl: siteUrlOf(call), ...facts });
}

type Prompt = { name: string; title: string; description: string; text: string };

/** Ready-made first messages the owner can pick in their AI app. */
const PROMPTS: Prompt[] = [
  {
    name: "set_up_my_business",
    title: "Set up my business",
    description:
      "A short interview about your business; your AI writes Business and voice as a draft for you to approve.",
    text: `Set up my business. Follow this guide.\n\n${BUSINESS_GUIDE.text}`,
  },
  {
    name: "get_started",
    title: "What can you do on my site?",
    description: "Your AI explains what it can do here, with examples.",
    text: "What can you do on my site? Call get_started and explain it to me in a few short lines.",
  },
  {
    name: "start_with_my_notes",
    title: "Start with my notes",
    description: "Your AI works through the notes you left for it.",
    text: "Start with the notes I left for you: call list_ai_notes, tell me what you will do, make the drafts, then mark each note done.",
  },
];

export const listPrompts = () =>
  PROMPTS.map(({ name, title, description }) => ({ name, title, description }));

/** `null` for an unknown prompt. */
export function getPrompt(name: unknown) {
  const prompt = PROMPTS.find((p) => p.name === name);
  if (!prompt) return null;
  return {
    description: prompt.description,
    messages: [{ role: "user", content: { type: "text", text: prompt.text } }],
  };
}

const SITE_URI = "pagewell://site/";
const GUIDE_URI = "pagewell://guide/";
const RESOURCE_PARTS: Record<McpSiteInfoPart, { name: string; description: string }> = {
  summary: { name: "Site summary", description: "Name, languages, profile state, notes waiting." },
  profile: { name: "Business and voice", description: "What the business is and how it sounds." },
  brand: { name: "Voice", description: "Tone, say and never say, example, per language." },
  profileDraft: {
    name: "Profile draft",
    description: "The Business and voice draft that waits for the owner.",
  },
  menus: { name: "Menus", description: "The site menus with their ids and links." },
  seo: {
    name: "Get found",
    description: "The get-found score, AI access and which ownership codes are set.",
  },
};

export function listResources(call: Pick<McpCall, "guides">) {
  return [
    ...Object.entries(RESOURCE_PARTS).map(([part, r]) => ({
      uri: SITE_URI + part,
      name: r.name,
      description: r.description,
      mimeType: "application/json",
    })),
    ...Object.values(call.guides).map((g) => ({
      uri: GUIDE_URI + g.id,
      name: g.title,
      description: g.when,
      mimeType: "text/markdown",
    })),
  ];
}

/** `null` for an unknown address. */
export async function readResource(call: McpCall, uri: unknown) {
  const guide = Object.values(call.guides).find((g) => GUIDE_URI + g.id === uri);
  if (guide) return { contents: [{ uri, mimeType: "text/markdown", text: guide.text }] };
  const part = (Object.keys(RESOURCE_PARTS) as McpSiteInfoPart[]).find((p) => SITE_URI + p === uri);
  if (!part) return null;
  const text = JSON.stringify(await siteInfo(call, part));
  return { contents: [{ uri, mimeType: "application/json", text }] };
}
