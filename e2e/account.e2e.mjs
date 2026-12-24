import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { after, before, test } from "node:test";
import { OWNER, startSite } from "./site.mjs";

const NEW_PASSWORD = "another long owner password";
let env;
before(async () => {
  env = await startSite();
  await env.signedInSite();
  await env.page.goto(`${env.origin}/admin/`);
});
after(() => env?.close());

const button = (name) => env.page.getByRole("button", { name, exact: true });

/** The code an authenticator app shows now for this base32 key (RFC 6238). */
function appCode(key) {
  const bits = [...key].map((c) =>
    "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567".indexOf(c).toString(2).padStart(5, "0"),
  );
  const secret = Buffer.from(
    bits
      .join("")
      .match(/.{8}/g)
      .map((byte) => Number.parseInt(byte, 2)),
  );
  const step = Buffer.alloc(8);
  step.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30_000)));
  const mac = createHmac("sha1", secret).update(step).digest();
  const number = (mac.readUInt32BE(mac[19] & 15) & 0x7fffffff) % 1_000_000;
  return String(number).padStart(6, "0");
}

async function signIn(password) {
  const { page } = env;
  await page.getByLabel("Email or username").fill(OWNER.username);
  await page.getByLabel("Password").fill(password);
  await button("Sign in").click();
}

test("a person changes their name and password in My account", async () => {
  const { page } = env;
  await page.getByRole("button", { name: /Account menu/ }).click();
  await page.getByRole("link", { name: "My account" }).click();
  await page.getByLabel("Name on your posts").fill("The Owner");
  await button("Save your name").click();
  await page.getByText("Saved.").waitFor();
  await page.getByLabel("Your password now").fill("not my password");
  await page.getByLabel("New password").fill(NEW_PASSWORD);
  await button("Change the password").click();
  await page.getByText("Wrong password").waitFor();
  await page.getByLabel("Your password now").fill(OWNER.password);
  await button("Change the password").click();
  await page.getByText("Your password is changed.").waitFor();
  assert.equal((await env.api("GET", "auth/account")).displayName, "The Owner");
});

test("an authenticator app is asked for at sign-in, and a wrong code signs nobody out", async () => {
  const { page } = env;
  await button("Set up an app").click();
  const secret = await page.locator("pw-authenticator-app code").textContent();
  const [backup] = await page
    .getByRole("list", { name: "Backup codes" })
    .getByRole("listitem")
    .allTextContents();
  await page.getByLabel("3. Type the code the app shows").fill("000000");
  await button("Turn it on").click();
  await page.getByRole("alert").waitFor();
  await page.getByLabel("3. Type the code the app shows").fill(appCode(secret));
  await button("Turn it on").click();
  await page.getByText("On: after your password").waitFor();

  await button("Sign out everywhere").click();
  await button("Yes, sign out everywhere").click();
  await signIn(NEW_PASSWORD);
  await page.getByLabel("Authenticator or backup code").fill(backup);
  await button("Sign in with code").click();
  await page.getByRole("button", { name: `Account menu: ${OWNER.username}` }).waitFor();
});

test("a passkey is added, works as the second step, and is removed with the password", async () => {
  const { page } = env;
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("WebAuthn.enable");
  const options = { protocol: "ctap2", transport: "internal", hasResidentKey: true };
  await cdp.send("WebAuthn.addVirtualAuthenticator", {
    options: { ...options, hasUserVerification: true, isUserVerified: true },
  });
  await page.getByRole("button", { name: /Account menu/ }).click();
  await page.getByRole("link", { name: "My account" }).click();
  await page.getByLabel("Name of the new passkey").fill("My laptop");
  await button("Add a passkey").click();
  await button("Remove My laptop").waitFor();

  await page.getByRole("button", { name: /Account menu/ }).click();
  await button("Sign out").click();
  await signIn(NEW_PASSWORD);
  await button("Use a passkey").click();
  await page.getByRole("button", { name: `Account menu: ${OWNER.username}` }).waitFor();

  await page.getByRole("button", { name: /Account menu/ }).click();
  await page.getByRole("link", { name: "My account" }).click();
  await button("Remove My laptop").click();
  await page.getByLabel("Your password", { exact: true }).fill(NEW_PASSWORD);
  await button("Yes, remove it").click();
  await page.getByText("Remove “My laptop”?").waitFor({ state: "detached" });
  assert.deepEqual((await env.api("GET", "auth/account")).passkeys, []);
});

test("a session that ended meanwhile sends the person to sign in", async () => {
  const { page } = env;
  await page.context().clearCookies();
  await button("Make new codes").click();
  await page.getByRole("heading", { name: "Sign in" }).waitFor();
});
