# 0020 Password hash cost and limits on guessing

- Status: proposed
- Date: 2026-12-19

## Context

Password hashes are peppered PBKDF2-SHA-256 (ADR 0012, ADR 0018). A security review found two
weak spots. The cost was 20,000 iterations, chosen for the free Worker plan. And five wrong
passwords locked an account for 15 minutes: anyone who knows the owner's username could keep
the owner out for as long as they liked. The lock was also checked before the count was saved,
so parallel guesses could all get through before it.

CPU budget: a request on the free Worker plan gets at most 10 ms CPU. Measured in local
workerd, peppered PBKDF2-SHA-256 costs about 0.1 ms CPU per 1,000 iterations: 20,000 ≈ 2 ms,
30,000 ≈ 3 ms, 50,000 ≈ 5.5 ms p50 per hash (p95 up to about 8 ms at 50,000). Some requests run
two hashes: a password change (current + new) and a sign-in that upgrades an older hash.

## Options

1. Keep 20,000 iterations and the hard lock: cheap, but lets a stranger lock out the owner.
2. 50,000 iterations: one hash fits, two hashes plus the rest of the request do not.
3. 30,000 iterations, a short growing delay per account and a count per network.

## Decision

Option 3.

- **Cost.** `PASSWORD_ITERATIONS = 30_000`: two hashes (about 6–7 ms) plus the request still fit
  in 10 ms. Each stored hash names its own count; a correct sign-in with another count stores a
  new hash, so every account moves to a new count at its next sign-in. Counts read from the
  database outside 10,000–100,000 are a failed sign-in.
- **Per account.** The first 5 tries since the last success are free. Each further try must wait
  1, 2, 4, 8, 15, 30, then 60 seconds; never longer. The try is reserved before the hash with
  one guarded `UPDATE … SET failed_attempts = failed_attempts + 1 WHERE locked_until IS NULL OR
  locked_until <= now RETURNING`, so parallel guesses cannot pass before the count lands. A
  success resets the count. A try during the wait gets the same answer as a wrong password, so
  the wait never tells a stranger that an account exists. The 5th wrong try writes
  `auth.login_delayed` to the audit log.
- **Per network.** 30 failed password sign-ins from one IP (IPv6: its /64) in an hour stop
  password sign-in from that network until the hour ends (`login_failures`, keyed hash of the
  IP, migration `0001_login_failures`). This is what slows a patient guesser; the owner on
  another network is not affected.
- **TOTP** keeps its lock (5 wrong codes, 15 minutes): it is only reachable after the password,
  so a stranger cannot use it to lock the owner out. Its tries are reserved first too.

## Consequences

- Remaining risk: a guesser with many networks can still try about one password a minute per
  account. The pepper keeps a stolen database alone from being attacked offline, but a stolen
  database plus the server secret is attacked at 30,000 iterations, below current advice for
  PBKDF2-SHA-256. Long passwords, the captcha and the optional second factor carry the rest.
- A real CPU measurement on the target platform must confirm the numbers before v1.0; if the
  budget allows more, raise the count (old hashes upgrade on their own).
- Sign-in now takes the caller's IP (`loginWithPassword({ login, password, ip })`).
