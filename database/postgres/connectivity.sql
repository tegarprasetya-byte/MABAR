-- Non-privileged connectivity probe, exposes no business data.
CREATE FUNCTION public.mabar_health() RETURNS boolean LANGUAGE sql STABLE SECURITY INVOKER SET search_path = '' AS $$ SELECT true $$;
REVOKE ALL ON FUNCTION public.mabar_health() FROM PUBLIC, authenticated, anon;
GRANT EXECUTE ON FUNCTION public.mabar_health() TO anon;
NOTIFY pgrst, 'reload schema';
