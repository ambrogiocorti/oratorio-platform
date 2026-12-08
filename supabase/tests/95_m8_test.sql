-- Test M8: privacy e pagamenti online.
\set QUIET on
create function pg_temp.come(p_uid text) returns void language plpgsql as $$
begin perform set_config('request.jwt.claim.sub', p_uid, false); execute 'set role authenticated'; end $$;
create function pg_temp.verifica(cond boolean, msg text) returns void language plpgsql as $$
begin if cond is not true then raise exception 'TEST FALLITO: %', msg; end if; raise notice 'ok - %', msg; end $$;
create function pg_temp.deve_fallire(sql text, msg text) returns void language plpgsql as $$
begin
  begin execute sql; exception when others then raise notice 'ok - %', msg; return; end;
  raise exception 'TEST FALLITO (doveva dare errore): %', msg;
end $$;

select id as orat from oratori limit 1 \gset
update oratori set ente_nome = 'Parrocchia di prova', privacy_email = 'privacy@test.it';

set role anon;
select pg_temp.verifica((select ente_nome = 'Parrocchia di prova' and privacy_email = 'privacy@test.it' from informativa_privacy()), 'informativa leggibile anche senza accesso');
reset role;

select pg_temp.come('00000000-0000-0000-0000-0000000000f1');
insert into richieste_privacy (oratorio_id, tipo, testo, stato, profilo_id)
  values (:'orat', 'cancellazione', 'Cancellate i dati di mio figlio', 'chiusa', '00000000-0000-0000-0000-0000000000f2') returning id as rich \gset
select pg_temp.verifica((select profilo_id = auth.uid() and stato = 'aperta' from richieste_privacy where id = :'rich'), 'richiesta registrata a nome di chi la fa, aperta');
update richieste_privacy set stato = 'chiusa' where id = :'rich';
select pg_temp.verifica((select stato = 'aperta' from richieste_privacy where id = :'rich'), 'il genitore non chiude da solo la richiesta');
reset role;
select pg_temp.come('00000000-0000-0000-0000-0000000000f2');
select pg_temp.verifica((select count(*) = 0 from richieste_privacy), 'altro genitore: non vede richieste altrui');
reset role;
select pg_temp.come('00000000-0000-0000-0000-0000000000a1');
select pg_temp.verifica((select count(*) = 0 from richieste_privacy_elenco()), 'animatore: nessun elenco richieste');
reset role;
select pg_temp.come('00000000-0000-0000-0000-00000000005e');
select pg_temp.verifica((select count(*) = 1 and bool_and(email = 'genA@test.it') from richieste_privacy_elenco()), 'segreteria: vede la richiesta con chi l''ha fatta');
update richieste_privacy set stato = 'chiusa', risposta = 'Dati cancellati' where id = :'rich';
select pg_temp.verifica((select chiusa_at is not null and gestita_da = auth.uid() from richieste_privacy where id = :'rich'), 'segreteria: chiude la richiesta, tracciata');
select pg_temp.deve_fallire(format($q$update richieste_privacy set testo = 'altro' where id = %L$q$, :'rich'), 'il testo della richiesta non si cambia');
reset role;

select pg_temp.come('00000000-0000-0000-0000-0000000000f1');
select pg_temp.verifica((select not pagamenti_online_attivi()), 'pagamenti online spenti finché non si collega l''account');
reset role;
