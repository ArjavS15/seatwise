"""Human-readable identifiers.

A booking reference has to be quotable over the phone and unambiguous when typed: the
Crockford base-32 alphabet omits I, L, O and U so that "1" versus "I" and "0" versus "O"
are never confused. Eight characters give 32^8 ≈ 1.1e12 possibilities, and the database
unique index is the final guarantee that no two bookings share a reference.
"""

import secrets

REFERENCE_PREFIX = "SW-"
REFERENCE_LENGTH = 8
ALPHABET = "0123456789ABCDEFGHJKMNPQRSTVWXYZ"


def generate_booking_reference() -> str:
    """Return a reference such as ``SW-7K3M9QX2``."""
    body = "".join(secrets.choice(ALPHABET) for _ in range(REFERENCE_LENGTH))
    return f"{REFERENCE_PREFIX}{body}"
