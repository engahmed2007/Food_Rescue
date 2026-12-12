# Food Surplus API: صورة جاهزة للنشر على أي خدمة بتشغّل Docker (Render, Railway, Fly.io, Cloud Run...)
#   docker build -t food-surplus-api .
#   docker run -p 8000:8000 -e SUPABASE_URL=... -e SUPABASE_ANON_KEY=... -e CORS_ORIGINS=https://your-site food-surplus-api
FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1

WORKDIR /srv
COPY requirements.txt .
RUN pip install -r requirements.txt

COPY app ./app
COPY ml_models ./ml_models

# المستخدم العادي بدل root
RUN useradd --create-home api && chown -R api /srv
USER api

EXPOSE 8000
HEALTHCHECK --interval=30s --timeout=5s CMD python -c "import urllib.request,os; urllib.request.urlopen(f'http://127.0.0.1:{os.environ.get(\"PORT\",\"8000\")}/health')"
CMD ["sh", "-c", "uvicorn app.main:app --host 0.0.0.0 --port ${PORT:-8000} --proxy-headers"]
