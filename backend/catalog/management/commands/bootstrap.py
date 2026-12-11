"""Creates the first accounts from environment variables, for hosts where there is no shell to run commands in.

ADMIN_EMAIL + ADMIN_PASSWORD: the first admin. DEMO_PASSWORD: the two demo partners of seed_demo.
Existing accounts are never changed, so a password edited later in the admin survives restarts.
"""
import os

from django.core.management import call_command
from django.core.management.base import BaseCommand

from accounts.models import User


class Command(BaseCommand):
    help = __doc__

    def handle(self, *args, **options):
        email, password = os.environ.get("ADMIN_EMAIL", "").strip().lower(), os.environ.get("ADMIN_PASSWORD", "")
        if email and len(password) >= 10 and not User.objects.filter(email=email).exists():
            User.objects.create_superuser(email, password)
            self.stdout.write(f"admin created: {email}")
        elif email and len(password) < 10:
            self.stdout.write(self.style.WARNING("ADMIN_PASSWORD is shorter than 10 characters: admin not created"))
        demo = os.environ.get("DEMO_PASSWORD", "")
        if len(demo) >= 10:
            call_command("seed_demo", demo_users=True, password=demo)
