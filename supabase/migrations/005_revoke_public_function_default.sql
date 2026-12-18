-- Migration 002 tried to stop new public functions from being callable by
-- anon/authenticated, but Postgres grants EXECUTE on every new function to
-- PUBLIC through a global default, and anon/authenticated inherit PUBLIC.
-- A per-schema REVOKE cannot remove a global default, so that statement had
-- no effect. Revoke the global PUBLIC default for functions created by the
-- migration role. New functions now need an explicit GRANT EXECUTE for any
-- role that should call them. Existing functions keep their current grants.

begin;

alter default privileges revoke execute on functions from public;
alter default privileges in schema public revoke execute on functions from public, anon, authenticated;

commit;
