import hashlib
import hmac
import secrets
import string


def generate_secure_token() -> str:
    """Generate a 256-bit cryptographically random URL-safe token."""
    return secrets.token_urlsafe(32)


def generate_access_code(length: int = 6) -> str:
    """Generate a human-friendly 6-character uppercase access code (excluding ambiguous chars)."""
    alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"
    return "".join(secrets.choice(alphabet) for _ in range(length))


def generate_otp_code(length: int = 6) -> str:
    """Generate a 6-digit numeric OTP."""
    return "".join(secrets.choice(string.digits) for _ in range(length))


def hash_secret(value: str) -> str:
    """SHA-256 hex digest for secure token/access-code/OTP storage."""
    return hashlib.sha256(value.strip().encode("utf-8")).hexdigest()


def verify_secret(raw_value: str, expected_hash: str) -> bool:
    """Constant-time comparison against stored SHA-256 digest."""
    computed = hash_secret(raw_value)
    return hmac.compare_digest(computed, expected_hash)


def hash_password(password: str) -> str:
    """Hash a password using scrypt with a random 16-byte cryptographic salt."""
    salt = secrets.token_bytes(16)
    derived = hashlib.scrypt(
        password.encode("utf-8"),
        salt=salt,
        n=16384,
        r=8,
        p=1,
        dklen=32,
    )
    return f"scrypt${salt.hex()}${derived.hex()}"


def verify_password(password: str, stored_hash: str) -> bool:
    """Verify a password against a stored scrypt$<salt>$<hash> string in constant time."""
    try:
        scheme, salt_hex, hash_hex = stored_hash.split("$", 2)
        if scheme != "scrypt":
            return False
        salt = bytes.fromhex(salt_hex)
        expected = bytes.fromhex(hash_hex)
    except (ValueError, TypeError):
        return False

    derived = hashlib.scrypt(
        password.encode("utf-8"),
        salt=salt,
        n=16384,
        r=8,
        p=1,
        dklen=len(expected),
    )
    return hmac.compare_digest(derived, expected)
