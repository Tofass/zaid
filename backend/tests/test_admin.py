from datetime import timedelta

from django.contrib.admin.sites import site
from django.core.management import call_command
from django.test import TestCase
from django.utils import timezone

from accounts.models import PartnerProfile, User
from bookings.services import create_booking
from catalog.models import TourOffer


class AdminPages(TestCase):
    @classmethod
    def setUpTestData(cls):
        call_command("load_geo", verbosity=0)
        call_command("load_sample_tours", verbosity=0)
        cls.admin = User.objects.create_superuser("boss@test.dev", "long-enough-pass-42", first_name="B", last_name="S")
        p = User.objects.create_user("p@test.dev", "long-enough-pass-42", first_name="P", last_name="Q", status="active")
        PartnerProfile.objects.create(user=p, work_resort_id="alanya", profession="guide")
        o = TourOffer.objects.get(pk="off-ala-a")
        d = timezone.localdate() + timedelta(days=1)
        while d.isoweekday() % 7 not in o.days_of_week:
            d += timedelta(days=1)
        cls.b = create_booking(p, {"offer_id": o.pk, "tour_date": d, "adults": 2, "lead_name": "T", "tourist_phone": "+1 555 0100", "hotel_name": "H"})

    def setUp(self):
        self.client.force_login(self.admin)

    def test_every_changelist_and_add_page_opens(self):
        for model, ma in site._registry.items():
            info = (model._meta.app_label, model._meta.model_name)
            r = self.client.get(f"/admin/{info[0]}/{info[1]}/")
            self.assertEqual(r.status_code, 200, info)
            if ma.has_add_permission(r.wsgi_request):
                self.assertEqual(self.client.get(f"/admin/{info[0]}/{info[1]}/add/").status_code, 200, info)

    def test_booking_change_page_and_status_form(self):
        url = f"/admin/bookings/booking/{self.b.pk}/change/"
        self.assertContains(self.client.get(url), self.b.number)
        # status change without a reason is refused
        r = self.client.post(url, {"pickup_time": "09:00", "room": "", "special_requests": "", "new_status": "confirmed", "new_payment": "", "reason": "",
                                   "history-TOTAL_FORMS": 0, "history-INITIAL_FORMS": 0, "organizer_links-TOTAL_FORMS": 0, "organizer_links-INITIAL_FORMS": 0})
        self.assertEqual(r.status_code, 200)
        self.b.refresh_from_db()
        self.assertEqual(self.b.status, "pending_confirmation")

    def test_send_to_organizer_action(self):
        r = self.client.post("/admin/bookings/booking/", {"action": "send_to_organizer", "_selected_action": [self.b.pk]}, follow=True)
        self.assertContains(r, "wa.me")
