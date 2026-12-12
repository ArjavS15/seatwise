# Runtime image for the Seatwise API.
FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1

WORKDIR /app

# Dependencies are copied first so that editing application code does not invalidate the
# dependency layer.
COPY requirements.txt ./
RUN pip install --no-cache-dir -r requirements.txt

COPY app ./app
COPY alembic ./alembic
COPY alembic.ini ./

EXPOSE 8000

HEALTHCHECK --interval=10s --timeout=3s --start-period=20s --retries=5 \
    CMD python -c "import urllib.request; urllib.request.urlopen('http://127.0.0.1:8000/api/health', timeout=2)"

# Migrations run on start-up so the container can never serve a schema it has not applied.
# The admin seed is idempotent and skips itself when SEED_ADMIN_PASSWORD is unset.
CMD ["sh", "-c", "alembic upgrade head && (python -m app.cli.seed_admin || true) && exec uvicorn app.main:app --host 0.0.0.0 --port 8000"]
