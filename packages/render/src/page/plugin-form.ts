import { EMPTY, type Html, html, toHtml } from "../internal/html.js";
import { botCheck, FORMS_JS, field, STATUS, TRAP } from "./forms.js";
import type { RenderContext } from "./types.js";
import { UI } from "./words.js";

// A plugin's visitor form on a page (ADR 0087). The plugin gives the words and inputs; core draws the
// form with the same trap, bot check and `/forms.js` as its own forms, and every text is escaped.

/** One input of a drawn visitor form; `label` in the page's language. `check` sends `true` when ticked. */
export type PluginFormInput = {
  /** A key of the form's `fields`, `[a-zA-Z][a-zA-Z0-9]*`. */
  name: string;
  label: string;
  kind: "text" | "email" | "tel" | "textarea" | "choice" | "check";
  required?: boolean;
  maxLength?: number;
  /** For `choice`: the value sent and the words shown. */
  choices?: readonly { value: string; label: string }[];
};

/**
 * A plugin's visitor form as a page draws it: `/forms.js` sends `{ fields, captchaToken, website }` as
 * JSON to the form, or as `payload` beside the `photo` files. Words in the page's language.
 */
export type PluginFormView = {
  /** The `name` of one of this plugin's `forms.public`. */
  name: string;
  /** At most `PLUGIN_FORM_INPUTS_MAX`. An empty optional input is not sent. */
  inputs: readonly PluginFormInput[];
  /** Fixed `fields` sent with the visitor's, e.g. the item's slug and the page's language. */
  hidden?: Readonly<Record<string, string>>;
  /** The visitor may add photos: for a form with `photos`, with the same `max` and `maxBytes` (ADR 0098). */
  photos?: { label: string; hint?: string; max: number; maxBytes?: number };
  /** A tick such as "Send without my name": it hides these inputs and leaves them out (ADR 0098). */
  anonymous?: { label: string; inputs: readonly string[] };
  button: string;
  /** Shown after the form was sent. */
  thanks: string;
  /** Shown when sending failed or the bot check is not solved. */
  error: string;
};

export const PLUGIN_FORM_INPUTS_MAX = 20;
const NAME = /^[a-zA-Z][a-zA-Z0-9]{0,39}$/;
/**
 * The input's own name: `field-<key>`. A form's named inputs shadow its members (`form.reset`,
 * `form.action`) and the trap field is `website`; no member and no core field has a dash.
 */
const inputName = (key: string) => `field-${key}`;
const MAX_LENGTH = 5000;

const attrs = (i: PluginFormInput) =>
  html`name="${inputName(i.name)}" data-field="${i.name}"${i.required ? html` required` : EMPTY}${i.maxLength ? html` maxlength="${Math.min(i.maxLength, MAX_LENGTH)}"` : EMPTY}`;

function input(i: PluginFormInput): Html {
  switch (i.kind) {
    case "textarea":
      return field(i.label, html`<textarea class="fld tall" ${attrs(i)}></textarea>`);
    case "choice": {
      const options = (i.choices ?? []).map((c) => html`<option value="${c.value}">${c.label}</option>`);
      return field(i.label, html`<select class="fld" ${attrs(i)}>${options}</select>`);
    }
    case "check":
      return html`<label class="pb-l pb-check"><input type="checkbox" value="true" ${attrs(i)}> <span>${i.label}</span></label>`;
    default:
      return field(i.label, html`<input class="fld" type="${i.kind}" ${attrs(i)}>`);
  }
}

const hiddenInputs = (hidden: Readonly<Record<string, string>>) =>
  Object.entries(hidden).map(
    ([name, value]) =>
      html`<input type="hidden" name="${inputName(name)}" value="${value}" data-field="${name}">`,
  );

/** The inputs of the person behind one tick; no tick when none of them is asked. */
function whoInputs(inputs: readonly PluginFormInput[], label: string): Html {
  if (inputs.length === 0) return EMPTY;
  return html`<label class="pb-anon"><input type="checkbox"> <span>${label}</span></label><div class="pb-who">${inputs.map(input)}</div>`;
}

const photoInput = ({ label, hint, max, maxBytes }: NonNullable<PluginFormView["photos"]>): Html =>
  html`<label class="pb-l pb-file"><span>${label}</span><input type="file" name="photo" accept="image/jpeg,image/png,image/webp" data-max="${max}"${maxBytes ? html` data-max-bytes="${maxBytes}"` : EMPTY}${max > 1 ? html` multiple` : EMPTY}></label>${hint ? html`<small>${hint}</small>` : EMPTY}`;

/**
 * The form's markup, or null when it does not fit (a wrong field name, too many inputs):
 * the page then shows no form. `action` is the form's public address, made by the server.
 */
export function pluginFormHtml(view: PluginFormView, action: string, c: RenderContext): string | null {
  const ok =
    view.inputs.length > 0 &&
    view.inputs.length <= PLUGIN_FORM_INPUTS_MAX &&
    view.inputs.every((i) => NAME.test(i.name)) &&
    Object.keys(view.hidden ?? {}).every((name) => NAME.test(name));
  if (!ok) return null;
  const { anonymous, photos } = view;
  const who = view.inputs.filter((i) => anonymous?.inputs.includes(i.name));
  const inputs = view.inputs.filter((i) => !who.includes(i)).map(input);
  const more = html`${photos ? photoInput(photos) : EMPTY}${anonymous ? whoInputs(who, anonymous.label) : EMPTY}`;
  return toHtml(
    html`<form class="form" method="post" action="${action}" data-pw-form="plugin"${botCheck(c)} data-off="${UI[c.locale].formOff}" data-thanks="${view.thanks}" data-error="${view.error}">${hiddenInputs(view.hidden ?? {})}${inputs}${more}${TRAP}${STATUS}<button class="btn-s" type="submit">${view.button}</button></form>${FORMS_JS}`,
  );
}
