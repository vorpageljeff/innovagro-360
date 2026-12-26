"""Run only on an isolated restored rec360db with a manager. No external sends."""
import asyncio
import re
import secrets
from datetime import UTC, datetime, timedelta
from unittest.mock import patch

from httpx import AsyncClient, ASGITransport
from sqlalchemy import select, update
from app.core.config import settings
from app.db.session import SessionLocal
from app.main import app
from app.models.identity import User, PhoneChallenge, Organization, Membership
from app.api.v1.registration import issue_invite


async def check():
    assert settings.database_url == "postgresql+asyncpg://postgres@rec360db/postgres"
    async with SessionLocal() as db:
        org = await db.scalar(select(Organization).where(Organization.slug == "voragon"))
        settings.evolution_organization_id = str(org.id)
        members = (await db.scalars(select(Membership).where(Membership.organization_id == org.id))).all()
        manager = next(m for m in members if any(p.key == "team.invite" for r in m.roles for p in r.permissions))
        invite = issue_invite(db, org.id, manager.user_id)
        await db.commit()
    codes = []
    async def fake(method, path, payload=None):
        if method == "GET":
            return {"instance":{"state":"open"}}
        assert payload["number"] == "595900000000"
        codes.append(re.search(r"[0-9]{6}", payload["text"])[0])
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test/api/v1/") as c:
        async def post(path, data, status):
            r = await c.post("auth/"+path, json=data)
            assert r.status_code == status, (path, r.status_code, r.text[:90] if r.status_code>=400 else "")
            return r.json()
        with patch("app.api.v1.recovery.evolution_request", fake):
            contact = dict(phone="+595 900 000000", code=invite)
            email = dict(email=f"test{secrets.token_hex(6)}@example.com")
            await post("recovery/request", email, 202)
            assert not codes
            await post("register/phone", contact, 200)
            await post("register/phone", contact, 429)
            password = secrets.token_urlsafe(20)
            form = dict(**contact, **email, full_name="Test User", password=password, otp=codes[0])
            await post("register", dict(form, phone="5545999999999"), 400)
            await post("register", form, 201)
            await post("register", form, 400)
            login = dict(**email, password=password, organization_slug="voragon")
            pair = await post("login", login, 200)
            for _ in range(2):
                await post("recovery/request", email, 202)
            assert len(codes) == 2
            reset = dict(**email, password=secrets.token_urlsafe(20), otp=codes[-1])
            for _ in range(5):
                await post("recovery/confirm", dict(reset, otp=f"{(int(codes[-1])+1)%1000000:06}"), 400)
            await post("recovery/confirm", reset, 400)
            async def age():
                async with SessionLocal() as db:
                    await db.execute(update(PhoneChallenge).values(sent_at=datetime.now(UTC)-timedelta(minutes=6)))
                    await db.commit()
            await age()
            await post("recovery/request", email, 202)
            await age()
            await post("recovery/confirm", dict(reset, otp=codes[-1]), 400)
            await post("recovery/request", email, 202)
            reset["otp"] = codes[-1]
            await post("recovery/confirm", reset, 200)
            await post("recovery/confirm", reset, 400)
            await post("login", login, 401)
            await post("refresh", dict(refresh_token=pair["refresh_token"]), 401)
            fresh = await post("login", dict(login, password=reset["password"]), 200)
            for token, expected in [(pair,401), (fresh,200)]:
                assert (await c.get("auth/me", headers={"Authorization":"Bearer "+token["access_token"]})).status_code == expected
            print("Registration, verification, limits, expiry, reset, reuse and sessions OK")


if __name__ == "__main__":
    asyncio.run(check())
