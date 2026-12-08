-- Test M7: formazione, note animatori, volontari, smarriti, sondaggi.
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
-- profili: don 0d, segreteria 5e, animatore a1, genitore f1/f2, coordinatore c0

-- ================= FORMAZIONE =================
select pg_temp.come('00000000-0000-0000-0000-0000000000c0');  -- coordinatore (animatori.gestisci)
insert into formazione_incontri (oratorio_id, titolo, inizio) values (:'orat', 'Primo soccorso', now() + interval '3 days') returning id as inc \gset
insert into formazione_presenze (incontro_id, profilo_id) values (:'inc', '00000000-0000-0000-0000-0000000000a1');
reset role;
select pg_temp.come('00000000-0000-0000-0000-0000000000a1');
select pg_temp.verifica((select count(*) = 1 from formazione_incontri), 'animatore: vede la formazione');
select pg_temp.verifica((select count(*) = 1 from formazione_presenze), 'animatore: vede la propria presenza');
select pg_temp.deve_fallire(format($q$insert into formazione_presenze values (%L, '00000000-0000-0000-0000-0000000000a1')$q$, :'inc'), 'animatore: non segna presenze');
reset role;
select pg_temp.come('00000000-0000-0000-0000-0000000000f1');
select pg_temp.verifica((select count(*) = 0 from formazione_incontri), 'genitore: niente formazione animatori');
reset role;

-- ================= NOTE ANIMATORI =================
select pg_temp.come('00000000-0000-0000-0000-00000000000d');
select pg_temp.deve_fallire($q$insert into note_animatori (profilo_id, testo) values ('00000000-0000-0000-0000-0000000000a1', 'x')$q$, 'note spente: nessuna nota');
select imposta_note_animatori(true);
insert into note_animatori (profilo_id, testo, valutazione) values ('00000000-0000-0000-0000-0000000000a1', 'Puntuale e attento', 5);
select pg_temp.verifica((select count(*) = 1 from note_animatori), 'don: scrive e legge le note');
reset role;
select pg_temp.come('00000000-0000-0000-0000-0000000000a1');
select pg_temp.verifica((select count(*) = 0 from note_animatori), 'animatore: non vede le note su di sé');
reset role;
select pg_temp.come('00000000-0000-0000-0000-0000000000c0');
select pg_temp.verifica((select count(*) = 0 from note_animatori), 'coordinatore: non vede le note');
select pg_temp.deve_fallire('select imposta_note_animatori(false)', 'coordinatore: non spegne le note');
reset role;

-- ================= VOLONTARI =================
select pg_temp.come('00000000-0000-0000-0000-00000000005e');
insert into volontari_turni (oratorio_id, area, data, posti) values (:'orat', 'cucina', current_date + 1, 1) returning id as turno \gset
reset role;
select pg_temp.come('00000000-0000-0000-0000-0000000000f1');
select pg_temp.deve_fallire(format($q$insert into volontari_iscrizioni (turno_id) values (%L)$q$, :'turno'), 'non volontario: non si iscrive ai turni');
insert into volontari (profilo_id, aree, telefono) values (auth.uid(), '{cucina}', '3330000000');
insert into volontari_iscrizioni (turno_id) values (:'turno');
select pg_temp.verifica((select iscritti = 1 from turni_occupati() where turno_id = :'turno'), 'volontario: si iscrive al turno');
reset role;
select pg_temp.come('00000000-0000-0000-0000-0000000000f2');
insert into volontari (profilo_id, aree) values (auth.uid(), '{cucina}');
select pg_temp.deve_fallire(format($q$insert into volontari_iscrizioni (turno_id) values (%L)$q$, :'turno'), 'turno pieno: iscrizione rifiutata');
select pg_temp.verifica((select count(*) = 0 from volontari_iscrizioni), 'altro volontario: non vede chi è iscritto');
select pg_temp.verifica((select count(*) = 0 from volontari_elenco()), 'volontario: nessun elenco con i telefoni');
reset role;
select pg_temp.come('00000000-0000-0000-0000-00000000005e');
select pg_temp.verifica((select count(*) = 2 and bool_or(telefono = '3330000000') from volontari_elenco()), 'segreteria: elenco volontari con telefono');
reset role;

-- ================= SMARRITI =================
select pg_temp.come('00000000-0000-0000-0000-0000000000e1');  -- ingresso
insert into oggetti_smarriti (oratorio_id, descrizione, luogo) values (:'orat', 'Felpa blu taglia 10 anni', 'Campo da calcio') returning id as ogg \gset
reset role;
select pg_temp.come('00000000-0000-0000-0000-0000000000f1');
select pg_temp.verifica((select count(*) = 1 from oggetti_smarriti), 'genitore: vede gli oggetti trovati');
select pg_temp.deve_fallire(format($q$insert into oggetti_smarriti (oratorio_id, descrizione) values (%L, 'x')$q$, :'orat'), 'genitore: non registra oggetti');
reset role;
select pg_temp.come('00000000-0000-0000-0000-00000000005e');
update oggetti_smarriti set restituito_il = current_date, restituito_a = 'Mamma di Luca' where id = :'ogg';
reset role;
select pg_temp.come('00000000-0000-0000-0000-0000000000f1');
select pg_temp.verifica((select count(*) = 0 from oggetti_smarriti), 'oggetti restituiti spariscono per le famiglie');
reset role;

-- ================= SONDAGGI =================
select pg_temp.come('00000000-0000-0000-0000-00000000005e');
insert into sondaggi (oratorio_id, titolo, destinatari, domande, anonimo)
  values (:'orat', 'Com''è andata la settimana?', 'famiglie', '[{"id":"q1","testo":"Voto","tipo":"voto"}]', true) returning id as sond \gset
insert into sondaggi (oratorio_id, titolo, destinatari, domande, anonimo)
  values (:'orat', 'Turni animatori', 'staff', '[{"id":"q1","testo":"Preferenze","tipo":"testo"}]', false) returning id as sond_staff \gset
reset role;
select pg_temp.come('00000000-0000-0000-0000-0000000000f1');
select pg_temp.verifica((select array_agg(titolo) = '{"Com''è andata la settimana?"}' from sondaggi), 'genitore: vede solo i sondaggi per le famiglie');
insert into sondaggi_risposte (sondaggio_id, risposte) values (:'sond', '{"q1": 5}');
select pg_temp.deve_fallire(format($q$insert into sondaggi_risposte (sondaggio_id, risposte) values (%L, '{}')$q$, :'sond_staff'), 'genitore: non risponde ai sondaggi dello staff');
select pg_temp.verifica((select count(*) = 0 from sondaggio_risultati(:'sond')), 'genitore: non vede i risultati');
reset role;
select pg_temp.come('00000000-0000-0000-0000-00000000005e');
select pg_temp.verifica((select count(*) = 1 and bool_and(nome is null) and max((risposte->>'q1')::int) = 5 from sondaggio_risultati(:'sond')),
  'segreteria: risultati senza nomi se anonimo');
update sondaggi set aperto_fino = current_date - 1 where id = :'sond';
reset role;
select pg_temp.come('00000000-0000-0000-0000-0000000000f2');
select pg_temp.deve_fallire(format($q$insert into sondaggi_risposte (sondaggio_id, risposte) values (%L, '{"q1":1}')$q$, :'sond'), 'sondaggio chiuso: niente risposte');
reset role;
