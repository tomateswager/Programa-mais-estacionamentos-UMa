-- UrbanMove — Dados iniciais (seed.sql) para PostgreSQL
SET client_encoding = 'UTF8';
-- As datas são relativas ao dia em que se corre o script (CURRENT_DATE),
-- para o protótipo ter sempre viagens "de amanhã", "de hoje" e "de ontem".

-- 1. Utilizadores institucionais UMa
INSERT INTO utilizadores (
  nome, email, numero_cartao, papel, telefone, veiculo, lugares_veiculo,
  origem_habitual, hora_ida_habitual, hora_regresso_habitual, pontos, termos_aceites
) VALUES
  ('Rita Gomes', 'rita.gomes@student.uma.pt', '2150101', 'estudante',
   '913 222 410', 'Renault Clio, cinzento', 3, 'Centro do Funchal', '08:00', '18:00', 70, TRUE),
  ('Ana Sousa', 'ana.sousa@uma.pt', '1042108', 'docente',
   '961 400 210', 'Fiat 500, branco', 3, 'Centro do Funchal', '08:00', '17:30', 110, TRUE),
  ('Luís Abreu', 'luis.abreu@student.uma.pt', '2148912', 'estudante',
   '918 552 309', 'Peugeot 208, azul', 4, 'Centro do Funchal', '08:30', '18:15', 85, TRUE),
  ('Miguel Andrade', 'miguel.andrade@student.uma.pt', '2149877', 'estudante',
   '912 345 678', 'Seat Ibiza, vermelho', 3, 'Lido', '08:15', '18:30', 60, TRUE),
  ('Sofia Martins', 'sofia.martins@student.uma.pt', '2150442', 'funcionario',
   '926 778 120', NULL, 0, 'Centro do Funchal', '08:00', '17:00', 45, TRUE),
  ('João Pereira', 'joao.pereira@student.uma.pt', '2150777', 'estudante',
   '934 120 556', NULL, 0, 'Centro do Funchal', '08:30', '18:00', 25, TRUE),
  -- Carla: conta nova (1.º acesso) — ainda sem pontos, viagens nem termos aceites
  ('Carla Freitas', 'carla.freitas@student.uma.pt', '2150555', 'funcionario',
   '926 778 121', NULL, 0, 'Centro do Funchal', '08:00', '17:00', 0, FALSE),
  ('Paulo Nunes', 'operador.shuttle@uma.pt', '9900001', 'operador',
   '291 705 000', NULL, 0, 'Avenida do Mar (Centro)', '07:15', '20:15', 0, TRUE);

-- 2. Viagens de boleia
INSERT INTO viagens_boleia (condutor_id, origem, destino, data_viagem, hora_partida,
  pontos_recolha, lugares_totais, lugares_livres, estado, pontos_condutor)
SELECT u.id, v.origem, v.destino, v.data_viagem, v.hora_partida::time,
       v.pontos_recolha, v.lugares_totais, v.lugares_livres, v.estado, v.pontos_condutor
FROM (VALUES
  -- (1) Ana: amanhã 08:15 (1 lugar ocupado pela Sofia)
  (1, 'ana.sousa@uma.pt', 'Centro do Funchal', 'Campus da Penteada', CURRENT_DATE + 1, '08:15',
   ARRAY['Avenida Arriaga', 'Rua Dr. Pita'], 3, 2, 'Publicada', FALSE),
  -- (2) Luís: amanhã 08:40
  (2, 'luis.abreu@student.uma.pt', 'Centro do Funchal', 'Campus da Penteada', CURRENT_DATE + 1, '08:40',
   ARRAY['Rua da Carreira', 'Rua Dr. Pita'], 4, 4, 'Publicada', FALSE),
  -- (3) Miguel: amanhã 08:30 a partir do Lido (Rita já aceite)
  (3, 'miguel.andrade@student.uma.pt', 'Lido', 'Campus da Penteada', CURRENT_DATE + 1, '08:30',
   ARRAY['Lido', 'Rua Dr. Pita'], 3, 2, 'Publicada', FALSE),
  -- (4) Luís: há 2 dias, concluída pelo condutor; falta a Rita confirmar
  (4, 'luis.abreu@student.uma.pt', 'Centro do Funchal', 'Campus da Penteada', CURRENT_DATE - 2, '08:30',
   ARRAY['Rua Dr. Pita'], 3, 2, 'Concluida', TRUE),
  -- (5) Rita como condutora: regresso daqui a 2 dias às 18:15 (Sofia aceite, João pendente)
  (5, 'rita.gomes@student.uma.pt', 'Campus da Penteada', 'Centro do Funchal', CURRENT_DATE + 2, '18:15',
   ARRAY['Campus da Penteada', 'Rua Dr. Pita'], 3, 2, 'Publicada', FALSE),
  -- (6) Rita como condutora: ontem 17:45, já passou, falta confirmar a realização
  (6, 'rita.gomes@student.uma.pt', 'Campus da Penteada', 'Centro do Funchal', CURRENT_DATE - 1, '17:45',
   ARRAY['Campus da Penteada'], 3, 1, 'Publicada', FALSE)
) AS v(n, email_condutor, origem, destino, data_viagem, hora_partida, pontos_recolha,
       lugares_totais, lugares_livres, estado, pontos_condutor)
JOIN utilizadores u ON u.email = v.email_condutor
ORDER BY v.n;

-- (7) Rita como condutora: daqui a 25 minutos (para mostrar o cancelamento tardio)
INSERT INTO viagens_boleia (condutor_id, origem, destino, data_viagem, hora_partida,
  pontos_recolha, lugares_totais, lugares_livres, estado)
SELECT id, 'Campus da Penteada', 'Centro do Funchal',
       (NOW() + INTERVAL '25 minutes')::date,
       date_trunc('minute', NOW() + INTERVAL '25 minutes')::time,
       ARRAY['Campus da Penteada', 'Rua Dr. Pita'], 3, 1, 'Publicada'
FROM utilizadores WHERE email = 'rita.gomes@student.uma.pt';

-- (8+) Mais boleias em todos os dias úteis até ao fim do ano (no mínimo os próximos 7 dias), sem pedidos
INSERT INTO viagens_boleia (condutor_id, origem, destino, data_viagem, hora_partida,
  pontos_recolha, lugares_totais, lugares_livres, estado)
SELECT u.id, v.origem, v.destino, CURRENT_DATE + d, v.hora::time, v.recolha, v.lugares, v.lugares, 'Publicada'
FROM generate_series(2, GREATEST(7, (date_trunc('year', CURRENT_DATE) + INTERVAL '1 year - 1 day')::date - CURRENT_DATE)) AS d
CROSS JOIN (VALUES
  ('ana.sousa@uma.pt',              'Centro do Funchal',  'Campus da Penteada', '08:15', ARRAY['Avenida Arriaga', 'Rua Dr. Pita'], 3),
  ('miguel.andrade@student.uma.pt', 'Lido',               'Campus da Penteada', '08:30', ARRAY['Lido', 'Rua Dr. Pita'], 3),
  ('luis.abreu@student.uma.pt',     'Centro do Funchal',  'Campus da Penteada', '09:10', ARRAY['Rua da Carreira', 'Rua Dr. Pita'], 4),
  ('luis.abreu@student.uma.pt',     'Campus da Penteada', 'Centro do Funchal',  '17:30', ARRAY['Rua Dr. Pita', 'Rua da Carreira'], 4),
  ('miguel.andrade@student.uma.pt', 'Campus da Penteada', 'Lido',               '18:00', ARRAY['Rua Dr. Pita', 'Lido'], 3)
) AS v(email, origem, destino, hora, recolha, lugares)
JOIN utilizadores u ON u.email = v.email
WHERE EXTRACT(ISODOW FROM CURRENT_DATE + d) < 6
ORDER BY d, v.hora;

-- 3. Pedidos de boleia (criados há mais de 60 min, para a Rita poder pedir já)
INSERT INTO pedidos_boleia (viagem_id, passageiro_id, ponto_recolha, estado,
  confirmado_passageiro, confirmado_condutor, pontos_atribuidos, criado_em)
SELECT p.viagem_id, u.id, p.ponto, p.estado, FALSE, p.conf_condutor, FALSE, NOW() - p.ha
FROM (VALUES
  (1, 'sofia.martins@student.uma.pt',  'Avenida Arriaga', 'Aceite', FALSE, INTERVAL '1 day'),
  (3, 'rita.gomes@student.uma.pt',     'Lido',            'Aceite', FALSE, INTERVAL '1 day'),
  (4, 'rita.gomes@student.uma.pt',     'Rua Dr. Pita',    'Concluida_Por_Confirmar', TRUE, INTERVAL '3 days'),
  (5, 'sofia.martins@student.uma.pt',  'Campus da Penteada', 'Aceite', FALSE, INTERVAL '20 hours'),
  (5, 'joao.pereira@student.uma.pt',   'Rua Dr. Pita',    'Pendente', FALSE, INTERVAL '3 hours'),
  (6, 'miguel.andrade@student.uma.pt', 'Campus da Penteada', 'Aceite', FALSE, INTERVAL '2 days'),
  (6, 'sofia.martins@student.uma.pt',  'Campus da Penteada', 'Aceite', FALSE, INTERVAL '2 days'),
  (7, 'miguel.andrade@student.uma.pt', 'Campus da Penteada', 'Aceite', FALSE, INTERVAL '5 hours'),
  (7, 'ana.sousa@uma.pt',              'Rua Dr. Pita',    'Aceite', FALSE, INTERVAL '5 hours')
) AS p(viagem_id, email, ponto, estado, conf_condutor, ha)
JOIN utilizadores u ON u.email = p.email;

-- 4. Paragens da rota do shuttle (sentido Centro -> Campus; o regresso é o inverso)
INSERT INTO paragens_shuttle (nome, ordem, minutos_desde_partida) VALUES
  ('Avenida do Mar (Centro)', 1, 0),
  ('Rua da Carreira', 2, 4),
  ('Rua Dr. Pita', 3, 9),
  ('Campus da Penteada', 4, 15);

-- 5. Viagens do shuttle: 8 por dia (hoje com IDs 51..58, amanhã 59..66)
--    O estado das de hoje depende da hora a que se corre o script:
--    já passou (+20 min) = Concluida, a decorrer = Em curso, ainda não partiu = Programada
INSERT INTO viagens_shuttle (id, sentido, data_viagem, hora_partida, adiamento_min, estado, pontos_atribuidos)
SELECT h.id, h.sentido, CURRENT_DATE, h.hora::time, 0,
       CASE WHEN CURRENT_DATE + h.hora::time + INTERVAL '20 minutes' <= LOCALTIMESTAMP THEN 'Concluida'
            WHEN CURRENT_DATE + h.hora::time <= LOCALTIMESTAMP THEN 'Em curso'
            ELSE 'Programada' END,
       CURRENT_DATE + h.hora::time + INTERVAL '20 minutes' <= LOCALTIMESTAMP
FROM (VALUES
  (51, 'Centro -> Campus', '07:20'), (52, 'Centro -> Campus', '08:00'), (53, 'Centro -> Campus', '08:40'),
  (54, 'Campus -> Centro', '12:30'), (55, 'Campus -> Centro', '17:15'), (56, 'Centro -> Campus', '18:15'),
  (57, 'Campus -> Centro', '19:00'), (58, 'Campus -> Centro', '20:00')
) AS h(id, sentido, hora);

INSERT INTO viagens_shuttle (id, sentido, data_viagem, hora_partida) VALUES
  (59, 'Centro -> Campus', CURRENT_DATE + 1, '07:20'),
  (60, 'Centro -> Campus', CURRENT_DATE + 1, '08:00'),
  (61, 'Centro -> Campus', CURRENT_DATE + 1, '08:40'),
  (62, 'Campus -> Centro', CURRENT_DATE + 1, '12:30'),
  (63, 'Campus -> Centro', CURRENT_DATE + 1, '17:15'),
  (64, 'Centro -> Campus', CURRENT_DATE + 1, '18:15'),
  (65, 'Campus -> Centro', CURRENT_DATE + 1, '19:00'),
  (66, 'Campus -> Centro', CURRENT_DATE + 1, '20:00');

SELECT setval(pg_get_serial_sequence('viagens_shuttle', 'id'), 66);

-- Shuttle programado também para os dias seguintes, até ao fim do ano (no mínimo 7 dias)
INSERT INTO viagens_shuttle (sentido, data_viagem, hora_partida)
SELECT h.sentido, CURRENT_DATE + d, h.hora::time
FROM generate_series(2, GREATEST(7, (date_trunc('year', CURRENT_DATE) + INTERVAL '1 year - 1 day')::date - CURRENT_DATE)) AS d
CROSS JOIN (VALUES
  ('Centro -> Campus', '07:20'), ('Centro -> Campus', '08:00'), ('Centro -> Campus', '08:40'),
  ('Campus -> Centro', '12:30'), ('Campus -> Centro', '17:15'), ('Centro -> Campus', '18:15'),
  ('Campus -> Centro', '19:00'), ('Campus -> Centro', '20:00')
) AS h(sentido, hora)
ORDER BY d, h.hora;

-- 6. Embarques de hoje (só nas viagens que já partiram; cada pessoa faz no máximo uma ida e um regresso)
INSERT INTO embarques_shuttle (viagem_shuttle_id, numero_cartao, leitor_id, hora_embarque)
SELECT v.id, e.cartao, 'LEITOR-01', v.data_viagem + v.hora_partida + INTERVAL '1 minute'
FROM (VALUES
  (51, '2149877'), (51, '2150442'),   -- 07:20 ida: Miguel, Sofia
  (52, '2150101'), (52, '2148912'),   -- 08:00 ida: Rita, Luís
  (53, '1042108'),                    -- 08:40 ida: Ana
  (54, '2150442'), (54, '2148912'),   -- 12:30 regresso: Sofia, Luís
  (55, '2150777')                     -- 17:15 regresso: João
) AS e(viagem_id, cartao)
JOIN viagens_shuttle v ON v.id = e.viagem_id
WHERE v.estado IN ('Concluida', 'Em curso');

-- 7. Catálogo de benefícios
INSERT INTO beneficios (titulo, local_uso, custo, validade) VALUES
  ('Café no bar da UMa', 'Bar do Campus da Penteada', 30, CURRENT_DATE + 180),
  ('20 impressões', 'Reprografia', 40, CURRENT_DATE + 180),
  ('Desconto na cantina', 'Uma refeição a 50%', 50, CURRENT_DATE + 180),
  ('Material escolar', 'Caderno + esferográficas UMa', 80, CURRENT_DATE + 180),
  ('Dia de parque', 'Lugar no parque do campus por 1 dia', 150, CURRENT_DATE + 180);

-- 8. Movimentos de pontos e resgate histórico da Rita
INSERT INTO movimentos_pontos (utilizador_id, titulo, detalhe, delta, data_movimento, conta_limite_diario, criado_em)
SELECT u.id, m.titulo, m.detalhe, m.delta, m.dia, m.conta, m.dia + TIME '09:00'
FROM utilizadores u
CROSS JOIN (VALUES
  ('Boleia com Luís Abreu', 'passageira', 10, CURRENT_DATE - 7, TRUE),
  ('Resgate: Café no bar da UMa', 'código UM-82D1E0', -30, CURRENT_DATE - 9, FALSE),
  ('Boleia com Ana Sousa', 'passageira', 10, CURRENT_DATE - 10, TRUE)
) AS m(titulo, detalhe, delta, dia, conta)
WHERE u.email = 'rita.gomes@student.uma.pt';

-- Pontos dos embarques nas viagens de shuttle de hoje já concluídas (como o servidor faz)
INSERT INTO movimentos_pontos (utilizador_id, titulo, detalhe, delta, data_movimento, conta_limite_diario, criado_em)
SELECT u.id, 'Shuttle ' || to_char(v.hora_partida, 'HH24:MI'), replace(v.sentido, '->', '→') || ' • cartão UMa',
       10, CURRENT_DATE, TRUE, v.data_viagem + v.hora_partida + INTERVAL '20 minutes'
FROM embarques_shuttle e
JOIN viagens_shuttle v ON v.id = e.viagem_shuttle_id AND v.pontos_atribuidos
JOIN utilizadores u ON u.numero_cartao = e.numero_cartao;

-- Pontos ganhos antes do histórico mostrado, para o histórico somar o saldo de cada pessoa
INSERT INTO movimentos_pontos (utilizador_id, titulo, detalhe, delta, data_movimento, conta_limite_diario, criado_em)
SELECT u.id, 'Pontos acumulados anteriormente', 'viagens de semanas anteriores',
       u.pontos - COALESCE(SUM(m.delta), 0), CURRENT_DATE - 30, FALSE, CURRENT_DATE - 30 + TIME '09:00'
FROM utilizadores u
LEFT JOIN movimentos_pontos m ON m.utilizador_id = u.id
GROUP BY u.id
HAVING u.pontos - COALESCE(SUM(m.delta), 0) <> 0;

INSERT INTO resgates (utilizador_id, beneficio_id, codigo, estado, criado_em)
SELECT u.id, b.id, 'UM-82D1E0', 'Usado', CURRENT_DATE - 9
FROM utilizadores u, beneficios b
WHERE u.email = 'rita.gomes@student.uma.pt' AND b.titulo = 'Café no bar da UMa';

-- 9. Notificações iniciais
INSERT INTO notificacoes (utilizador_id, titulo, texto, prioritaria, destino, criado_em)
SELECT u.id, n.titulo, n.texto, n.prio, n.destino, NOW() - n.ha
FROM utilizadores u
CROSS JOIN (VALUES
  ('Pedido aceite', 'Miguel Andrade aceitou o seu pedido para amanhã às 08:30. Já pode ver o contacto.', FALSE, 'pedidos', INTERVAL '2 hours'),
  ('Confirme a sua participação', 'A viagem com Luís Abreu foi concluída. Confirme para receber 10 pontos.', FALSE, 'pedidos', INTERVAL '2 days'),
  ('Novo pedido de lugar', 'João Pereira pediu lugar na sua viagem de ' || to_char(CURRENT_DATE + 2, 'DD/MM') || ' às 18:15.', FALSE, 'viagens', INTERVAL '3 hours')
) AS n(titulo, texto, prio, destino, ha)
WHERE u.email = 'rita.gomes@student.uma.pt';
