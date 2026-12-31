"""Access hours: when a group's (or the guests') Internet is on. Outside them the device keeps the LAN only.

A schedule is None (always on) or a list of slots `{days: [0-6, 0 = Monday], from: "HH:MM", to: "HH:MM"}`. `to` not
after `from` ends the next day and the slot belongs to the day it starts; equal times mean 24 hours. Slots add up.
Times are wall-clock times in Janus' time zone: across a DST change a slot is an hour shorter or longer.
"""
import re
from collections.abc import Iterable
from datetime import UTC, date, datetime, time, timedelta
from typing import Any
from zoneinfo import ZoneInfo

HHMM = re.compile(r"([01]\d|2[0-3]):[0-5]\d")
MAX_SLOTS = 6
HORIZON_DAYS = 8   # a weekly schedule repeats: whatever does not change in a week never changes
Schedule = list[dict[str, Any]]
Span = tuple[datetime, datetime]


class ScheduleError(ValueError):
    pass


def normalize(value: Any) -> Schedule | None:
    """The schedule in its stored form (sorted unique days), or ScheduleError with one readable sentence."""
    if value is None:
        return None
    if not isinstance(value, list) or not value:
        raise ScheduleError("access hours need at least one slot (or null for always)")
    if len(value) > MAX_SLOTS:
        raise ScheduleError(f"access hours can have at most {MAX_SLOTS} slots")
    slots: Schedule = []
    for slot in value:
        if not isinstance(slot, dict) or set(slot) != {"days", "from", "to"}:
            raise ScheduleError("a slot needs days, from and to")
        days, start, end = slot["days"], slot["from"], slot["to"]
        if not isinstance(days, list) or not days or any(
                isinstance(d, bool) or not isinstance(d, int) or not 0 <= d <= 6 for d in days):
            raise ScheduleError("a slot needs at least one day, from 0 (Monday) to 6 (Sunday)")
        if not all(isinstance(t, str) and HHMM.fullmatch(t) for t in (start, end)):
            raise ScheduleError("slot times must look like 08:30")
        slots.append({"days": sorted(set(days)), "from": start, "to": end})
    return slots


def _time(value: str) -> time:
    return time(int(value[:2]), int(value[3:]))


def _instant(day: date, at: time, tz: ZoneInfo, *, closing: bool) -> datetime:
    """The UTC instant of a wall-clock time. In the repeated autumn hour a slot opens on the first pass and closes on
    the second, so it never flaps; a time the spring change skips is the moment of the change."""
    wall = datetime.combine(day, at, tzinfo=tz)
    instant = wall.replace(fold=int(closing)).astimezone(UTC)
    if instant.astimezone(tz).replace(tzinfo=None) == wall.replace(tzinfo=None):
        return instant
    before, after = sorted(wall.replace(fold=f).astimezone(UTC) for f in (0, 1))
    offset = before.astimezone(tz).utcoffset()
    while after - before > timedelta(seconds=1):
        middle = before + (after - before) / 2
        if middle.astimezone(tz).utcoffset() == offset:
            before = middle
        else:
            after = middle
    return after.replace(microsecond=0)


def spans(schedule: Schedule, start: datetime, end: datetime, tz: ZoneInfo) -> list[Span]:
    """When Internet is on between `start` and `end`, in UTC, overlapping and touching slots merged."""
    found: list[Span] = []
    day, last = start.astimezone(tz).date() - timedelta(days=1), end.astimezone(tz).date()
    while day <= last:
        for slot in schedule:
            if day.weekday() not in slot["days"]:
                continue
            opens_at, closes_at = _time(slot["from"]), _time(slot["to"])
            close_day = day if closes_at > opens_at else day + timedelta(days=1)
            opens = _instant(day, opens_at, tz, closing=False)
            closes = _instant(close_day, closes_at, tz, closing=True)
            if opens < closes and opens < end and closes > start:
                found.append((opens, closes))
        day += timedelta(days=1)
    return _merge(sorted(found))


def _merge(ordered: Iterable[Span]) -> list[Span]:
    merged: list[Span] = []
    for opens, closes in ordered:
        if merged and opens <= merged[-1][1]:
            merged[-1] = (merged[-1][0], max(merged[-1][1], closes))
        else:
            merged.append((opens, closes))
    return merged


def state(schedule: Schedule | None, at: datetime, tz: ZoneInfo) -> tuple[bool, datetime | None]:
    """Whether Internet is on at `at`, and when that changes (None: never)."""
    if schedule is None:
        return True, None
    at = at.astimezone(UTC)
    horizon = at + timedelta(days=HORIZON_DAYS)
    for opens, closes in spans(schedule, at, horizon, tz):
        if opens <= at < closes:
            return True, closes if closes < horizon else None
        if opens > at:
            return False, opens
    return False, None
