# Backlog

What's left to build. How the app works is in [DESIGN.md](DESIGN.md); what was built, and ideas
that were looked at and dropped, are in the git history.

Work happens on `dev`; `main` is what's deployed. To take something on: agree the UX with Marc,
build it, Marc tests it by hand, then commit, and take it out of this file. Feedback from the bridge
group is handled the same way when it arrives.

## Rate limiting

Only needed once the app is opened up beyond friends; not before.

Backend only. Limits per device address, to stop code guessing and runaway clients (the free plan
caps the Worker at 100,000 requests a day):

- Joining or asking for a seat with a code (wrong codes especially): about 20 a minute.
- Creating games: about 5 a minute.
- Use Workers' rate limiting binding (`ratelimits` in `wrangler.jsonc`; generally available since
  September 2025, a loose limit rather than an exact count). It keeps its own counts, so no schema
  change. Check first that it's on the free plan; if not, fall back to a counter table in D1 (that
  needs a migration).
- The dashboard's WAF rate limiting rules work per domain you own, so they don't cover the
  `workers.dev` address; they'd be an option after moving to a custom domain.
- Seat requests already have their own limit (5 waiting per game).
