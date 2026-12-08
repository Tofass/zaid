from datetime import timedelta
from decimal import Decimal

from django.core import mail
from django.core.cache import cache
from django.core.management import call_command
from django.test import TestCase
from django.utils import timezone
from rest_framework.test import APIClient

from accounts.models import User
from bookings.models import Booking, OrganizerConfirmation
from bookings.services import move, organizer_link
from catalog.models import Organizer, TourOffer
from points.models import PointsTransaction, balance


def next_day(weekdays):
    d = timezone.localdate() + timedelta(days=1)
    while d.isoweekday() % 7 not in weekdays:
        d += timedelta(days=1)
    return d


class Flow(TestCase):
    @classmethod
    def setUpTestData(cls):
        call_command("load_geo", verbosity=0)
        call_command("load_sample_tours", verbosity=0)

    def setUp(self):
        cache.clear()  # registration is rate-limited per IP

    def register(self, email="guide@test.dev", phone="+90 532 111 22 33", ref=""):
        c = APIClient()
        r = c.post("/api/auth/register", {
            "first_name": "Ayşe", "last_name": "Yılmaz", "phone": phone, "email": email, "password": "long-enough-pass-42",
            "country": "Türkiye", "region": "alanya", "profession": "guide", "language": "ru", "ref": ref, "rules": True,
        }, format="json")
        self.assertEqual(r.status_code, 201, r.content)
        c.credentials(HTTP_AUTHORIZATION=f"Bearer {r.json()['token']}")
        return c, User.objects.get(email=email)

    def approve(self, u):
        u.status = User.Status.ACTIVE
        u.save()

    def book(self, c, **over):
        offer = TourOffer.objects.get(pk="off-raf-a")
        body = {"offer_id": offer.pk, "tour_date": next_day(offer.days_of_week).isoformat(), "adults": 2, "children": 1,
                "lead_name": "Ivan Petrov", "tourist_phone": "+7 900 1234567", "hotel_name": "Some Hotel"} | over
        return c.post("/api/bookings", body, format="json")

    def test_public_catalogue_has_no_prices_or_organiser(self):
        r = APIClient().get("/api/tours").json()
        self.assertTrue(r)
        self.assertTrue(all(t["offers"] == [] for t in r))
        self.assertNotIn("Пример A", str(r))

    def test_pending_partner_cannot_see_prices_or_book(self):
        c, _ = self.register()
        self.assertEqual(c.get("/api/partner/tours").status_code, 403)
        self.assertEqual(self.book(c).status_code, 403)
        self.assertEqual(c.get("/api/me").json()["status"], "pending")
        self.assertEqual(len(mail.outbox), 1)  # e-mail verification

    def test_duplicate_email_and_bad_ref(self):
        self.register()
        r = APIClient().post("/api/auth/register", {"email": "guide@test.dev"}, format="json")
        self.assertEqual(r.status_code, 400)
        r = APIClient().post("/api/auth/register", {
            "first_name": "A", "last_name": "B", "phone": "5320000000", "email": "x@test.dev", "password": "long-enough-pass-42",
            "country": "TR", "region": "alanya", "profession": "guide", "ref": "NOPE1234", "rules": True}, format="json")
        self.assertEqual(r.json()["ref"], ["ref_unknown"])

    def test_login_logout(self):
        self.register()
        c = APIClient()
        self.assertEqual(c.post("/api/auth/login", {"email": "guide@test.dev", "password": "wrong"}, format="json").status_code, 400)
        tok = c.post("/api/auth/login", {"email": "GUIDE@test.dev", "password": "long-enough-pass-42"}, format="json").json()["token"]
        c.credentials(HTTP_AUTHORIZATION=f"Bearer {tok}")
        self.assertEqual(c.get("/api/me").status_code, 200)
        by_phone = APIClient().post("/api/auth/login", {"email": "0532 111 22 33".replace("0", "", 1), "password": "long-enough-pass-42"}, format="json")
        self.assertEqual(by_phone.status_code, 200, by_phone.content)
        self.assertEqual(c.post("/api/auth/logout").status_code, 204)
        self.assertEqual(c.get("/api/me").status_code, 401)

    def test_booking_snapshot_and_isolation(self):
        c, u = self.register()
        self.approve(u)
        tours = c.get("/api/partner/tours").json()
        raf = next(t for t in tours if t["slug"] == "koprulu-rafting")
        price = next(o for o in raf["offers"] if o["id"] == "off-raf-a")["partnerPrice"]
        self.assertEqual(price, {"adult": 30.0, "child": 15.0, "infant": 0.0})
        self.assertNotIn("organizer", str(raf).lower())
        r = self.book(c)
        self.assertEqual(r.status_code, 201, r.content)
        b = r.json()
        self.assertEqual(b["partnerTotal"], 75.0)
        self.assertEqual(b["status"], "pending_confirmation")
        self.assertEqual(b["payment"], "pay_on_tour")
        self.assertTrue(b["number"].startswith("EZ-"))

        other, ou = self.register("other@test.dev", "+90 532 999 88 77")
        self.approve(ou)
        self.assertEqual(other.get(f"/api/bookings/{b['id']}").status_code, 404)
        self.assertEqual(other.get("/api/bookings").json(), [])

    def test_booking_rejects_wrong_weekday_and_past(self):
        c, u = self.register()
        self.approve(u)
        offer = TourOffer.objects.get(pk="off-yac-a")  # Mon, Wed, Fri, Sun
        bad = next_day([2])
        r = self.book(c, offer_id=offer.pk, tour_date=bad.isoformat())
        self.assertEqual(r.json()["error"], "tour_not_on_this_day")
        r = self.book(c, tour_date=(timezone.localdate() - timedelta(days=1)).isoformat())
        self.assertEqual(r.json()["error"], "date_in_past")

    def test_organizer_link_confirms_and_issues_voucher(self):
        c, u = self.register()
        self.approve(u)
        b = Booking.objects.get(pk=self.book(c).json()["id"])
        raw = organizer_link(b)
        page = self.client.get(f"/o/{raw}")
        self.assertContains(page, b.number)
        self.assertNotContains(page, u.email)  # organiser does not see the guide
        self.client.post(f"/o/{raw}", {"response": "confirm", "pickup_time": "08:20"})
        b.refresh_from_db()
        self.assertEqual(b.status, "confirmed")
        self.assertEqual(b.pickup_time, "08:20")
        # second use of the same link changes nothing
        self.client.post(f"/o/{raw}", {"response": "decline", "reason": "x"})
        b.refresh_from_db()
        self.assertEqual(b.status, "confirmed")
        detail = c.get(f"/api/bookings/{b.id}").json()
        self.assertTrue(detail["voucher"])
        self.assertContains(self.client.get("/v/" + b.voucher.qr_token), "Geçerli")
        self.assertEqual(self.client.get("/o/not-a-token").status_code, 404)

    def test_decline_needs_reason(self):
        c, u = self.register()
        self.approve(u)
        b = Booking.objects.get(pk=self.book(c).json()["id"])
        raw = organizer_link(b)
        self.client.post(f"/o/{raw}", {"response": "decline"})
        b.refresh_from_db()
        self.assertEqual(b.status, "pending_confirmation")
        self.assertTrue(OrganizerConfirmation.find(raw).usable)

    def test_points_referral_redeem_cap_and_reversal(self):
        inviter_c, inviter = self.register("inviter@test.dev", "+90 532 000 00 01")
        self.approve(inviter)
        code = inviter.partner.referral_code
        c, u = self.register("new@test.dev", "+90 532 000 00 02", ref=code)
        self.approve(u)
        b = Booking.objects.get(pk=self.book(c).json()["id"])
        move(b, "status", "confirmed")
        move(b, "status", "completed")
        earn = PointsTransaction.objects.get(user=inviter, type="referral_earn")
        self.assertEqual(earn.status, "pending")
        self.assertEqual(balance(inviter), 0)  # on hold
        self.assertEqual(earn.amount, (b.margin * Decimal("0.10")).quantize(Decimal("0.01")))
        PointsTransaction.objects.filter(pk=earn.pk).update(activates_at=timezone.now() - timedelta(seconds=1))
        PointsTransaction.objects.create(user=inviter, amount=Decimal("100"), type="manual_credit")
        avail = balance(inviter)

        # cap: never more than margin of the booking
        r = self.book(inviter_c, points="50")
        self.assertEqual(r.json()["error"], "points_over_limit")
        r = self.book(inviter_c, points="10")
        self.assertEqual(r.status_code, 201, r.content)
        self.assertEqual(r.json()["amountDue"], 65.0)
        self.assertEqual(balance(inviter), avail - 10)
        # cancel gives Points back once
        inviter_c.post(f"/api/bookings/{r.json()['id']}/cancel", {}, format="json")
        self.assertEqual(balance(inviter), avail)
        refs = inviter_c.get("/api/referrals").json()
        self.assertEqual(refs["referrals"][0]["name"], "Ayşe Y.")
        self.assertEqual(refs["referrals"][0]["completed"], 1)

    def test_refund_claws_back_active_points(self):
        _, inviter = self.register("inviter@test.dev", "+90 532 000 00 01")
        self.approve(inviter)
        c, u = self.register("new@test.dev", "+90 532 000 00 02", ref=inviter.partner.referral_code)
        self.approve(u)
        b = Booking.objects.get(pk=self.book(c, payment_method="bank_transfer").json()["id"])
        move(b, "payment_status", "paid")
        move(b, "status", "confirmed")
        move(b, "status", "completed")
        PointsTransaction.objects.filter(type="referral_earn").update(activates_at=timezone.now() - timedelta(seconds=1))
        self.assertGreater(balance(inviter), 0)
        move(b, "payment_status", "refunded")
        self.assertEqual(balance(inviter), 0)

    def test_illegal_transition(self):
        c, u = self.register()
        self.approve(u)
        b = Booking.objects.get(pk=self.book(c).json()["id"])
        from bookings.services import BookingError
        with self.assertRaises(BookingError):
            move(b, "status", "completed")

    def test_password_reset(self):
        self.register()
        mail.outbox.clear()
        APIClient().post("/api/auth/password-reset", {"email": "guide@test.dev"}, format="json")
        token = mail.outbox[0].body.split("token=")[1].split()[0]
        r = APIClient().post("/api/auth/password-reset/confirm", {"token": token, "password": "another-long-pass-7"}, format="json")
        self.assertEqual(r.status_code, 200)
        r = APIClient().post("/api/auth/password-reset/confirm", {"token": token, "password": "another-long-pass-7"}, format="json")
        self.assertEqual(r.status_code, 400)

    def test_support_ticket(self):
        c, _ = self.register()
        r = c.post("/api/support/tickets", {"topic": "booking", "message": "Help"}, format="json")
        self.assertEqual(r.status_code, 201)
        self.assertEqual(len(c.get("/api/support/tickets").json()), 1)

    def test_sample_removal(self):
        call_command("load_sample_tours", remove=True, verbosity=0)
        self.assertFalse(Organizer.objects.filter(is_sample=True).exists())
        self.assertEqual(APIClient().get("/api/tours").json(), [])
