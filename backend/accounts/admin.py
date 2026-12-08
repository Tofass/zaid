from django.contrib import admin, messages
from django.contrib.auth.admin import UserAdmin as BaseUserAdmin
from django.core.mail import send_mail
from django.utils import timezone

from .models import AuditLog, LoginEvent, PartnerProfile, Referral, User

STATUS_MAIL = {
    User.Status.ACTIVE: ("EL-ZA Tours: аккаунт одобрен", "Ваш аккаунт партнёра одобрен. Войдите, чтобы видеть цены и бронировать."),
    User.Status.INFO_REQUESTED: ("EL-ZA Tours: нужны данные", "Для одобрения аккаунта нужны дополнительные данные. Подробности в личном кабинете."),
    User.Status.REJECTED: ("EL-ZA Tours: заявка отклонена", "К сожалению, заявка партнёра отклонена."),
}


class PartnerInline(admin.StackedInline):
    model = PartnerProfile
    fk_name = "user"
    can_delete = False
    readonly_fields = ("referral_code", "approved_by", "approved_at")


class ReferralInline(admin.TabularInline):
    model = Referral
    fk_name = "referred"
    verbose_name = "кто пригласил"
    extra = 0
    readonly_fields = ("referrer", "registered_at")
    can_delete = False

    def has_add_permission(self, request, obj=None):
        return False

    def get_readonly_fields(self, request, obj=None):
        # Changing the inviter is a superuser decision and needs a reason.
        return ("registered_at",) if request.user.is_superuser else ("referrer", "registered_at", "change_reason")


def _set_status(modeladmin, request, queryset, status):
    n = 0
    for u in queryset:
        before = u.status
        if before == status:
            continue
        u.status = status
        u.save(update_fields=["status"])
        if status == User.Status.ACTIVE and hasattr(u, "partner"):
            PartnerProfile.objects.filter(pk=u.pk).update(approved_by=request.user, approved_at=timezone.now())
        AuditLog.write(request.user, "user.status", u, {"status": before}, {"status": status})
        if status in STATUS_MAIL:
            subject, body = STATUS_MAIL[status]
            send_mail(subject, body, None, [u.email], fail_silently=True)
        n += 1
    modeladmin.message_user(request, f"Изменено: {n}", messages.SUCCESS)


@admin.action(description="Одобрить партнёров")
def approve(modeladmin, request, queryset):
    _set_status(modeladmin, request, queryset, User.Status.ACTIVE)


@admin.action(description="Запросить данные")
def request_info(modeladmin, request, queryset):
    _set_status(modeladmin, request, queryset, User.Status.INFO_REQUESTED)


@admin.action(description="Отклонить заявку")
def reject(modeladmin, request, queryset):
    _set_status(modeladmin, request, queryset, User.Status.REJECTED)


@admin.action(description="Заблокировать")
def block(modeladmin, request, queryset):
    _set_status(modeladmin, request, queryset, User.Status.BLOCKED)


@admin.register(User)
class UserAdmin(BaseUserAdmin):
    ordering = ("-created_at",)
    list_display = ("email", "first_name", "last_name", "phone", "status", "resort", "created_at", "email_ok")
    list_filter = ("status", "is_staff", "partner__work_resort")
    search_fields = ("email", "first_name", "last_name", "phone", "partner__referral_code")
    actions = [approve, request_info, reject, block]
    inlines = [PartnerInline, ReferralInline]
    readonly_fields = ("created_at", "email_verified_at", "accepted_rules_at", "last_login")
    fieldsets = (
        (None, {"fields": ("email", "password")}),
        ("Человек", {"fields": ("first_name", "last_name", "phone", "country", "preferred_language")}),
        ("Статус", {"fields": ("status", "status_note", "created_at", "email_verified_at", "accepted_rules_at", "last_login")}),
        ("Доступ сотрудника", {"classes": ("collapse",), "fields": ("is_active", "is_staff", "is_superuser", "groups", "user_permissions")}),
    )
    add_fieldsets = ((None, {"classes": ("wide",), "fields": ("email", "first_name", "last_name", "password1", "password2", "is_staff")}),)

    @admin.display(description="курорт")
    def resort(self, u):
        return getattr(getattr(u, "partner", None), "work_resort", "")

    @admin.display(description="e-mail ✓", boolean=True)
    def email_ok(self, u):
        return bool(u.email_verified_at)


@admin.register(AuditLog)
class AuditLogAdmin(admin.ModelAdmin):
    list_display = ("at", "actor", "action", "entity", "entity_id")
    list_filter = ("action", "entity")
    search_fields = ("entity_id",)

    def has_add_permission(self, request):
        return False

    def has_change_permission(self, request, obj=None):
        return False

    def has_delete_permission(self, request, obj=None):
        return False


@admin.register(LoginEvent)
class LoginEventAdmin(AuditLogAdmin):
    list_display = ("at", "email", "success", "ip", "user_agent")
    list_filter = ("success",)
    search_fields = ("email", "ip")
