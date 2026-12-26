import hmac
import logging
import re
import secrets
from datetime import UTC, datetime, timedelta

from fastapi import APIRouter, BackgroundTasks, HTTPException
from pydantic import BaseModel, EmailStr, Field
from sqlalchemy import select, update
from starlette.concurrency import run_in_threadpool

from app.api.dependencies import DB
from app.core.config import settings
from app.core.security import hash_password
from app.models.identity import Invitation, Membership, Organization, PhoneChallenge, RefreshSession, User
from app.services.evolution import evolution_request

router = APIRouter(prefix="/auth/recovery", tags=["Autenticação"])


class RequestCode(BaseModel):
    email: EmailStr


class Reset(RequestCode):
    otp: str = Field(pattern=r"^[0-9]{6}$")
    password: str = Field(min_length=12, max_length=128)


def normalize_phone(raw: str):
    phone = re.sub(r"[ ().-]", "", raw).removeprefix("+")
    if not re.fullmatch(r"[1-9][0-9]{9,14}", phone):
        raise ValueError("Inclua o código do país.")
    return phone


def sign(subject, phone, code):
    return hmac.digest(settings.app_secret_key.encode(), f"otp:{subject}:{phone}:{code}".encode(), "sha256").hex()


async def deliver(phone, code, purpose):
    try:
        state = await evolution_request("GET", "instance/connectionState")
        if state.get("instance", {}).get("state") != "open":
            raise HTTPException(503)
        await evolution_request("POST", "message/sendText", {
            "number": phone,
            "text": f"[InnovAgro 360] Código de {purpose}: {code}. Válido por 5 minutos. Não compartilhe. Se não solicitou, ignore."
        })
    except HTTPException:
        logging.warning("WhatsApp verification unavailable")
        raise HTTPException(503, "WhatsApp indisponível. Tente novamente em um minuto.") from None


async def background_delivery(phone, code):
    try:
        await deliver(phone, code, "recuperação")
    except HTTPException:
        pass  # Keep the public response independent of account existence.


async def issue(db, subject, phone):
    # Caller holds the corresponding user or invitation lock, including on first issuance.
    now = datetime.now(UTC)
    row = await db.get(PhoneChallenge, subject)
    if row is None:
        row = PhoneChallenge(subject=subject, window_start=now, sends=0)
        db.add(row)
    elif now - row.sent_at < timedelta(minutes=1):
        return None
    elif now - row.window_start >= timedelta(hours=1):
        row.window_start, row.sends = now, 0
    elif row.sends >= 5:
        return None
    code = f"{secrets.randbelow(1000000):06d}"
    row.sent_at, row.attempts = now, 0
    row.sends += 1
    row.signature = sign(subject, phone, code)
    await db.commit()
    return code


async def consume(db, subject, phone, code):
    row = await db.get(PhoneChallenge, subject)
    if row and row.signature and row.attempts < 5 and datetime.now(UTC) - row.sent_at < timedelta(minutes=5):
        if hmac.compare_digest(row.signature, sign(subject, phone, code)):
            row.signature = ""
            return
        row.attempts += 1
        await db.commit()
    raise HTTPException(400, "Código inválido ou expirado. Solicite outro código.")


async def account(db, email):
    return await db.scalar(select(User).join(Membership).join(Organization, Organization.id == Membership.organization_id)
        .where(User.email == email.lower(), User.active, User.verified_phone.is_not(None),
               Membership.active, Organization.active, Organization.id == settings.evolution_organization_id)
        .with_for_update(of=User))


@router.post("/request", status_code=202)
async def request_code(data: RequestCode, db: DB, tasks: BackgroundTasks):
    user = await account(db, data.email)
    if user:
        code = await issue(db, f"reset:{user.id}", user.verified_phone)
        if code:
            tasks.add_task(background_delivery, user.verified_phone, code)
    return {"accepted": True}


@router.post("/confirm")
async def confirm(data: Reset, db: DB):
    user = await account(db, data.email)
    if not user:
        raise HTTPException(400, "Código inválido ou expirado. Solicite outro código.")
    await consume(db, f"reset:{user.id}", user.verified_phone, data.otp)
    user.password_hash = await run_in_threadpool(hash_password, data.password)
    user.reset_at = datetime.now(UTC)
    await db.execute(update(RefreshSession).where(RefreshSession.user_id == user.id,
        RefreshSession.revoked_at.is_(None)).values(revoked_at=user.reset_at))
    await db.execute(update(Invitation).where(Invitation.target_id == user.id,
        Invitation.used_at.is_(None)).values(expires_at=user.reset_at))
    await db.commit()
    return {"changed": True}
