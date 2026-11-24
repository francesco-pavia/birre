-- Hosted Supabase installs pg_net into the `net` schema with a jsonb body
-- argument, while local installs used `extensions.http_post`. The original
-- cron job called `extensions.http_post`, so every run failed and no
-- notification was ever delivered. Reschedule using the available function.

do $$
declare
  v_command text;
begin
  if exists (
    select 1
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'net' and p.proname = 'http_post'
  ) then
    v_command := $cmd$
      select net.http_post(
        url := c.origin || '/api/push/flush',
        headers := jsonb_build_object(
          'Content-Type', 'application/json',
          'x-push-secret', c.secret
        ),
        body := '{}'::jsonb
      )
      from public.push_delivery_config c
      where c.id and c.enabled
    $cmd$;
  else
    v_command := $cmd$
      select extensions.http_post(
        url := c.origin || '/api/push/flush',
        headers := jsonb_build_object(
          'Content-Type', 'application/json',
          'x-push-secret', c.secret
        ),
        body := '{}'
      )
      from public.push_delivery_config c
      where c.id and c.enabled
    $cmd$;
  end if;

  -- cron.schedule upserts by job name, so this replaces the broken job.
  perform cron.schedule('birre-push-flush', '* * * * *', v_command);
end;
$$;
