import secrets
from datetime import UTC, datetime, timedelta

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, EmailStr, Field, field_validator
from sqlalchemy import select, update
from sqlalchemy.exc import IntegrityError
from starlette.concurrency import run_in_threadpool

from app.api.dependencies import Auth, DB
from app.api.v1.auth import digest
from app.api.v1.recovery import consume, deliver, issue, normalize_phone
from app.core.config import settings
from app.core.security import hash_password
from app.models.identity import Invitation, Membership, Organization, RefreshSession, User

router = APIRouter(tags=["Cadastro"])
INVITE = "team.invite"


class PhoneRequest(BaseModel):
    code: str = Field(min_length=32, max_length=128)
    phone: str = Field(max_length=30)

    @field_validator("phone")
    @classmethod
    def phone_number(cls, value):
        return normalize_phone(value)


class Registration(PhoneRequest):
    otp: str = Field(pattern=r"^[0-9]{6}$")
    full_name: str = Field(min_length=2, max_length=160)
    email: EmailStr
    password: str = Field(min_length=6, max_length=128)

    @field_validator("full_name", mode="before")
    @classmethod
    def trim_name(cls, value):
        return value.strip() if isinstance(value, str) else value


def issue_invite(db, organization_id, issuer_id, target_id=None):
    code = secrets.token_urlsafe(32)
    db.add(Invitation(organization_id=organization_id, issuer_id=issuer_id,
                      target_id=target_id, token_hash=digest(code),
                      expires_at=datetime.now(UTC) + timedelta(days=7)))
    return code


@router.post("/crm/invitations")
async def invite(auth: Auth, db: DB):
    if INVITE not in auth.permissions:
        raise HTTPException(403, "Apenas o administrador pode criar convites.")
    code = issue_invite(db, auth.organization_id, auth.user.id)
    await db.commit()
    return {"code": code}


async def valid_invitation(data, db):
    invalid = HTTPException(400, "Convite inválido, vencido ou já utilizado. Peça outro ao administrador.")
    invitation = await db.scalar(select(Invitation).where(
        Invitation.token_hash == digest(data.code), Invitation.used_at.is_(None)
    ).with_for_update())
    if not invitation or invitation.expires_at <= datetime.now(UTC):
        raise invalid
    org = invitation.organization_id
    if not await db.scalar(select(Organization.active).where(Organization.id == org)):
        raise invalid
    issuer = await db.scalar(select(Membership).join(User).where(
        Membership.user_id == invitation.issuer_id, Membership.organization_id == org,
        Membership.active.is_(True), User.active.is_(True)))
    if not issuer or not any(p.key == INVITE for role in issuer.roles for p in role.permissions):
        raise invalid
    if str(org) != settings.evolution_organization_id:
        raise invalid
    return invitation


@router.post("/auth/register/phone")
async def send_phone_code(data: PhoneRequest, db: DB):
    invitation = await valid_invitation(data, db)
    otp = await issue(db, f"invite:{invitation.id}", data.phone)
    if not otp:
        raise HTTPException(429, "Aguarde 1 minuto entre envios. Limite de 5 por hora.")
    await deliver(data.phone, otp, "cadastro")
    return {"sent": True}


@router.post("/auth/register", status_code=201)
async def register(data: Registration, db: DB):
    invitation = await valid_invitation(data, db)
    org = invitation.organization_id
    await consume(db, f"invite:{invitation.id}", data.phone, data.otp)
    email = data.email.lower()
    conflict = HTTPException(409, "E-mail já cadastrado. Entre na sua conta ou use outro e-mail.")
    existing = await db.scalar(select(User.id).where(User.email == email))
    if existing and existing != invitation.target_id:
        raise conflict
    if invitation.target_id:
        # Provisioned privately for a pre-existing account. Public invites never accept a target.
        user = await db.scalar(select(User).join(Membership).where(
            User.id == invitation.target_id, User.active.is_(True),
            Membership.organization_id == org, Membership.active.is_(True)).with_for_update())
        if not user or user.id == invitation.issuer_id:
            raise HTTPException(400, "Convite inválido.")
        user.reset_at = datetime.now(UTC)
        await db.execute(update(RefreshSession).where(
            RefreshSession.user_id == user.id, RefreshSession.revoked_at.is_(None)
        ).values(revoked_at=datetime.now(UTC)))
    else:
        user = User()
        db.add(user)
    user.verified_phone = data.phone
    user.email = email
    user.full_name = data.full_name
    user.password_hash = await run_in_threadpool(hash_password, data.password)
    invitation.used_at = datetime.now(UTC)
    try:
        await db.flush()
        if not invitation.target_id:
            db.add(Membership(user_id=user.id, organization_id=org))
        invitation.target_id = user.id
        await db.commit()
    except IntegrityError as exc:
        await db.rollback()
        raise HTTPException(409, "E-mail ou WhatsApp já cadastrado.") from exc
    return {"registered": True}
