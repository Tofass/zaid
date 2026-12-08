from django.conf import settings
from django.db import models


class Ticket(models.Model):
    class Status(models.TextChoices):
        OPEN = "open", "Новое"
        ANSWERED = "answered", "Отвечено"
        CLOSED = "closed", "Закрыто"

    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name="tickets")
    booking = models.ForeignKey("bookings.Booking", on_delete=models.SET_NULL, null=True, blank=True)
    topic = models.CharField("тема", max_length=40)
    message = models.TextField("сообщение")
    reply = models.TextField("ответ поддержки", blank=True)
    status = models.CharField(max_length=10, choices=Status.choices, default=Status.OPEN, db_index=True)
    created_at = models.DateTimeField(auto_now_add=True)
    answered_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        verbose_name = "обращение"
        verbose_name_plural = "обращения в поддержку"
        ordering = ["-created_at"]

    def __str__(self):
        return f"#{self.pk} {self.topic}"
