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
  await page.getByLabel("Name", { exact: true }).fill("The Owner");
  await button("Save name").click();
  await page.getByText("Name saved.").waitFor();
  await page.getByLabel("Current password").fill("not my password");
  await page.getByLabel("New password", { exact: true }).fill(NEW_PASSWORD);
  await button("Change password").click();
  await page.getByText("Wrong password").waitFor();
  await page.getByLabel("Current password").fill(OWNER.password);
  await button("Change password").click();
  await page.getByText("Password changed.").waitFor();
  assert.equal((await env.api("GET", "auth/account")).displayName, "The Owner");
});

test("an authenticator app is asked for at sign-in, and a wrong code signs nobody out", async () => {
  const { page } = env;
  await button("Set up TOTP").click();
  const secret = await page.locator("pw-authenticator-app code").textContent();
  const [backup] = await page
    .getByRole("list", { name: "Backup codes" })
    .getByRole("listitem")
    .allTextContents();
  await page.getByLabel("Code", { exact: true }).fill("000000");
  await button("Confirm").click();
  await page.getByRole("alert").waitFor();
  await page.getByLabel("Code", { exact: true }).fill(appCode(secret));
  await button("Confirm").click();
  await page.getByText("TOTP is on").waitFor();

  await button("Sign out everywhere").click();
  await page.getByRole("dialog").getByRole("button", { name: "Sign out" }).click();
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
  await page.getByLabel("Passkey name").fill("My laptop");
  await button("Add passkey").click();
  await page.getByRole("cell", { name: "My laptop" }).waitFor();

  await page.getByRole("button", { name: /Account menu/ }).click();
  await button("Sign out").click();
  await signIn(NEW_PASSWORD);
  await button("Use a passkey").click();
  await page.getByRole("button", { name: `Account menu: ${OWNER.username}` }).waitFor();

  await page.getByRole("button", { name: /Account menu/ }).click();
  await page.getByRole("link", { name: "My account" }).click();
  await page.getByLabel("Your password", { exact: true }).fill(NEW_PASSWORD);
  await button("Remove passkey “My laptop”").click();
  await page.getByRole("dialog").getByRole("button", { name: "Remove" }).click();
  await page.getByText("Passkey removed.").waitFor();
  assert.deepEqual((await env.api("GET", "auth/account")).passkeys, []);
});

test("a session that ended meanwhile sends the person to sign in", async () => {
  const { page } = env;
  await page.context().clearCookies();
  await button("Make new codes").click();
  await page.getByRole("heading", { name: "Sign in" }).waitFor();
});
