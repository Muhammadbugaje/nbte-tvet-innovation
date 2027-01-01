"""Lighter PBKDF2 for administrator-issued TEMPORARY passwords only.

Temporary passwords are random (12 chars from a 54-symbol alphabet, about 69
bits), shown once, and must be changed at first sign-in. At that entropy the
iteration count adds nothing an attacker could exploit, while full-strength
PBKDF2 (~1s each on small servers) would make a 2,000-row import take half
an hour. The hasher is listed after the default, so Django re-hashes with
full-strength PBKDF2 the first time the person signs in.
"""
from django.contrib.auth.hashers import PBKDF2PasswordHasher


class TempPBKDF2PasswordHasher(PBKDF2PasswordHasher):
    algorithm = "pbkdf2_sha256_temp"
    iterations = 20_000


TEMP_HASHER = TempPBKDF2PasswordHasher.algorithm
