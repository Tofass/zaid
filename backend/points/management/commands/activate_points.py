from django.core.management.base import BaseCommand

from points.services import activate_due


class Command(BaseCommand):
    help = "Activates pending Points whose hold period is over. Safe to run from cron as often as you like."

    def handle(self, *args, **options):
        self.stdout.write(f"activated: {activate_due()}")
