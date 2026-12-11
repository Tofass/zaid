# One container runs everything: the partner site (static files), the API and the admin.
FROM node:22-slim AS site
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY . .
RUN npm run build

FROM python:3.13-slim
ENV PYTHONUNBUFFERED=1 DJANGO_DEBUG=0 FRONTEND_DIR=/app/out
WORKDIR /app/backend
COPY backend/requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY backend/ .
COPY --from=site /app/out /app/out
COPY src/lib/data /app/src/lib/data
RUN DJANGO_SECRET_KEY=build python manage.py collectstatic --noinput
EXPOSE 8000
# Migrations and the first-run data are idempotent, so they run on every start.
CMD ["sh", "-c", "python manage.py migrate --noinput && python manage.py seed_demo && python manage.py bootstrap && gunicorn config.wsgi --bind 0.0.0.0:${PORT:-8000} --workers 3"]
