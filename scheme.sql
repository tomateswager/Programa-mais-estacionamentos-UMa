-- UrbanMove — Esquema da base de dados (PostgreSQL)
SET client_encoding = 'UTF8';
-- Pode ser executado várias vezes: apaga as tabelas e volta a criá-las.

DROP TABLE IF EXISTS notificacoes, resgates, beneficios, movimentos_pontos,
  embarques_shuttle, viagens_shuttle, paragens_shuttle,
  pedidos_boleia, viagens_boleia, utilizadores CASCADE;

CREATE TABLE utilizadores (
  id SERIAL PRIMARY KEY,
  nome VARCHAR(120) NOT NULL,
  email VARCHAR(150) UNIQUE NOT NULL CHECK (email ~* '@(student\.)?uma\.pt$'),
  numero_cartao VARCHAR(30) UNIQUE NOT NULL,
  papel VARCHAR(30) NOT NULL DEFAULT 'estudante', -- estudante | docente | funcionario | operador
  telefone VARCHAR(30),
  veiculo VARCHAR(120),
  lugares_veiculo INT DEFAULT 3,
  origem_habitual VARCHAR(120) DEFAULT 'Centro do Funchal',
  hora_ida_habitual TIME DEFAULT '08:00',
  hora_regresso_habitual TIME DEFAULT '18:00',
  pontos INT NOT NULL DEFAULT 0 CHECK (pontos >= 0),
  termos_aceites BOOLEAN NOT NULL DEFAULT FALSE,
  criado_em TIMESTAMP DEFAULT NOW()
);

CREATE TABLE viagens_boleia (
  id SERIAL PRIMARY KEY,
  condutor_id INT NOT NULL REFERENCES utilizadores(id),
  origem VARCHAR(120) NOT NULL,
  destino VARCHAR(120) NOT NULL,
  data_viagem DATE NOT NULL,
  hora_partida TIME NOT NULL,
  pontos_recolha TEXT[] NOT NULL,
  lugares_totais INT NOT NULL CHECK (lugares_totais BETWEEN 1 AND 4),
  lugares_livres INT NOT NULL CHECK (lugares_livres >= 0 AND lugares_livres <= lugares_totais),
  estado VARCHAR(30) NOT NULL DEFAULT 'Publicada', -- Publicada | Concluida | Cancelada | Cancelada_Tardio
  pontos_condutor BOOLEAN NOT NULL DEFAULT FALSE,  -- o condutor recebeu os 10 pontos base desta viagem
  criado_em TIMESTAMP DEFAULT NOW()
);

CREATE TABLE pedidos_boleia (
  id SERIAL PRIMARY KEY,
  viagem_id INT NOT NULL REFERENCES viagens_boleia(id),
  passageiro_id INT NOT NULL REFERENCES utilizadores(id),
  ponto_recolha VARCHAR(120) NOT NULL,
  estado VARCHAR(30) NOT NULL DEFAULT 'Pendente',
  -- Pendente | Aceite | Recusado | Cancelado | Concluida_Por_Confirmar | Confirmada | Nao_Participou | Nao_Compareceu
  confirmado_passageiro BOOLEAN NOT NULL DEFAULT FALSE,
  confirmado_condutor BOOLEAN NOT NULL DEFAULT FALSE,
  pontos_atribuidos BOOLEAN NOT NULL DEFAULT FALSE,
  criado_em TIMESTAMP NOT NULL DEFAULT NOW(),
  UNIQUE (viagem_id, passageiro_id)
);

CREATE TABLE paragens_shuttle (
  id SERIAL PRIMARY KEY,
  nome VARCHAR(120) NOT NULL,
  ordem INT NOT NULL,
  minutos_desde_partida INT NOT NULL CHECK (minutos_desde_partida >= 0)
);

CREATE TABLE viagens_shuttle (
  id SERIAL PRIMARY KEY,
  sentido VARCHAR(60) NOT NULL, -- Centro -> Campus | Campus -> Centro
  data_viagem DATE NOT NULL,
  hora_partida TIME NOT NULL,
  adiamento_min INT NOT NULL DEFAULT 0,
  estado VARCHAR(30) NOT NULL DEFAULT 'Programada', -- Programada | Em curso | Concluida | Cancelada
  pontos_atribuidos BOOLEAN NOT NULL DEFAULT FALSE
);

CREATE TABLE embarques_shuttle (
  id SERIAL PRIMARY KEY,
  viagem_shuttle_id INT NOT NULL REFERENCES viagens_shuttle(id),
  numero_cartao VARCHAR(30) NOT NULL,
  leitor_id VARCHAR(50) NOT NULL,
  hora_embarque TIMESTAMP NOT NULL,
  UNIQUE (viagem_shuttle_id, numero_cartao) -- Garante idempotência contra leituras duplicadas
);

CREATE TABLE movimentos_pontos (
  id SERIAL PRIMARY KEY,
  utilizador_id INT NOT NULL REFERENCES utilizadores(id),
  titulo VARCHAR(150) NOT NULL,
  detalhe VARCHAR(200),
  delta INT NOT NULL,
  data_movimento DATE NOT NULL DEFAULT CURRENT_DATE,
  conta_limite_diario BOOLEAN NOT NULL DEFAULT FALSE,
  criado_em TIMESTAMP DEFAULT NOW()
);

CREATE TABLE beneficios (
  id SERIAL PRIMARY KEY,
  titulo VARCHAR(120) NOT NULL,
  local_uso VARCHAR(120) NOT NULL,
  custo INT NOT NULL CHECK (custo > 0),
  validade DATE NOT NULL
);

CREATE TABLE resgates (
  id SERIAL PRIMARY KEY,
  utilizador_id INT NOT NULL REFERENCES utilizadores(id),
  beneficio_id INT NOT NULL REFERENCES beneficios(id),
  codigo VARCHAR(20) UNIQUE NOT NULL,
  estado VARCHAR(20) NOT NULL DEFAULT 'Ativo', -- Ativo | Usado
  criado_em TIMESTAMP DEFAULT NOW()
);

CREATE TABLE notificacoes (
  id SERIAL PRIMARY KEY,
  utilizador_id INT NOT NULL REFERENCES utilizadores(id),
  titulo VARCHAR(150) NOT NULL,
  texto VARCHAR(300) NOT NULL,
  prioritaria BOOLEAN NOT NULL DEFAULT FALSE, -- ex.: cancelamento tardio
  destino VARCHAR(30),                        -- ecrã da app a abrir (pedidos, viagens, shuttle, pontos)
  lida BOOLEAN NOT NULL DEFAULT FALSE,
  criado_em TIMESTAMP DEFAULT NOW()
);
