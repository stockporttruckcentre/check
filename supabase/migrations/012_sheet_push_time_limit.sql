-- The stock sheet is now over 2000 rows. A request made before sign in stops after
-- 3 seconds, which is not long enough to read it, so the sheet push alone gets a minute.
alter function public.sheet_push(text, text, text, jsonb) set statement_timeout = '60s';
