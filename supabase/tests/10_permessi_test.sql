-- Test dei permessi: chi vede cosa. Ogni blocco simula un utente diverso.
\set QUIET on

-- utenti di prova (il trigger crea i profili)
insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-00000000000d', 'don@test.it',    '{"nome":"Don","cognome":"Mario"}'),
  ('00000000-0000-0000-0000-00000000005e', 'segre@test.it',  '{"full_name":"Anna Maria Bianchi"}'),
  ('00000000-0000-0000-0000-0000000000c0', 'coord@test.it',  '{}'),
  ('00000000-0000-0000-0000-0000000000a1', 'anim@test.it',   '{}'),
  ('00000000-0000-0000-0000-0000000000cf', 'capof@test.it',  '{}'),
  ('00000000-0000-0000-0000-0000000000f1', 'genA@test.it',   '{}'),
  ('00000000-0000-0000-0000-0000000000f2', 'genB@test.it',   '{}');

select private.nomina_ruolo('don@test.it', 'don');
select private.nomina_ruolo('segre@test.it', 'segreteria');
select private.nomina_ruolo('coord@test.it', 'coordinatore');
select private.nomina_ruolo('anim@test.it', 'animatore');
select private.nomina_ruolo('capof@test.it', 'capo_fascia');

-- helper di test
create function pg_temp.come(p_uid text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', p_uid, false);
  execute 'set role authenticated';
end $$;
create function pg_temp.verifica(cond boolean, msg text) returns void language plpgsql as $$
begin
  if not cond then raise exception 'TEST FALLITO: %', msg; end if;
  raise notice 'ok - %', msg;
end $$;

-- profilo creato dal trigger con nome dal full_name di Google
select pg_temp.verifica((select nome = 'Anna' and cognome = 'Maria Bianchi' from profili where email = 'segre@test.it'),
  'profilo da Google: nome e cognome separati');

-- ---------- Genitore A crea famiglia, figlio, dati sanitari ----------
select pg_temp.come('00000000-0000-0000-0000-0000000000f1');
select crea_mia_famiglia('Famiglia Rossi') as fam_a \gset
insert into contatti (famiglia_id, relazione, nome, cognome, telefono)
  values (:'fam_a', 'madre', 'Laura', 'Rossi', '333');
insert into ragazzi (famiglia_id, nome, cognome, sesso, data_nascita, classe)
  values (:'fam_a', 'Luca', 'Rossi', 'M', '2017-03-01', 4) returning id as rag_a \gset
insert into ragazzi_dati_sanitari (ragazzo_id, allergie) values (:'rag_a', 'arachidi');
select pg_temp.verifica((select count(*) = 1 from ragazzi_dati_sanitari), 'il genitore vede i dati sanitari del figlio');
select pg_temp.verifica((select count(*) from miei_permessi()) = 0, 'il genitore non ha permessi di staff');
do $$ begin
  perform crea_mia_famiglia('Seconda');
  raise exception 'TEST FALLITO: seconda famiglia creata';
exception when others then
  if sqlerrm like 'TEST FALLITO%' then raise; end if;
  raise notice 'ok - non si possono creare due famiglie';
end $$;
reset role;

-- ---------- Genitore B non vede nulla della famiglia A ----------
select pg_temp.come('00000000-0000-0000-0000-0000000000f2');
select pg_temp.verifica((select count(*) = 0 from ragazzi), 'altro genitore: non vede ragazzi altrui');
select pg_temp.verifica((select count(*) = 0 from ragazzi_dati_sanitari), 'altro genitore: non vede dati sanitari altrui');
select pg_temp.verifica((select count(*) = 0 from contatti), 'altro genitore: non vede contatti altrui');
select pg_temp.verifica((select count(*) = 0 from famiglie), 'altro genitore: non vede famiglie altrui');
update ragazzi set nome = 'Hack' where true;
reset role;
select pg_temp.verifica((select nome = 'Luca' from ragazzi where id = :'rag_a'), 'altro genitore: non può modificare ragazzi altrui');

-- ---------- Animatore (spesso minorenne) ----------
select pg_temp.come('00000000-0000-0000-0000-0000000000a1');
select pg_temp.verifica((select count(*) = 0 from ragazzi_dati_sanitari), 'animatore: nessun dato sanitario');
select pg_temp.verifica((select count(*) = 0 from contatti), 'animatore: nessun contatto dei genitori');
select pg_temp.verifica((select count(*) = 1 from profili), 'animatore: vede solo il proprio profilo');
reset role;

-- ---------- Coordinatore ----------
select pg_temp.come('00000000-0000-0000-0000-0000000000c0');
select pg_temp.verifica((select count(*) = 1 from ragazzi), 'coordinatore: vede l''anagrafica');
select pg_temp.verifica((select count(*) = 0 from ragazzi_dati_sanitari), 'coordinatore: NON vede i dati sanitari');
-- non può darsi il ruolo segreteria (contiene dati_sanitari.leggi)
do $$ begin
  insert into assegnazioni_ruolo (profilo_id, ruolo_id)
    select '00000000-0000-0000-0000-0000000000c0', id from ruoli where codice = 'segreteria';
  raise exception 'TEST FALLITO: coordinatore si è dato la segreteria';
exception when others then
  if sqlerrm like 'TEST FALLITO%' then raise; end if;
  raise notice 'ok - coordinatore non può assegnarsi i dati sanitari';
end $$;
-- non può aggiungere dati_sanitari.leggi al proprio ruolo
do $$ begin
  insert into ruoli_permessi (ruolo_id, permesso_codice)
    select id, 'dati_sanitari.leggi' from ruoli where codice = 'coordinatore';
  raise exception 'TEST FALLITO: coordinatore ha aggiunto dati_sanitari al suo ruolo';
exception when others then
  if sqlerrm like 'TEST FALLITO%' then raise; end if;
  raise notice 'ok - coordinatore non può allargare i propri permessi';
end $$;
-- può invece nominare un capo fascia
insert into assegnazioni_ruolo (profilo_id, ruolo_id, valido_dal, valido_al)
  select '00000000-0000-0000-0000-0000000000a1', id, current_date, current_date + 6 from ruoli where codice = 'capo_fascia';
reset role;

select pg_temp.come('00000000-0000-0000-0000-0000000000a1');
select pg_temp.verifica((select 'classifica.gestisci' in (select miei_permessi())), 'capo fascia per la settimana: permesso attivo');
reset role;

-- ---------- Segreteria ----------
select pg_temp.come('00000000-0000-0000-0000-00000000005e');
select pg_temp.verifica((select allergie = 'arachidi' from ragazzi_dati_sanitari), 'segreteria: vede i dati sanitari');
select pg_temp.verifica((select count(*) >= 1 from registro_dati_sanitari), 'segreteria: vede il registro delle modifiche');
reset role;

-- ---------- Don ----------
select pg_temp.come('00000000-0000-0000-0000-00000000000d');
select pg_temp.verifica((select count(*) = 1 from ragazzi_dati_sanitari), 'don: vede i dati sanitari');
select pg_temp.verifica((select 'classifica.gestisci' not in (select miei_permessi())), 'don: NON gestisce la classifica');
update oratori set colore_primario = '#112233';
select pg_temp.verifica((select colore_primario = '#112233' from oratori), 'don: può cambiare i colori');
do $$ begin
  delete from ruoli where codice = 'animatore';
  raise exception 'TEST FALLITO: ruolo di sistema eliminato';
exception when others then
  if sqlerrm like 'TEST FALLITO%' then raise; end if;
  raise notice 'ok - i ruoli di sistema non si eliminano';
end $$;
reset role;

-- ---------- Capo fascia: non tocca i colori ----------
select pg_temp.come('00000000-0000-0000-0000-0000000000cf');
update oratori set colore_primario = '#000000';
reset role;
select pg_temp.verifica((select colore_primario = '#112233' from oratori), 'capo fascia: non può cambiare la configurazione');

-- ---------- Anonimo ----------
set role anon;
do $$ begin
  perform count(*) from public.ragazzi;
  raise exception 'TEST FALLITO: anonimo legge i ragazzi';
exception when insufficient_privilege then
  raise notice 'ok - utente non autenticato: nessun accesso';
end $$;
reset role;
