-- The French texts of the site say "tu"; the challenges still said "vous".
update public.challenges challenge
set translations = jsonb_set(challenge.translations, '{fr}', informal.texts)
from (
  select
    candidate.id,
    replace(replace(replace(replace(replace(replace(replace(replace(
      (candidate.translations -> 'fr')::text,
      'trouvez ', 'trouve '),
      'Regardez ', 'Regarde '),
      'Cherchez ', 'Cherche '),
      'Suivez ', 'Suis '),
      'Punissez ', 'Punis '),
      'Comptez ', 'Compte '),
      'Commencez ', 'Commence '),
      'Trouvez ', 'Trouve ')::jsonb as texts
  from public.challenges candidate
  where candidate.translations ? 'fr'
) informal
where challenge.id = informal.id
  and challenge.translations -> 'fr' is distinct from informal.texts;
