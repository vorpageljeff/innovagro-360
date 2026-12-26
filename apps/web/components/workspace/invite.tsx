"use client";
import { crmFetch } from "@/components/crm/session-fetch";
import { useEffect, useState } from "react";

export function Invite() {
  const [allowed, setAllowed] = useState<boolean | null>(null);
  useEffect(() => {
    crmFetch("/api/crm/invitations", {cache:"no-store"})
      .then(async res => {
        if (!res.ok) throw new Error();
        setAllowed((await res.json()).allowed);
      })
      .catch(() => setMessage("Entre novamente para consultar suas permissões."));
  }, []);
  const [link, setLink] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  async function create() {
    setBusy(true);
    setMessage("");
    try {
      const res = await crmFetch("/api/crm/invitations", {method:"POST"});
      const data = await res.json();
      if (!res.ok) return setMessage(data.message || "Entre novamente para gerar o convite.");
      setLink(location.origin + "/cadastro#convite=" + data.code);
    } catch { setMessage("Não foi possível gerar o convite."); }
    finally { setBusy(false); }
  }
  if (allowed === false) return null;
  if (allowed === null) return message ? <p role="alert">{message}</p> : null;
  return <section className="panel" style={{padding:22, marginBottom:20}}>
    <h2 style={{fontWeight:650}}>Convidar para o CRM</h2>
    <p className="subtitle">O administrador pode gerar um link para uma pessoa. Quem usar o link terá acesso aos dados comerciais da equipe. Envie em particular. Válido por 7 dias, para um único cadastro.</p>
    {link && <label className="field">Link de cadastro<input readOnly value={link} onFocus={e=>e.target.select()}/></label>}
    <div style={{display:"flex",gap:12,flexWrap:"wrap",marginTop:16}}>
      {link && <button className="btn primary" onClick={async()=>{
        try { await navigator.clipboard.writeText(link); setMessage("Link copiado."); }
        catch { setMessage("Selecione o link acima e copie manualmente."); }
      }}>Copiar link</button>}
      <button className={link ? "btn" : "btn primary"} disabled={busy} onClick={create}>{busy ? "Gerando…" : link ? "Gerar outro convite" : "Gerar convite"}</button>
    </div>
    <p role="status" className="subtitle">{message}</p>
  </section>;
}
