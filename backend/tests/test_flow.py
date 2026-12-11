"""End-to-end rules of the platform, exercised through the HTTP API the partner site uses."""
import json
from datetime import date, time, timedelta
from decimal import Decimal

from django.core.cache import cache
from django.test import TestCase
from django.utils import timezone
from rest_framework.test import APIClient

from accounts.models import PartnerProfile, Referral, User
from bookings import services
from bookings.models import Booking
from catalog.models import Category, Hotel, NetPrice, Offer, Organizer, PlatformSettings, PricingRule, Resort, Tour
from points import services as points
from points.models import PointsTransaction as Tx

PASSWORD = "correct-horse-battery"
S, P = Booking.Status, Booking.Payment


def next_day(weekday_js: int) -> date:
    """The next date (from tomorrow) that falls on a JS weekday (0 = Sunday)."""
    d = timezone.localdate() + timedelta(days=1)
    while d.isoweekday() % 7 != weekday_js:
        d += timedelta(days=1)
    return d


class Base(TestCase):
    def setUp(self):
        cache.clear()
        PlatformSettings.load()  # defaults: markup 20%, earn 10% of margin, redeem cap 50% of margin, hold 7 days
        self.resort = Resort.objects.create(slug="alanya", name_ru="Алания")
        cat = Category.objects.create(slug="sea", name_ru="Море")
        self.organizer = Organizer.objects.create(trade_name="Secret Tours Ltd", phone="+90 555 111 22 33", whatsapp="905551112233")
        self.tour = Tour.objects.create(
            slug="boat", resort=self.resort, category=cat, days=[1, 3, 5], pickup_from=time(9, 0), pickup_to=time(9, 30),
            duration_hours=6, languages="RU, EN", status=Tour.Status.PUBLISHED, title_ru="Яхта", short_ru="Море", program_ru="Отплытие\nКупание",
            includes_ru="Обед", excludes_ru="Напитки", bring_ru="Купальник", limits_ru="Нет",
        )
        self.offer = Offer.objects.create(tour=self.tour, organizer=self.organizer, display_brand="Organizer A", cancellation_ru="Бесплатно за 24 часа")
        NetPrice.objects.create(offer=self.offer, valid_from=date(2026, 1, 1), adult=Decimal("50"), child=Decimal("25"), infant=Decimal("0"))
        self.hotel = Hotel.objects.create(id="way/1", resort=self.resort, name="Sea Hotel")
        self.partner = self.make_partner("guide@example.com", "+905000000001")
        self.api = self.client_for(self.partner)
        self.monday = next_day(1)

    def make_partner(self, email, phone, status=User.Status.ACTIVE):
        user = User.objects.create_user(email, PASSWORD, phone=phone, first_name="Test", last_name="Guide", status=status)
        PartnerProfile.objects.create(user=user, work_resort=self.resort)
        return user

    def client_for(self, user=None):
        c = APIClient()
        if user is not None:
            c.force_authenticate(user)
        return c

    def payload(self, **over):
        data = {
            "offer": str(self.offer.id), "date": self.monday.isoformat(), "adults": 2, "children": 1, "infants": 0,
            "leadName": "Ivan Petrov", "phone": "+7 900 000 00 00", "hotelId": "way/1", "paymentMethod": "pay_on_tour",
        }
        data.update(over)
        return data

    def happened(self, row):
        """Moves a booking's tour into the past, as if the day has come."""
        Booking.objects.filter(pk=row.pk).update(tour_date=timezone.localdate() - timedelta(days=1))

    def book(self, api=None, **over):
        r = (api or self.api).post("/api/bookings/", self.payload(**over), format="json")
        self.assertEqual(r.status_code, 201, r.content)
        return r.json()


class CatalogueTests(Base):
    def test_public_catalogue_has_tours_but_no_offers_prices_or_organisers(self):
        r = self.client_for().get("/api/catalog/")
        body = r.json()
        self.assertFalse(body["prices"])
        self.assertEqual([t["slug"] for t in body["tours"]], ["boat"])
        self.assertEqual(body["tours"][0]["offers"], [])
        raw = json.dumps(body)
        for secret in ("Secret Tours", "555", "50", "60"):
            self.assertNotIn(secret, raw)

    def test_pending_partner_sees_no_prices_and_cannot_book(self):
        pending = self.client_for(self.make_partner("new@example.com", "+905000000009", User.Status.PENDING))
        self.assertEqual(pending.get("/api/catalog/").json()["tours"][0]["offers"], [])
        self.assertEqual(pending.post("/api/bookings/", self.payload(), format="json").status_code, 403)
        self.assertEqual(pending.get("/api/bookings/").status_code, 403)
        self.assertEqual(pending.get("/api/me/").json()["status"], "pending")

    def test_partner_sees_partner_price_never_net_or_organiser(self):
        body = self.api.get("/api/catalog/").json()
        offer = body["tours"][0]["offers"][0]
        self.assertEqual(offer["partnerPrice"], {"adult": 60, "child": 30, "infant": 0})
        self.assertEqual(offer["brand"], "Organizer A")
        raw = json.dumps(body)
        self.assertNotIn("Secret Tours", raw)
        self.assertNotIn("net", raw.lower().replace("internet", ""))

    def test_most_specific_markup_rule_wins(self):
        PricingRule.objects.create(offer=self.offer, markup_pct=Decimal("30"))
        self.assertEqual(self.api.get("/api/catalog/").json()["tours"][0]["offers"][0]["partnerPrice"]["adult"], 65)
        PricingRule.objects.create(partner=self.partner, markup_pct=Decimal("10"))
        self.assertEqual(self.api.get("/api/catalog/").json()["tours"][0]["offers"][0]["partnerPrice"]["adult"], 55)
        other = self.client_for(self.make_partner("other@example.com", "+905000000002"))
        self.assertEqual(other.get("/api/catalog/").json()["tours"][0]["offers"][0]["partnerPrice"]["adult"], 65)

    def test_new_net_price_applies_from_its_date_and_keeps_history(self):
        NetPrice.objects.create(offer=self.offer, valid_from=timezone.localdate() + timedelta(days=30), adult=Decimal("100"), child=Decimal("50"))
        self.assertEqual(self.api.get("/api/catalog/").json()["tours"][0]["offers"][0]["partnerPrice"]["adult"], 60)
        NetPrice.objects.create(offer=self.offer, valid_from=timezone.localdate(), adult=Decimal("60"), child=Decimal("30"))
        self.assertEqual(self.api.get("/api/catalog/").json()["tours"][0]["offers"][0]["partnerPrice"]["adult"], 72)
        self.assertEqual(self.offer.net_prices.count(), 3)

    def test_draft_tour_and_offer_without_price_are_hidden(self):
        Offer.objects.create(tour=self.tour, organizer=self.organizer, display_brand="No price yet", cancellation_ru="-")
        self.assertEqual(len(self.api.get("/api/catalog/").json()["tours"][0]["offers"]), 1)
        self.tour.status = Tour.Status.DRAFT
        self.tour.save()
        self.assertEqual(self.api.get("/api/catalog/").json()["tours"], [])
        self.assertEqual(self.api.post("/api/bookings/", self.payload(), format="json").status_code, 400)


class BookingTests(Base):
    def test_server_computes_the_price_and_ignores_client_numbers(self):
        b = self.book(amountDue=1, partnerTotal=1, pointsUsed=999, status="confirmed", payment="paid")
        self.assertEqual((b["partnerTotal"], b["amountDue"], b["pointsUsed"]), (150, 150, 0))
        self.assertEqual((b["status"], b["payment"]), ("pending_confirmation", "pay_on_tour"))
        row = Booking.objects.get(pk=b["id"])
        self.assertEqual(row.net_total, Decimal("125"))
        self.assertEqual(row.hotel_name, "Sea Hotel")
        self.assertRegex(b["number"], r"^ANT-\d{2}-\d{6}$")
        self.assertEqual(b["voucherToken"], "")  # no voucher until the seat is confirmed

    def test_price_is_a_snapshot(self):
        b = self.book()
        NetPrice.objects.create(offer=self.offer, valid_from=timezone.localdate(), adult=Decimal("500"), child=Decimal("250"))
        self.assertEqual(self.api.get(f"/api/bookings/{b['id']}/").json()["amountDue"], 150)

    def test_rejects_wrong_weekday_past_date_and_unknown_hotel(self):
        for over, field in (
            ({"date": next_day(2).isoformat()}, "date"),
            ({"date": (timezone.localdate() - timedelta(days=7)).isoformat()}, "date"),
            ({"hotelId": "way/999"}, "hotel"),
            ({"hotelId": "", "hotel": ""}, "hotel"),
            ({"adults": 0}, "adults"),
        ):
            r = self.api.post("/api/bookings/", self.payload(**over), format="json")
            self.assertEqual(r.status_code, 400, over)
            self.assertIn(field, r.json()["fields"], over)
        self.assertEqual(Booking.objects.count(), 0)

    def test_hotel_outside_the_list_is_kept_as_typed(self):
        b = self.book(hotelId="", hotel="Villa of a friend")
        self.assertEqual((b["hotel"], b["hotelId"]), ("Villa of a friend", ""))

    def test_bank_transfer_starts_unpaid(self):
        self.assertEqual(self.book(paymentMethod="bank_transfer")["payment"], "unpaid")

    def test_partner_reaches_only_own_bookings(self):
        mine = self.book()
        other = self.client_for(self.make_partner("other@example.com", "+905000000002"))
        self.assertEqual(other.get(f"/api/bookings/{mine['id']}/").status_code, 404)
        self.assertEqual(other.post(f"/api/bookings/{mine['id']}/cancel/").status_code, 404)
        self.assertEqual(other.get("/api/bookings/").json(), [])
        self.assertEqual(len(self.api.get("/api/bookings/").json()), 1)

    def test_partner_cancel_is_final_and_repeating_it_changes_nothing(self):
        b = self.book()
        r = self.api.post(f"/api/bookings/{b['id']}/cancel/")
        self.assertEqual(r.json()["status"], "cancelled_by_partner")
        self.assertFalse(r.json()["canCancel"])
        self.assertEqual(self.api.post(f"/api/bookings/{b['id']}/cancel/").json()["status"], "cancelled_by_partner")
        row = Booking.objects.get(pk=b["id"])
        self.assertEqual(row.events.filter(new="cancelled_by_partner").count(), 1)
        with self.assertRaises(services.BookingError):
            services.set_status(row, S.CONFIRMED)  # a cancelled booking cannot come back

    def test_state_machines_refuse_illegal_moves_and_log_legal_ones(self):
        row = Booking.objects.get(pk=self.book()["id"])
        with self.assertRaises(services.BookingError):
            services.set_status(row, S.COMPLETED)  # cannot complete what was never confirmed
        services.set_status(row, S.CONFIRMED)
        with self.assertRaises(services.BookingError):
            services.set_status(row, S.COMPLETED)  # the tour has not happened yet
        self.happened(row)
        services.set_status(row, S.COMPLETED)
        with self.assertRaises(services.BookingError):
            services.set_status(row, S.CANCELLED_BY_PARTNER)
        with self.assertRaises(services.BookingError):
            services.set_payment(row, P.REFUNDED)  # nothing was paid
        services.set_payment(row, P.PAID)
        self.assertEqual(list(row.events.order_by("id").values_list("field", "new")), [
            ("status", "pending_confirmation"), ("status", "confirmed"), ("status", "completed"), ("payment", "paid"),
        ])

    def test_voucher_appears_on_confirmation_and_public_check_hides_the_tourist(self):
        b = self.book()
        row = Booking.objects.get(pk=b["id"])
        anon = self.client_for()
        self.assertFalse(anon.get(f"/api/public/voucher/{row.voucher_token}/").json()["valid"])
        services.set_status(row, S.CONFIRMED)
        token = self.api.get(f"/api/bookings/{b['id']}/").json()["voucherToken"]
        self.assertEqual(token, row.voucher_token)
        body = anon.get(f"/api/public/voucher/{token}/").json()
        self.assertTrue(body["valid"])
        self.assertNotIn("Ivan", json.dumps(body))
        self.assertNotIn("900", json.dumps(body))
        self.assertEqual(anon.get("/api/public/voucher/nope/").status_code, 404)


class OrganizerLinkTests(Base):
    def link_token(self, row):
        return services.create_organizer_link(row).split("?t=")[1]

    def test_organiser_confirms_once_and_never_sees_the_partner(self):
        row = Booking.objects.get(pk=self.book()["id"])
        token = self.link_token(row)
        anon = self.client_for()
        seen = anon.get(f"/api/public/organizer/{token}/").json()
        self.assertEqual((seen["state"], seen["leadName"], seen["hotel"]), ("open", "Ivan Petrov", "Sea Hotel"))
        self.assertNotIn("guide@example.com", json.dumps(seen))
        self.assertNotIn("Guide", json.dumps(seen))
        done = anon.post(f"/api/public/organizer/{token}/", {"accept": True}, format="json").json()
        self.assertEqual(done["state"], "confirmed")
        self.assertNotIn("leadName", done)  # a used link stops showing the tourist
        row.refresh_from_db()
        self.assertEqual(row.status, S.CONFIRMED)
        self.assertEqual(anon.post(f"/api/public/organizer/{token}/", {"accept": False, "reason": "x"}, format="json").status_code, 400)

    def test_decline_needs_a_reason_and_cancels(self):
        row = Booking.objects.get(pk=self.book()["id"])
        token = self.link_token(row)
        anon = self.client_for()
        self.assertEqual(anon.post(f"/api/public/organizer/{token}/", {"accept": False}, format="json").status_code, 400)
        anon.post(f"/api/public/organizer/{token}/", {"accept": False, "reason": "Нет мест"}, format="json")
        row.refresh_from_db()
        self.assertEqual(row.status, S.CANCELLED_BY_ORGANIZER)
        self.assertEqual(row.events.first().reason, "Нет мест")

    def test_new_link_kills_the_old_one_and_expired_links_do_nothing(self):
        row = Booking.objects.get(pk=self.book()["id"])
        old, new = self.link_token(row), self.link_token(row)
        anon = self.client_for()
        self.assertEqual(anon.get(f"/api/public/organizer/{old}/").json()["state"], "expired")
        self.assertEqual(anon.post(f"/api/public/organizer/{old}/", {"accept": True}, format="json").status_code, 400)
        row.confirmations.update(expires_at=timezone.now() - timedelta(minutes=1))
        self.assertEqual(anon.post(f"/api/public/organizer/{new}/", {"accept": True}, format="json").status_code, 400)
        row.refresh_from_db()
        self.assertEqual(row.status, S.PENDING)
        self.assertEqual(anon.get("/api/public/organizer/unknown/").status_code, 404)


class PointsTests(Base):
    def give(self, user, amount):
        Tx.objects.create(user=user, amount=amount, type=Tx.Type.MANUAL_CREDIT, status=Tx.Status.ACTIVE, description="test")

    def test_redeem_is_capped_by_margin_share_and_balance(self):
        self.give(self.partner, 100)
        # 2 adults + 1 child: partner 150, net 125, margin 25, cap 50% → 12 Points.
        q = self.api.post("/api/bookings/quote/", {"offer": str(self.offer.id), "adults": 2, "children": 1, "usePoints": True}, format="json").json()
        self.assertEqual((q["subtotal"], q["pointsUsed"], q["total"], q["pointsAvailable"]), (150, 12, 138, 100))
        b = self.book(usePoints=True)
        self.assertEqual((b["pointsUsed"], b["amountDue"]), (12, 138))
        self.assertEqual(points.summary(self.partner)["available"], 88)

    def test_small_balance_is_spent_whole_and_never_goes_negative(self):
        self.give(self.partner, 5)
        self.assertEqual(self.book(usePoints=True)["pointsUsed"], 5)
        self.assertEqual(self.book(usePoints=True)["pointsUsed"], 0)
        self.assertEqual(points.summary(self.partner)["available"], 0)

    def test_cancelling_returns_spent_points_exactly_once(self):
        self.give(self.partner, 100)
        b = self.book(usePoints=True)
        self.api.post(f"/api/bookings/{b['id']}/cancel/")
        self.assertEqual(points.summary(self.partner), {"available": 100, "pending": 0, "used": 0, "cancelled": 0})
        points.on_booking_cancelled(Booking.objects.get(pk=b["id"]))
        self.assertEqual(points.summary(self.partner)["available"], 100)

    def test_inviter_earns_after_completion_with_a_hold(self):
        inviter = self.make_partner("inviter@example.com", "+905000000003")
        Referral.objects.create(referrer=inviter, referred=self.partner)
        row = Booking.objects.get(pk=self.book()["id"])
        services.set_status(row, S.CONFIRMED)
        self.assertEqual(Tx.objects.filter(user=inviter).count(), 0)  # nothing until the tour happened
        self.happened(row)
        services.set_status(row, S.COMPLETED)
        # margin 25 → 10% → 2 Points, pending for the hold period
        self.assertEqual(points.summary(inviter), {"available": 0, "pending": 2, "used": 0, "cancelled": 0})
        points.on_booking_completed(row)  # a repeat must not pay twice
        self.assertEqual(Tx.objects.filter(user=inviter).count(), 1)
        Tx.objects.filter(user=inviter).update(activates_at=timezone.now() - timedelta(seconds=1))
        self.assertEqual(points.summary(inviter)["available"], 2)
        rows = self.client_for(inviter).get("/api/referrals/").json()["invited"]
        self.assertEqual(rows, [{"name": "Test G.", "registeredAt": timezone.localdate().isoformat(), "status": "active", "completed": 1, "points": 2}])

    def test_refund_after_payout_claws_the_points_back(self):
        inviter = self.make_partner("inviter@example.com", "+905000000003")
        Referral.objects.create(referrer=inviter, referred=self.partner)
        row = Booking.objects.get(pk=self.book()["id"])
        services.set_status(row, S.CONFIRMED)
        self.happened(row)
        services.set_status(row, S.COMPLETED)
        Tx.objects.filter(user=inviter).update(activates_at=timezone.now() - timedelta(seconds=1))
        self.assertEqual(points.summary(inviter)["available"], 2)
        services.set_payment(row, P.PAID)
        services.set_payment(row, P.REFUNDED)
        self.assertEqual(points.summary(inviter)["available"], 0)

    def test_dispute_before_activation_cancels_pending_points(self):
        inviter = self.make_partner("inviter@example.com", "+905000000003")
        Referral.objects.create(referrer=inviter, referred=self.partner)
        row = Booking.objects.get(pk=self.book()["id"])
        services.set_status(row, S.CONFIRMED)
        self.happened(row)
        services.set_status(row, S.COMPLETED)
        services.set_status(row, S.DISPUTED)
        services.set_status(row, S.CANCELLED_BY_ORGANIZER)
        self.assertEqual(points.summary(inviter), {"available": 0, "pending": 0, "used": 0, "cancelled": 2})


class AccountTests(Base):
    def form(self, **over):
        data = {
            "firstName": "Anna", "lastName": "Guide", "phone": "+90 500 111 22 33", "email": "Anna@Example.com", "password": PASSWORD,
            "country": "Türkiye", "region": "alanya", "profession": "Гид", "language": "ru", "rules": True,
        }
        data.update(over)
        return data

    def test_registration_creates_pending_partner_with_inviter(self):
        code = self.partner.partner.referral_code
        r = self.client_for().post("/api/auth/register/", self.form(ref=code.lower()), format="json")
        self.assertEqual(r.status_code, 201, r.content)
        self.assertEqual(r.json()["user"]["status"], "pending")
        user = User.objects.get(email="anna@example.com")
        self.assertEqual(user.phone, "+905001112233")
        self.assertEqual(user.invited_by.referrer, self.partner)
        self.assertTrue(user.password.startswith("argon2"))
        api = APIClient()
        api.credentials(HTTP_AUTHORIZATION=f"Token {r.json()['token']}")
        self.assertEqual(api.get("/api/me/").json()["email"], "anna@example.com")
        self.assertEqual(api.get("/api/points/").status_code, 403)

    def test_registration_errors_name_the_field(self):
        cases = (
            ({"email": "guide@example.com"}, "email"), ({"phone": "+90 500 000 00 01"}, "phone"), ({"password": "short"}, "password"),
            ({"rules": False}, "rules"), ({"ref": "NOPE1234"}, "ref"), ({"region": "mars"}, "region"),
        )
        for over, field in cases:
            r = self.client_for().post("/api/auth/register/", self.form(**over), format="json")
            self.assertEqual(r.status_code, 400, over)
            self.assertIn(field, r.json()["fields"], over)

    def test_login_by_email_or_phone_and_same_error_for_unknown_and_wrong(self):
        anon = self.client_for()
        for login in ("GUIDE@example.com", "+90 500 000 00 01"):
            self.assertEqual(anon.post("/api/auth/login/", {"login": login, "password": PASSWORD}, format="json").status_code, 200)
        wrong = anon.post("/api/auth/login/", {"login": "guide@example.com", "password": "nope"}, format="json")
        unknown = anon.post("/api/auth/login/", {"login": "ghost@example.com", "password": "nope"}, format="json")
        self.assertEqual((wrong.status_code, wrong.json()), (unknown.status_code, unknown.json()))

    def test_login_journal_records_the_visitor_address_behind_a_proxy(self):
        from accounts.models import LoginEvent
        anon = self.client_for()
        for header, expected in (("203.0.113.7, 10.0.0.1", "203.0.113.7"), ("not-an-address", "127.0.0.1")):
            anon.post("/api/auth/login/", {"login": "guide@example.com", "password": PASSWORD}, format="json", HTTP_X_FORWARDED_FOR=header)
            self.assertEqual(LoginEvent.objects.first().ip, expected)

    def test_account_locks_after_repeated_failures(self):
        anon = self.client_for()
        for _ in range(10):
            anon.post("/api/auth/login/", {"login": "guide@example.com", "password": "nope"}, format="json")
        r = anon.post("/api/auth/login/", {"login": "guide@example.com", "password": PASSWORD}, format="json")
        self.assertEqual((r.status_code, r.json()["code"]), (429, "locked"))

    def test_blocked_partner_cannot_log_in(self):
        self.partner.status = User.Status.BLOCKED
        self.partner.save()
        r = self.client_for().post("/api/auth/login/", {"login": "guide@example.com", "password": PASSWORD}, format="json")
        self.assertEqual((r.status_code, r.json()["code"]), (403, "blocked"))

    def test_password_change_signs_other_devices_out(self):
        old = self.client_for().post("/api/auth/login/", {"login": "guide@example.com", "password": PASSWORD}, format="json").json()["token"]
        api = APIClient()
        api.credentials(HTTP_AUTHORIZATION=f"Token {old}")
        self.assertEqual(api.post("/api/me/password/", {"current": "wrong", "new": "another-long-pass"}, format="json").status_code, 400)
        new = api.post("/api/me/password/", {"current": PASSWORD, "new": "another-long-pass"}, format="json").json()["token"]
        self.assertEqual(api.get("/api/me/").status_code, 401)
        api.credentials(HTTP_AUTHORIZATION=f"Token {new}")
        self.assertEqual(api.get("/api/me/").status_code, 200)

    def test_profile_update_and_documents(self):
        r = self.api.patch("/api/me/", {"firstName": "Lena", "company": "Sun Travel", "notifyChannels": ["telegram", "inapp"], "email": "hacker@example.com"}, format="json")
        self.assertEqual((r.json()["firstName"], r.json()["company"], r.json()["notifyChannels"], r.json()["email"]), ("Lena", "Sun Travel", ["inapp", "telegram"], "guide@example.com"))
        from django.core.files.uploadedfile import SimpleUploadedFile
        from django.test import override_settings
        import tempfile
        with tempfile.TemporaryDirectory() as tmp, override_settings(MEDIA_ROOT=tmp):
            bad = self.api.post("/api/me/documents/", {"file": SimpleUploadedFile("id.pdf", b"<html>not a pdf</html>")}, format="multipart")
            self.assertEqual(bad.status_code, 400)
            ok = self.api.post("/api/me/documents/", {"file": SimpleUploadedFile("id.pdf", b"%PDF-1.4 test")}, format="multipart")
            self.assertEqual(ok.status_code, 201, ok.content)
            self.assertEqual(len(self.api.get("/api/me/documents/").json()), 1)

    def test_support_ticket_roundtrip(self):
        r = self.api.post("/api/support/tickets/", {"subject": "Вопрос", "message": "Когда сбор?"}, format="json")
        self.assertEqual(r.status_code, 201)
        self.assertEqual(self.api.get("/api/support/tickets/").json()[0]["status"], "open")


class MailTests(Base):
    """Letters about accounts: who gets one, and that a reset link works exactly once."""

    def reset_link(self, body: str) -> dict:
        import re
        m = re.search(r"/(\w\w)/reset/\?uid=([\w-]+)&token=([\w-]+)", body)
        self.assertIsNotNone(m, body)
        return {"lang": m.group(1), "uid": m.group(2), "token": m.group(3)}

    def test_new_application_reaches_the_managers(self):
        from django.core import mail
        form = {"firstName": "Anna", "lastName": "Guide", "phone": "+90 500 111 22 33", "email": "anna@example.com", "password": PASSWORD,
                "country": "Türkiye", "region": "alanya", "profession": "Гид", "language": "ru", "rules": True}
        with self.settings(STAFF_NOTIFY_EMAILS=["boss@example.com"]):
            self.assertEqual(self.client_for().post("/api/auth/register/", form, format="json").status_code, 201)
        self.assertEqual([m.to for m in mail.outbox], [["boss@example.com"]])
        self.assertIn("anna@example.com", mail.outbox[0].body)
        self.assertIn("/admin/accounts/user/", mail.outbox[0].body)

    def test_registration_survives_a_broken_mail_server(self):
        form = {"firstName": "Anna", "lastName": "Guide", "phone": "+90 500 111 22 33", "email": "anna@example.com", "password": PASSWORD,
                "country": "Türkiye", "region": "alanya", "profession": "Гид", "language": "ru", "rules": True}
        with self.settings(STAFF_NOTIFY_EMAILS=["boss@example.com"], EMAIL_BACKEND="django.core.mail.backends.smtp.EmailBackend", EMAIL_HOST="127.0.0.1", EMAIL_PORT=1, EMAIL_TIMEOUT=1):
            with self.assertLogs("accounts.mail", level="ERROR"):
                self.assertEqual(self.client_for().post("/api/auth/register/", form, format="json").status_code, 201)

    def test_manager_decision_is_mailed_in_the_partner_language(self):
        from django.contrib.admin.sites import site
        from django.core import mail
        from django.test import RequestFactory
        newcomer = self.make_partner("yeni@example.com", "+905000000009", status=User.Status.PENDING)
        newcomer.preferred_language = "tr"
        newcomer.save()
        boss = User.objects.create_superuser("boss@example.com", PASSWORD)
        request = RequestFactory().post("/admin/accounts/user/")
        request.user = boss
        request._messages = type("M", (), {"add": lambda *a, **k: None})()
        admin = site._registry[User]
        admin.approve(request, User.objects.filter(pk=newcomer.pk))
        admin.approve(request, User.objects.filter(pk=newcomer.pk))  # a second click changes nothing and mails nothing
        self.assertEqual(len(mail.outbox), 1)
        self.assertEqual(mail.outbox[0].to, ["yeni@example.com"])
        self.assertIn("onaylandı", mail.outbox[0].subject)
        self.assertIn("/tr/login/", mail.outbox[0].body)

    def test_password_reset_link_works_once_and_signs_devices_out(self):
        from django.core import mail
        from rest_framework.authtoken.models import Token
        anon = self.client_for()
        Token.objects.create(user=self.partner)
        known = anon.post("/api/auth/password-reset/", {"email": "GUIDE@example.com"}, format="json")
        unknown = anon.post("/api/auth/password-reset/", {"email": "ghost@example.com"}, format="json")
        self.assertEqual((known.status_code, known.content), (unknown.status_code, unknown.content))
        self.assertEqual([m.to for m in mail.outbox], [["guide@example.com"]])
        link = self.reset_link(mail.outbox[0].body)
        weak = anon.post("/api/auth/password-reset/confirm/", {**link, "password": "short"}, format="json")
        self.assertIn("password", weak.json()["fields"])
        self.assertEqual(anon.post("/api/auth/password-reset/confirm/", {**link, "password": "brand-new-password-1"}, format="json").status_code, 204)
        self.assertFalse(Token.objects.filter(user=self.partner).exists())
        self.assertEqual(anon.post("/api/auth/login/", {"login": "guide@example.com", "password": "brand-new-password-1"}, format="json").status_code, 200)
        again = anon.post("/api/auth/password-reset/confirm/", {**link, "password": "another-password-2"}, format="json")
        self.assertEqual((again.status_code, again.json()["code"]), (400, "bad_link"))
        for bad in ({"uid": "!!", "token": "x"}, {"uid": link["uid"], "token": "nope"}, {}):
            self.assertEqual(anon.post("/api/auth/password-reset/confirm/", {**bad, "password": "another-password-2"}, format="json").status_code, 400)

    def test_blocked_account_gets_no_reset_letter(self):
        from django.core import mail
        self.partner.status = User.Status.BLOCKED
        self.partner.save()
        self.assertEqual(self.client_for().post("/api/auth/password-reset/", {"email": "guide@example.com"}, format="json").status_code, 204)
        self.assertEqual(mail.outbox, [])
