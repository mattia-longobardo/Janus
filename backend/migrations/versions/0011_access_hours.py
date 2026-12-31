"""access hours: a weekly schedule per group and its two events

Revision ID: 0011
Revises: 0010
"""
import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects.postgresql import JSONB

revision = "0011"
down_revision = "0010"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("groups", sa.Column("access_hours", JSONB(none_as_null=True), nullable=True))
    rules = sa.table("notification_rules", sa.column("event_type", sa.String), sa.column("channel", sa.String),
                     sa.column("enabled", sa.Boolean))
    op.bulk_insert(rules, [
        {"event_type": event, "channel": channel, "enabled": False}
        for event in ("hours.started", "hours.ended") for channel in ("email", "gotify")
    ])


def downgrade() -> None:
    # Before a downgrade remove every schedule and let Janus sync: 0010 cannot read a guest line tagged LAN only.
    op.execute("DELETE FROM notification_rules WHERE event_type LIKE 'hours.%'")
    op.execute("DELETE FROM settings WHERE key IN ('hours.applied', 'hours.waiting', 'general.language')")
    op.execute("UPDATE settings SET value = value - 'access_hours' WHERE key = 'guests.settings'")
    op.drop_column("groups", "access_hours")
