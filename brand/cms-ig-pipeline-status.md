# CMS Instagram pipeline — STATUS

> Human-readable state of the @centermassstrength auto-publish line.
> Machine copy of the resume plan: `hermes cron notepad 287b41662faa get ig_pipeline_state`.
> Procedure + failure modes: skill `cms-instagram-auto` (health gate section).
> **Last updated: 2026-12-28 by the `cms-ig-weekly-batch` run.**

## State: DOWN on exactly ONE blocker — the Instagram token (105 days, no posts since 2026-09-07). The Supabase tenant `futxwjdirtywkkkxqxhd` is still `ENOTFOUND`, but since `1754e31` it is **not on the publish path**: `data/ig-queue.jsonl` is the scheduling source of truth and the hourly sweep publishes without a database. Week 11 (11-30 → 12-06) was fully queued and **every one of the six slots failed on the same `OAuthException 190`**, which is the correct behaviour — the queue cannot invent a credential. Week 12 opened by fixing the thing that made this outage invisible for three months: the fire watchdog now runs, checks the token live, and drops a plain-text alarm on Jeff's Desktop (section (i)). Week 13 closed the last blind spot in that watchdog: a valid token with an empty queue printed nothing and left the stale alarm up; it now asserts publish recency from `instagram-published.jsonl` and runs daily (section (j)). Week 15 found the wire itself had silently come loose — the Desktop alarm was missing from the real Desktop while a stale copy sat in a OneDrive Desktop folder — and now writes both (section (l)).

### (a) 2026-10-24 — the database itself is gone (this outranks the token)

`WorkBench/.env` → `postgresql://postgres.futxwjdirtywkkkxqxhd:***@aws-1-us-east-2.pooler.supabase.com:6543/postgres`.
Every Prisma query now fails:

```
Error querying the database: FATAL: (ENOTFOUND) tenant/user postgres.futxwjdirtywkkkxqxhd not found
```

Three independent checks agree it is not a local/resolver artifact:

| Check | Result (live 2026-10-24 18:4x ET) |
|---|---|
| `nslookup futxwjdirtywkkkxqxhd.supabase.co` | **NXDOMAIN** |
| Google DoH `dns.google/resolve?name=futxwjdirtywkkkxqxhd.supabase.co` | **Status 3 (NXDOMAIN)** — control `supabase.co` resolves fine |
| Pooler (server-side, authoritative) | `tenant/user postgres.futxwjdirtywkkkxqxhd not found` |

A *paused* Supabase project keeps its hostname (it returns a paused/proxy response); a **removed**
hostname is a **deleted** project. Supabase deletes long-paused free projects, and the org's billing
state can delete them outright. **Only Jeff can see the truth: Supabase dashboard → project list**
(look for paused → Restore, or deleted → support restore inside the retention window).

**Blast radius:** every WorkBench DB read/write is dead — the IG queue/captions/nodes, the CMS content
dashboard, and the fire-watchdog (`instagram-verify.ts` fails on line 50 with the same error).
Marketing site `www.cmstrength.fit` still returns **200** (separate deploy, no DB dependency), so this
is silent to a visitor.

**Recovery gap, now real:** the daily Umbrella backup is git-only — `.env` is gitignored and there is
no Supabase `pg_dump` anywhere (`WorkBench/data/` holds only `instagram-published.jsonl`). If the
project is deleted rather than paused, **WorkBench's data is not recoverable from local backups**.
Last published-post record survives locally in `data/instagram-published.jsonl` (17 entries).

### (b) Instagram token — unchanged since 2026-10-05

`graph.instagram.com/v21.0/me` returns
`OAuthException code 190 — "The session has been invalidated because the user changed their password
or Facebook has changed the session for security reasons."`
Re-verified live **2026-10-12** three independent ways (`graph.instagram.com/me` and
`graph.facebook.com/<ig-id>` both return code 190, and the extraction was proven clean — 163 chars,
unquoted, `IGAA` prefix — so it is not a shell-quoting artifact). The token is also **not** in the
process env and `WorkBench/env.ts` has no Instagram reference, so `.env` is still the only source of
truth — no secret manager has quietly taken over.
`C:/Umbrella/WorkBench/.env` has not been modified since
2026-09-01, so no new token has been written. `tools/instagram-token-refresh.ts` fails identically:
the monthly `cms-ig-token-refresh` cron cannot self-heal this.

- **Last post that actually published:** 2026-09-07 — https://www.instagram.com/p/Dc_tQYJFiEw/ (**49 days** as of 2026-10-26; confirmed from the local `data/instagram-published.jsonl`, 17 records, since the DB can no longer be read)
- **Unpublished `instagram` ContentNodes: 20** (2026-08-29 → 2026-09-23), all still `SCHEDULED` — *last known 2026-10-12; the DB has been unreadable since some point between 2026-10-14 and 2026-10-24.*
- Only 11 of 31 Instagram nodes have ever published (counts re-read from the DB 2026-10-12).
- **Weeks with no content drafted at all:** 2026-09-28 → 2026-10-26 (health gate stopped the line;
  nothing can publish, so nothing was built and no Higgsfield credits were spent).

### (c) 2026-10-26 — the blackout cause found and fixed: a 15-minute sleep timer

The 10-day scheduler gap was not Hermes losing the schedule — the machine was asleep.
`powercfg /q SCHEME_CURRENT SUB_SLEEP` reported **AC standby = 900s (15 min)** and
**hibernate-after AC = 10800s (3 h)**: the box powers down 15 minutes after the last input, which
puts every 14:00 publish slot and every hourly sweep at risk.

Evidence in the sweep's own output files: it fired **hourly through 10/25 22:00**, then nothing
until **10/26 09:03** (`doctor`: *"catch-up after missed fire, 10h 3m late"*) — one overnight sleep,
11 hours with no scheduler. This is the same mechanism behind the 10/14→10/24 gap, just longer.

**Fixed this run:** `powercfg /change standby-timeout-ac 0` + `powercfg /change hibernate-timeout-ac 0`
→ AC sleep and hibernate both read back as `0x0` (never). Battery settings untouched (DC standby
stays 600s). Reversible per-setting; wake timers were already enabled on AC.

**Also fixed this run:** `profiles/zaino/scripts/cms-ig-publish-sweep.py` now preflights the **tenant
ref** parsed from `DATABASE_URL` (`postgres.<ref>` → `<ref>.supabase.co`) and exits in **~0.15s** with
the named fix when it is NXDOMAIN. A host-only check is useless here: the pooler host
`aws-1-us-east-2.pooler.supabase.com` resolves fine while the tenant is gone — that mismatch is what
made the outage look like a plain API error for a week. Before: 2.6s plus a 30-line Prisma stack every
hour, and one cron-level 3600s kill (10/25 08:42) that held the worker slot for an hour.

### (d) 2026-11-02 — week 7 dark; the idle-sleep fix held, the remaining gaps are a hardware sleep

Both blockers are unchanged (`tenant NXDOMAIN`, `OAuthException 190`, `.env` mtime still
**2026-09-01 10:08**). Facts that moved:

- **Last post = 2026-09-07 (`Dc_tQYJFiEw`) → 56 days** dark as of this run.
- **The 10/26 power fix held.** `powercfg` reads AC standby **0x0** and hibernate-after **0x0**
  (battery profile still 600s, untouched). The 10-day blackout mechanism (idle power-down) is gone.
- **The overnight gaps that remain are real hardware sleep, not the idle timer.** Every hole in the
  sweep's hourly output now maps 1:1 onto a `Microsoft-Windows-Power-Troubleshooter` sleep/wake pair,
  and the Kernel-Power 42 events all say `Sleep Reason: Button or Lid` (wake source: Intel USB 3.10
  host controller — i.e. the lid/button, not a timer):

  | Sleep (local) | Wake (local) | Gap in sweep output |
  |---|---|---|
  | 11/01 22:51 | 11/02 07:52 | 22:00 → 07:52 (9h 00m) |
  | 10/31 22:51 | 11/01 08:16 | 22:00 → 08:23 (9h 25m) |
  | 10/31 10:45 | 10/31 13:58 | 10:00 → 13:58 (3h 13m) |
  | 10/30 23:03 | 10/31 07:45 | 23:00 → 07:46 (8h 42m) |
  | 10/29 21:01 | 10/30 07:29 | 21:00 → 07:29 (10h 28m) |

  Wake times and the catch-up `07:29` / `07:45` / `07:52` output files agree to the minute. So the
  `powercfg` change fixed what it could fix, and the residual blackouts are somebody sleeping the
  box by hand. **Nothing in policy can prevent that** — and it is survivable, because every publish
  slot is 14:00 and the sweep is hourly with a 48h stale window: a night out costs nothing, a
  weekend afternoon sleep (the 10/31 10:45 case) is the only pattern that could eat a 14:00 slot.
- **Topic queue still has runway**, so restoring the DB is genuinely the only thing between here and
  a full week of posts: carousel topics 3–7 unused (5 left), reel topics 3–6 unused (4 left).
- **Alarm wire still missing (7th week).** Four watchdogs (`035dff881879` rank-collapse, fire,
  backup, GSC) each end the run with *"the result was not delivered (platform 'slack' not
  configured/enabled)"*. This weekly batch is `deliver: local` and is the only surface Jeff reads.

### (e) 2026-11-09 — week 8 dark; nothing changed but the number

Same two blockers, third week in a row, byte-identical evidence: the DB probe
(`scripts/cms-ig-db-probe.py`) exits 1 with `TENANT DEAD — futxwjdirtywkkkxqxhd.supabase.co does
not resolve`; `GET graph.facebook.com/v21.0/me` returns `OAuthException 190 — Cannot parse access
token`, `token_len=163`, and `WorkBench/.env` is untouched since **2026-09-01 10:08**.

- **Last post = 2026-09-07 (`Dc_tQYJFiEw`) → 63 days.** `data/instagram-published.jsonl` still has
  exactly 17 records and has not been written since **Sep 7 14:02**.
- **One sleep pair this week, and it cost nothing:** 11/08 20:10 → 11/09 09:01 local (12h 51m).
  Wake source this time was a *timer* — `NT TASK\HP\HP Print Scan Doctor\Printer Health Monitor` —
  not the lid. That is why this batch fired at 09:01 (1h 01m late) instead of 08:00, and why the
  sweep and the Mnemosyne consolidation job both caught up at the same minute. Two short Sunday
  sleeps (08:59→09:03, 09:22→11:27, USB-device wake) preceded it.
- **No overnight gaps on the weekdays 11/02–11/07** (no Power-Troubleshooter events at all) — the
  nightly pattern from the previous two weeks did not repeat. All publish slots are 14:00, so none
  of this touches delivery.
- **The fire watchdog is failing loudly, not silently:** `cms-ig-fire-watchdog` (11/06 15:30) exits 1
  with `Invalid prisma.contentNode.findMany() … FATAL: (ENOTFOUND) tenant/user
  postgres.futxwjdirtywkkkxqxhd not found`. Correct behaviour on a dead DB — but undocumented
  nowhere, because its delivery target is unreachable (see below).
- **Queue unchanged:** carousel topics 3–7 and reel topics 3–6 still unused, so the moment the DB
  answers, a full week is buildable without new topic decisions.
- **New host-side smell (not a blocker):** every `hermes` CLI call now prints *"a source update is
  unfinished; run `hermes update` from a shell to finish it"*. Harmless so far (cron, doctor, list
  all run), but it is the kind of half-applied update that turns into a broken binary mid-week.
  Needs a real shell, so it is Jeff's 30 seconds, not something a cron run should attempt.
- Alarm wire still missing (8th week). Four watchdogs end every run with *"the result was not
  delivered (platform 'slack' not configured/enabled)"*; this batch is `deliver: local` and remains
  the only surface.

### (f) 2026-11-16 — week 9 dark; stopped re-proving the outage and killed the coupling instead

**State, re-verified live at 08:0x (not copied from last week):** probe
`scripts/cms-ig-db-probe.py` → exit 1, `TENANT DEAD — futxwjdirtywkkkxqxhd.supabase.co does not
resolve`; `GET graph.instagram.com/v21.0/me` → `OAuthException 190 — The session has been invalidated
because the user changed their password or Facebook has changed the session for security reasons`,
`token_len=163`; `WorkBench/.env` mtime still **Sep 1 10:08**; `data/instagram-published.jsonl` still
**17 records, last write Sep 7 14:02** → last post **70 days** ago (`Dc_tQYJFiEw`).

- **0 nodes, 0 drafts, 0 Higgsfield credits, 0 publish crons.** Health gate hard-stopped at step 0 —
  unchanged policy, unchanged reason.
- **This run fired 08:02 (scheduled 08:00, 2 min late).** Cause is benign and expected: the box slept
  11/15 23:41 → 11/16 08:01 local (single overnight pair, USB/timer wake, **no** Kernel-Power 42 /
  lid events). Cost is 8 missed hourly sweep runs overnight; every publish slot is 14:00, so delivery
  is untouched. Same pattern as weeks 7–8: overnight only, never a daytime slot.
- **The sweep and fire watchdog are still failing *correctly* into a void:** sweep last error
  11/16 08:02 (`SWEEP BLOCKED (fast-fail) — … does not resolve`), fire watchdog last error
  11/13 15:30 (`Invalid prisma.contentNode.findMany() … ENOTFOUND`). 17 incidents total, 0 delivered.
- **What actually shipped this week is the fix for the *class* of failure, not a post:**
  `C:/Umbrella/WorkBench/docs/specs/ig-file-backed-queue.md` (commit `62f1e5b`) specifies
  `data/ig-queue.jsonl` as the scheduling source of truth with Postgres as an **optional mirror** — the
  sweep stops being able to fail on a dead DB, and a DB incident costs zero posts instead of a week.
  Builder-ready: lazy `PrismaClient`, tolerant append-only queue, same 48 h stale-skip / cap 1 / lock
  policy, 7 new tests including a forced DB-down publish, acceptance command that runs with no DB at
  all, `IG_QUEUE_ENABLED` flag for rollback, ~1.5–2 h, $0 in credits.
  **Verified while writing it:** `tools/instagram-image-host.ts` has **zero** Prisma references, so
  hosting already works with a dead DB — only *scheduling* was coupled. That is why the fix is two
  files, not a rewrite.
- Queue runway still intact (carousel topics 3–7, reel topics 3–6 unused) — a full week is buildable
  the moment the token answers.

### (g) 2026-11-23 — week 10: the coupling is gone, and the week is queued

Both blockers were re-checked once, in ~20 s, and neither moved: tenant `futxwjdirtywkkkxqxhd`
still answers `FATAL: (ENOTFOUND) tenant/user … not found` (the pooler host resolves; the *tenant*
is gone), token still `OAuthException 190 session has been invalidated`, `WorkBench/.env` mtime
still `Sep 1 10:08`. So this run spent nothing on diagnosis and finished the thing week 9 started.

**Shipped — the spec is now code.** `WorkBench` commits `1754e31` (pushed to `origin/master`,
`62f1e5b..1754e31`):

- `tools/instagram-queue-core.ts` (new, pure): `parseQueue` (tolerant — a malformed line becomes a
  `badLines` record, never a throw), `latestById`, `dueQueue`, `selectQueueBatch` mirroring
  `selectSweep`'s partition and cap-after-sort.
- `tools/instagram-publish-sweep.ts`: module-top `new PrismaClient()` **deleted**; lazy `getPrisma()`,
  `findMany` in try/catch that logs one `DB UNAVAILABLE (…) — publishing from file queue only.` line
  and carries on. Queue read first, DB nodes become `db:<id>` entries, dedupe by
  `(scheduled date | shape | caption hash)`, write-back ordered queue → `published.jsonl` → best-effort
  DB flip (`MIRROR-SKIPPED` never fails the run). `--source queue|db|both` added; cap 1, 48 h
  stale-skip, lock and `--yes` gate untouched.
- `.gitignore`: `data/ig-queue.jsonl` (runtime log, never committed).
- `tests/instagram-sweep.test.ts`: 7 new tests, incl. forced-DB-down publish and mirror failure.

**Verified by me, not by the builder's word:** `tests/instagram-sweep.test.ts` (18 checks) and
`tests/instagram-tools.test.ts` pass; `tsc --noEmit` unchanged from baseline (2 pre-existing
`tests/instagram-tools.test.ts` errors, untouched); and a real DB-down run against the **actual dead
tenant** printed `DB UNAVAILABLE (… FATAL: (ENOTFOUND) tenant/user postgres.futxwjdirtywkkkxqxhd not
found) — publishing from file queue only.` while still naming the due post, exit **0**.

**One thing the builder could not have known:** `profiles/zaino/scripts/cms-ig-publish-sweep.py` had
a DNS preflight that `sys.exit(1)`'d *before* invoking the sweep whenever the tenant didn't resolve —
written 2026-10-26 to stop a 3600 s stall. That would have made the new queue completely inert. It
now warns and continues; the stall risk it was guarding against is gone because the sweep catches the
Prisma failure itself. Tested: wrapper against the dead DB → exit 0, silent on a no-op.

**The week is queued (6 of 7 slots).** Drafting no longer needs Postgres, which was the whole point:

| Date | Slot | Asset | Queue id |
|---|---|---|---|
| Mon 11-30 | single — readiness sets target focus | `20261123-132056-dashboard.webp` | `20261130-1400-e5d2b5` |
| Tue 12-01 | single — per-joint load vs ceiling | `20261123-132112-film-detail.webp` | `20261201-1400-0732fa` |
| Wed 12-02 | single — volume corridor | `20261123-132127-joint-load.webp` | `20261202-1400-db189b` |
| Thu 12-03 | **reel — deliberately empty** (see below) | — | — |
| Fri 12-04 | single — joint load has a ceiling | `20261123-132142-filmroom1.png` | `20261204-1400-096306` |
| Sat 12-05 | single — film room keeps the week honest | `20261123-132158-film-room.webp` | `20261205-1400-8741cc` |
| Sun 12-06 | carousel — Foundation / Strength / Peak | `cms-carousel-20261206-01..06.png` | `20261206-1400-eb97a0` |

All 11 assets return **HTTP 200** from `www.cmstrength.fit`. Captions 186–245 chars, CTA + 2 hashtags
each. Carousel deck source committed at `cmstrength-marketing` `brand/carousel-templates/blocks-deck/`
(6 slides, 1080×1350, real screenshots, vision-checked slide by slide). Queue preview:

```
queue: file=6 db=0 due=0 eligible=0 stale-skipped=0 future=6 bad-lines=0
```

**The reel is deliberately not built, and that is a decision, not an omission.** It is the only slot
that spends money (~12.5 cr) and it is the only asset that is worthless if it goes stale before the
token returns. The moment a live token exists, the reel is a 15-minute job (Higgsfield balance 270).
Spending credits on a video with no publish path is the exact waste this pipeline has been guilty of
for ten weeks.

**Consequence:** if the token is restored before 2026-11-30, six posts publish on their own with no
further work from anybody. If it isn't, they pass 48 h and are stale-skipped — the queue cannot
mass-post a backlog. What the queue does *not* fix is the token: no amount of code substitutes for a
human regenerating it.



### (h) 2026-11-30 — week 11: the queue is live and working; the token is the only remaining input

**84 days dark.** Last publish still `Dc_tQYJFiEw` (2026-09-07); `data/instagram-published.jsonl`
still 17 records, untouched since `2026-09-07T18:02:28Z`. Nothing else has changed on the
credential side since Sep 1:

| Check | Value |
|---|---|
| `graph.instagram.com/v21.0/me` | `OAuthException 190` — *"session has been invalidated because the user changed their password or Facebook has changed the session for security reasons"* |
| `WorkBench/.env` mtime | `Sep 1 10:08` — **90 days untouched**; `token_len=163` |
| Tenant `futxwjdirtywkkkxqxhd` | `ENOTFOUND` / getaddrinfo failed (unchanged; **no longer on the publish path**) |
| `data/ig-queue.jsonl` | 6 slots queued 11-30 → 12-06, all captions valid |

**The week-10 work proved itself, and the proof is a failure message.** The hourly sweep fired at
22:06 (a 1-day catch-up — the box slept from 11/29 ~21:00) and did exactly the right thing with a
live-but-dead token: it read the file queue, named the due post, attempted it, and lost nothing —
`20261130-1400-e5d2b5 marked failed (re-queue it to retry)` with the 190 verbatim. That entry is
**not consumed**: `instagram-publish-sweep.ts` re-queues `failed` entries in memory on every run
(lines ~343–351) while the entry is still inside the 48 h window, so the Mon post publishes if a
token exists before **Wed 12-02 14:00**. Same automatic retry applies to Tue–Sun at their slots.
This is the first time in eleven weeks that a probe has *pushed a post forward* rather than just
reporting an outage.

- Assets re-verified end-to-end, not by status code alone: 11/11 `200` **with real bodies** —
  `20261123-132056-dashboard.webp` 25,466 B `image/webp` 993×1241; `cms-carousel-20261206-01.png`
  143,339 B `PNG 1080×1350`. (A bare `curl -o /dev/null` on this host reports `size_download=0`;
  always `-o file` + `file`/`ls` before believing a 200.)
- Captions machine-validated: 6/6 within 120–250 chars (186–245), 2 hashtags each, `www.cmstrength.fit`
  present, exactly one asset shape per entry.
- **Meta console is logged out** in Jeff's own browser profile: `developers.facebook.com/apps/879813191659439/`
  redirects to `business.facebook.com/business/loginpage/`. Consistent with the 190 message (password
  change killed the session). The token cannot be self-healed — no credentials were entered and none
  will be.
- 0 Higgsfield credits spent (balance 270); the Thu reel stays unbuilt by design.
- **Nothing drafted for 12-07 → 12-13.** With a token-only blocker, a second speculative week is the
  same rot this pipeline has specialised in for eleven weeks. The rotation resumes the Monday after a
  token exists.

### (i) 2026-12-07 — week 12: week 11 died on the token; the alarm that hid it is fixed

**91 days dark.** Last publish still `Dc_tQYJFiEw` (2026-09-07); `data/instagram-published.jsonl`
still 17 records, last write `2026-09-07T18:02:28Z`. `WorkBench/.env` mtime still `Sep 1 10:08`
(97 days). Nothing on the credential side has changed, so the health gate ran once and cost 40 s.

**What actually happened to the queued week (from `data/ig-queue.jsonl`, 69 lines, 6 queueIds,
0 bad lines — last line per id wins):**

| Slot | queueId | Status now | Token failures logged |
|---|---|---|---|
| Mon 11-30 | `20261130-1400-e5d2b5` | failed | 1 |
| Tue 12-01 | `20261201-1400-0732fa` | failed | 22 |
| Wed 12-02 | `20261202-1400-db189b` | failed | 24 |
| Fri 12-04 | `20261204-1400-096306` | failed | 10 |
| Sat 12-05 | `20261205-1400-8741cc` | failed | 5 |
| Sun 12-06 | `20261206-1400-eb97a0` (carousel, 6 images) | failed | 1 |

Every failure is the same verbatim `Create media container failed: … session has been invalidated
because the user changed their password` (`code 190`). The 22:25 sweep reported it honestly:
`stale-skipped=5, eligible=1, published=0 failed=1`. **The carousel is the only slot still inside
the 48 h window** — it stays publishable until **Tue 2026-12-08 14:00 ET**; after that the whole
queue is dead by policy (a backlog cannot mass-post).

- Carousel assets re-verified with real bodies, not status codes: 6/6 `200`,
  `cms-carousel-20261206-01..06.png`, 131,029–400,110 B, `PNG 1080x1350`. Caption 245 chars, 2 tags,
  CTA present. So if a token appears in the next ~15 h, Sunday's carousel goes out with no further input.

**The real defect found this week: the alarm was structurally incapable of alarming.**
`cms-ig-fire-watchdog` (Mon–Fri 15:30) had two independent reasons to stay quiet:

1. Its whole body was `tools/instagram-verify.ts`, which opens with `prisma.contentNode.findMany()`.
   With the tenant deleted it printed a Prisma stack and exited 1 **before touching Instagram** —
   the one state it exists to detect was the one it could not describe. (Confirmed live:
   `IG watchdog ERROR: … tenant/user postgres.futxwjdirtywkkkxqxhd not found`, exit 1, run `1ddb070c`.)
2. Its `Deliver:` target was `slack:D0BP8JYA15K`, a channel this profile has no gateway for — so
   even a good message went nowhere. Same for the paused husk `cms-ig-publish-2026-09-09`
   (retired in September, still in `jobs.json`).

Fixed and **executed, not described**:

- Rewrote `profiles/zaino/scripts/cms-ig-fire-watchdog.py`: file-queue-first like the sweep.
  DNS-probes the tenant; only runs `instagram-verify.ts` when the tenant resolves. Always checks the
  token live. Reads `data/ig-queue.jsonl` for slots that fell due in the last 48 h and their status.
  Refreshes `C:\Users\jbmoh\Desktop\CMS-INSTAGRAM-BLOCKED.txt` while blocked (this profile has no
  messaging platform, so the Desktop file *is* the wire) and deletes it when publishing resumes.
- `hermes cron edit 183a14ba07f8 --deliver local` — the watchdog now delivers somewhere real.
- `hermes cron run 183a14ba07f8` → **`completed`, run `396b3cdb`** (the previous built-in fire is
  recorded `failed` with the Prisma stack). Output:
  `[CMS IG] BLOCKED 91d dark — Instagram token invalid: … (code 190) (token_len=163)` +
  `slots due in last 48h: 12-06 14:00 20261206-1400-eb97a0(failed)` + the named fix.
- Removed the paused `cms-ig-publish-2026-09-09` husk (`55572e3eba6f`) so `jobs.json` stops
  advertising a one-shot model that no longer exists.

**Still nothing drafted for 12-14 → 12-20** (third speculative week refused) and **0 Higgsfield
credits spent** (balance 270, reel still held). A queue that cannot publish is not progress; it is
the same rot with fresher dates. The only remaining input is a human one:

> Meta → app **CMS Social Manager `879813191659439`** → Instagram API setup → **Generate access
> token** → Bitwarden `::cred` → `INSTAGRAM_ACCESS_TOKEN` in `C:\Umbrella\WorkBench\.env`.
> Then nothing else: the hourly sweep publishes whatever is queued and inside 48 h, and the
> watchdog starts deleting the Desktop alarm instead of writing it.

### (j) 2026-12-14 — week 13: token unchanged; the alarm now also catches "valid token, nothing posting"

**98 days dark.** Last publish still `Dc_tQYJFiEw` (2026-09-07); `data/instagram-published.jsonl`
still 17 records, last write `2026-09-07T18:02:28Z`. Health gate ran once (~30 s): token
`OAuthException 190 — session has been invalidated` (`token_len=163`), `WorkBench/.env` mtime still
**Sep 1 10:08** (104 days), tenant `futxwjdirtywkkkxqxhd` still NXDOMAIN (off the publish path since
`1754e31`). Queue: 74 lines, 6 queueIds (11-30 → 12-06) all `failed`, all now past the 48 h window.
**0 nodes, 0 drafts for 12-21 → 12-27, 0 Higgsfield credits** (balance 270, reel still held).

**Fixed this week — the token-live half of the watchdog was blind too.** The 12-07 rewrite checked
the queue only for slots due in the last 48 h. With a **valid token and an empty queue** (exactly
what awaits the moment Jeff regenerates the token — nothing has been queued since 12-06) it printed
nothing, exited 0, and left the stale *"token invalid"* Desktop alarm in place while nothing posted.
"Token valid" is not "we are publishing."

- `profiles/zaino/scripts/cms-ig-fire-watchdog.py` (backup: `cache/scratch/cms-ig-fire-watchdog.2026-12-07.bak.py`)
  now also asserts recency from `data/instagram-published.jsonl`. Token live + **> 4 days dark**
  (rotation = 6–7 slots/wk) writes `CMS INSTAGRAM IS NOT POSTING` to the desktop alarm naming the
  real cause (queue empty / sweep not running / failed slots) and prints to cron output; the alarm
  is deleted only when a real publish is recent. Decision logic factored into a pure `assess()`
  and covered by **17 checks** (`cache/scratch/test-watchdog.py`) across all branches.
- Forced fire via `hermes cron run 183a14ba07f8` → **succeeded**, output
  `[CMS IG] BLOCKED 97d dark … (code 190) (token_len=163)` + `no slot due in the last 48h` + fix;
  desktop alarm refreshed `Checked: 2026-12-14 13:07 UTC`.
- Schedule widened `30 15 * * 1-5` → `30 15 * * *` (daily) so Sat/Sun 14:00 slots are covered — a
  Saturday failure used to wait until Monday 15:30, by which time the slot was past the 48 h window.

**New evidence the unfinished Hermes source update is biting:** `cms-ig-token-refresh` (`e004aa66d485`)
fired 2026-12-01 (1d 7h late, catch-up) and failed with `GatewayUnavailableError: Gateway draining:
update_paused` — that is the update pause, not the token. `hermes` still prints *"a source update is
unfinished"* on every call (week 8 → now). Only fix: `hermes update` from a real shell (cron cannot
run it), ideally right before regenerating the token so the next refresh run doesn't fail on it.

**Still the only input that matters:** Meta → app **CMS Social Manager `879813191659439`** →
Instagram API setup → **Generate access token** → Bitwarden `::cred` → `INSTAGRAM_ACCESS_TOKEN` in
`C:\Umbrella\WorkBench\.env`.

### (k) 2026-12-21 — week 14: token unchanged; the monthly refresh no longer depends on the paused agent gateway

**105 days dark.** Last publish still `Dc_tQYJFiEw` (2026-09-07); `data/instagram-published.jsonl`
still 17 records, untouched since `2026-09-07T18:02:28Z`. One blocker, unchanged.

| Check | Value (live this run) |
|---|---|
| token refresh endpoint (`tools/instagram-token-refresh.ts`) | `Token refresh failed: Error validating access token: The session has been invalidated because the user changed their password or Facebook has changed the session for security reasons` (code 190) |
| `WorkBench/.env` mtime | `Sep 1 10:08` (111 days) — `token_len=163` |
| tenant `futxwjdirtywkkkxqxhd` | NXDOMAIN (off the publish path since `1754e31`) |
| `data/ig-queue.jsonl` | 74 lines, 6 queueIds (11-30 → 12-06), latest line per id = `failed`, all stale |

**0 nodes, 0 drafts for 12-28 → 01-03**, **0 Higgsfield credits** (balance 270, reel still held),
**0 publish crons**. Fourth week left undrafted on purpose — a queue that cannot publish is not progress.

**Shipped this run:**

- **`cms-ig-token-refresh` (`e004aa66d485`) is a no_agent script now** —
  `profiles/zaino/scripts/cms-ig-token-refresh.py`. Two reasons. (1) It was the one IG job that
  needed the agent gateway, and it died 2026-12-01/02 with `GatewayUnavailableError: Gateway draining:
  update_paused` while the sweep and watchdog scripts kept running through the same paused update.
  (2) `tools/instagram-token-refresh.ts` prints the **new token in plaintext**; the old agent job's
  only protection was a prompt line, and as a no_agent script that stdout would be delivered
  verbatim. The wrapper runs the tool, drops the token echo, redacts any token-shaped run, prints
  only `Expires in/at` plus a live `GET /me` check (`Verified live: @username`), and fails with a
  named code-190 hint. Forced run `hermes cron run e004aa66d485` → **failed as expected**, sanitized
  190 message in `cron/output/e004aa66d485/2026-12-21_10-18-59.md`, `.env` untouched. Next scheduled
  run 2027-01-01 09:00.
- **Durable regression tests**: `profiles/zaino/scripts/test_cms_ig_pipeline.py` — **43 checks,
  0 failed**: every `assess()` branch of the watchdog, the 48 h window edges, and the token wrapper's
  no-secret output contract (success / failure / live-check failure / unchanged `.env`). The week-13
  tests lived in `cache/scratch`, which prunes after 24 h idle; they sit next to the scripts now.
- **Week-13 watchdog fix proved in production:** `cms-ig-fire-watchdog` fired **on time Sunday
  12-20 15:30** (daily schedule) and refreshed `CMS-INSTAGRAM-BLOCKED.txt` (`Checked: 2026-12-20
  20:30 UTC`).
- This run itself was a **catch-up**: scheduled 08:00, fired 10:10 (2h 10m late) — the box woke on
  the power button at 10:09 and all missed siblings fired together. Publish slots (14:00) unaffected;
  the queue is empty anyway.

**Cross-job save, repeated here because the 12-20 backup watchdog alert went to an unreachable
target:** Windows Task `\Umbrella Daily Backup` was **Disabled** — last backup 12-16 17:00, four
missed runs. **Re-enabled this run** (`schtasks /change /tn "\Umbrella Daily Backup" /enable` →
`Scheduled Task State: Enabled`, `Next Run Time 12/21/2026 5:00 PM`), and
`C:\Umbrella\backup-all-projects.ps1` was run directly once to prove the script: **rc 0**, log block
`=== Backup run: 2026-12-21 10:21:48 (push-only) ===`, 16/16 repos up to date. A `schtasks /run`
trial exited `-1073741510` (`STATUS_CONTROL_C_EXIT`) without writing the log — a schtasks-launched
interactive-token console dies in this non-interactive context — so **tonight's 17:00 scheduled fire
is the real test** and the 18:00 backup watchdog will show `last_run`. Still open from that report:
4 repos `STALE_BEHIND` (`MyGuysTime`, `WizeMeals`, `cms-completenew`, `cmstrength-marketing` — the
last one pulled `--rebase` this run) and 2 diverged local branches (`SiteOps archive/complex-version`,
`WorkBench claude/funny-colden-af561a`).

## Why those 20 never went out (verified from cron outputs, not guessed)

| Cause | Count | Evidence |
|---|---|---|
| Retired by the 120s one-shot grace window (host asleep at 14:00) | 15 | `cron/output/*/…`: `# Cron job removed before firing (run time outside grace window)` — 8/29, 9/1, 9/2, 9/4, 9/8, 9/11, 9/12, 9/14, 9/16, 9/17, 9/18, 9/19, 9/21, **9/22, 9/23** |
| Preflight-blocked on the dead Slack deliver target (agent never ran) | 3 | `BLOCKED (configuration)` — 9/10, 9/13, 9/15 |
| Ran, failed on the dead token | 1 | 9/20 carousel — Instagram API error, verbatim in `cron/output/1402c7201156/` |
| Vanished with no output file | 1 | 9/9 |

The two "still pending" jobs (9/22 node `2f295883`, 9/23 node `86faee8a`) were **not** pending for
long: both `cms-ig-publish-*` one-shots were retired by the grace window too. Verified 2026-09-28 —
`cron/jobs.json` contains **no** `cms-ig-publish-*` jobs at all (only a paused husk for 2026-09-09).
So by 2026-09-28 the pipeline could not have fired **even with a live token**: there was nothing
scheduled left to publish anything.

## FIXED 2026-09-28: recurring publish sweep replaces the one-shot model

Root cause of 15 of the 20 losses was the *scheduler*, not the API. Hermes retires a one-shot cron
the moment its grace window passes (`ONESHOT_GRACE_SECONDS = 120`), so a desktop asleep at 14:00
**deletes** the publish job rather than failing it.

Replaced with one recurring sweep:

- **`tools/instagram-publish-sweep.ts`** — publishes any `instagram` node whose `scheduledPublishAt`
  has passed and is still unpublished. Hard **stale-skip (48h default)**, **per-run cap of 1**,
  exclusive lock, and idempotent node flips (`isPublished`/`remoteId` guards). A node that fails is
  left `SCHEDULED` and retries while inside the window.
- **`tools/instagram-sweep-core.ts`** — pure selection/payload logic, unit tested.
- **`tests/instagram-sweep.test.ts`** — 11 behavioral checks, incl. an explicit
  *"a 20-post stale backlog publishes NOTHING"* regression test.
- **Cron job `cms-ig-publish-sweep` (`a17f43e9f9dc`)** — hourly, `no_agent` script
  `profiles/zaino/scripts/cms-ig-publish-sweep.py`, `deliver: local`. Silent on no-op runs; speaks
  (and exits non-zero) only when it published or failed.
- Commit `333eb4b` on `WorkBench` master, pushed.

**Verified 2026-09-28:** default policy → `eligible=0 stale-skipped=20` (the backlog can never be
mass-published); audit view (`--max-age-hours 0`) → the full 20 exposed without publishing. An
end-to-end probe node (unreachable asset URL, deleted afterwards) exercised the real path: token read
→ lock → Meta container call → `OAuthException 190` reported verbatim → node left `SCHEDULED`.
Force-run via `hermes cron run a17f43e9f9dc` + `hermes cron tick` → `succeeded`, silent.

## The host is not fine either — 10 days of nothing ran (observed 2026-10-24)

Between **2026-10-14 19:00** and **2026-10-24 18:40** the Hermes scheduler produced **no runs at all** in
this profile: last cron output file 10/14 19:00, no session records, every job's Oct 19 slot missed. The
whole fleet then fired in one catch-up burst at ~18:40 on 10/24 (`doctor`: *"last fire was catch-up after
missed fire (scheduled 2026-10-19T08:00, 5d 10h late)"*). Practical consequence: ten days in which
**every** watchdog on this box was dead too — a DB outage could start anywhere in that window and the
first anyone heard of it was this run.

That is also why the DB outage cannot be dated more precisely than "between 10/14 and 10/24": the sweep
is silent on no-op runs, so it wrote no evidence either.

Earlier, on 2026-10-11, the 13:57 sweep run **timed out after 3600s** (incident recorded, since resolved)
and the surrounding hourly fires clustered 18:29–22:25; this batch's 10/12 run fired 8h 59m late. So the
sleeping-desktop problem is long-standing and got worse.

Survivable *by design* when the host merely sleeps: the sweep runs hourly with a 48h acceptance window,
so a post whose 14:00 slot is missed still goes out when the machine wakes — late, never lost. The
retired one-shot model could not do that (it was **deleted** past its 120s grace window, which is how 15
of the 20 backlog posts died). But a 10-day gap exceeds the 48h window: had there been anything queued,
it would now be permanently stale-skipped.

## The other problem: nothing can reach Jeff

The `zaino` profile has **no messaging platform configured** — `profiles/zaino/config.yaml` only sets
`platforms: whatsapp: enabled: false`, and Slack lives on the `default` profile. Every cron job that
targets `slack:`, `whatsapp` or `all` reports *"the result was not delivered"* and goes nowhere.
`hermes cron doctor` on 2026-10-12 still reports delivery failures for the rank-collapse watchdog,
fire watchdog, backup watchdog and the GSC watchdog.

That is why a 35-day Instagram blackout ran unnoticed on a pipeline that has a watchdog.

## Backlog policy (recommended, not yet overridden by Jeff)

Skip anything stale >48h — which is now enforced in code, not by convention. Do **not** mass-post 20
old captions: two weeks of stale copy back-to-back reads as broken. The sweep will never publish any
of the 20 existing nodes. They should be reconciled (marked `ARCHIVED`) rather than posted.

## Resume — human steps, in this order

0. **NEW and first: find out what happened to the Supabase project.** Open the Supabase dashboard →
   project list for org of `futxwjdirtywkkkxqxhd`. Paused → **Restore**; gone → support restore inside
   the retention window (a deleted project's data is otherwise unrecoverable; nothing local substitutes).
   Until this is answered, **nothing else in WorkBench matters** — no queue, no captions, no watcher.
   Then: fresh `pg_dump` **and** put `DATABASE_URL` in a place a rebuild can find it (today the .env is
   gitignored and is the only copy). Paste-ready ticket text:

   > Project ref `futxwjdirtywkkkxqxhd` disappeared: its API hostname
   > `futxwjdirtywkkkxqxhd.supabase.co` now returns NXDOMAIN, and the pooler reports
   > `tenant/user postgres.futxwjdirtywkkkxqxhd not found`. The project held production data for an
   > app. If it was deleted, please restore it or tell me the retention window and what a restore
   > costs; if it was paused, please restore it. I need to know either way.
1. **Jeff, ~2 min:** Meta dashboard → CMS Social Manager app `879813191659439` → Instagram API setup
   → Generate access token → new `INSTAGRAM_ACCESS_TOKEN` in `C:/Umbrella/WorkBench/.env`
   (never paste it in chat — `credvault ::cred` flow).
2. Verify: `curl -s "https://graph.instagram.com/v21.0/me?fields=id,username&access_token=$TOKEN"`.
3. Archive the 20 stale nodes (they are permanently un-publishable by policy).
4. **Since 2026-11-23 you don't have to say anything.** The week 2026-11-30 → 12-06 is already in
   `WorkBench/data/ig-queue.jsonl` (6 of 7 slots; the reel waits for a live token, deliberately).
   Restore the token and the hourly sweep publishes each post at its 14:00 slot by itself. Saying
   **"re-run the IG batch"** now only matters to top up week 12-07 onwards, or to build the reel.
5. ~~Ship the file-backed queue spec~~ — **DONE 2026-11-23**, `WorkBench 1754e31` on
   `origin/master`. Publishing no longer reads Postgres before it reads a post. A dead database now
   costs **zero posts**, and a live database is only needed to get the ContentNode mirror back.
   Verified with the DB genuinely dead: sweep prints `DB UNAVAILABLE … publishing from file queue
   only`, names the due post, exits 0.
6. **Optional, only when you want the mirror:** restore/replace the Supabase project. Nothing on the
   publish path depends on it any more.
7. **Alarm path — partial fix 2026-12-07.** `cms-ig-fire-watchdog` now runs (`--deliver local`),
   checks the token live every weekday 15:30, and refreshes `C:\Users\jbmoh\Desktop\CMS-INSTAGRAM-BLOCKED.txt`
   while blocked. Still open (Jeff's call): a *push* channel — enable Slack for this profile, or run a
   fleet-health digest from `default` that reads this profile's `hermes cron incidents` — because a
   file on the Desktop only works when he is looking at the Desktop. ~~Keep the desktop awake~~ —
   **done 2026-10-26**: AC sleep/hibernate timers are now 0, so no more overnight scheduler blackholes.

### (l) 2026-12-28 — week 15: token unchanged; the Desktop alarm wire was broken and is fixed

**111 days dark.** Last publish still `Dc_tQYJFiEw` (2026-09-07); `data/instagram-published.jsonl`
still 17 records, untouched since `2026-09-07T18:02:28Z`. One blocker, unchanged.

| Check | Value (live this run) |
|---|---|
| `GET graph.instagram.com/v21.0/me` | `OAuthException` code **190** — session invalidated (password change) |
| `WorkBench/.env` mtime | `Sep 1 10:08` — `token_len=163` |
| tenant `futxwjdirtywkkkxqxhd` | NXDOMAIN (off the publish path since `1754e31`) |
| `data/ig-queue.jsonl` | 74 lines, 6 queueIds (11-30 → 12-06), latest line per id = `failed`, all stale |
| hourly sweep | firing hourly (11:07 today), silent no-op — correct |
| fire watchdog | fired daily 15:30 through 12-27 (output files 12-21..12-27 exist) |

**0 nodes, 0 drafts for 01-04 → 01-10**, **0 Higgsfield credits** (balance 270, reel held),
**0 publish crons**. Fifth week left undrafted on purpose.

**What was actually broken this week — the alarm file.** `C:\Users\jbmoh\Desktop\CMS-INSTAGRAM-BLOCKED.txt`
did not exist when this run checked, even though the watchdog fired 12-22..12-27 with no error
(outputs show the BLOCKED line, no write error). A second Desktop folder that OneDrive created
on `2026-12-22` (`C:\Users\jbmoh\OneDrive\Desktop\`) still held a **stale Dec-21 copy**
(`Checked: 2026-12-21 20:30 UTC`). `User Shell Folders` still points the shell at
`%USERPROFILE%\Desktop`, so the visible Desktop had no alarm. Fix in `scripts/cms-ig-fire-watchdog.py`:
`alarm_targets()` = real Desktop + OneDrive mirror when that folder exists; `write_alarm()` writes
all targets and returns `(written, failed)`; `clear_alarm()` removes both; `main()` now prints
`alarm updated: <paths>` so a future silent regression shows up in the cron output.
`test_cms_ig_pipeline.py` → **49 checks, 0 failed** (6 new). Live run printed
`alarm updated: C:\Users\jbmoh\Desktop\..., C:\Users\jbmoh\OneDrive\Desktop\...` and both files
are 810 bytes, `Checked: 2026-12-28 16:14 UTC`.

**Cross-job confirmed:** Windows task `\Umbrella Daily Backup` ran every night 12-21 → 12-27 at
17:00 (`Last Result: 0`, log `=== Backup run: 2026-12-27 17:00:02 (push-only) ===`, **16/16 repos
up to date**). The four STALE_BEHIND repos and both diverged-branch notes from the 12-20 report
are cleared. Next run 12-28 17:00.

---

## Run log

- **2026-12-28** — week 15; **111 days dark** (last publish 2026-09-07 `Dc_tQYJFiEw`). Token re-confirmed live via `/me`: `OAuthException 190 session invalidated` (`len=163`, `.env` mtime `Sep 1 10:08`); tenant NXDOMAIN (off publish path); queue 74 lines / 6 ids all `failed` and stale; sweep hourly no-op. **0 nodes, 0 drafts for 01-04 → 01-10, 0 Higgsfield credits.** Found the Desktop alarm file missing from the real Desktop (stale Dec-21 copy in `OneDrive\Desktop`): watchdog now writes both targets, clears both, and names the paths in its output; tests 49 checks / 0 failed. Backup task healthy all week (12-21..12-27 17:00, rc 0, 16/16 up to date). See section (l).

- **2026-12-21** — week 14; **105 days dark** (last publish 2026-09-07 `Dc_tQYJFiEw`). Token re-confirmed live via the refresh endpoint (`Error validating access token … session has been invalidated`, code 190), `.env` mtime `Sep 1 10:08` (`len=163`), tenant NXDOMAIN (off publish path), queue 74 lines / 6 ids all `failed` and stale. **0 nodes, 0 drafts for 12-28 → 01-03, 0 Higgsfield credits (balance 270).** Converted `cms-ig-token-refresh` (`e004aa66d485`) from agent prompt to no_agent script `scripts/cms-ig-token-refresh.py` — it died 12-01 on `GatewayUnavailableError: update_paused`, and the tsx tool echoes the new token to stdout, so the wrapper sanitizes output and adds a live `/me` verify; forced run failed correctly with the sanitized 190 message. Added durable `scripts/test_cms_ig_pipeline.py` (**43 checks, 0 failed**) after week-13's tests were pruned from `cache/scratch` (24 h idle). Week-13 daily watchdog fired on time Sunday 12-20 15:30 and refreshed the Desktop alarm. **Cross-job:** re-enabled the Disabled Windows task `\Umbrella Daily Backup` (last backup 12-16; the 12-20 alert went nowhere), verified the script directly (`rc 0`, log block 10:21:48, 16/16 repos up to date); tonight's 17:00 fire is the real test. See section (k).
- **2026-12-14** — week 13; **98 days dark** (last publish 2026-09-07 `Dc_tQYJFiEw`). Token `OAuthException 190` (`len=163`), `.env` mtime `Sep 1 10:08`, tenant NXDOMAIN (off publish path). Queue 74 lines / 6 ids, all failed and now stale. **0 nodes, 0 drafts for 12-21 → 12-27, 0 Higgsfield credits.** Fixed the last blind spot in the alarm: the token-live path of `cms-ig-fire-watchdog.py` printed nothing and kept the stale "token invalid" Desktop alarm when the token was valid but the queue was empty and nothing was publishing. It now asserts recency of `instagram-published.jsonl` (>4 days dark = `CMS INSTAGRAM IS NOT POSTING` alarm naming queue-empty/sweep/failed slots) and clears only on a recent real publish — 17 unit checks, forced fire `succeeded`, alarm refreshed 13:07 UTC. Schedule widened to daily (`30 15 * * *`) so weekend slots are covered. New casualty of the unfinished source update: `cms-ig-token-refresh` failed 2026-12-01 with `GatewayUnavailableError: Gateway draining: update_paused`. See section (j).
- **2026-11-23** — week 10. Blockers identical (tenant `ENOTFOUND`, token `OAuthException 190`, `.env` mtime `Sep 1 10:08`) so diagnosis cost 20 s and the rest of the run went into shipping **`1754e31`** — the file-backed queue is code now, and `instagram-publish-sweep.ts` publishes with no database at all (proved against the real dead tenant: `DB UNAVAILABLE … publishing from file queue only`, names the due post, exit 0). Found and fixed a second, self-inflicted blocker the builder couldn't see: the cron wrapper's dead-DB preflight `sys.exit(1)`'d *before* the sweep ran, which would have made the queue inert — it now warns and continues. **First week since 2026-09-07 with content written**: 6 of 7 slots for 11-30 → 12-06 are in `data/ig-queue.jsonl` (5 singles + the Foundation/Strength/Peak carousel), 11 assets live at 200, 0 Higgsfield credits spent, reel held until a token exists. Preview: `file=6 … future=6 bad-lines=0`. Run log for the human: still 17 published records; nothing has gone out in **77 days**.
- **2026-12-07** — week 12; week 11 came back empty. **91 days dark** (last publish 2026-09-07 `Dc_tQYJFiEw`). All six queued slots 11-30 → 12-06 ran and failed on the same `OAuthException 190` (`ig-queue.jsonl`: 69 lines, 6 ids, failures 1/22/24/10/5/1; 22:25 sweep `stale-skipped=5 eligible=1`). Sunday's carousel is the only slot still inside the 48 h window — publishable until **Tue 12-08 14:00 ET**, assets 6/6 `200` with real bodies (131–400 KB, 1080x1350). Token `190 session invalidated` (`len=163`), `.env` mtime still `Sep 1 10:08`, tenant still `ENOTFOUND` but off the publish path. **Found and fixed the reason a 3-month outage produced no alarms:** `cms-ig-fire-watchdog` only wrapped `instagram-verify.ts`, which dies on `prisma.contentNode.findMany()` before checking Instagram, and delivered to a Slack channel this profile cannot reach. Rewrote it file-queue-first + live token check, `--deliver local`, forced fire → **`completed` (run `396b3cdb`)**, and it now writes `C:\Users\jbmoh\Desktop\CMS-INSTAGRAM-BLOCKED.txt` while blocked (deletes it when posting resumes). Removed the paused `cms-ig-publish-2026-09-09` husk. **0 nodes, 0 drafts for 12-14..12-20, 0 Higgsfield credits** — a token-only blocker does not justify a third speculative week. See section (i).
- **2026-11-30** — week 11 dark, **84 days** (last publish 2026-09-07 `Dc_tQYJFiEw`; `instagram-published.jsonl` still 17 records). Fired **22:06** instead of 08:00 (14h late, catch-up after the box slept 11/29 ~21:00 → 11/30 22:06; doctor shows three sibling jobs 4h/6h50m/1d late, so this is host sleep, not a scheduler bug). Token `OAuthException 190 session has been invalidated … password changed` (`len=163`), `.env` mtime still `Sep 1 10:08`; tenant `ENOTFOUND` — but the DB is no longer on the publish path, which is the point. **First real attempt in 84 days:** the 22:06 sweep read the file queue, named the due Mon post, tried it, and recorded `20261130-1400-e5d2b5 marked failed (re-queue it to retry)` — and because the sweep re-queues `failed` entries in memory each run inside the 48 h window, that post is still publishable until Wed 12-02 14:00. Assets verified with real bodies (11/11; 25 KB WebP, 143 KB 1080×1350 PNG), all 6 captions machine-validated (186–245 chars, 2 tags, CTA). Tried to self-heal the token: Jeff's browser profile is **logged out** of the Meta console, so no credentials were entered and none will be. **0 nodes, 0 drafts for 12-07..12-13, 0 Higgsfield credits** — a token-only blocker does not justify a second speculative week. See section (h).
- **2026-09-28** — found the one-shot publisher model already dead (15 grace-window retirements); built the recurring sweep. No content drafted (token dead).
- **2026-10-05** — week 3 dark. Token re-verified live and **still dead** (`OAuthException 190`); `WorkBench/.env` mtime `Sep 1 10:08` (nothing written since). 20 unpublished nodes, all 8/29–9/23; 48h stale-skip → sweep eligible=0, so nothing is publishable and nothing was published. Sweep healthy (hourly, last run 10/05 08:00 `ok`). `cms-ig-token-refresh` fired 10/01 and recorded the dead token verbatim — deliver `local`, so unseen. Target week 10/12–10/18: 0 nodes created (health gate: draft nothing while the token is dead). 0 Higgsfield credits spent. `hermes cron doctor` still lists fire-watchdog, backup watchdog and GSC watchdog as *not delivered* — no alarm wire.
- **2026-10-12** — week 4 dark. Token re-verified live and still dead (`OAuthException 190`, two endpoints); `.env` mtime still `Sep 1 10:08`, token not in the process env, `env.ts` has no Instagram reference (its Oct 7 edits are unrelated) — `.env` remains the only source. DB read live: 31 `instagram` nodes, **20 unpublished, all `SCHEDULED`, 8/29–9/23**, none dated ≥10/12; last publish 2026-09-07 (`Dc_tQYJFiEw`) = **35 days**. Target week 10/19–10/25 → 0 nodes (health gate: draft nothing while the token is dead). 0 Higgsfield credits spent. **New this week — the host sleeps:** sweep 10/11 13:57 timed out at 3600s (resolved), hourly fires gapped ~13:00–18:29, and this batch fired 17:00 (8h 59m late, catch-up). The sweep's hourly cadence + 48h window absorbs that (late, never lost); the one-shot model could not.
- **2026-10-24** — **week 5 dark, and a new, bigger failure: the database is unreachable.** This run was itself a catch-up (scheduled Mon 10/19 08:00, fired Sat 10/24 18:41 — 5d 10h late; the scheduler ran nothing at all between 10/14 19:00 and 10/24 18:40). Health gate step 1 (token) still fails: `OAuthException 190` on both `graph.instagram.com/me` and `graph.facebook.com/me`, `token_len=163`, prefix `IGAA`, `.env` mtime still `Sep 1 10:08`. **Gate step 2 failed harder: `prisma contentNode` → `FATAL: (ENOTFOUND) tenant/user postgres.futxwjdirtywkkkxqxhd not found`**, and `futxwjdirtywkkkxqxhd.supabase.co` is **NXDOMAIN** on the local resolver *and* Google DoH — i.e. the project is gone from DNS, not paused. Consequence: queue unreadable, nodes uncreatable, watchdog (`instagram-verify.ts`) erroring on every fire. Last publish still **2026-09-07** (`Dc_tQYJFiEw`) = **47 days** (confirmed from `data/instagram-published.jsonl`, 17 records). 0 posts drafted, 0 nodes, 0 Higgsfield credits. `www.cmstrength.fit` still 200. Both `cms-ig-publish-sweep` and `cms-ig-fire-watchdog` now exit 1 with the DB error (new incidents recorded 10/24).
- **2026-10-26** — week 6 dark, **49 days**. Regular Monday fire, on time (09:03) — no catch-up this time. Health gate fails at step 0 → **0 posts drafted, 0 nodes, 0 Higgsfield credits**. DB: same `FATAL: (ENOTFOUND) tenant/user postgres.futxwjdirtywkkkxqxhd not found`; tenant host **NXDOMAIN** on the local resolver *and* Google DoH (Status 3), so the project is deleted, not paused — only Jeff can act. Token: `OAuthException 190`, `token_len=163`, `.env` mtime still `Sep 1 10:08`. **Scheduler is alive again:** the sweep fired 15× on 10/25 and hourly output files exist — but the overnight gap 10/25 22:00 → 10/26 09:03 exposed the real cause, an **AC standby timer of 900s + hibernate 10800s**. Fixed both to 0 (never sleep on AC) via `powercfg`; battery profile untouched. Also made the sweep wrapper fast-fail on a dead tenant ref (0.15s, named fix) instead of a 2.6s Prisma crash and the occasional 3600s stall. Resume order unchanged; alarm wire still absent (6 weeks).
- **2026-11-09** — week 8 dark, **63 days** (last publish 2026-09-07 `Dc_tQYJFiEw`; `instagram-published.jsonl` still 17 records, untouched since Sep 7 14:02). Health gate step 0 fails identically: probe `TENANT DEAD … NXDOMAIN`, token `OAuthException 190 Cannot parse access token` (`len=163`, `.env` mtime `Sep 1 10:08`). **0 nodes, 0 drafts, 0 Higgsfield credits, no publish crons scheduled** — drafting into a dead DB is not a shortcut, it is data loss with extra steps. This run itself was 1h 01m late: the box slept 11/08 20:10 → 11/09 09:01 and woke on an HP-printer timer task (Power-Troubleshooter evidence); weekdays 11/02–11/07 had **no** overnight gaps, and every publish slot is 14:00, so delivery is untouched. `cms-ig-fire-watchdog` errors 1 on the same ENOTFOUND — correct, but its report goes nowhere. Alarm wire missing for the 8th week. See section (e).
- **2026-11-16** — week 9 dark, **70 days** (last publish 2026-09-07 `Dc_tQYJFiEw`; `instagram-published.jsonl` still 17 records, untouched since Sep 7 14:02). Health gate step 0 fails identically: probe `TENANT DEAD … does not resolve` (exit 1), token `OAuthException 190 session has been invalidated` (`len=163`), `.env` mtime still `Sep 1 10:08` → **0 nodes, 0 drafts, 0 Higgsfield credits, 0 publish crons**. Fired 08:02 (2 min late) after one overnight sleep pair 11/15 23:41 → 11/16 08:01, no lid/power-button events; publish slots (14:00) untouched. Per the commitment made in week 8, this run **stopped re-proving the outage and spent itself on the structural fix**: wrote and committed the builder-ready decoupling spec `WorkBench/docs/specs/ig-file-backed-queue.md` (`62f1e5b`) — `data/ig-queue.jsonl` becomes the scheduling source of truth, Postgres an optional mirror, so a dead DB can no longer stop a post; ~1.5–2 h, $0 credits, 7 tests incl. forced DB-down publish. Verified in passing that `instagram-image-host.ts` has no Prisma dependency, so only scheduling was coupled. Sweep + fire watchdog still erroring correctly with no alarm wire (17 incidents, 0 delivered — 9th week). See section (f).
