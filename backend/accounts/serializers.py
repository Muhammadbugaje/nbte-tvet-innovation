from rest_framework import serializers

from .models import User


class UserSerializer(serializers.ModelSerializer):
    """The ``UserRecord`` shape the frontend store uses (never the password)."""
    institution_id = serializers.CharField(source="institution.id", read_only=True, allow_null=True, default=None)
    avatar_url = serializers.SerializerMethodField()

    class Meta:
        model = User
        fields = ["id", "email", "full_name", "role", "institution_id", "status", "organisation", "phone",
                  "account_type", "avatar_url", "created_at", "last_login", "must_change_password"]

    def get_avatar_url(self, obj):
        return obj.avatar.url if obj.avatar else ""

    def to_representation(self, instance):
        data = super().to_representation(instance)
        for key in ("institution_id", "organisation", "phone", "account_type"):
            if not data.get(key):
                data.pop(key, None)
        return data


class UserWriteSerializer(serializers.ModelSerializer):
    id = serializers.CharField(required=False)
    institution_id = serializers.CharField(required=False, allow_null=True, allow_blank=True)
    password = serializers.CharField(write_only=True, required=False, allow_blank=True, min_length=8)

    class Meta:
        model = User
        fields = ["id", "email", "full_name", "role", "institution_id", "status", "organisation", "phone",
                  "account_type", "password", "must_change_password"]

    def validate_email(self, value):
        value = value.strip().lower()
        qs = User.objects.filter(email__iexact=value)
        if self.instance:
            qs = qs.exclude(pk=self.instance.pk)
        if qs.exists():
            raise serializers.ValidationError("An account with that email already exists.")
        return value

    def _apply(self, user, data):
        from portal.services import client_id
        requested = data.pop("id", None)
        if not user.pk or user._state.adding:
            user.id = client_id(User, requested) or user.id
        inst = data.pop("institution_id", serializers.empty)
        password = data.pop("password", "")
        for k, v in data.items():
            setattr(user, k, v)
        if inst is not serializers.empty:
            user.institution_id = inst or None
        if password:
            user.set_password(password)
        elif not user.pk and not user.has_usable_password():
            user.set_unusable_password()
        user.save()
        return user

    def create(self, validated):
        return self._apply(User(), validated)

    def update(self, instance, validated):
        return self._apply(instance, validated)
