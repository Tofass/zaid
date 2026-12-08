FROM python:3.12-slim
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1
WORKDIR /app/backend
COPY backend/requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY backend/ .
# load_geo reads the Alanya districts and hotels from the site's data folder.
COPY src/lib/data/ /app/src/lib/data/
RUN DJANGO_DEBUG=1 python manage.py collectstatic --noinput
EXPOSE 8000
# Migrations and geography are idempotent, so they run on every start.
CMD ["sh", "-c", "python manage.py migrate --noinput && python manage.py load_geo && gunicorn config.wsgi --bind 0.0.0.0:${PORT:-8000} --workers 3 --access-logfile -"]
