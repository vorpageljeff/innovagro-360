"use client";
import { FormEvent, useEffect, useState } from "react";

export default function Cadastro() {
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);
  useEffect(() => {
    function readInvite() {
      const token = new URLSearchParams(location.hash.slice(1)).get("convite");
      if (token) {
        setCode(token);
        history.replaceState(history.state, "", location.pathname);
      }
    }
    readInvite();
    window.addEventListener("hashchange", readInvite);
    return () => window.removeEventListener("hashchange", readInvite);
  }, []);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    if (form.get("password") !== form.get("confirm")) return setError("As senhas precisam ser iguais.");
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/auth/register", {
        method:"POST", headers:{"Content-Type":"application/json"},
        body: JSON.stringify({full_name:form.get("full_name"), email:form.get("email"), password:form.get("password"), code:code.trim()})
      });
      if (!response.ok) return setError((await response.json()).message);
      setDone(true);
    } catch {
      setError("Falha na conexão. Tente entrar para confirmar o cadastro.");
    } finally { setBusy(false); }
  }
  return <main className="login-page">
    <section className="panel login-card" style={{minWidth:0}}>
      <p className="eyebrow">INNOVAGRO 360</p>
      <h1 className="title">{done ? "Cadastro concluído" : "Crie sua conta"}</h1>
      {done ? <>
        <p className="subtitle">Use o e-mail e a senha que você escolheu para acessar o CRM.</p>
        <a className="btn primary login-submit" href="/login">Entrar no CRM</a>
      </> : <>
        <p className="subtitle">Use o convite do administrador para entrar na equipe.</p>
        <form onSubmit={submit} method="post">
          <label className="field">Código do convite
            <input required autoComplete="off" type="password" placeholder="Cole o código ou o link recebido" value={code}
              onChange={e=>setCode(e.target.value.split("#convite=").pop()?.trim() || "")} />
          </label>
          <label className="field">Nome completo<input name="full_name" autoComplete="name" required minLength={2} maxLength={160}/></label>
          <label className="field">E-mail de acesso<input type="email" name="email" autoComplete="email" required maxLength={254}/></label>
          <label className="field">Senha<input type="password" name="password" autoComplete="new-password" required minLength={6} maxLength={128} placeholder="Mínimo de 6 caracteres"/></label>
          <label className="field">Confirme sua senha<input type="password" name="confirm" autoComplete="new-password" required minLength={6} maxLength={128}/></label>
          {error && <p role="alert" className="form-error">{error}</p>}
          <button className="btn primary login-submit" disabled={busy}>{busy ? "Salvando…" : "Criar minha conta"}</button>
        </form>
        <p className="demo-hint"><a href="/login" style={{color:"var(--accent)",fontSize:14}}>Já tenho conta. Entrar</a></p>
      </>}
    </section>
  </main>;
}
