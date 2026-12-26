"""A per-browser session with an absolute deadline and independent short access tokens."""
import secrets
from datetime import UTC, datetime, timedelta

from fastapi import APIRouter, HTTPException, Response
from sqlalchemy import select, update

from app.api.dependencies import DB
from app.api.v1.auth import authenticate, digest
from app.core.config import settings
from app.core.security import create_token
from app.models.identity import Membership, Organization, RefreshSession, User
from app.schemas.auth import LoginRequest, RefreshRequest

router = APIRouter(prefix="/auth/web", tags=["Autenticação"])
LIFETIME = timedelta(hours=8)


def access(session, response):
    response.headers["Cache-Control"] = "no-store"
    token = create_token(session.user_id, session.organization_id, "access",
                         timedelta(minutes=settings.access_token_minutes),
                         session_id=session.id, deadline=session.expires_at)
    return {"access_token": token, "expires_at": int(session.expires_at.timestamp())}


@router.post("/login")
async def web_login(data: LoginRequest, db: DB, response: Response):
    row = await authenticate(data, db)
    secret = secrets.token_urlsafe(32)
    session = RefreshSession(user_id=row.User.id, organization_id=row.Organization.id,
                             token_hash=digest("web:" + secret), expires_at=datetime.now(UTC) + LIFETIME)
    db.add(session)
    await db.commit()
    return {**access(session, response), "refresh_token": secret}


@router.post("/renew")
async def renew(data: RefreshRequest, db: DB, response: Response):
    # Read-only so concurrent requests from multiple tabs never invalidate one another.
    session = await db.scalar(select(RefreshSession)
        .join(User, User.id == RefreshSession.user_id)
        .join(Organization, Organization.id == RefreshSession.organization_id)
        .join(Membership, (Membership.user_id == User.id) & (Membership.organization_id == Organization.id))
        .where(RefreshSession.token_hash == digest("web:" + data.refresh_token),
               RefreshSession.revoked_at.is_(None), RefreshSession.expires_at > datetime.now(UTC),
               User.active, Membership.active, Organization.active))
    if not session:
        raise HTTPException(401, "Sessão expirada. Entre novamente.")
    return access(session, response)


@router.post("/logout")
async def logout(data: RefreshRequest, db: DB):
    await db.execute(update(RefreshSession).where(
        RefreshSession.token_hash == digest("web:" + data.refresh_token),
        RefreshSession.revoked_at.is_(None)).values(revoked_at=datetime.now(UTC)))
    await db.commit()
    return {"ok": True}
