from django.http import JsonResponse


class HealthMiddleware:
    """Answers the hosting platform's health probe before anything else runs.

    The probe arrives over plain HTTP with an internal host name, so it must not pass through the HTTPS redirect
    or the allowed-hosts check.
    """

    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        if request.path == "/api/health/":
            return JsonResponse({"ok": True})
        return self.get_response(request)
