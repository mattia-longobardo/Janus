from datetime import UTC, datetime
from zoneinfo import ZoneInfo

import pytest

from app.schedules import ScheduleError, normalize, state

ROME = ZoneInfo("Europe/Rome")
EVERY_DAY = [0, 1, 2, 3, 4, 5, 6]
WORK = [{"days": [0, 1, 2, 3, 4], "from": "08:00", "to": "19:00"}]


def _local(text: str, fold: int = 0) -> datetime:
    return datetime.fromisoformat(text).replace(tzinfo=ROME, fold=fold)


def _utc(text: str) -> datetime:
    return datetime.fromisoformat(text).replace(tzinfo=UTC)


def test_no_schedule_is_always_on():
    assert state(None, _local("2026-12-31T03:00"), ROME) == (True, None)


def test_inside_and_outside_a_slot():
    assert state(WORK, _local("2026-12-31T08:00"), ROME) == (True, _local("2026-12-31T19:00"))   # a Thursday
    assert state(WORK, _local("2026-12-31T19:00"), ROME) == (False, _local("2027-01-01T08:00"))
    assert state(WORK, _local("2027-01-01T20:00"), ROME) == (False, _local("2027-01-04T08:00"))   # over the weekend


def test_a_slot_over_midnight_belongs_to_the_day_it_starts():
    night = [{"days": [4], "from": "22:00", "to": "01:00"}]   # Friday
    assert state(night, _local("2027-01-02T00:30"), ROME) == (True, _local("2027-01-02T01:00"))
    assert state(night, _local("2027-01-01T00:30"), ROME)[0] is False   # the night before Friday
    assert state(night, _local("2027-01-03T00:30"), ROME)[0] is False   # Saturday's night is not Friday's
    sunday = [{"days": [6], "from": "23:00", "to": "02:00"}]
    assert state(sunday, _local("2027-01-04T01:00"), ROME)[0] is True   # wraps into Monday


def test_equal_times_mean_24_hours():
    saturday = [{"days": [5], "from": "09:00", "to": "09:00"}]
    assert state(saturday, _local("2027-01-03T08:59"), ROME) == (True, _local("2027-01-03T09:00"))
    assert state([{"days": EVERY_DAY, "from": "00:00", "to": "00:00"}], _local("2027-01-03T12:00"), ROME) == (True, None)


def test_slots_add_up_and_touching_ones_do_not_flap():
    split = [{"days": [3], "from": "08:00", "to": "12:00"}, {"days": [3], "from": "12:00", "to": "14:00"},
             {"days": [3], "from": "13:00", "to": "15:00"}]
    assert state(split, _local("2026-12-31T09:00"), ROME) == (True, _local("2026-12-31T15:00"))


@pytest.mark.parametrize("day,hours", [("2027-03-28", 2), ("2027-10-31", 4)])
def test_a_slot_across_a_dst_change_follows_the_clock(day, hours):
    slot = [{"days": [6], "from": "01:00", "to": "04:00"}]
    opens = _local(f"{day}T01:00").astimezone(UTC)
    on, closes = state(slot, opens, ROME)
    assert on and (closes - opens).total_seconds() == hours * 3600
    assert closes.astimezone(ROME).strftime("%H:%M") == "04:00"


def test_times_the_spring_change_skips_happen_at_the_change():
    change = _utc("2027-03-28T01:00")   # 02:00 becomes 03:00
    assert state([{"days": [6], "from": "02:30", "to": "05:00"}], _utc("2027-03-28T00:00"), ROME) == (False, change)
    assert state([{"days": [6], "from": "00:30", "to": "02:30"}], _utc("2027-03-28T00:00"), ROME) == (True, change)


def test_a_slot_ending_in_the_repeated_autumn_hour_closes_once():
    slot = [{"days": [6], "from": "00:00", "to": "02:30"}]
    second_pass = _local("2027-10-31T02:30", fold=1).astimezone(UTC)
    for at in (_utc("2027-10-31T00:15"), _utc("2027-10-31T00:45"), _utc("2027-10-31T01:10")):
        assert state(slot, at, ROME) == (True, second_pass)
    assert state(slot, second_pass, ROME)[0] is False


def test_the_same_schedule_follows_the_time_zone():
    at = _utc("2026-12-31T18:30")
    assert state(WORK, at, ROME)[0] is False and state(WORK, at, ZoneInfo("Europe/London"))[0] is True


def test_normalize_sorts_the_days_and_keeps_null():
    assert normalize(None) is None
    assert normalize([{"days": [4, 0, 4], "from": "08:00", "to": "09:00"}]) == [{"days": [0, 4], "from": "08:00", "to": "09:00"}]


@pytest.mark.parametrize("bad", [
    [], "x", [{}], [{"days": [], "from": "08:00", "to": "09:00"}], [{"days": [7], "from": "08:00", "to": "09:00"}],
    [{"days": [True], "from": "08:00", "to": "09:00"}], [{"days": [1], "from": "24:00", "to": "09:00"}],
    [{"days": [1], "from": "8:00", "to": "09:00"}], [{"days": [1], "from": "08:00", "to": "09:00\n"}],
    [{"days": [1], "from": "08:00", "to": "09:00", "x": 1}], [{"days": [1], "from": "08:00", "to": "09:00"}] * 7,
])
def test_normalize_refuses_bad_slots(bad):
    with pytest.raises(ScheduleError):
        normalize(bad)
