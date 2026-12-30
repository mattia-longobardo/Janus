# Base images pinned by digest (tag kept for readability); Dependabot proposes updates (.github/dependabot.yml).
FROM node:26-slim@sha256:a74d637856659a6f5bb7e8e815a0c9c0be1901711ae0d0279c1e8a53e8d0c27e AS web
WORKDIR /app/frontend
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY frontend/ ./
ENV NEXT_TELEMETRY_DISABLED=1
RUN npm run build

FROM python:3.12-slim@sha256:df5f432ededef71dda688441d1e57f631b2427541ac6cce5cf65da41745d3f76

RUN apt-get update \
    && apt-get install -y --no-install-recommends curl libpcap0.8 libcap2-bin nmap ieee-data libatomic1 libstdc++6 \
    && rm -rf /var/lib/apt/lists/*
COPY --from=web /usr/local/bin/node /usr/local/bin/node

WORKDIR /app/backend
# requirements.lock: every version and hash pinned (uv pip compile --generate-hashes, see AGENTS.md).
COPY backend/requirements.lock .
RUN pip install --no-cache-dir --require-hashes -r requirements.lock \
    && cp "$(readlink -f /usr/local/bin/python3.12)" /usr/local/bin/janus-sniff \
    && setcap cap_net_raw+ep /usr/local/bin/janus-sniff
COPY backend/ .
COPY --from=web /app/frontend/.next/standalone /app/frontend
COPY --from=web /app/frontend/.next/static /app/frontend/.next/static
COPY --from=web /app/frontend/public /app/frontend/public
# migrate-auth.mjs resolves better-auth and pg from the standalone node_modules
# (both are serverExternalPackages, so the build traces them there).
COPY --from=web /app/frontend/scripts /app/frontend/scripts
COPY entrypoint.sh /app/entrypoint.sh

ENV PYTHONPATH=/app/backend PYTHONUNBUFFERED=1 NEXT_TELEMETRY_DISABLED=1
USER 1000:1000
EXPOSE 3000
ENTRYPOINT ["sh", "/app/entrypoint.sh"]
CMD ["api"]
