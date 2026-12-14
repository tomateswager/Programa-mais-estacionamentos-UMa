# UrbanMove — Mobilidade partilhada no Campus da Penteada (UMa)

Protótipo funcional de uma plataforma de **carpooling académico** e **shuttle universitário** para a comunidade da Universidade da Madeira: estudantes, docentes e funcionários partilham boleias entre o centro do Funchal e o campus, consultam o shuttle e ganham **pontos de sustentabilidade** que trocam por benefícios no campus (café, impressões, cantina, parque).

> Projeto de grupo da unidade curricular de **Engenharia de Requisitos** (Licenciatura em Engenharia Informática, Universidade da Madeira, 2026/27). Desenvolvido a partir dos requisitos elicitados, priorizados e especificados pela equipa, com critérios de aceitação verificáveis.

**Autor deste repositório:** João Freitas

---

## Do protótipo no Figma à aplicação

Antes da implementação, todos os ecrãs foram desenhados num protótipo de alta fidelidade no Figma (35 ecrãs: 29 da app do utilizador e 6 da área do operador), usado para validar os percursos de interação. A aplicação funcional segue esse design.

<p align="center">
  <img src="docs/figma/u03-inicio.png" width="23%" alt="Início" />
  <img src="docs/figma/u04-procurar-boleia.png" width="23%" alt="Procurar boleia" />
  <img src="docs/figma/u06-detalhe-da-viagem.png" width="23%" alt="Detalhe da viagem" />
  <img src="docs/figma/u17-gerir-pedidos.png" width="23%" alt="Gerir pedidos" />
</p>
<p align="center">
  <img src="docs/figma/o01-operador-viagens-do-shuttle.png" width="94%" alt="Operador: viagens do shuttle" />
</p>

- [Ver todos os ecrãs do protótipo](docs/figma/README.md)
- [Abrir o protótipo no Figma](https://www.figma.com/design/4GnjJrLyqjgdzKfuFYhDhE/UrbanMove-%E2%80%93-Prot%C3%B3tipo--Grupo-7-?node-id=0-1)

## Funcionalidades

**App do utilizador (vista de telemóvel)**
- Entrada só com contas institucionais (`@uma.pt` / `@student.uma.pt`) e aceitação dos termos no primeiro acesso
- Publicar boleias (origem, destino, data, hora, pontos de recolha, lugares) com validação de todos os campos
- Pesquisar boleias por origem, destino, data e intervalo horário
- Pedir lugar, com limite de **um pedido a cada 60 minutos** (cancelar não contorna a regra)
- Condutor aceita ou recusa pedidos; o contacto só fica visível depois de aceite
- Cancelamento de pedidos e de viagens, com **cancelamento tardio** (< 30 min) e notificação prioritária
- Confirmação bilateral da viagem realizada e atribuição de pontos (máx. 4 viagens com pontos por dia)
- Consulta de horários e paragens do shuttle, notificações e resgate de benefícios com código único

**Área do operador do shuttle (vista de computador)**
- Iniciar, adiar, alterar horário, cancelar e concluir viagens
- Simulador do leitor de cartões UMa (registo de embarques idempotente)
- Gestão de rotas e paragens e indicadores de utilização

## Tecnologias

| Camada | Tecnologia |
|---|---|
| Frontend | React + Vite |
| Backend / API REST | Node.js + Express |
| Base de dados | PostgreSQL |

Regras de negócio no servidor, com **transações e bloqueio de registos** para manter os lugares e os pontos consistentes (nunca há mais reservas do que lugares, nem lugares negativos).

## Arquitetura

```
React (localhost:5173)  ──HTTP/JSON──▶  API Express (localhost:3001)  ──SQL──▶  PostgreSQL (urbanmove)
```

```
servidor.js            API Express com todas as regras de negócio
scheme.sql             tabelas e restrições da base de dados
seed.sql               dados de demonstração (datas relativas ao dia em que é executado)
frontend/src/
  App.jsx              sessão e navegação entre ecrãs
  api.js               chamadas à API
  componentes/         componentes reutilizáveis (barra, menu, avisos, botões, janelas)
  ecras/               ecrãs da app do utilizador
  operador/            ecrãs do operador do shuttle
testes/
  criterios-aceitacao.mjs   verificação automática dos critérios de aceitação contra a API
```

## Como executar (Windows)

**Requisitos:** [Node.js](https://nodejs.org) e [PostgreSQL](https://www.postgresql.org/download/windows/) (versão 16 ou superior), com a palavra-passe `postgres` para o utilizador `postgres`.

1. Clonar o repositório.
2. Fazer duplo clique em **`EXECUTAR.bat`**.

O script instala as dependências (só da primeira vez), cria e preenche a base de dados com dados de demonstração, arranca a API e o frontend e abre o browser em **http://localhost:5173**. Para repor os dados, basta voltar a executá-lo.

Manualmente: `npm install` e `node servidor.js` na pasta principal; `npm install` e `npm run dev` na pasta `frontend`; a base de dados prepara-se com `preparar_bd.bat` (ou `psql -U postgres -d urbanmove -f scheme.sql -f seed.sql`).

## Contas de demonstração

Palavra-passe de todas as contas: **`uma2026`**

| Conta | Para experimentar |
|---|---|
| `rita.gomes@student.uma.pt` | Fluxos de passageira e condutora |
| `ana.sousa@uma.pt` | Receber e gerir pedidos de reserva |
| `carla.freitas@student.uma.pt` | Primeiro acesso (aceitação dos termos) |
| `operador.shuttle@uma.pt` | Gestão do shuttle e simulador do leitor de cartões |

## Requisitos e critérios de aceitação

Os 10 requisitos prioritários (autenticação institucional, publicação, pesquisa, pedidos de reserva, aceitação/recusa, gestão de lugares, horários do shuttle, intervalo entre pedidos e cancelamentos de pedidos e de viagens) têm **50 critérios de aceitação**, verificados automaticamente:

```
node testes/criterios-aceitacao.mjs . http://localhost:3001
```

Resultado: **49/50 cumpridos**. O critério restante (exigir sessão autenticada em cada pedido à API) é uma limitação assumida do protótipo: a autenticação institucional real da UMa não está integrada e a entrada usa uma palavra-passe de demonstração.

## Limitações conhecidas

- A autenticação é simulada (não há ligação ao serviço de autenticação da UMa) e a API não usa sessões/tokens.
- O leitor de cartões do shuttle é simulado.
- A informação de micro-mobilidade (bicicletas e trotinetas) e de ocupação dos parques ficou fora do âmbito deste protótipo.
- Pensado para correr localmente, em Windows, para demonstração.
