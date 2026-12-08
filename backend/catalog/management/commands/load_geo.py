"""Regions, resorts and categories, then Alanya districts and OSM hotels from src/lib/data. Safe to re-run."""
import json
from pathlib import Path

from django.core.management.base import BaseCommand
from django.db import transaction

from catalog.models import Category, District, Hotel, Region, Resort

ROOT = Path(__file__).resolve().parents[4]
FIXTURE = Path(__file__).resolve().parents[2] / "fixtures" / "sample_catalog.json"


class Command(BaseCommand):
    help = "Load geography (regions, resorts, districts, hotels) and categories"

    @transaction.atomic
    def handle(self, *args, **opts):
        data = json.loads(FIXTURE.read_text())
        for r in data["regions"]:
            Region.objects.update_or_create(slug=r["slug"], defaults={"name": r["name"]})
        for i, r in enumerate(data["resorts"]):
            Resort.objects.update_or_create(slug=r["slug"], defaults={"region_id": r["region"], "name": r["name"], "known": r["known"], "sort": i})
        for i, c in enumerate(data["categories"]):
            Category.objects.update_or_create(slug=c["slug"], defaults={"name": c["name"], "sort": i})

        dist = json.loads((ROOT / "src/lib/data/alanya-districts.json").read_text())
        geo = json.loads((ROOT / "src/lib/data/alanya-district-geo.json").read_text())["districts"]
        for d in dist["districts"]:
            g = geo.get(d["id"], {})
            District.objects.update_or_create(id=d["id"], defaults={"resort_id": dist["resort"], "name": d["name"], "lat": g.get("lat"), "lon": g.get("lon"), "osm_ref": g.get("osm") or ""})

        hotels = json.loads((ROOT / "src/lib/data/alanya-hotels.json").read_text())["hotels"]
        seen = set()
        for h in hotels:
            seen.add(h["id"])
            # pickup_zone is ours, not OSM's: never overwrite it on re-import.
            Hotel.objects.update_or_create(id=h["id"], defaults={"resort_id": h["resort_id"], "district_id": h["district_id"], "name": h["name"], "kind": h["kind"], "lat": h["lat"], "lon": h["lon"]})
        self.stdout.write(self.style.SUCCESS(f"resorts {Resort.objects.count()}, districts {District.objects.count()}, hotels {len(seen)}"))
