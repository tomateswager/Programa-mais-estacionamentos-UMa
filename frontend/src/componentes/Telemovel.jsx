import { useEffect, useState } from "react";

const SEPARADORES = [
  ["inicio", "Início"],
  ["procurar", "Procurar"],
  ["pedidos", "Pedidos"],
  ["viagens", "Viagens"],
  ["shuttle", "Shuttle"],
  ["pontos", "Pontos"],
];

function horaAtual() {
  const d = new Date();
  return `${d.getHours()}:${String(d.getMinutes()).padStart(2, "0")}`;
}

// Moldura da app: barra de cima (verde) + conteúdo com scroll + menu de baixo
export default function Telemovel({ app, titulo, voltar, separador, semMenu, children, modal }) {
  const [relogio, setRelogio] = useState(horaAtual());
  useEffect(() => {
    const t = setInterval(() => setRelogio(horaAtual()), 30000);
    return () => clearInterval(t);
  }, []);

  const { utilizador, resumo, ir } = app;

  return (
    <div className="ecra-telemovel">
      <div className="telemovel">
        <header className="barra-topo">
          <div className="barra-estado">
            <span>{relogio}</span>
            <span>5G&nbsp; 100%</span>
          </div>
          <div className={`barra-linha ${voltar ? "com-voltar" : ""}`}>
            {voltar && (
              <button className="btn-voltar" onClick={voltar} aria-label="Voltar">
                ‹
              </button>
            )}
            <h1>{titulo}</h1>
            {utilizador?.termos_aceites && (
              <>
                <button className="chip-pontos" onClick={() => ir("pontos")}>
                  {resumo?.pontos ?? utilizador.pontos} pts
                </button>
                <button className="chip-notif" onClick={() => ir("notificacoes")}>
                  Notif. <b>{resumo?.notificacoesNaoLidas ?? 0}</b>
                </button>
                <button className="chip-perfil" onClick={() => ir("perfil")} aria-label="Perfil">
                  {utilizador.nome[0]}
                </button>
              </>
            )}
          </div>
        </header>

        <main className="conteudo">{children}</main>

        {!semMenu && (
          <nav className="menu-inferior">
            {SEPARADORES.map(([id, nome]) => (
              <button key={id} className={separador === id ? "ativo" : ""} onClick={() => ir(id)}>
                {nome}
              </button>
            ))}
          </nav>
        )}
        {modal}
      </div>
    </div>
  );
}
