-- Dev only: clears rate-limit counters so the function tests can be re-run within the hour.
delete from public.rate_limits;
