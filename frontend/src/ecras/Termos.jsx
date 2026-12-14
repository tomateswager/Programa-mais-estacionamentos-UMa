import { useState } from "react";
import { api } from "../api.js";
import { Aviso, Botao } from "../componentes/Base.jsx";
import Telemovel from "../componentes/Telemovel.jsx";

export const TERMOS = [
  "A UrbanMove coordena deslocações entre membros da UMa. Não presta serviços de transporte.",
  "Não assume responsabilidade civil pela condução nem pela operação física do shuttle.",
  "Só podem usar a plataforma pessoas com conta institucional da UMa.",
  "Os dados pessoais são tratados de acordo com o RGPD. Os contactos só aparecem depois de um pedido ser aceite.",
  "No shuttle, o leitor do cartão só envia o n.º institucional, a viagem e a hora do embarque.",
  "Os pontos não têm valor monetário e só podem ser trocados por benefícios.",
];

export default function Termos({ app }) {
  const { utilizador, setUtilizador, voltar, sair, ir } = app;
  const jaAceites = utilizador.termos_aceites;
  const [aceito, setAceito] = useState(jaAceites);
  const [erro, setErro] = useState("");

  async function continuar() {
    if (jaAceites) return voltar();
    try {
      setUtilizador(await api.post(`/utilizadores/${utilizador.id}/termos`));
      ir("inicio");
    } catch (e) {
      setErro(e.message);
    }
  }

  return (
    <Telemovel app={app} titulo="Termos de utilização" voltar={jaAceites ? voltar : sair} semMenu={!jaAceites}>
      {!jaAceites && <Aviso tipo="i">É o seu primeiro acesso. Leia e aceite os termos para continuar.</Aviso>}
      <Aviso tipo="e">{erro}</Aviso>
      <div className="cartao" style={{ gap: 10 }}>
        {TERMOS.map((t, i) => (
          <div className="linha inicio" key={i}>
            <b style={{ color: "var(--verde)", fontSize: 13 }}>{i + 1}.</b>
            <span className="cresce" style={{ fontSize: 13.5, lineHeight: 1.4 }}>
              {t}
            </span>
          </div>
        ))}
      </div>
      <label className="caixa">
        <input type="checkbox" checked={aceito} disabled={jaAceites} onChange={(e) => setAceito(e.target.checked)} />
        Li e aceito os termos de utilização
      </label>
      <Botao largo disabled={!aceito} onClick={continuar}>
        Continuar
      </Botao>
    </Telemovel>
  );
}
