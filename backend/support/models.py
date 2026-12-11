from django.conf import settings
from django.db import models
from django.utils import timezone


class Ticket(models.Model):
    class Status(models.TextChoices):
        OPEN = "open", "Открыто"
        ANSWERED = "answered", "Есть ответ"
        CLOSED = "closed", "Закрыто"

    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="tickets", verbose_name="партнёр")
    subject = models.CharField("тема", max_length=160)
    booking_number = models.CharField("номер брони", max_length=20, blank=True)
    message = models.TextField("сообщение")
    answer = models.TextField("ответ", blank=True, help_text="Партнёр увидит ответ в кабинете.")
    status = models.CharField("статус", max_length=10, choices=Status.choices, default=Status.OPEN)
    created_at = models.DateTimeField("создано", default=timezone.now)
    answered_at = models.DateTimeField("отвечено", null=True, blank=True)

    class Meta:
        verbose_name = "обращение"
        verbose_name_plural = "обращения"
        ordering = ["-created_at"]

    def __str__(self):
        return self.subject
