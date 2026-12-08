-- I progetti Supabase recenti non danno più accesso automatico alle tabelle nuove:
-- senza questi GRANT ogni lettura/scrittura dall'app risponde "permission denied".
-- La sicurezza resta garantita dalle policy RLS (attive su tutte le tabelle).
grant usage on schema public to authenticated;
grant select, insert, update, delete on all tables in schema public to authenticated;
grant usage, select on all sequences in schema public to authenticated;
alter default privileges in schema public grant select, insert, update, delete on tables to authenticated;
alter default privileges in schema public grant usage, select on sequences to authenticated;
