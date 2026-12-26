import type {
  Permission,
  PluginAbout,
  PluginAdminPage,
  PluginInbox,
  PluginManifest,
  PluginScreen,
  PluginScreenField,
} from "@pagewell/schemas";
import type { Actor } from "../actor.js";
import type { PluginBlockEntry } from "../blocks/plugin-blocks.js";
import type { Migration } from "../db/migrate.js";
import type { Deps } from "../deps.js";
import type { HookEvents } from "../hooks.js";
import type { FormSender } from "../modules/forms/forms.service.js";
import type { Storage, StoredObject } from "../ports/storage.js";
import type { PublicDeps } from "../public/public-deps.js";
import type {
  ContentType,
  JsonAnswer,
  Parser,
  PluginAdminCounter,
  PluginGuide,
  PluginHookHandler,
  PluginSampleCategory,
  PluginSamplePage,
  PluginSamplePhoto,
  PluginSamplePost,
  PluginSampleTag,
  PluginTheme,
} from "./contract.js";
import type { PluginHeadEntry } from "./head.js";
import type { PluginPostFieldsEntry } from "./post-fields.js";
import type { PluginSampleSet } from "./samples.js";
import type { PostStructuredDataEntry } from "./structured-data.js";
import type { PluginWords } from "./words.js";

/** An admin route with its guards wrapped in: plugin on, `permission`, then the body parse. */
export type InstalledAdminRoute = {
  method: "GET" | "POST" | "PUT" | "DELETE";
  path: string;
  permission: Permission;
  run(call: {
    body: unknown;
    params: Record<string, string>;
    query?: URLSearchParams;
    deps: Deps;
    actor: Actor;
  }): Promise<JsonAnswer>;
};

/** A public route with the on-check wrapped in. `null` is a 404. */
export type InstalledPublicRoute = {
  path: string;
  run(call: {
    params: Record<string, string>;
    query: URLSearchParams;
    deps: PublicDeps;
  }): Promise<JsonAnswer | null>;
};

/** A form body: the JSON part and, with photos, the files a visitor sent (ADR 0051). */
export type FormBody = { json: unknown; files: readonly ArrayBuffer[] };

/** A visitor form with its guards wrapped in; the server adds the size cap, Origin and captcha checks. */
export type InstalledPublicForm = {
  name: string;
  /** Whether the form is open, and the fields that are off, given the plugin's parsed settings (ADR 0043, ADR 0089). */
  isOpen(pluginSettings: unknown): boolean;
  offFields(pluginSettings: unknown): string[];
  maxBytes: number;
  /** With photos: the most photo bytes one entry may add to the body, and who may see them. */
  photos?: {
    maxBytes: number;
    permission: Permission;
    /** One stored photo by its name (`<entry id>-<n>.<ext>`), or null. */
    read(storage: Storage, name: string): Promise<StoredObject | null>;
  };
  submit(call: {
    /** Reads the body; called only once the form is open, so a closed form never reads it (ADR 0043). */
    readBody(): Promise<FormBody>;
    deps: PublicDeps;
    /** Where photos go (only a form with photos writes). */
    storage: Storage;
    /** Checks the Origin and the captcha token; returns the sender for the hourly limit. */
    human(captchaToken: string): Promise<FormSender>;
  }): Promise<void>;
};

/** An MCP tool as clients see it (`<prefix>_<name>`), with the on-check, permission and parse wrapped in. */
export type InstalledMcpTool = {
  name: string;
  description: string;
  readOnly?: boolean;
  input: Parser;
  permission: Permission;
  handler(input: unknown, call: { deps: Deps; actor: Actor }): Promise<unknown>;
};

/** What one plugin registered in `setup`. */
export type InstalledPlugin = PluginManifest & {
  about: PluginAbout;
  settings?: Parser;
  /** The admin settings form; empty without a settings schema. */
  settingsFields: PluginScreenField[];
  migrations: readonly Migration[];
  hooks: { event: keyof HookEvents & string; handler: PluginHookHandler<never> }[];
  adminRoutes: InstalledAdminRoute[];
  publicRoutes: InstalledPublicRoute[];
  publicForms: InstalledPublicForm[];
  contentTypes: ContentType[];
  blocks: PluginBlockEntry[];
  themes: PluginTheme[];
  /** Named `<plugin id>: <name>`, with the plugin-on check wrapped in (an off plugin's job answers "off"). */
  jobs: { name: string; every: "run" | "week"; run(deps: Deps): Promise<unknown> }[];
  mcpTools: InstalledMcpTool[];
  guides: PluginGuide[];
  adminPages: PluginAdminPage[];
  /** Numbers on the admin's first screen (ADR 0105). */
  counters: PluginAdminCounter[];
  screens: PluginScreen[];
  /** Admin inboxes of its forms (ADR 0050). */
  inboxes: (PluginInbox & { permission: Permission })[];
  samples: PluginSampleSet[];
  /** Core pages and posts for the sample site (`samples.pages`, `samples.posts`). */
  samplePages: PluginSamplePage[];
  samplePhotos: PluginSamplePhoto[];
  /** Core categories and tags for the sample posts (`samples.categories`, `samples.tags`). */
  sampleCategories: PluginSampleCategory[];
  sampleTags: PluginSampleTag[];
  samplePosts: PluginSamplePost[];
  /** Tags for live pages' <head>, once per plugin. */
  head?: PluginHeadEntry;
  /** schema.org data for core posts, once per plugin. */
  postStructuredData?: PostStructuredDataEntry;
  /** Extra fields on core posts, once per plugin. */
  postFields?: PluginPostFieldsEntry;
  /** Theme words in every supported locale (`words.add`). */
  words?: PluginWords;
};

export type PluginRegistry = readonly InstalledPlugin[];
