# Center Mass Strength — Marketing Site Journey

> The marketing site for CMS (www.cmstrength.fit) — a static site that converts serious
> lifters into app/beta users. The "loud outside" front door to the quiet, capable app.

> **Scope:** This journey covers the MARKETING SITE repo (`cmstrength-marketing`).
> The CMS app/product (the adaptive programming engine, `app.cmstrength.fit`) has its
> OWN journey in the `cms-completenew` repo. Keep them separate — engine decisions there,
> content/SEO/web-presence decisions here.

---

## Current State
> Updated: 2026-12-22

- **2026-12-22 keep-alive (PR, not live):** daily Vercel Cron `GET /api/keep-alive` pings both Free-plan Supabase projects so they do not auto-pause. Endpoint and cron are on branch `cursor/vercel-keep-alive-cron-8a50`; production still needs the PR merged. Env vars `CMS_SUPABASE_URL`, `CMS_SUPABASE_ANON_KEY`, `WIZEMEALS_SUPABASE_URL`, and `WIZEMEALS_SUPABASE_ANON_KEY` are already set on the Vercel project.
- **2026-12-02 blog publish:** "Powerlifting and Hypertrophy Program" guide live (55 posts), Programming & Periodization silo, full publish checklist + silo links in commit 7d57c86560.
- **2026-11-06 silo repair:** link audit of all 54 posts found the Oct 3 weave intact on pre-Oct-3 posts but drift on the 17 published since (5 orphans, 12 spokes missing their pillar link, 11 index cards appended to the wrong group). 36 in-body links added across 18 posts and the cards re-homed; back to 0 orphans, every spoke links its pillar, all 6 pillars link every spoke (32f0ae9).
- **2026-10-04 TDEE calculator:** `/tools/tdee-calculator` built (own code) and linked from every footer, the tools index, both sitemaps and the TDEE post. Squat-guide JSON-LD comma fixed (GSC structured-data email); Validate fix pending in GSC.
- **2026-10-03 follow-up:** WizeMeals links removed (Hard Rule wins), 30 titles cut to 60 chars, homepage `#guides` block lists the 6 newest posts (AGENTS.md publish step 4).
- **2026-10-03 silo pass:** every pillar links all its spokes, every spoke links its pillar and a sibling, no orphans, no internal links to redirects (PR #4, live).
- **2026-09-26 SEO audit:** tools, not blog posts, carry all rankings. Sitemaps synced (both 49 URLs), DOTS retitle and 1RM expansion live; publishes now update both sitemaps. Next: the calculator build-out in the Session Log.
- **Since 8/28 (Muse, publish-direct from 9/16):** the "Fueling the Work" series F1–F8 and the K1 meet-prep
  cornerstone are live; GA4 `G-5V676F7J2E` site-wide (9/23); Pinterest verification + pin images. Agent rules
  now live in [AGENTS.md](AGENTS.md). _Bullets below are from 8/28 and may be dated (post counts, pillar sizes)._

- **Phase / Stage:** Live at www.cmstrength.fit (Vercel, static HTML, main = production).
  Subscription funnel GO-LIVE complete: homepage reads as a paid product (14-day
  trial + $20/mo · $200/yr), zero beta copy site-wide, all CTAs → app signup.
  Blog is a real silo; SEO infra documented; GSC shows 15 indexed pages.
- **What's live:** Marketing site ("Rugged Pro" spec — true-black bg, ember accent;
  blog uses warmer charcoal/ember built on cms.css). Blog at `/blog` with 11 posts organized
  as an editorial index (featured pillar + grouped sections: Masters / Programming / Fueling).
  `docs/SEO.md` is the SEO source of truth. GSC uses the Domain property. `robots.txt`
  points to fresh `sitemap-2026.xml` (new URL used to bypass GSC's cached per-URL failures).
- **DNS (2026-08-28):** Migrated the domain OFF Vercel nameservers to Namecheap BasicDNS —
  CMS was the only portfolio site on Vercel DNS and the only sitemap-fetch failure.
  Full zone rebuilt and verified live: CNAME www + app → Vercel edge, apex A → 307 → www,
  MX (ImprovMX @ + SES `send`), SPF, google-site-verification, Resend DKIM, CAA ×3.
- **What's in progress:** GSC's Sitemaps report has NEVER downloaded any sitemap for this
  host (lastDownloaded None since 7/30, every URL/property permutation). New theory: the
  failure is host-keyed (WizeMeals' blog sitemap works because it lives on a separate host,
  `blog.wizemeals.com`). Plan: serve the sitemap from fresh subdomain `sitemap.cmstrength.fit`
  (already bound to the marketing project on Vercel) and submit that URL to the Domain property.
- **What's next:** Add CNAME `sitemap` → `cname.vercel-dns-017.com.` at Namecheap; verify
  `sitemap.cmstrength.fit/sitemap-2026.xml` serves 200; submit it in GSC; watch `lastDownloaded`.
- **Biggest open question:** whether Google's sitemap-fetch pipeline is permanently poisoned
  per-host for cmstrength.fit — the subdomain test is the last cheap experiment.

---

## The Story So Far

The marketing site is the "loud outside" of CMS — its job is to rank for high-intent
powerlifting/programming searches and convert serious lifters (heavy masters/40+ skew) into
beta/app users. It is a separate concern from the app (`cms-completenew`) and from the
portfolio's hub authority site, IronAtForty.

It's a static HTML site on Vercel. Over time it grew a real blog silo — hand-built posts in
CMS's training-science voice, organized around a CMS-native taxonomy (Masters Track /
Programming & Periodization / Fueling the Work) deliberately structured so it does NOT mirror
IronAtForty's pillar-chip layout (avoid near-replica sibling sites). The blog index is an
editorial layout: a featured "masters pillar" hero card + grouped sections.

In the portfolio, CMS is a **pure product site**: it never links to its sibling products
(IronAtForty the hub links DOWN to CMS, never the reverse; CMS and WizeMeals never link each
other). CMS's outbound links go only to genuine authority (PubMed/.gov/.edu) or its own app —
which also makes its content more credible on health-adjacent topics.

---

## Decisions Log

| Decision | Why | Date | Status |
|----------|-----|------|--------|
| Marketing site is a SEPARATE repo/journey from the app | Content/SEO decisions ≠ engine decisions; mixing them pollutes both logs | 2026-06-15 | Locked |
| CMS is a "pure product site" — no sibling-product links | Two "independent" properties associating is a footprint; the IAF hub does the cross-linking | 2026-06-15 | Locked |
| Outbound links: authority-only (PubMed/.gov/.edu) or own app | Builds E-E-A-T/credibility; never competitors or sibling products | 2026-06-15 | Locked |
| Blog index = editorial layout (featured + grouped), NOT IAF's filter-chip grid | Sibling sites must not look like near-replicas of each other | 2026-06-15 | Locked |
| CMS-native blog taxonomy (Masters / Programming / Fueling) | Zero overlap with IAF's pillar names — another differentiation layer | 2026-06-15 | Locked |
| www is the canonical host; bare domain 301s to www | Single canonical version; all sitemap `<loc>` + canonicals use www | 2026-06-15 | Locked |
| GSC: use a DNS-verified **Domain** property, not bare URL-prefix | Site lives on www; a bare-domain URL-prefix property can't fetch/verify across the host mismatch | 2026-06-15 | Locked |
| `sitemap.xml` is the sole physical sitemap; `/sitemap-main.xml` redirects to it | Prevents duplicate files from drifting while preserving the legacy URL | 2026-08-24 | Locked |
| Fresh sitemap URL `sitemap-2026.xml` replaces the poisoned `sitemap.xml` in robots.txt | GSC caches per-URL fetch failures; a new URL gets a clean slate | 2026-08-28 | Locked |
| Migrate DNS from Vercel nameservers → Namecheap BasicDNS | CMS was the ONLY portfolio site on Vercel DNS and the ONLY sitemap-fetch failure (100% correlation); new URL-prefix property proved network-level "Couldn't fetch" | 2026-08-28 | Locked |
| Serve the sitemap from fresh subdomain `sitemap.cmstrength.fit` | WizeMeals' blog sitemap works because it lives on a separate host; failure appears host-keyed, not file/config-keyed | 2026-08-28 | Testing |
| Apex → www stays 307 (Vercel binding, survives DNS move) | Matches approved WizeMeals apex behavior; 301 was never the blocker | 2026-08-28 | Locked |
| One shipping rule across all repos (AGENTS.md); publish-direct approval covers posts only | Cloud agents (Muse) couldn't see rules kept in CLAUDE.md / `../` files; the local backup pushes any commit on `main`, so "commit but don't push" rules silently shipped | 2026-09-25 | Locked |
| Every publish adds its `<loc>` to BOTH `sitemap.xml` and `sitemap-2026.xml` | robots.txt serves sitemap-2026; checklist naming only sitemap.xml left 14 URLs out of the served sitemap | 2026-09-26 | Locked |
| CMS never links to sibling products; SEO.md §2 re-tightened to match the Hard Rule | The Sept 16 relaxation in SEO.md contradicted the Hard Rules; one rule, CMS stays a pure product site | 2026-10-03 | Locked |
| Daily Vercel Cron keep-alive on the marketing project pings both Free-plan Supabase projects | Free-plan projects auto-pause without periodic REST traffic; one daily GET is enough and stays on this static host | 2026-12-22 | Locked |

---

## Open Questions

- [ ] Decide whether the homepage should canonicalize www vs non-www at the Vercel
  domain level (already redirects; just confirm www is set primary).

---

## Session Log

### 2026-12-22 — Daily Supabase keep-alive cron (1cff4e8)
**Did:** Added `api/keep-alive.js` (`GET /api/keep-alive`) on this static Vercel project (no Next.js; root `api/` convention). The handler reads the four Supabase env vars, GETs `/rest/v1/keep_alive?select=*&limit=1` on each project with `apikey` and `Authorization: Bearer`, and returns 200 `{ ok: true, results, timestamp }` only when both succeed. Missing env or either failure returns 500 with status/error info and never echoes keys. Merged a daily cron into existing `vercel.json` at `"0 12 * * *"` targeting `/api/keep-alive` (`trailingSlash` is false). Verified with `node --check`, a local handler test (success, missing env, partial failure, thrown fetch, no key leakage), JSON parse of `vercel.json`, and `scripts/check-blog-cta-leftovers.sh`.
**Decided:** Keep-alive lives on the marketing Vercel project as a daily cron (Decisions Log).
**Killed:** —
**Deferred:** Merge to `main` so the production cron actually runs; confirm `/api/keep-alive` returns 200 after deploy.
**State after:** Branch ready for review; production unchanged until merge.
**Next:** Review and merge the PR, then confirm the production cron and a 200 from `/api/keep-alive`.

### 2026-12-02 — Published Powerlifting and Hypertrophy Program guide (7d57c86560)
**Did:** Wednesday blog publish from the OpenSEO saved-keyword queue: "powerlifting and hypertrophy program" (vol 50, KD 0), the highest-volume keyword with no dedicated post. Higher-volume candidates were already targeted by existing posts (peaking by the meet-prep pillar's keywords, "how to program powerlifting" by powerlifting-program-guide), so this was the top clean gap; 3+ unused keywords remain (Candito, GZCL), no refill research needed. New post `public/blog/powerlifting-and-hypertrophy-program.html` (3,241 words, Rugged Pro voice, 4 verified citations: Schoenfeld 2014, Morton 2016, Schoenfeld 2017, Williams 2017) with generated hero image, filed in Programming & Periodization. Publish commit carried the full AGENTS.md checklist plus the silo step: card in the Programming section of blog.html (18 → 19 ARTICLES), in-body pillar link to the periodization guide, lateral links to bodybuilding-vs-powerlifting and submaximal-training, back-link added to the pillar's Hypertrophy/Accumulation section, loc in both sitemaps (80 URLs, identical sets, /signup kept), homepage #guides card at front with the oldest (powerlifting-autoregulation) removed. CTA-leftover check passed; JSON-LD parses. Content Calendar event created for Thu 2026-12-03 09:00 ET ("CMS X | Powerlifting and Hypertrophy").
**Decided:** Nothing new — standing publish-direct approval (2026-09-16) covers posts.
**Killed:** —
**Deferred:** Indexing request for the new URL (GSC URL Inspection, manual).
**State after:** 55 blog posts live (54 + 1); silo intact: new spoke links pillar + 2 siblings, pillar links back, no orphans.
**Next:** Wednesday cadence continues; next clean queue picks are the Candito and GZCL program keywords.

### 2026-11-06 — Silo interlinking repair: 36 links, index regrouped (32f0ae9) (Muse)
**Did:** Full link-graph audit of all 54 live posts (article body + KEEP READING silo block) against INTERNAL_LINKING.md. The Oct 3 weave still holds on the 37 pre-Oct-3 posts; all drift sits in the 17 posts published since: 5 orphans (deadlift-program, intermediate-powerlifting-program, over-40-strength-training, powerlifting-vs-weightlifting, smolov-squat-program), 12 spokes with no link to their pillar, the periodization pillar linking only 3 of 12 spokes and meet-prep 4 of 9, and 11 blog-index cards appended to Meet Prep & The Big Three regardless of topic (count label stuck at "05 ARTICLES" while holding 21 cards). Fix shipped in 32f0ae9: 36 in-body insertions across 18 posts (19 spoke pillar/lateral fixes, 1 orphan fix from deadlift-form-guide, 16 pillar back-links) with anchors meeting the ~40-char rule, and the 11 cards re-homed on public/blog.html (After-40 12 cards, Programming & Periodization 13, Meet Prep 10 with a corrected label). Verified on the merged link graph before pushing and live after: 0 orphans, 0 spokes missing a pillar link, 6 of 6 pillars linking every spoke, trial CTA still exactly one per post.
**Decided:** Nothing new — INTERNAL_LINKING.md already specified all of it; the gap was execution at publish time, not policy.
**Killed:** —
**Deferred:** 160 of 260 pre-existing body anchors sit under the ~40-char aim (bare-title style); left untouched and flagged for a future pass. Home group for bodybuilding-vs-powerlifting and powerlifting-vs-weightlifting stays Programming & Periodization (the audit's tentative grouping) pending Jeff's call.
**State after:** Live on main; the silo is whole again at 54 posts.
**Next:** Publishes must put the index card in its home group and add the pillar + lateral links in the publish commit itself, so this drift cannot recur.

> Appended after every working session. Most recent first.

### 2026-10-04 — TDEE calculator built and linked site-wide; squat-guide JSON-LD fixed (34b3be8, 05a0bdb) (Claude)
**Did:** GSC emailed "Unparsable structured data" for cmstrength.fit. Cause: a missing comma after `"keywords"` in the Article JSON-LD of `barbell-squat-guide` and `belt-squat-guide`; fixed in 34b3be8 and every JSON-LD block on the site (96 now) parses. Jeff asked for a TDEE calculator in the footer's Tools list, so built `/tools/tdee-calculator` (05a0bdb): Mifflin-St Jeor, Katch-McArdle when body fat is entered, five activity levels, lb/in and kg/cm, maintenance plus 300-500 deficit and 200-300 surplus targets matching the TDEE post, WebApplication + FAQ JSON-LD, three PubMed references. Linked from the Tools footer on all 53 pages, the `/tools` index, both sitemaps (same 54 URLs), and twice from `blog/tdee-for-lifters` (which now has a newer lastmod). Math checked by hand and in the browser; no WizeMeals code or links used.
**Decided:** Nothing new. The calculator is our own build, so the 2026-10-03 no-sibling-links rule holds.
**Killed:** The idea of copying the WizeMeals calculator; it was rebuilt from the 1RM tool template instead.
**Deferred:** A JSON-LD check in the publish checklist so a bad comma cannot ship again; internal links to the calculator from the other fueling posts.
**State after:** Committed locally; push pending Jeff's go-ahead. In GSC, click Validate fix on the structured data issue once the squat-guide fix is live.
**Next:** Push, confirm Vercel READY and `/tools/tdee-calculator` returns 200, request indexing for it, then check DataForSEO for "tdee calculator" volume against the next tool to build.

> Older sessions archived in [JOURNEY_ARCHIVE.md](JOURNEY_ARCHIVE.md).

---

## Hard Rules

- **Never link to IronAtForty or WizeMeals.** CMS is a pure product site; only the IAF hub
  links across products. (Caught + removed a WizeMeals link Jun 15.)
- **Outbound links go to authority (PubMed/.gov/.edu) or CMS's own app only.** Never
  competitors, never sibling products, never commercial.
- **www is canonical.** All sitemap `<loc>` and canonical tags use `https://www.cmstrength.fit/`.
- **GSC = Domain property** for `cmstrength.fit` (not bare URL-prefix).
- **Blog stays distinct from IronAtForty's structure** — no near-replica layouts.
- **This repo ≠ the app.** App engine decisions live in `cms-completenew/JOURNEY.md`.
- **Publish-direct covers blog posts only** (Jeff, 2026-09-16). Tracking tags, site-wide code, and SEO/link-policy
  docs need Jeff's OK. Shipping and journal rules: [AGENTS.md](AGENTS.md).
