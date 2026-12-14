import { ESTADOS } from "../util.js";

export function Estado({ estado, texto, cor }) {
  const [t, c] = ESTADOS[estado] || [estado, "cz"];
  return <span className={`estado ${cor || c}`}>{texto || t}</span>;
}

// tipo: i (informação) | s (sucesso) | e (erro) | a (atenção)
export function Aviso({ tipo = "i", children, acao }) {
  if (!children) return null;
  return (
    <div className={`aviso ${tipo}`} role={tipo === "e" ? "alert" : "status"}>
      <span>{children}</span>
      {acao}
    </div>
  );
}

export function Botao({ tipo = "p", pequeno, largo, className = "", ...props }) {
  return <button className={`btn ${tipo} ${pequeno ? "sm" : ""} ${largo ? "largo" : ""} ${className}`} {...props} />;
}

export function Campo({ rotulo, erro, ajuda, children }) {
  return (
    <div className={`campo ${erro ? "erro" : ""}`}>
      <label>{rotulo}</label>
      {children}
      {erro && <span className="msg-erro">{erro}</span>}
      {ajuda && !erro && <span className="ajuda">{ajuda}</span>}
    </div>
  );
}

export function Janela({ titulo, children, aoFechar }) {
  return (
    <div className="fundo-modal" onClick={aoFechar}>
      <div className="janela" onClick={(e) => e.stopPropagation()} role="dialog" aria-label={titulo}>
        <h2>{titulo}</h2>
        {children}
      </div>
    </div>
  );
}

export function DadoDetalhe({ rotulo, valor, cinza }) {
  return (
    <div>
      <div className="texto-pequeno">{rotulo}</div>
      <div style={{ fontWeight: cinza ? 400 : 500, color: cinza ? "var(--cinza)" : undefined, marginTop: 2 }}>{valor}</div>
    </div>
  );
}

export function Carregar() {
  return <div className="carregar">A carregar…</div>;
}
