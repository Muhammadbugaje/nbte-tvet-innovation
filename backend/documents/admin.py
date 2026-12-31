from django.contrib import admin

from .models import IssuedDocument, VerificationLog

admin.site.register(IssuedDocument)
admin.site.register(VerificationLog)
