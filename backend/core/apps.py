from django.apps import AppConfig, apps


class CoreConfig(AppConfig):
    default_auto_field = "django.db.models.BigAutoField"
    name = "core"

    def ready(self):
        from . import audit
        for model in apps.get_models():
            if getattr(model, "AUDITED", False) or model._meta.label == "accounts.User":
                audit.register(model)
