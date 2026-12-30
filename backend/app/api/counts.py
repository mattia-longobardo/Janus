from fastapi import APIRouter, Depends
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.db import get_db
from app.models import Access, Device

router = APIRouter(prefix="/api/counts", tags=["counts"])


@router.get("")
def counts(db: Session = Depends(get_db)) -> dict[str, int]:
    """The sidebar counters in one GROUP BY, instead of downloading every device every 15 s (feature 4).
    devices: approved, LAN-only and blocked (what /devices lists); pending: waiting for approval; guests."""
    by_access = dict(db.execute(select(Device.access, func.count()).group_by(Device.access)).all())
    pending = by_access.pop(Access.pending, 0)
    guests = by_access.pop(Access.guest, 0)
    return {"devices": sum(by_access.values()), "pending": pending, "guests": guests}
