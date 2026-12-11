"""The only place that computes prices. Bookings take a snapshot from here and never ask again."""
from dataclasses import dataclass
from decimal import ROUND_HALF_UP, Decimal

from django.db.models import Q
from django.utils import timezone

from .models import NetPrice, Offer, PlatformSettings, PricingRule

WHOLE = Decimal("1")


def _sell(net: Decimal, pct: Decimal) -> Decimal:
    """Partner price = net + markup, rounded to a whole euro."""
    return (net * (Decimal(100) + pct) / Decimal(100)).quantize(WHOLE, rounding=ROUND_HALF_UP)


@dataclass(frozen=True)
class Price:
    adult: Decimal
    child: Decimal
    infant: Decimal
    net: NetPrice
    currency: str = "EUR"


@dataclass(frozen=True)
class Quote:
    price: Price
    net_total: Decimal
    partner_total: Decimal

    @property
    def margin(self) -> Decimal:
        return max(self.partner_total - self.net_total, Decimal(0))


class PriceBook:
    """Prices as one partner sees them on one day. Loads the markup rules once, so a whole catalogue costs one query."""

    def __init__(self, partner=None, on=None):
        self.on = on or timezone.localdate()
        self.default = PlatformSettings.load().default_markup_pct
        rules = PricingRule.objects.filter(active=True)
        self.rules = list(rules.filter(Q(partner=partner) | Q(partner__isnull=True)) if partner is not None else rules.filter(partner__isnull=True))

    def markup_pct(self, offer: Offer) -> Decimal:
        fits = [r for r in self.rules if r.offer_id in (None, offer.pk)]
        # Most specific first: a rule for this partner beats a rule for this offer, which beats a blanket rule.
        fits.sort(key=lambda r: (r.partner_id is not None, r.offer_id is not None), reverse=True)
        return fits[0].markup_pct if fits else self.default

    def net(self, offer: Offer) -> NetPrice | None:
        # .all() so a prefetch is used; the model's ordering puts the newest valid_from first.
        return next((n for n in offer.net_prices.all() if n.valid_from <= self.on), None)

    def price(self, offer: Offer) -> Price | None:
        net = self.net(offer)
        if net is None:
            return None
        pct = self.markup_pct(offer)
        return Price(adult=_sell(net.adult, pct), child=_sell(net.child, pct), infant=_sell(net.infant, pct), net=net)

    def quote(self, offer: Offer, adults: int, children: int, infants: int) -> Quote | None:
        price = self.price(offer)
        if price is None:
            return None
        net = price.net
        return Quote(
            price=price,
            net_total=net.adult * adults + net.child * children + net.infant * infants,
            partner_total=price.adult * adults + price.child * children + price.infant * infants,
        )
