"""Partner price = net price + markup from the most specific active rule.

The result is fixed on the booking as a snapshot; later price changes never touch existing bookings.
"""
from dataclasses import dataclass
from decimal import ROUND_HALF_UP, Decimal

from django.db.models import Q
from django.utils import timezone

from .models import NetPrice, PricingRule, TourOffer

CENT = Decimal("0.01")
SCOPE_ORDER = {PricingRule.Scope.PARTNER: 0, PricingRule.Scope.OFFER: 1, PricingRule.Scope.GLOBAL: 2}


class NoPrice(Exception):
    """The offer has no valid net price or no markup rule applies: it cannot be sold."""


@dataclass(frozen=True)
class Quote:
    offer_id: str
    currency: str
    net: dict  # {"adult": Decimal, ...}
    partner: dict
    markup_pct: Decimal
    rule_id: int
    net_price_id: int
    updated_at: str  # date the net price took effect


def pick_rule(offer: TourOffer, partner, on) -> PricingRule | None:
    rules = PricingRule.objects.filter(active=True).filter(
        Q(valid_from__isnull=True) | Q(valid_from__lte=on), Q(valid_to__isnull=True) | Q(valid_to__gte=on)
    ).filter(
        Q(scope=PricingRule.Scope.GLOBAL)
        | Q(scope=PricingRule.Scope.OFFER, offer=offer)
        | Q(scope=PricingRule.Scope.PARTNER, partner=partner)
    )
    return min(rules, key=lambda r: (SCOPE_ORDER[r.scope], -r.priority, -r.pk), default=None)


def quote(offer: TourOffer, partner=None, on=None) -> Quote:
    on = on or timezone.localdate()
    net: NetPrice | None = offer.current_net(on)
    rule = pick_rule(offer, partner, on)
    if not net or not rule:
        raise NoPrice(offer.pk)
    k = 1 + rule.markup_pct / 100
    nets = {"adult": net.adult, "child": net.child, "infant": net.infant}
    return Quote(
        offer_id=offer.pk,
        currency=net.currency,
        net=nets,
        partner={key: (v * k).quantize(CENT, ROUND_HALF_UP) for key, v in nets.items()},
        markup_pct=rule.markup_pct,
        rule_id=rule.pk,
        net_price_id=net.pk,
        updated_at=net.valid_from.isoformat(),
    )
