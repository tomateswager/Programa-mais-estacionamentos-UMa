import { useState } from "react";
import { api } from "../api.js";
import { Aviso, Botao, Campo, Janela } from "../componentes/Base.jsx";
import { TERMOS } from "./Termos.jsx";

// Contas de demonstração (dados do seed.sql)
const CONTAS = [
  ["Rita (estudante)", "rita.gomes@student.uma.pt"],
  ["Ana (docente)", "ana.sousa@uma.pt"],
  ["Carla (1.º acesso)", "carla.freitas@student.uma.pt"],
  ["Operador do shuttle", "operador.shuttle@uma.pt"],
];

export default function Login({ aoEntrar }) {
  const [email, setEmail] = useState("rita.gomes@student.uma.pt");
  const [palavraPasse, setPalavraPasse] = useState("uma2026");
  const [erro, setErro] = useState("");
  const [aEntrar, setAEntrar] = useState(false);
  const [verTermos, setVerTermos] = useState(false);

  async function entrar(e) {
    e?.preventDefault();
    setErro("");
    setAEntrar(true);
    try {
      aoEntrar(await api.post("/login", { email, palavraPasse }));
    } catch (err) {
      setErro(err.message);
    } finally {
      setAEntrar(false);
    }
  }

  return (
    <div className="ecra-telemovel">
      <div className="telemovel login">
        <div className="marca">
          <h1>UrbanMove</h1>
          <p>Mobilidade partilhada no Campus da Penteada</p>
        </div>
        <form className="folha" onSubmit={entrar}>
          <div className="titulo">Entrar</div>
          <p style={{ color: "var(--cinza)" }}>Use a sua conta institucional da Universidade da Madeira.</p>
          <Aviso tipo="e">{erro}</Aviso>
          <Campo rotulo="E-mail institucional">
            <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="username" />
          </Campo>
          <Campo rotulo="Palavra-passe">
            <input type="password" value={palavraPasse} onChange={(e) => setPalavraPasse(e.target.value)} autoComplete="current-password" />
          </Campo>
          <Botao type="submit" largo disabled={aEntrar}>
            {aEntrar ? "A entrar…" : "Entrar com a conta UMa"}
          </Botao>
          <p className="texto-pequeno">Ao entrar aceita os termos de utilização. Só membros da UMa podem usar a plataforma.</p>
          <div className="linha">
            <button type="button" className="link" onClick={() => setVerTermos(true)}>
              Termos de utilização
            </button>
            <span className="texto-cinza">·</span>
            <button type="button" className="link" onClick={() => setEmail("operador.shuttle@uma.pt")}>
              Sou operador do shuttle
            </button>
          </div>
          <div className="texto-pequeno" style={{ marginTop: 6 }}>Contas de demonstração (palavra-passe: <strong>uma2026</strong>):</div>
          <div className="contas-demo">
            {CONTAS.map(([nome, mail]) => (
              <button type="button" key={mail} className={`chip ${email === mail ? "on" : ""}`} onClick={() => setEmail(mail)}>
                {nome}
              </button>
            ))}
          </div>
        </form>
        {verTermos && (
          <Janela titulo="Termos de utilização" aoFechar={() => setVerTermos(false)}>
            {TERMOS.map((t, i) => (
              <p key={i}>
                <b style={{ color: "var(--verde)" }}>{i + 1}.</b> {t}
              </p>
            ))}
            <Botao onClick={() => setVerTermos(false)}>Fechar</Botao>
          </Janela>
        )}
      </div>
    </div>
  );
}
