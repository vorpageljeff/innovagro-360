"use client";
import { FormEvent, useState } from "react";

export default function Recuperar() {
  const [email, setEmail] = useState("");
  const [step, setStep] = useState<"request" | "confirm" | "done">("request");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const confirming = step === "confirm";

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const password = form.get("password");
    if (password !== form.get("repeat")) return setError("As senhas precisam ser iguais.");
    setError("");
    setBusy(true);
    try {
      const response = await fetch("/api/auth/verification", {
        method: "POST", headers: {"Content-Type":"application/json"},
        body: JSON.stringify({action: step, email: email.trim(), otp: form.get("otp"), password})
      });
      if (!response.ok) return setError((await response.json()).message);
      setStep(confirming ? "done" : "confirm");
    } catch {
      setError("Falha na conexão. Tente novamente.");
    } finally { setBusy(false); }
  }

  return <main className="login-page">
    <section className="panel login-card" style={{minWidth:0}}>
      <p className="eyebrow">INNOVAGRO 360</p>
      <h1 className="title">{step === "done" ? "Senha alterada" : confirming ? "Crie uma nova senha" : "Recuperar senha"}</h1>
      {step === "done" ? <a className="btn primary login-submit" href="/login">Entrar com a nova senha</a> :
        <form method="post" onSubmit={submit}>
          <p className="subtitle" role="status">{confirming
            ? "Se a conta tiver WhatsApp confirmado, você receberá um código válido por 5 minutos. Não compartilhe o código."
            : "Informe o e-mail de acesso para receber um código no WhatsApp cadastrado."}</p>
          <label className="field">E-mail<input required readOnly={confirming || busy} type="email" autoComplete="username" value={email} onChange={e=>setEmail(e.target.value)}/></label>
          {confirming && <>
            <label className="field">Código do WhatsApp<input name="otp" required autoComplete="one-time-code" inputMode="numeric" pattern="[0-9]{6}" maxLength={6} placeholder="6 dígitos"/></label>
            <label className="field">Nova senha<input type="password" name="password" required minLength={12} maxLength={128} autoComplete="new-password" placeholder="Mínimo de 12 caracteres"/></label>
            <label className="field">Confirme a nova senha<input type="password" name="repeat" required minLength={12} maxLength={128} autoComplete="new-password"/></label>
          </>}
          {error && <p role="alert" className="form-error">{error}</p>}
          <button disabled={busy} className="btn primary login-submit">{busy ? "Aguarde…" : confirming ? "Salvar nova senha" : "Receber código pelo WhatsApp"}</button>
          {confirming && <p className="demo-hint">Não recebeu? Aguarde 1 minuto e <button type="button" disabled={busy} style={{color:"var(--accent)"}} onClick={()=>{setError("");setStep("request");}}>solicite outro código</button>.</p>}
          <p className="demo-hint"><a style={{color:"var(--accent)",fontSize:14}} href="/login">Voltar ao login</a></p>
        </form>}
    </section>
  </main>;
}
