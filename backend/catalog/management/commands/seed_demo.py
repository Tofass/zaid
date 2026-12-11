"""First-run data: resorts, categories, Alanya districts and hotels, the sample catalogue, staff roles.

Safe to run again: existing rows are updated by their code, nothing is duplicated, and tours whose "демо-данные" flag
was cleared in the admin are left alone.
"""
import json
from datetime import time
from decimal import ROUND_HALF_UP, Decimal
from pathlib import Path

from django.conf import settings
from django.contrib.auth.models import Group, Permission
from django.core.management.base import BaseCommand, CommandError
from django.db import transaction

from accounts.models import PartnerProfile, Referral, User
from catalog.models import LANGS, Category, District, Hotel, NetPrice, Offer, Organizer, PlatformSettings, Resort, Tour

SEED = Path(__file__).resolve().parents[3] / "seed" / "catalog.json"
GEO_DIR = settings.REPO_DIR / "src" / "lib" / "data"

# What each staff role may do in the admin: {app.model: actions}.
ROLES = {
    "Администратор": {
        "accounts.user": "view change", "accounts.partnerprofile": "view change", "accounts.userdocument": "view change", "accounts.referral": "view",
        "catalog.tour": "view add change", "catalog.offer": "view add change", "catalog.organizer": "view add change", "catalog.netprice": "view add",
        "catalog.hotel": "view add change", "catalog.district": "view add change", "bookings.booking": "view change",
        "bookings.bookingevent": "view", "bookings.organizerconfirmation": "view", "support.ticket": "view change",
    },
    "Букинг-менеджер": {
        "bookings.booking": "view change", "bookings.bookingevent": "view", "bookings.organizerconfirmation": "view",
        "catalog.organizer": "view", "catalog.hotel": "view change", "catalog.tour": "view", "catalog.offer": "view", "support.ticket": "view change",
    },
    # No organiser contacts, no wholesale prices.
    "Контент-менеджер": {"catalog.tour": "view add change", "catalog.offer": "view", "catalog.hotel": "view add change", "catalog.district": "view add change"},
    "Финансовый менеджер": {
        "bookings.booking": "view change", "bookings.bookingevent": "view", "catalog.netprice": "view add", "catalog.pricingrule": "view add change",
        "catalog.offer": "view change", "catalog.organizer": "view", "catalog.platformsettings": "view change", "points.pointstransaction": "view add",
    },
}


def names(obj, field: str, value: dict) -> None:
    for lang in LANGS:
        setattr(obj, f"{field}_{lang}", value.get(lang, ""))


def lines(obj, field: str, items: list[dict]) -> None:
    for lang in LANGS:
        setattr(obj, f"{field}_{lang}", "\n".join(i.get(lang, "") for i in items))


class Command(BaseCommand):
    help = __doc__

    def add_arguments(self, parser):
        parser.add_argument("--demo-users", action="store_true", help="Also create two partner accounts for showing the site (needs --password).")
        parser.add_argument("--password", help="Password for the demo partner accounts, at least 10 characters.")

    @transaction.atomic
    def handle(self, *args, **opts):
        if opts["demo_users"] and len(opts["password"] or "") < 10:
            raise CommandError("--demo-users needs --password of at least 10 characters")
        data = json.loads(SEED.read_text(encoding="utf-8"))
        PlatformSettings.load()

        for i, r in enumerate(data["resorts"]):
            obj = Resort.objects.filter(pk=r["slug"]).first() or Resort(slug=r["slug"])
            names(obj, "name", r["name"])
            obj.sort = i
            obj.save()
        for i, c in enumerate(data["categories"]):
            obj = Category.objects.filter(pk=c["slug"]).first() or Category(slug=c["slug"])
            names(obj, "name", c["name"])
            obj.sort = i
            obj.save()

        hotels = self.geo()
        tours = self.tours(data["tours"])
        self.roles()
        self.stdout.write(self.style.SUCCESS(f"catalogue: {tours} sample tours, {hotels} hotels, {len(ROLES)} staff roles"))
        if opts["demo_users"]:
            self.demo_users(opts["password"])

    def geo(self) -> int:
        districts_file = GEO_DIR / "alanya-districts.json"
        if not districts_file.is_file():
            self.stdout.write(self.style.WARNING(f"no hotel data at {GEO_DIR}, skipped"))
            return 0
        listed = json.loads(districts_file.read_text(encoding="utf-8"))
        geo = json.loads((GEO_DIR / "alanya-district-geo.json").read_text(encoding="utf-8"))["districts"]
        resort = Resort.objects.get(pk=listed["resort"])
        by_code = {}
        for i, d in enumerate(listed["districts"]):
            obj = District.objects.filter(resort=resort, code=d["id"]).first() or District(resort=resort, code=d["id"])
            names(obj, "name", d["name"])
            g = geo.get(d["id"], {})
            obj.lat, obj.lon, obj.osm_ref, obj.sort = g.get("lat"), g.get("lon"), g.get("osm") or "", i
            obj.save()
            by_code[d["id"]] = obj
        rows = json.loads((GEO_DIR / "alanya-hotels.json").read_text(encoding="utf-8"))["hotels"]
        known = set(Hotel.objects.values_list("pk", flat=True))
        # New hotels only: zones and times typed into existing rows in the admin are never overwritten.
        Hotel.objects.bulk_create([
            Hotel(id=h["id"], resort=resort, district=by_code.get(h["district_id"]), name=h["name"], kind=h["kind"], lat=h["lat"], lon=h["lon"])
            for h in rows if h["id"] not in known
        ])
        return len(rows)

    def tours(self, tours: list[dict]) -> int:
        n = 0
        for i, t in enumerate(tours):
            tour = Tour.objects.filter(slug=t["slug"]).first()
            if tour is not None and not tour.is_sample:
                continue  # already replaced with real data
            tour = tour or Tour(slug=t["slug"])
            start, end = (time.fromisoformat(x) for x in t["pickup"].split("–"))
            tour.resort_id, tour.category_id, tour.days = t["resort"], t["category"], t["days"]
            tour.pickup_from, tour.pickup_to, tour.duration_hours = start, end, t["durationHours"]
            tour.languages, tour.status, tour.is_sample, tour.sort = ", ".join(t["languages"]), Tour.Status.PUBLISHED, True, i
            for f in ("title", "short", "limits"):
                names(tour, f, t[f])
            for f in ("program", "includes", "excludes", "bring"):
                lines(tour, f, t[f])
            tour.save()
            n += 1
            for j, o in enumerate(t["offers"]):
                organizer, _ = Organizer.objects.get_or_create(trade_name=f"{o['brand']} (пример)", defaults={"notes_internal": "Демо-организатор. Замените настоящим."})
                offer, created = Offer.objects.get_or_create(tour=tour, display_brand=o["brand"], defaults={"organizer": organizer, "sort": j})
                names(offer, "cancellation", o["cancellation"])
                offer.save()
                if created:
                    # The sample showed partner prices; derive a wholesale price that the default markup turns back into them.
                    pct = PlatformSettings.load().default_markup_pct
                    net = lambda v: (Decimal(v) * 100 / (100 + pct)).quantize(Decimal("1"), rounding=ROUND_HALF_UP)  # noqa: E731
                    p = o["partnerPrice"]
                    NetPrice.objects.create(offer=offer, valid_from="2026-01-01", adult=net(p["adult"]), child=net(p["child"]), infant=net(p["infant"]))
        return n

    def roles(self) -> None:
        for name, grants in ROLES.items():
            group, _ = Group.objects.get_or_create(name=name)
            perms = []
            for model, actions in grants.items():
                app, codename = model.split(".")
                perms += list(Permission.objects.filter(content_type__app_label=app, codename__in=[f"{a}_{codename}" for a in actions.split()]))
            group.permissions.set(perms)

    def demo_users(self, password: str) -> None:
        def partner(email, first, last, phone, status):
            user = User.objects.filter(email=email).first()
            if user is None:
                user = User.objects.create_user(email, password, first_name=first, last_name=last, phone=phone, status=status, country="Türkiye")
                PartnerProfile.objects.create(user=user, work_resort_id="alanya", profession="Гид", notify_channels=["inapp", "email"])
            return user

        elena = partner("partner@example.com", "Elena", "Example", "+905000000001", User.Status.ACTIVE)
        murat = partner("murat@example.com", "Murat", "Example", "+905000000002", User.Status.ACTIVE)
        Referral.objects.get_or_create(referred=murat, defaults={"referrer": elena})
        self.stdout.write(self.style.SUCCESS("demo partners: partner@example.com, murat@example.com (invited by the first)"))
