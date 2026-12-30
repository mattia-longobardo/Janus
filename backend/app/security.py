import secrets

from fastapi import Header, HTTPException, Request, status

from app.config import settings

WRITE_METHODS = frozenset({"POST", "PUT", "PATCH", "DELETE"})
READ_ONLY_MESSAGE = "your account is read-only: ask an admin to make this change"


def require_internal(x_janus_internal_token: str | None = Header(default=None)) -> None:
    if not settings.internal_token:
        raise HTTPException(status.HTTP_503_SERVICE_UNAVAILABLE, "JANUS_INTERNAL_TOKEN is not configured")
    supplied = (x_janus_internal_token or "").encode("utf-8", "surrogateescape")
    if not secrets.compare_digest(supplied, settings.internal_token.encode("utf-8")):
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "missing or invalid internal token")


def is_admin(role: str | None) -> bool:
    """better-auth stores roles as a comma-separated list ("admin", "user", "admin,user")."""
    return "admin" in {part.strip() for part in (role or "").split(",")}


def require_admin(x_janus_role: str | None = Header(default=None)) -> None:
    if not is_admin(x_janus_role):
        raise HTTPException(status.HTTP_403_FORBIDDEN, READ_ONLY_MESSAGE)


def require_admin_for_writes(request: Request, x_janus_role: str | None = Header(default=None)) -> None:
    """Deny by default: every write needs the admin role the web proxy forwards from the session (`user` is
    read-only). A caller that holds the internal token but sends no role (a script) is treated as read-only too."""
    if request.method in WRITE_METHODS:
        require_admin(x_janus_role)
