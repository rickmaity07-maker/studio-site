# rira.build (studio-site) – Security, Quality & Performance Audit

**Date:** 2026-11-15 · **Branch:** `pricing-page` (already merged into `main` as PR #5) · **Stack:** Next.js 15.5.29, React 19, Prisma 6, Neon Postgres, Vercel, Android app · **Live:** rickbuild.vercel.app

## Summary

| Area | Before | After |
|---|---|---|
| Production dependency vulnerabilities | 0 | 0 |
| Email abuse via the request form | **open** (see 1) | fixed, covered by a test |
| Lint | **not running** (no ESLint config; `next lint` stopped to ask how to set it up) | ESLint 9 + `eslint-config-next`, 0 errors, 0 warnings |
| TypeScript | 6 errors from a stale build folder | 0 |
| Unit tests | 75 | **81**, all passing |
| CI | none | GitHub Actions (audit, typecheck, lint, tests, build) |
| Build | – | passes without a database |

## Findings fixed

1. **The request form could send your Gmail's mail to anyone (medium).** The confirmation email went to `` `${lead.name} <${lead.email}>` ``, and the name is free text, so a name like `x <a@example.org>, b@example.org` turned one recipient into a list. Anyone could send the "Got your request" email from your Gmail to any addresses, at 5 per hour per IP, harming the account's reputation. The owner alert's Reply-To had the same flaw. Both now use nodemailer address objects (`{ name, address }`), which quote the name. The email check also refuses `< > , ; : " ( ) [ ] \`. Tests: `notify.test.ts` sends the attack through nodemailer and checks that only the real address receives it; `lead-schema.test.ts` refuses address lists.
2. **The admin password check accepted any password length and didn't strictly check the stored hash (low).** `verifyPassword` now refuses passwords over 256 characters (so a huge one can't tie up the server) and accepts only a well-formed `scrypt$<32 hex>$<128 hex>`. Before, an empty or non-hex part decoded to a 0-byte key that a 0-byte derived key would match. It also never throws now. Covered in `password.test.ts`.
3. **Lint never ran.** Added `eslint.config.mjs` (Next core-web-vitals + TypeScript rules; `const { id, ...rest }` is allowed for dropping fields), set the `lint` script to `eslint .` (`next lint` is deprecated), and removed an unused state setter in `DemoFrame.tsx`.
4. **Typecheck failed on a stale build.** `.next-prod/` (563 MB, git-ignored) was built before the project moved to `completed\`, and its generated types pointed at the old path. It's deleted; `next build` recreates it. New scripts: `typecheck` and `audit`.
5. **No CI.** Added `.github/workflows/ci.yml` (Node 24) for `main`, `pricing-page` and pull requests.

## Checked, already fine

- Every admin API route goes through `requireAdmin()`, which checks the signed session **and** that the account still exists with the same password, so a reset signs everyone out.
- JWT session (HS256, `SESSION_SECRET` of at least 32 characters required, httpOnly, SameSite=Lax, 7 days).
- Login: Postgres rate limit (10 per 15 minutes per hashed IP), and the same time is spent for unknown emails.
- Request form: honeypot, validation, 5 per hour per IP, HTML escaped in both emails.
- Uploads: admin only, PNG/JPG/WebP/AVIF, at most 4 MB; images are served with `nosniff`.
- Security headers on every page: CSP, HSTS with preload, `X-Frame-Options: DENY`, nosniff, Referrer-Policy, Permissions-Policy, COOP. The live site sends them.

## Browser suite (Playwright), 2026-11-15

Run against a throwaway local Postgres (PGlite socket server) instead of Neon, with email off: **73/73 pass**.

- Two tests were out of date, not the site: the header nav now reads Work / Sectors / Features / Pricing ("Process" moved to the footer), and the Process section plays its stages on scroll with the full list kept for screen readers. Both tests now check the current design.
- To repeat it locally: `npx pglite-server --db=memory:// --port=5544 --max-connections=20`, then set `TEST_DATABASE_URL=postgresql://postgres:postgres@127.0.0.1:5544/studio_site_test?sslmode=disable&connection_limit=5&pgbouncer=true` and `TEST_DATABASE_URL_UNPOOLED` to the same URL without `&pgbouncer=true`. PGlite shares one backend, so the app connection must not use prepared statements.

## Known remaining items (by choice)

- The CSP allows `'unsafe-inline'` scripts (plus `vercel.live`) because the pages are static. A nonce would make every page render per request.
- scrypt uses Node's default cost (N=16384), below OWASP's current advice (N=2^17). Since there's only one admin account and logins are rate-limited, it's acceptable; raising it needs a new hash format with a rehash on login, as Bar-05 does.
- `clientIp` trusts the first `x-forwarded-for` value. On Vercel that's safe, because Vercel sets the header; on another host it could be spoofed.

## Status

Committed, merged into `main` and live (rickbuild.vercel.app). Nothing left to do.
