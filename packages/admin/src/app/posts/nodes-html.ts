const ENTITIES: Readonly<Record<string, string>> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" };
const escapeHtml = (text: string) => text.replace(/[&<>"]/g, (c) => ENTITIES[c] ?? "");
const VOID_TAGS = new Set(["br", "hr", "img"]);

/**
 * The HTML of elements the editor made, for the browser's `insertHTML` command (it takes only a string).
 * Every text and attribute is escaped here, so pasted words can never become markup.
 */
export function nodesToHtml(nodes: Iterable<Node>): string {
  return [...nodes]
    .map((node) => (node instanceof Element ? tagHtml(node) : escapeHtml(node.textContent ?? "")))
    .join("");
}

function tagHtml(el: Element): string {
  const tag = el.localName;
  const attrs = [...el.attributes].map((a) => ` ${a.name}="${escapeHtml(a.value)}"`).join("");
  return VOID_TAGS.has(tag) ? `<${tag}${attrs}>` : `<${tag}${attrs}>${nodesToHtml(el.childNodes)}</${tag}>`;
}
