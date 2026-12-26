"""Exercise deadlines on a disposable, network-isolated copy of the database."""
import asyncio
import secrets
from datetime import UTC, datetime, timedelta

from httpx import ASGITransport, AsyncClient
from sqlalchemy import select, update

from app.api.v1.auth import digest
from app.core.config import settings
from app.core.security import decode_token, hash_password
from app.db.session import SessionLocal
from app.main import app
from app.models.identity import Membership, Organization, RefreshSession, User


async def check():
    assert settings.database_url == "postgresql+asyncpg://postgres@rec360db/postgres"
    password = secrets.token_urlsafe(24)
    email = f"web{secrets.token_hex(6)}@example.com"
    async with SessionLocal() as db:
        org = await db.scalar(select(Organization).where(Organization.slug == "voragon"))
        user = User(email=email, full_name="Session test", password_hash=hash_password(password))
        db.add(user)
        await db.flush()
        db.add(Membership(user_id=user.id, organization_id=org.id))
        await db.commit()
    async with AsyncClient(transport=ASGITransport(app=app),base_url="http://test/api/v1/") as client:
        async def login():
            result = await client.post("auth/web/login",json=dict(email=email,password=password,organization_slug="voragon"))
            assert result.status_code == 200
            return result.json()

        async def me(pair):
            return (await client.get("auth/me",headers={"Authorization":"Bearer "+pair["access_token"]})).status_code

        pair = await login()
        assert 28790 <= pair["expires_at"] - datetime.now(UTC).timestamp() <= 28800
        assert await me(pair) == 200
        credential = {"refresh_token":pair["refresh_token"]}
        assert (await client.post("auth/refresh",json=credential)).status_code == 401
        async def renew():
            return await client.post("auth/web/renew",json=credential)
        for result in await asyncio.gather(renew(),renew(),renew()):
            assert result.status_code == 200
            assert result.json()["expires_at"] == pair["expires_at"]
            assert await me(result.json()) == 200
        async def deadline(seconds):
            async with SessionLocal() as db:
                end = datetime.now(UTC) + timedelta(seconds=seconds)
                await db.execute(update(RefreshSession).where(
                    RefreshSession.token_hash == digest("web:" + credential["refresh_token"])
                ).values(expires_at=end))
                await db.commit()
                return int(end.timestamp())
        end = await deadline(30)
        short = (await renew()).json()
        assert decode_token(short["access_token"])["exp"] == end
        await deadline(-1)
        assert (await renew()).status_code == await me(pair) == 401
        second = await login()
        credential = {"refresh_token":second["refresh_token"]}
        assert (await client.post("auth/web/logout",json=credential)).status_code == 200
        assert (await renew()).status_code == await me(second) == 401
        print("8h cap, concurrent renewal, token expiry and logout OK")


if __name__ == "__main__":
    asyncio.run(check())
