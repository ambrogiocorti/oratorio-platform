-- Test incarichi settimanali (capo tribù / capo fascia legati a settimana, fascia e tribù).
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

select id as s1, data_inizio as s1_dal, data_fine as s1_al from settimane where numero = 1 \gset
select id as fascia from fasce where nome = '3ª-4ª-5ª elementare' \gset
select id as tr from tribu where nome = 'Apache' \gset
select id as capof from ruoli where codice = 'capo_fascia' \gset

select pg_temp.verifica((select not exists (select 1 from ruoli r join ruoli_permessi rp on rp.ruolo_id = r.id
  where r.codice in ('animatore', 'capo_tribu', 'capo_fascia') and rp.permesso_codice = 'presenze.registra')),
  'animatori, capi tribù e capi fascia: niente presenze');

-- il coordinatore (ruoli.gestisci) assegna un capo fascia per la settimana 1
select pg_temp.come('00000000-0000-0000-0000-0000000000c0');
insert into assegnazioni_ruolo (profilo_id, ruolo_id, settimana_id, fascia_id)
  values ('00000000-0000-0000-0000-0000000000b1', :'capof', :'s1', :'fascia') returning id as ass \gset
select pg_temp.verifica((select valido_dal = :'s1_dal'::date and valido_al = :'s1_al'::date from assegnazioni_ruolo where id = :'ass'),
  'incarico di settimana: date prese dalla settimana');
reset role;

select pg_temp.come('00000000-0000-0000-0000-0000000000b1');
select pg_temp.verifica((select 'classifica.gestisci' in (select miei_permessi())), 'capo fascia della settimana: vede la classifica');
select pg_temp.verifica((select 'presenze.registra' not in (select miei_permessi())), 'capo fascia: non registra presenze');
select pg_temp.deve_fallire(format($q$insert into assegnazioni_ruolo (profilo_id, ruolo_id) values (auth.uid(), %L)$q$, :'capof'),
  'animatore: non si assegna incarichi da solo');
reset role;

-- finita la settimana l'incarico scade (modifica "da pannello SQL", senza utente)
select set_config('request.jwt.claim.sub', '', false);
update settimane set data_inizio = current_date - 20, data_fine = current_date - 15 where id = :'s1';
update assegnazioni_ruolo set valido_dal = null, valido_al = null where id = :'ass';
select pg_temp.come('00000000-0000-0000-0000-0000000000b1');
select pg_temp.verifica((select 'classifica.gestisci' not in (select miei_permessi())), 'settimana finita: incarico scaduto');
reset role;
