-- Challenge texts in English, Spanish, French and German, solutions checked by the
-- database and a daily challenge. Italian stays in the original columns.

-- 1. Translations ------------------------------------------------------------

alter table public.challenges
  add column if not exists translations jsonb not null default '{}'::jsonb;

grant select (translations) on table public.challenges to anon, authenticated;

update public.challenges challenge
set translations = texts.translations
from (
  values
    ('rnb1k2r/1p1ppp2/p1p2Q2/7p/4nb1p/3PPN2/PPP3PR/RNB1KB2 w Qkq - 2 13', '{"en": {"title": "The trapped rook", "description": "The black king has no escape squares: find the decisive queen move.", "theme": "Queen mate", "hint": "Look at the diagonal that ends on h8."}, "es": {"title": "La torre atrapada", "description": "El rey negro no tiene casillas de escape: encuentra el golpe de dama decisivo.", "theme": "Mate con la dama", "hint": "Mira la diagonal que termina en h8."}, "fr": {"title": "La tour enfermée", "description": "Le roi noir n’a aucune case de fuite : trouvez le coup de dame décisif.", "theme": "Mat avec la dame", "hint": "Regardez la diagonale qui finit en h8."}, "de": {"title": "Der eingesperrte Turm", "description": "Der schwarze König hat keine Fluchtfelder: Finde den entscheidenden Damenzug.", "theme": "Damenmatt", "hint": "Sieh dir die Diagonale an, die auf h8 endet."}}'::jsonb),
    ('1nbk3r/1pp1np1p/rb1pp3/BB4N1/3PP3/1PPQ2q1/5PP1/RN3RK1 w - - 1 18', '{"en": {"title": "The knight’s leap", "description": "A knight can end the game by exploiting the king in the centre.", "theme": "Knight mate", "hint": "Look for a check on f7."}, "es": {"title": "El salto del caballo", "description": "Un caballo puede cerrar la partida aprovechando el rey en el centro.", "theme": "Mate de caballo", "hint": "Busca un jaque en f7."}, "fr": {"title": "Le saut du cavalier", "description": "Un cavalier peut terminer la partie en profitant du roi au centre.", "theme": "Mat du cavalier", "hint": "Cherchez un échec en f7."}, "de": {"title": "Der Springersprung", "description": "Ein Springer kann die Partie beenden, weil der König in der Mitte steht.", "theme": "Springermatt", "hint": "Suche ein Schach auf f7."}}'::jsonb),
    ('b5r1/5n2/7p/p1B1ppk1/2p4R/2P1K1P1/N7/5q2 b - - 1 44', '{"en": {"title": "Entering the first rank", "description": "The black queen can exploit the exposed king with a check that cannot be parried.", "theme": "Mate along the rank", "hint": "The square e1 is the weak point."}, "es": {"title": "Entrada en la primera fila", "description": "La dama negra puede aprovechar el rey expuesto con un jaque imparable.", "theme": "Mate en la fila", "hint": "La casilla e1 es el punto débil."}, "fr": {"title": "Entrée sur la première rangée", "description": "La dame noire peut profiter du roi exposé avec un échec imparable.", "theme": "Mat sur la rangée", "hint": "La case e1 est le point faible."}, "de": {"title": "Einbruch auf der ersten Reihe", "description": "Die schwarze Dame kann den offenen König mit einem unparierbaren Schach ausnutzen.", "theme": "Matt auf der Reihe", "hint": "Das Feld e1 ist der schwache Punkt."}}'::jsonb),
    ('1nbq2n1/1p1kbppr/2p4p/r2p4/pP3PPP/B7/P1PPP3/RN1QKBN1 b Q - 0 11', '{"en": {"title": "Deadly diagonal", "description": "The bishop can cross the diagonal and surprise the white king.", "theme": "Diagonal attack", "hint": "Follow the e7–h4 diagonal."}, "es": {"title": "Diagonal mortal", "description": "El alfil puede cruzar la diagonal y sorprender al rey blanco.", "theme": "Ataque diagonal", "hint": "Sigue la diagonal e7–h4."}, "fr": {"title": "Diagonale mortelle", "description": "Le fou peut traverser la diagonale et surprendre le roi blanc.", "theme": "Attaque diagonale", "hint": "Suivez la diagonale e7–h4."}, "de": {"title": "Tödliche Diagonale", "description": "Der Läufer kann die Diagonale durchqueren und den weißen König überraschen.", "theme": "Diagonalangriff", "hint": "Folge der Diagonale e7–h4."}}'::jsonb),
    ('rn1k2r1/2pn1pb1/pN4pp/1p6/1P1pQPP1/7B/P1P4P/RN1KR3 w - - 1 29', '{"en": {"title": "The queen breaks in", "description": "The black king is blocked by its own pieces: find the checkmate.", "theme": "Mating net", "hint": "The seventh rank decides."}, "es": {"title": "La dama invade", "description": "El rey negro está bloqueado por sus propias piezas: encuentra el jaque mate.", "theme": "Red de mate", "hint": "La séptima fila es decisiva."}, "fr": {"title": "La dame s’invite", "description": "Le roi noir est bloqué par ses propres pièces : trouvez l’échec et mat.", "theme": "Réseau de mat", "hint": "La septième rangée est décisive."}, "de": {"title": "Die Dame dringt ein", "description": "Der schwarze König ist von eigenen Figuren blockiert: Finde das Schachmatt.", "theme": "Mattnetz", "hint": "Die siebte Reihe entscheidet."}}'::jsonb),
    ('rnbqkr2/pp1p1ppp/3bp3/1Np2P2/2P3n1/5N1P/PP1PP1P1/R1BQKB1R b KQq - 2 7', '{"en": {"title": "Pressure on g3", "description": "White has not castled, and a critical square is weak near the king.", "theme": "Bishop mate", "hint": "The bishop on d6 has an open diagonal."}, "es": {"title": "Presión sobre g3", "description": "El Blanco no se ha enrocado y hay una casilla crítica cerca del rey.", "theme": "Mate de alfil", "hint": "El alfil de d6 tiene una diagonal abierta."}, "fr": {"title": "Pression sur g3", "description": "Les Blancs n’ont pas roqué et une case critique est faible près du roi.", "theme": "Mat du fou", "hint": "Le fou en d6 a une diagonale ouverte."}, "de": {"title": "Druck auf g3", "description": "Weiß hat nicht rochiert, und neben dem König ist ein kritisches Feld schwach.", "theme": "Läufermatt", "hint": "Der Läufer auf d6 hat eine offene Diagonale."}}'::jsonb),
    ('rn1qkbnr/ppp1p3/4b3/3pKpp1/3P3p/4P2N/PPP1QPPP/1RBN1B1R b kq - 1 11', '{"en": {"title": "A king in enemy territory", "description": "Punish the white king, which has come too far, with a precise queen move.", "theme": "Exposed king", "hint": "The queen has to give check from the sixth rank."}, "es": {"title": "El rey en territorio enemigo", "description": "Castiga al rey blanco, demasiado avanzado, con un movimiento preciso de dama.", "theme": "Rey expuesto", "hint": "La dama debe dar jaque desde la sexta fila."}, "fr": {"title": "Un roi en territoire ennemi", "description": "Punissez le roi blanc, trop avancé, par un coup de dame précis.", "theme": "Roi exposé", "hint": "La dame doit donner échec depuis la sixième rangée."}, "de": {"title": "Ein König in Feindesland", "description": "Bestrafe den zu weit vorgerückten weißen König mit einem präzisen Damenzug.", "theme": "Offener König", "hint": "Die Dame muss von der sechsten Reihe aus Schach geben."}}'::jsonb),
    ('1k2r2r/pppb2p1/B1n2p1n/5Q2/P4P1R/4ppq1/1PPN4/R1B2K2 b - - 8 26', '{"en": {"title": "Sacrifice on f2", "description": "The queen can finish the attack despite the knight’s defence.", "theme": "Piece coordination", "hint": "The square f2 looks defended, but the king cannot save itself."}, "es": {"title": "Sacrificio en f2", "description": "La dama puede concluir el ataque a pesar de la defensa del caballo.", "theme": "Coordinación de piezas", "hint": "La casilla f2 parece defendida, pero el rey no puede salvarse."}, "fr": {"title": "Sacrifice en f2", "description": "La dame peut conclure l’attaque malgré la défense du cavalier.", "theme": "Coordination des pièces", "hint": "La case f2 semble protégée, mais le roi ne peut pas se sauver."}, "de": {"title": "Opfer auf f2", "description": "Die Dame kann den Angriff trotz der Verteidigung durch den Springer abschließen.", "theme": "Zusammenspiel der Figuren", "hint": "Das Feld f2 wirkt gedeckt, aber der König kann sich nicht retten."}}'::jsonb),
    ('rnbqkb1r/p1ppnp2/4p2p/1p2N3/2P1N1pP/P2PP3/1P3PP1/R1BQKB1R w KQkq - 2 10', '{"en": {"title": "Final fork", "description": "One knight jump combines square control and checkmate.", "theme": "Dominant knight", "hint": "The central knight can reach f6."}, "es": {"title": "Horquilla final", "description": "Un salto de caballo une el control de casillas y el jaque mate.", "theme": "Caballo dominante", "hint": "El caballo central puede llegar a f6."}, "fr": {"title": "Fourchette finale", "description": "Un saut de cavalier réunit le contrôle des cases et l’échec et mat.", "theme": "Cavalier dominant", "hint": "Le cavalier central peut atteindre f6."}, "de": {"title": "Letzte Gabel", "description": "Ein Springersprung verbindet Felderkontrolle und Schachmatt.", "theme": "Starker Springer", "hint": "Der zentrale Springer kann f6 erreichen."}}'::jsonb),
    ('2rkr3/n5bq/Np1p4/1Pp5/p4p2/P1B4N/R1PQB3/2K5 w - - 6 40', '{"en": {"title": "The open file", "description": "The queen exploits how the king and the heavy pieces are lined up.", "theme": "Deflection", "hint": "Look for a capture with check on the sixth rank."}, "es": {"title": "La columna abierta", "description": "La dama aprovecha la alineación del rey y de las piezas pesadas.", "theme": "Desviación", "hint": "Busca una captura con jaque en la sexta fila."}, "fr": {"title": "La colonne ouverte", "description": "La dame profite de l’alignement du roi et des pièces lourdes.", "theme": "Déviation", "hint": "Cherchez une prise avec échec sur la sixième rangée."}, "de": {"title": "Die offene Linie", "description": "Die Dame nutzt aus, wie König und Schwerfiguren aufgereiht sind.", "theme": "Ablenkung", "hint": "Suche ein Schlagen mit Schach auf der sechsten Reihe."}}'::jsonb),
    ('5r2/2rB4/bp2pk1P/3R1p2/1PPP1P2/2N1Q1p1/6PB/1N2K3 w - - 1 31', '{"en": {"title": "The pawn wall", "description": "Black’s pawns restrict their own king: the queen finds the gap.", "theme": "Self-block", "hint": "The whole white position controls the square e6."}, "es": {"title": "El muro de peones", "description": "Los peones enemigos limitan a su propio rey: la dama encuentra el hueco.", "theme": "Autobloqueo", "hint": "Toda la posición blanca controla la casilla e6."}, "fr": {"title": "Le mur de pions", "description": "Les pions ennemis gênent leur propre roi : la dame trouve la brèche.", "theme": "Autoblocage", "hint": "Toute la position blanche contrôle la case e6."}, "de": {"title": "Die Bauernmauer", "description": "Die gegnerischen Bauern engen den eigenen König ein: Die Dame findet die Lücke.", "theme": "Selbstblockade", "hint": "Die gesamte weiße Stellung kontrolliert das Feld e6."}}'::jsonb),
    ('q2B2kr/3pb2p/1r2p3/Np3Pp1/p1Pp4/3n3P/2R4K/Q4bNR b - - 1 35', '{"en": {"title": "The quiet blow", "description": "In a complex position the bishop finds the only available mate.", "theme": "Only move", "hint": "The bishop on e7 has to control the king’s diagonal."}, "es": {"title": "El golpe silencioso", "description": "En una posición compleja el alfil encuentra el único mate disponible.", "theme": "Única jugada", "hint": "El alfil de e7 debe controlar la diagonal del rey."}, "fr": {"title": "Le coup silencieux", "description": "Dans une position complexe, le fou trouve le seul mat disponible.", "theme": "Coup unique", "hint": "Le fou en e7 doit contrôler la diagonale du roi."}, "de": {"title": "Der stille Schlag", "description": "In einer komplexen Stellung findet der Läufer das einzige Matt.", "theme": "Einziger Zug", "hint": "Der Läufer auf e7 muss die Diagonale des Königs kontrollieren."}}'::jsonb),
    ('6k1/5ppp/8/8/2Q5/8/5PPP/6K1 w - - 0 1', '{"en": {"title": "Back-rank mate", "description": "The three pawns that protect the black king also close every exit.", "theme": "Back rank", "hint": "No black piece defends the eighth rank."}, "es": {"title": "Mate del pasillo", "description": "Los tres peones que protegen al rey negro también le cierran todas las salidas.", "theme": "Última fila", "hint": "Ninguna pieza negra defiende la octava fila."}, "fr": {"title": "Mat du couloir", "description": "Les trois pions qui protègent le roi noir lui ferment aussi toutes les issues.", "theme": "Dernière rangée", "hint": "Aucune pièce noire ne défend la huitième rangée."}, "de": {"title": "Grundreihenmatt", "description": "Die drei Bauern, die den schwarzen König schützen, versperren ihm auch jeden Ausweg.", "theme": "Grundreihe", "hint": "Keine schwarze Figur verteidigt die achte Reihe."}}'::jsonb),
    ('r2r2k1/5ppp/8/8/8/8/3Q1PPP/3R2K1 w - - 0 1', '{"en": {"title": "Queen for the eighth rank", "description": "Black has two rooks guarding the back rank, White attacks d8 twice.", "theme": "Back rank", "hint": "Count how many times the square d8 is defended."}, "es": {"title": "Dama por la octava fila", "description": "El Negro tiene dos torres que vigilan la última fila, el Blanco ataca d8 dos veces.", "theme": "Última fila", "hint": "Cuenta cuántas veces está defendida la casilla d8."}, "fr": {"title": "Une dame pour la huitième rangée", "description": "Les Noirs ont deux tours qui gardent la dernière rangée, les Blancs attaquent d8 deux fois.", "theme": "Dernière rangée", "hint": "Comptez combien de fois la case d8 est défendue."}, "de": {"title": "Dame für die achte Reihe", "description": "Schwarz bewacht die Grundreihe mit zwei Türmen, Weiß greift d8 zweimal an.", "theme": "Grundreihe", "hint": "Zähle, wie oft das Feld d8 gedeckt ist."}}'::jsonb),
    ('5r1k/pp2N1pp/8/7Q/8/3R4/PPP2PPP/6K1 w - - 0 1', '{"en": {"title": "Anastasia’s mate", "description": "The knight on e7 takes g8 and g6 away from the king. The h-file still has to be opened.", "theme": "Knight and rook", "hint": "The rook on d3 can reach h3."}, "es": {"title": "Mate de Anastasia", "description": "El caballo de e7 le quita al rey g8 y g6. Falta abrir la columna h.", "theme": "Caballo y torre", "hint": "La torre de d3 puede llegar a h3."}, "fr": {"title": "Mat d’Anastasie", "description": "Le cavalier en e7 enlève au roi g8 et g6. Il reste à ouvrir la colonne h.", "theme": "Cavalier et tour", "hint": "La tour en d3 peut arriver en h3."}, "de": {"title": "Anastasias Matt", "description": "Der Springer auf e7 nimmt dem König g8 und g6. Jetzt muss noch die h-Linie geöffnet werden.", "theme": "Springer und Turm", "hint": "Der Turm auf d3 kann nach h3 gelangen."}}'::jsonb),
    ('2kr3r/pp1n1ppp/2p5/8/5B2/5Q2/PPP1BPPP/2KR3R w - - 0 1', '{"en": {"title": "Boden’s mate", "description": "The bishop on f4 already controls b8 and c7. The other one is waiting for an open diagonal.", "theme": "Crossed bishops", "hint": "If the b7 pawn captures on c6, the square a6 becomes interesting."}, "es": {"title": "Mate de Boden", "description": "El alfil de f4 ya controla b8 y c7. El otro espera una diagonal libre.", "theme": "Alfiles cruzados", "hint": "Si el peón de b7 captura en c6, la casilla a6 se vuelve interesante."}, "fr": {"title": "Mat de Boden", "description": "Le fou en f4 contrôle déjà b8 et c7. L’autre attend une diagonale libre.", "theme": "Fous croisés", "hint": "Si le pion b7 prend en c6, la case a6 devient intéressante."}, "de": {"title": "Bodens Matt", "description": "Der Läufer auf f4 kontrolliert schon b8 und c7. Der andere wartet auf eine freie Diagonale.", "theme": "Gekreuzte Läufer", "hint": "Wenn der Bauer b7 auf c6 schlägt, wird das Feld a6 interessant."}}'::jsonb),
    ('4kb1r/p2n1ppp/4q3/4p1B1/4P3/1Q6/PPP2PPP/2KR4 w k - 0 16', '{"en": {"title": "Morphy at the Paris Opera", "description": "Paris, 1858: Paul Morphy against the Duke of Brunswick and Count Isouard. White finishes in two moves.", "theme": "Opera Game", "hint": "The knight on d7 is the only piece covering the d-file."}, "es": {"title": "Morphy en la Ópera de París", "description": "París, 1858: Paul Morphy contra el duque de Brunswick y el conde Isouard. El Blanco remata en dos jugadas.", "theme": "Partida de la Ópera", "hint": "El caballo de d7 es la única pieza que cubre la columna d."}, "fr": {"title": "Morphy à l’Opéra de Paris", "description": "Paris, 1858 : Paul Morphy contre le duc de Brunswick et le comte Isouard. Les Blancs concluent en deux coups.", "theme": "Partie de l’Opéra", "hint": "Le cavalier en d7 est la seule pièce qui couvre la colonne d."}, "de": {"title": "Morphy in der Pariser Oper", "description": "Paris, 1858: Paul Morphy gegen den Herzog von Braunschweig und Graf Isouard. Weiß gewinnt in zwei Zügen.", "theme": "Opernpartie", "hint": "Der Springer auf d7 deckt als einzige Figur die d-Linie."}}'::jsonb),
    ('5rk1/5Npp/8/8/2Q5/8/5PPP/6K1 w - - 0 1', '{"en": {"title": "Smothered mate", "description": "The black king ends up shut in by its own pieces. It takes three moves, all checks.", "theme": "Knight and queen", "hint": "Start with a double check."}, "es": {"title": "Mate de la coz", "description": "El rey negro acaba encerrado por sus propias piezas. Hacen falta tres jugadas, todas de jaque.", "theme": "Caballo y dama", "hint": "Empieza con un jaque doble."}, "fr": {"title": "Mat à l’étouffée", "description": "Le roi noir finit enfermé par ses propres pièces. Il faut trois coups, tous avec échec.", "theme": "Cavalier et dame", "hint": "Commencez par un double échec."}, "de": {"title": "Ersticktes Matt", "description": "Der schwarze König wird am Ende von den eigenen Figuren eingesperrt. Es braucht drei Züge, alle mit Schach.", "theme": "Springer und Dame", "hint": "Beginne mit einem Doppelschach."}}'::jsonb)
) as texts (fen, translations)
where challenge.fen = texts.fen;

-- 2. Daily challenge ---------------------------------------------------------

create table if not exists public.daily_challenge_completed (
  user_id integer not null references public.users(id) on delete cascade,
  day date not null,
  primary key (user_id, day)
);

alter table public.daily_challenge_completed enable row level security;
revoke all on table public.daily_challenge_completed from anon, authenticated;

-- Same challenge for everyone: it changes at midnight in Italy.
create or replace function private.daily_challenge_id(target_day date)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select shuffled.id::integer
  from (
    select
      challenge.id,
      row_number() over (order by md5(challenge.fen)) - 1 as position,
      count(*) over () as total
    from public.challenges challenge
  ) shuffled
  where shuffled.position = (target_day - date '2026-01-01') % shuffled.total;
$$;

create or replace function public.get_daily_challenge()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'day', today.day,
    'challengeId', private.daily_challenge_id(today.day),
    -- Null for visitors without an account.
    'solvedDays', (
      select coalesce(
        (
          select jsonb_agg(completed.day order by completed.day)
          from public.daily_challenge_completed completed
          where completed.user_id = profile.id
        ),
        '[]'::jsonb
      )
      from public.users profile
      where profile.auth_user_id = (select auth.uid())
    )
  )
  from (select (now() at time zone 'Europe/Rome')::date as day) today;
$$;

-- 3. Verified solutions ------------------------------------------------------

-- Replays the solution: the player's moves alternate with the planned replies
-- and the last one must be checkmate within the number of moves of the challenge.
create or replace function public.complete_challenge(
  target_challenge_id integer,
  moves text[]
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller_id integer;
  challenge public.challenges%rowtype;
  position_fen text;
  today constant date := (now() at time zone 'Europe/Rome')::date;
begin
  select profile.id into caller_id
  from public.users profile
  where profile.auth_user_id = (select auth.uid());
  if caller_id is null then
    raise insufficient_privilege using message = 'Authentication required';
  end if;

  select candidate.* into challenge
  from public.challenges candidate
  where candidate.id = target_challenge_id;
  if challenge.id is null then
    raise no_data_found using message = 'Challenge not found';
  end if;

  if coalesce(cardinality(moves), 0) % 2 = 0
    or cardinality(moves) > challenge.number_moves * 2 - 1
  then
    raise check_violation using message = 'Wrong number of moves';
  end if;

  position_fen := challenge.fen;
  for i in 1..cardinality(moves) loop
    if i % 2 = 0 and moves[i] is distinct from challenge.cpu_moves ->> (i / 2 - 1) then
      raise check_violation using message = 'Unexpected reply';
    end if;
    position_fen := private.chess_play(
      position_fen, substr(moves[i], 1, 2), substr(moves[i], 3, 2), nullif(substr(moves[i], 5), '')
    );
    if position_fen is null then
      raise check_violation using message = 'Illegal move';
    end if;
  end loop;

  if private.chess_ending(position_fen) is distinct from 'checkmate' then
    raise check_violation using message = 'The challenge is not solved';
  end if;

  insert into public.challenge_completed (user_id, challenge_id)
  values (caller_id, challenge.id)
  on conflict do nothing;

  if challenge.id = private.daily_challenge_id(today) then
    insert into public.daily_challenge_completed (user_id, day)
    values (caller_id, today)
    on conflict do nothing;
  end if;
end;
$$;

revoke insert on table public.challenge_completed from authenticated;

revoke all on function private.daily_challenge_id(date) from public, anon, authenticated;
revoke all on function public.get_daily_challenge() from public;
grant execute on function public.get_daily_challenge() to anon, authenticated;
revoke all on function public.complete_challenge(integer, text[]) from public, anon;
grant execute on function public.complete_challenge(integer, text[]) to authenticated;
