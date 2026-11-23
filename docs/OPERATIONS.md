# Operations

This checklist covers the small amount of operational care Birre Calde needs. The production recipient for all alerts is **the same mailbox configured for hosted SMTP**. The address itself lives only in Supabase/Vercel dashboard settings, never in this repository.

## Alerts to configure

### Supabase (hosted project dashboard)

- Enable email notifications for the project owner.
- Database CPU above 70% for 15 minutes.
- Database disk usage above 70%.
- Database connections above 80% of the limit.
- A sustained rise in failed sign-ins or magic-link verification errors.

### Vercel (project dashboard)

- Email on failed deployments.
- 5xx rate above 1% over 10 minutes.
- Serverless function errors or timeouts.

Alerts go to the shared mailbox so one inbox covers the whole stack. If the group later separates operational and personal mail, change both dashboards together.

## Routine checks

- **After each deployment:** confirm CI is green and the app loads at the canonical URL.
- **Weekly:** check `cron.job_run_details` for failed runs of `birre-due-maintenance` and `birre-cron-history-cleanup`; inspect the last few rows in the Supabase SQL editor.
- **Weekly:** check Storage usage for `daily-photos` and `challenge-proof`, and confirm expired images are being removed.
- **Before inviting someone new:** send a test magic link to that address and confirm it arrives within a minute; Apple iCloud SMTP can throttle or delay unusual volumes.
- **Before risky changes:** take a logical backup with `supabase db dump --remote > birre-dump.sql` and store it outside the repository.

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
