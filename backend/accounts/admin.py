from django import forms
from django.contrib import admin, messages
from django.contrib.auth.admin import UserAdmin as DjangoUserAdmin
from django.contrib.auth.forms import UserChangeForm, UserCreationForm
from django.http import FileResponse, Http404
from django.urls import path, reverse
from django.utils import timezone
from django.utils.html import format_html

from bookings.services import frontend_url

from . import mail
from .models import LoginEvent, PartnerProfile, Referral, User, UserDocument


class CreateForm(UserCreationForm):
    class Meta:
        model = User
        fields = ("email",)


class ChangeForm(UserChangeForm):
    class Meta:
        model = User
        fields = "__all__"


class PartnerInline(admin.StackedInline):
    model = PartnerProfile
    fk_name = "user"
    extra = 0
    can_delete = False
    readonly_fields = ("referral_code", "rules_accepted_at", "approved_by", "approved_at")
    fields = ("work_resort", "company_name", "profession", "referral_code", "rules_accepted_at", "approved_by", "approved_at", "notes_internal")


class DocumentInline(admin.TabularInline):
    model = UserDocument
    extra = 0
    can_delete = False
    fields = ("open", "status", "uploaded_at")
    readonly_fields = ("open", "uploaded_at")

    @admin.display(description="файл")
    def open(self, obj):
        return format_html('<a href="{}">{}</a>', reverse("admin:accounts_document_download", args=[obj.pk]), obj.original_name) if obj.pk else ""

    def has_add_permission(self, request, obj=None):
        return False


@admin.register(User)
class UserAdmin(DjangoUserAdmin):
    form, add_form = ChangeForm, CreateForm
    ordering = ("-created_at",)
    list_display = ("full_name_or_email", "email", "phone", "status", "kind", "invited_by_name", "created_at")
    list_filter = ("status", "is_staff", "partner__work_resort")
    search_fields = ("email", "phone", "first_name", "last_name", "partner__company_name", "partner__referral_code")
    readonly_fields = ("created_at", "last_login")
    fieldsets = (
        (None, {"fields": ("email", "password", "status")}),
        ("Личные данные", {"fields": ("first_name", "last_name", "phone", "country", "preferred_language")}),
        ("Доступ сотрудника", {"classes": ("collapse",), "fields": ("is_active", "is_staff", "is_superuser", "groups", "user_permissions")}),
        ("Даты", {"fields": ("created_at", "last_login")}),
    )
    add_fieldsets = ((None, {"classes": ("wide",), "fields": ("email", "password1", "password2", "is_staff")}),)
    inlines = [PartnerInline, DocumentInline]
    actions = ["approve", "request_info", "reject", "block"]

    def get_inlines(self, request, obj):
        return [] if obj is None else ([PartnerInline, DocumentInline] if hasattr(obj, "partner") else [DocumentInline])

    @admin.display(description="имя", ordering="first_name")
    def full_name_or_email(self, obj):
        return obj.full_name or obj.email

    @admin.display(description="кто")
    def kind(self, obj):
        return "сотрудник" if obj.is_staff else "партнёр" if hasattr(obj, "partner") else "—"

    @admin.display(description="пригласил")
    def invited_by_name(self, obj):
        r = getattr(obj, "invited_by", None)
        return r.referrer if r else "—"

    def get_queryset(self, request):
        return super().get_queryset(request).select_related("partner", "invited_by__referrer")

    def _set(self, request, queryset, status, text):
        n = 0
        for user in queryset.exclude(is_staff=True):
            changed = user.status != status
            user.status = status
            user.save(update_fields=["status"])
            if status == User.Status.ACTIVE and hasattr(user, "partner") and not user.partner.approved_at:
                user.partner.approved_by, user.partner.approved_at = request.user, timezone.now()
                user.partner.save(update_fields=["approved_by", "approved_at"])
            if changed:
                mail.status_changed(user, frontend_url(request))
            n += 1
        self.message_user(request, f"{text}: {n}", messages.SUCCESS)

    @admin.action(description="Одобрить: открыть цены и брони", permissions=["change"])
    def approve(self, request, queryset):
        self._set(request, queryset, User.Status.ACTIVE, "Одобрено")

    @admin.action(description="Запросить данные или документы", permissions=["change"])
    def request_info(self, request, queryset):
        self._set(request, queryset, User.Status.INFO_REQUESTED, "Запрошены данные")

    @admin.action(description="Отклонить заявку", permissions=["change"])
    def reject(self, request, queryset):
        self._set(request, queryset, User.Status.REJECTED, "Отклонено")

    @admin.action(description="Заблокировать", permissions=["change"])
    def block(self, request, queryset):
        self._set(request, queryset, User.Status.BLOCKED, "Заблокировано")

    def get_urls(self):
        return [path("document/<uuid:pk>/", self.admin_site.admin_view(self.download), name="accounts_document_download")] + super().get_urls()

    def download(self, request, pk):
        """Partner documents are private: only staff who may view users can open them, and only through here."""
        if not request.user.has_perm("accounts.view_userdocument"):
            raise Http404
        doc = UserDocument.objects.filter(pk=pk).first()
        if doc is None or not doc.file:
            raise Http404
        return FileResponse(doc.file.open("rb"), as_attachment=True, filename=doc.original_name)


class ReferralForm(forms.ModelForm):
    class Meta:
        model = Referral
        fields = "__all__"

    def clean(self):
        data = super().clean()
        if self.instance.pk and "referrer" in self.changed_data and not (data.get("change_reason") or "").strip():
            self.add_error("change_reason", "Смена пригласителя требует причины.")
        return data


@admin.register(Referral)
class ReferralAdmin(admin.ModelAdmin):
    form = ReferralForm
    list_display = ("referrer", "referred", "created_at", "change_reason")
    search_fields = ("referrer__email", "referred__email", "referrer__last_name", "referred__last_name")
    autocomplete_fields = ("referrer", "referred")

    def get_readonly_fields(self, request, obj=None):
        return ("referred", "created_at") if obj else ("created_at",)


@admin.register(LoginEvent)
class LoginEventAdmin(admin.ModelAdmin):
    list_display = ("at", "login", "user", "success", "ip")
    list_filter = ("success",)
    search_fields = ("login", "ip")

    def has_add_permission(self, request):
        return False

    def has_change_permission(self, request, obj=None):
        return False
