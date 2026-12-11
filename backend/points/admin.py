from django import forms
from django.contrib import admin

from .models import PointsTransaction as Tx

MANUAL = (Tx.Type.MANUAL_CREDIT, Tx.Type.ADMIN_ADJUST)


class ManualForm(forms.ModelForm):
    class Meta:
        model = Tx
        fields = ("user", "amount", "type", "description")

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        self.fields["type"].choices = [(t.value, t.label) for t in MANUAL]
        self.fields["description"].required = True

    def clean_amount(self):
        amount = self.cleaned_data["amount"]
        if amount == 0:
            raise forms.ValidationError("Ноль начислять незачем.")
        return amount


@admin.register(Tx)
class PointsAdmin(admin.ModelAdmin):
    """The ledger is append-only: staff can add a credit or an adjustment with a comment, never edit or delete a row."""

    form = ManualForm
    list_display = ("created_at", "user", "amount", "type", "status", "source_booking", "description", "created_by")
    list_filter = ("type", "status")
    search_fields = ("user__email", "user__last_name", "description")
    autocomplete_fields = ("user",)

    def has_change_permission(self, request, obj=None):
        return False

    def has_delete_permission(self, request, obj=None):
        return False

    def save_model(self, request, obj, form, change):
        obj.created_by, obj.status = request.user, Tx.Status.ACTIVE
        super().save_model(request, obj, form, change)
