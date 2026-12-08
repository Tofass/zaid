from django.contrib import admin

from .models import PointsTransaction


@admin.register(PointsTransaction)
class PointsAdmin(admin.ModelAdmin):
    list_display = ("earned_at", "user", "type", "amount", "status", "activates_at", "description")
    list_filter = ("type", "status")
    search_fields = ("user__email", "description", "source_booking__number")
    autocomplete_fields = ("user",)
    raw_id_fields = ("source_booking", "source_referral")

    def get_readonly_fields(self, request, obj=None):
        # Entries are never edited; a mistake is fixed with a new admin_adjust entry.
        return [f.name for f in self.model._meta.fields] if obj else ("created_by",)

    def get_changeform_initial_data(self, request):
        return {"type": PointsTransaction.Type.ADMIN_ADJUST}

    def save_model(self, request, obj, form, change):
        if not change:
            obj.created_by = request.user
        super().save_model(request, obj, form, change)

    def has_delete_permission(self, request, obj=None):
        return False
