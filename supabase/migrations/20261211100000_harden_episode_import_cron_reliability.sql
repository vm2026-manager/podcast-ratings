-- Keep normal all-feed Edge Function invocations below the worker CPU/runtime
-- ceiling, and make worker-aborted imports visible instead of leaving them
-- forever marked as running.
do $$
declare
  job_id bigint;
  shard_index integer;
  minute_offset integer;
  job_name text;
  schedule_text text;
  command_text text;
begin
  -- Remove previous schedules whether the project still has the original
  -- hourly six-shard jobs or the newer Copenhagen-time six-shard jobs.
  for job_id in
    select jobid
    from cron.job
    where jobname = 'all-episode-feeds-hourly'
       or jobname like 'all-episode-feeds-hourly-shard-%'
       or jobname like 'all-episode-feeds-6-12-15-18-shard-%'
       or jobname like 'all-episode-feeds-shard-%'
  loop
    perform cron.unschedule(job_id);
  end loop;

  -- Twelve shards halve the current work per invocation. Keep the existing
  -- Copenhagen schedule (06:00, 12:00, 15:00, 18:00), with a two-minute gap
  -- between shards so the Edge Function has time to finish.
  for shard_index in 0..11 loop
    minute_offset := shard_index * 2;
    job_name := format('all-episode-feeds-shard-%s', shard_index);
    schedule_text := format('%s 4,5,10,11,13,14,16,17 * * *', minute_offset);
    command_text := format($command$
      select case
        when extract(hour from now() at time zone 'Europe/Copenhagen') in (6, 12, 15, 18)
          and extract(minute from now() at time zone 'Europe/Copenhagen') = %s then
          net.http_post(
            url := (select decrypted_secret from vault.decrypted_secrets where name = 'episode_import_function_url'),
            headers := jsonb_build_object(
              'Content-Type', 'application/json',
              'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'episode_import_secret')
            ),
            body := jsonb_build_object('feed', 'all', 'shard_index', %s, 'shard_count', 12),
            timeout_milliseconds := 120000
          )
        else null
      end;
    $command$, minute_offset, shard_index);

    perform cron.schedule(job_name, schedule_text, command_text);
  end loop;

  -- Edge workers can be terminated before the importer writes its final status.
  -- Mark only runs older than 15 minutes; normal feed imports finish far sooner.
  select jobid into job_id
  from cron.job
  where jobname = 'episode-import-run-watchdog'
  limit 1;
  if job_id is not null then
    perform cron.unschedule(job_id);
  end if;

  perform cron.schedule(
    'episode-import-run-watchdog',
    '*/10 * * * *',
    $watchdog$
      update public.episode_import_runs
      set finished_at = now(),
          status = 'failed',
          error_count = greatest(coalesce(error_count, 0), 1),
          error_message = coalesce(error_message, 'Importer stopped before finalizing'),
          details = coalesce(details, '{}'::jsonb) || jsonb_build_object(
            'failure_class', 'stale_run_timeout',
            'watchdog_marked_at', now(),
            'timeout_minutes', 15
          )
      where status = 'running'
        and finished_at is null
        and started_at < now() - interval '15 minutes';
    $watchdog$
  );
end
$$;
