import Link from "next/link";

const metrics = ["Receita do mês", "Resultado", "Caixa disponível", "Forecast comercial"];

export default function Dashboard() {
  return <div className="content">
    <p className="eyebrow">VISÃO GERAL</p>
    <h1 className="title">Bem-vindo ao InnovAgro 360.</h1>
    <p className="subtitle">Cadastre seus clientes e projetos para começar.</p>
    <section className="metrics">{metrics.map((label) => <div className="metric" key={label}>
      <div className="metric-label">{label}</div><div className="metric-value">—</div>
      <div className="trend">Aguardando integração dos dados</div>
    </div>)}</section>
    <div className="dashboard-grid">
      <section className="panel"><div className="panel-head"><span className="panel-title">Comece por aqui</span></div>
        <div className="list-row"><span>Contas e contatos</span><Link className="btn primary" href="/clientes?new=1">Novo cliente</Link></div>
        <div className="list-row"><span>Entregas e atividades</span><Link className="btn" href="/projetos">Ver projetos</Link></div>
      </section>
      <aside className="panel"><div className="panel-head"><span className="panel-title">Próximos 7 dias</span><span className="muted">Financeiro</span></div>
        <div className="records-empty">Previsões financeiras ainda não integradas.</div>
      </aside>
    </div>
  </div>;
}
