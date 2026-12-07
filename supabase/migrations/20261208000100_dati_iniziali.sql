-- Dati iniziali: l'oratorio, le sedi e i ruoli di sistema con i loro permessi.
-- I ruoli si possono poi modificare dal pannello; questi sono il punto di partenza.

with o as (
  insert into public.oratori (nome)
  values ('Comunità Pastorale Famiglia di Nazaret · Cernusco sul Naviglio')
  returning id
),
s as (
  insert into public.sedi (oratorio_id, nome)
  select id, unnest(array['Oratorio Sacer', 'Oratorio Paolo VI']) from o
)
insert into public.ruoli (oratorio_id, codice, nome, descrizione, di_sistema)
select o.id, r.codice, r.nome, r.descrizione, true
from o, (values
  ('don',          'Don',            'Responsabile: accesso completo tranne la classifica'),
  ('coordinatore', 'Coordinatore',   'Organizza tribù, animatori e ruoli'),
  ('segreteria',   'Segreteria',     'Iscrizioni, pagamenti, dati riservati'),
  ('animatore',    'Animatore',      'Vede la propria tribù e registra le presenze'),
  ('capo_fascia',  'Capo fascia',    'Gestisce la classifica della propria fascia'),
  ('capo_tribu',   'Capo tribù',     'Responsabile di una tribù'),
  ('barista',      'Barista',        'Usa la cassa del bar'),
  ('cuoco',        'Cuoco',          'Vede pasti ed esigenze alimentari'),
  ('catechista',   'Catechista',     'Gestisce il proprio gruppo di catechismo')
) as r(codice, nome, descrizione);

insert into public.ruoli_permessi (ruolo_id, permesso_codice)
select r.id, p.permesso
from public.ruoli r
join (values
  -- il don ha tutto tranne la classifica, riservata ai capi fascia
  ('don', 'configurazione.gestisci'), ('don', 'ruoli.gestisci'), ('don', 'persone.leggi'),
  ('don', 'iscrizioni.gestisci'), ('don', 'pagamenti.gestisci'), ('don', 'dati_sanitari.leggi'),
  ('don', 'tribu.gestisci'), ('don', 'presenze.registra'), ('don', 'pasti.leggi'),
  ('don', 'bar.cassa'), ('don', 'bar.gestisci'), ('don', 'animatori.gestisci'),
  ('don', 'catechismo.gestisci'),
  ('coordinatore', 'ruoli.gestisci'), ('coordinatore', 'persone.leggi'),
  ('coordinatore', 'tribu.gestisci'), ('coordinatore', 'animatori.gestisci'),
  ('coordinatore', 'presenze.registra'),
  ('segreteria', 'persone.leggi'), ('segreteria', 'iscrizioni.gestisci'),
  ('segreteria', 'pagamenti.gestisci'), ('segreteria', 'dati_sanitari.leggi'),
  ('segreteria', 'presenze.registra'), ('segreteria', 'catechismo.gestisci'),
  ('animatore', 'presenze.registra'),
  ('capo_fascia', 'classifica.gestisci'), ('capo_fascia', 'presenze.registra'),
  ('capo_tribu', 'presenze.registra'),
  ('barista', 'bar.cassa'),
  ('cuoco', 'pasti.leggi'),
  ('catechista', 'catechismo.gruppo')
) as p(codice, permesso) on p.codice = r.codice;
