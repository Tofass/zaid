"""Sample tours, organisers and prices so the site can be tried end to end.

Everything created here has is_sample=True and is shown as an example on the site.
Delete with --remove before launch (bookings on sample offers block deletion on purpose).
"""
import json
from datetime import date, time
from decimal import Decimal
from pathlib import Path

from django.core.management.base import BaseCommand
from django.db import transaction

from catalog.models import NetPrice, Organizer, PricingRule, Tour, TourOffer

FIXTURE = Path(__file__).resolve().parents[2] / "fixtures" / "sample_catalog.json"
SAMPLE_MARKUP = Decimal("25")  # sample only: the real markup is a business decision set in the admin


def t(s: str) -> time:
    h, m = s.split(":")
    return time(int(h), int(m))


class Command(BaseCommand):
    help = "Load (or with --remove, delete) the sample catalogue"

    def add_arguments(self, parser):
        parser.add_argument("--remove", action="store_true")

    @transaction.atomic
    def handle(self, *args, remove=False, **opts):
        if remove:
            NetPrice.objects.filter(offer__tour__is_sample=True).delete()
            TourOffer.objects.filter(tour__is_sample=True).delete()
            n = Tour.objects.filter(is_sample=True).delete()[0]
            Organizer.objects.filter(is_sample=True).delete()
            self.stdout.write(self.style.SUCCESS(f"removed {n} sample rows"))
            return

        data = json.loads(FIXTURE.read_text())
        if not PricingRule.objects.filter(scope=PricingRule.Scope.GLOBAL).exists():
            PricingRule.objects.create(scope=PricingRule.Scope.GLOBAL, markup_pct=SAMPLE_MARKUP)
        orgs = {}
        for i, tour in enumerate(data["tours"]):
            obj, _ = Tour.objects.update_or_create(slug=tour["slug"], defaults=dict(
                resort_id=tour["resort"], category_id=tour["category"], title=tour["title"], short=tour["short"],
                program=tour["program"], includes=tour["includes"], excludes=tour["excludes"], bring=tour["bring"],
                limits=tour["limits"], status=Tour.Status.PUBLISHED, is_sample=True, sort=i,
            ))
            frm, to = tour["pickup"].split("–")
            for o in tour["offers"]:
                brand = o["brand"].replace("Organizer", "Пример")
                org = orgs.get(brand) or Organizer.objects.get_or_create(trade_name=brand, defaults={"is_sample": True, "notes_internal": "Пример. Удалить перед запуском."})[0]
                orgs[brand] = org
                offer, _ = TourOffer.objects.update_or_create(id=o["id"], defaults=dict(
                    tour=obj, organizer=org, display_brand=brand, days_of_week=tour["days"], pickup_from=t(frm), pickup_to=t(to),
                    duration_hours=Decimal(str(tour["durationHours"])), guide_languages=tour["languages"], cancellation=o["cancellation"],
                ))
                if not offer.net_prices.exists():
                    # net = partner price / (1 + markup), so the sample partner price matches the old demo.
                    k = 1 + SAMPLE_MARKUP / 100
                    p = o["partnerPrice"]
                    NetPrice.objects.create(offer=offer, valid_from=date(2026, 1, 1), adult=(Decimal(p["adult"]) / k).quantize(Decimal("0.01")), child=(Decimal(p["child"]) / k).quantize(Decimal("0.01")), infant=(Decimal(p["infant"]) / k).quantize(Decimal("0.01")))
        self.stdout.write(self.style.SUCCESS(f"sample tours {Tour.objects.filter(is_sample=True).count()}, offers {TourOffer.objects.filter(tour__is_sample=True).count()}"))
