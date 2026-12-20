import assert from "node:assert/strict";
import { createHash, randomBytes } from "node:crypto";
import { after, before, test } from "node:test";
import { OWNER, startSite } from "./site.mjs";

const CALLBACK = "http://localhost:9/callback";
let env;
let clientId;
before(async () => {
  env = await startSite();
  await env.signedInSite();
  const res = await env.page.request.post(`${env.origin}/oauth/register`, {
    data: { client_name: "Test assistant", redirect_uris: [CALLBACK] },
  });
  clientId = (await res.json()).client_id;
  // The AI app's own page: answered here, so the browser never leaves the test.
  await env.page.route(`${CALLBACK}*`, (route) => route.fulfill({ body: "<h1>Back in the app</h1>" }));
});
after(() => env?.close());

/** The address an AI app sends the person to, with a PKCE challenge and a state. */
function authorizeUrl(state) {
  const challenge = createHash("sha256").update(randomBytes(32).toString("base64url")).digest("base64url");
  const query = new URLSearchParams({
    response_type: "code",
    client_id: clientId,
    redirect_uri: CALLBACK,
    code_challenge: challenge,
    code_challenge_method: "S256",
    state,
  });
  return `${env.origin}/oauth/authorize?${query}`;
}

test("a signed-out person signs in, comes back to the request and allows the app", async () => {
  const { page } = env;
  await env.api("POST", "auth/logout");
  await page.goto(authorizeUrl("first"));
  await page.getByRole("heading", { name: "Sign in" }).waitFor();
  await page.getByLabel("Username or email").fill(OWNER.username);
  await page.getByLabel("Password").fill(OWNER.password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.getByRole("heading", { name: "Connect an AI app" }).waitFor();
  await page.getByText("Test assistant").waitFor();
  await page.getByRole("button", { name: "Allow" }).click();
  await page.getByRole("heading", { name: "Back in the app" }).waitFor();
  const answer = new URL(page.url()).searchParams;
  assert.equal(answer.get("state"), "first");
  assert.ok(answer.get("code"));
});

test("Cancel sends the refusal back to the app", async () => {
  const { page } = env;
  await page.goto(authorizeUrl("second"));
  await page.getByRole("button", { name: "Cancel" }).click();
  await page.getByRole("heading", { name: "Back in the app" }).waitFor();
  const answer = new URL(page.url()).searchParams;
  assert.equal(answer.get("error"), "access_denied");
  assert.equal(answer.get("code"), null);
});

test("a request the server refuses connects nothing", async () => {
  const { page } = env;
  await page.goto(`${env.origin}/admin/oauth/authorize?client_id=forged`);
  await page.getByText("Nothing was connected.").waitFor();
});
