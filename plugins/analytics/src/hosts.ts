// Every host this app uses. The page CSP opens exactly these, and only on sites that install the app.

export const CLOUDFLARE = {
  script: "static.cloudflareinsights.com",
  connect: ["cloudflareinsights.com"],
};

/** Google's script, and where it sends its numbers (visitors in the EU: the `region1` host). */
export const GOOGLE = {
  script: "www.googletagmanager.com",
  connect: ["www.google-analytics.com", "region1.google-analytics.com"],
};
