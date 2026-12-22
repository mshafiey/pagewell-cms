import type { PluginGuide } from "@pagewell/plugin-sdk";

/** What the owner's AI reads with `get_guide` while the app is on. */
export const ANALYTICS_GUIDE: PluginGuide = {
  id: "analytics-setup",
  title: "Visitor numbers",
  when: "The owner asks how many people visit the site, or about Google Analytics, cookies or consent.",
  text: `# Visitor numbers

This app adds a visitor counter to the live pages: Cloudflare Web Analytics or Google Analytics 4, one at a time.
You cannot see its settings or the numbers, and you cannot change them. Tell the owner what to do.

## Set it up (the owner, in the admin panel)
1. Open "Visitor numbers settings" in the menu.
2. Choose the counter and add its id:
   - Cloudflare: the site token, 32 letters and digits. In the Cloudflare dashboard, under Web Analytics, add
     the site; the token is in the code it shows. Copy only the token, not the code.
   - Google: the measurement id of the web data stream in Google Analytics. It starts with "G-".
3. Save. The counter is on the live pages at once. With "none", or without an id, nothing is counted or sent.

## Which one
- Cloudflare is the simple choice: it sets no cookies, and visitors see no question.
- Google shows more, but it sets cookies. So each visitor is asked first, in the language of the page, and
  nothing loads from Google before a yes. The answer is kept in the visitor's browser, and a button at the
  end of every page changes it. Only visitors who say yes are counted, so the numbers are lower than the real ones.

## Good to know
- The numbers are in the Cloudflare or Google account of the owner, not in this site.
- Only live pages count visits: never the admin panel or a preview.
- The privacy page must name the service in use. Offer to draft that text. The owner checks it: you give no
  legal advice.
- Never ask the owner for a password or an API key: neither is needed here.
`,
};
