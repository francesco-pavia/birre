# Operations

This checklist covers the small amount of operational care Birre Calde needs. The production recipient for all alerts is **the same mailbox configured for hosted SMTP**. The address itself lives only in Supabase/Vercel dashboard settings, never in this repository.

## Monitoring (manual only)

Neither hosted dashboard provides automatic alerting on the current plans: Supabase has no configurable metric-threshold alert editor, and Vercel alerts require the Pro plan. The group therefore uses manual reviews, with no third-party monitoring service (decided 24 November 2026).

### Supabase (hosted project dashboard)

- **Observability → Reports → Database:** CPU, disk usage and database connections. Review signals: CPU above 70% for 15 minutes, disk above 70%, connections above 80% of the limit.
- **Observability → Advisors:** security and performance WARN/ERROR findings.
- **Observability → Logs:** failed sign-ins and magic-link verification errors; investigate a sustained rise rather than a single event.

### Vercel (project dashboard)

- **Deployments tab:** check for failed or cancelled deployments after each push; CI is green only when both GitHub Actions jobs pass.
- **Runtime logs:** spot-check for serverless errors or timeouts after releases. Review signals: 5xx rate above 1% over 10 minutes and repeated function errors.

If automatic alerting is wanted later, it requires either a Vercel Pro upgrade or an external service fed by the Supabase Metrics API. Both need a new product decision before being adopted.

## Routine checks

- **After each deployment:** confirm CI is green, the Vercel deployment succeeded and the app loads at the canonical URL.
- **Weekly:** check `cron.job_run_details` for failed runs of `birre-due-maintenance`, `birre-cron-history-cleanup` and `birre-push-flush`; inspect the last few rows in the Supabase SQL editor.
- **Weekly:** review Supabase Reports, Advisors and Logs as described above.
- **Weekly:** check Storage usage for `daily-photos`, `challenge-proof`, `meme-templates` and `meme-submissions`, and confirm expired images are being removed.
- **Before inviting someone new:** send a test magic link to that address and confirm it arrives within a minute; Apple iCloud SMTP can throttle or delay unusual volumes.
- **Before risky changes:** take a logical backup with `supabase db dump --remote > birre-dump.sql` and store it outside the repository.
- **Launch cleanup (13 December 2026):** migration `20261213091000_launch_history_cleanup.sql` removed concluded games, past events and retired pool proposals from the hosted project before the group was invited. It is a one-time, dated migration and must never be re-applied by hand; Cronache journals, Bacheca photos, the Birre ledger and badges were kept.
- **Before launch and after game/scoring changes:** run the deep multi-user bot suite (`npm run test:e2e:deep` locally, or the `Deep bot QA` workflow from GitHub) described in [docs/QA_BOTS.md](QA_BOTS.md). Only the fast smoke project runs on every push; run deep before merging game/scoring changes, before `supabase db push`, and before inviting the group.

## Backup and restore

The hosted project is intentionally on the Free tier, so there are no automated platform backups. Migrations are the only way to change schema, and applied migrations are immutable; corrections ship as new migrations.

To restore:

1. Create a new Supabase project in the same Zurich region.
2. Apply every migration from the repository in order.
3. Restore the logical dump into the new project.
4. Update the app environment variables and email redirect allowlist to the new project URL.
5. Verify sign-in, the daily draw and a scoring write before switching the canonical URL.

## Secrets

- Production values live in Vercel environment variables and hosted Supabase Auth settings.
- `.env.example` contains placeholders only.
- Never commit the SMTP password, Supabase secret key, or a real member address.
- Rotate the Supabase secret key and the SMTP app password if either may have been exposed.
