import json
import os
from fastapi import HTTPException
from datetime import datetime, timedelta
from sqlalchemy.orm import Session
from app.license.models import LicenseKey
from loguru import logger

LICENSE_FILE = "license_status.json"

# ==============================
# Helpers
# ==============================

def save_license_to_file(data: dict):
    """Save license info safely (convert datetime to string)."""
    safe_data = {
        k: (v.isoformat() if isinstance(v, datetime) else v)
        for k, v in data.items()
    }
    with open(LICENSE_FILE, "w") as f:
        json.dump(safe_data, f)


def read_license_from_file():
    """Load license info from file if available."""
    if not os.path.exists(LICENSE_FILE):
        return None
    try:
        with open(LICENSE_FILE, "r") as f:
            data = json.load(f)
        if "expires_on" in data:
            data["expires_on"] = datetime.fromisoformat(data["expires_on"])
        return data
    except Exception as e:
        logger.error(f"Failed to read license file: {e}")
        return None


# ==============================
# Core License Logic
# ==============================

def create_license_key(db: Session, key: str):
    """Deactivate old keys, create new one, and save locally."""
    try:
        # 1️⃣ Deactivate old keys and commit immediately
        db.query(LicenseKey).update({LicenseKey.is_active: False})
        db.commit()

        # 2️⃣ Create new license entry
        expiration = datetime.utcnow() + timedelta(days=365)
        new_license = LicenseKey(
            key=key,
            expiration_date=expiration,
            is_active=True
        )
        db.add(new_license)
        db.commit()  # ✅ commit to persist
        db.refresh(new_license)

        # 3️⃣ Save locally for offline fallback
        save_license_to_file({
            "key": key,
            "valid": True,
            "expires_on": expiration
        })

        logger.info(f"✅ New license created and stored in DB: {key}")
        return new_license

    except Exception as e:
        logger.error(f"❌ Failed to create license: {e}")
        db.rollback()
        raise HTTPException(status_code=500, detail="Failed to create license key")


def verify_license_key(db: Session, key: str):
    """Verify license validity using DB first, fallback to file."""
    try:
        license_entry = (
            db.query(LicenseKey)
            .filter(LicenseKey.key == key, LicenseKey.is_active == True)
            .first()
        )

        # ✅ No valid record in DB — check file fallback
        if not license_entry:
            file_license = read_license_from_file()
            if file_license and file_license.get("key") == key:
                exp = file_license.get("expires_on")
                if exp and exp > datetime.utcnow():
                    return {"valid": True, "expires_on": exp}
                return {"valid": False, "message": "License expired"}
            return {"valid": False, "message": "Invalid or inactive license key"}

        # ✅ Check expiration
        if license_entry.expiration_date < datetime.utcnow():
            license_entry.is_active = False
            db.commit()
            return {"valid": False, "message": "License expired"}

        # ✅ Keep local file in sync
        save_license_to_file({
            "key": license_entry.key,
            "valid": True,
            "expires_on": license_entry.expiration_date
        })

        return {"valid": True, "expires_on": license_entry.expiration_date}

    except Exception as e:
        logger.error(f"DB verification error: {e}")
        # fallback to file
        file_license = read_license_from_file()
        if file_license and file_license.get("expires_on") > datetime.utcnow():
            return {"valid": True, "expires_on": file_license["expires_on"]}
        return {"valid": False, "message": "License check failed (DB unavailable)"}


def check_license_status(db: Session):
    """Unified status check endpoint (DB → File fallback)."""
    try:
        active = (
            db.query(LicenseKey)
            .filter(LicenseKey.is_active == True)
            .order_by(LicenseKey.expiration_date.desc())
            .first()
        )

        if active and active.expiration_date > datetime.utcnow():
            data = {"valid": True, "expires_on": active.expiration_date}
            save_license_to_file(data)
            return data

        save_license_to_file({"valid": False, "expires_on": None})
        return {"valid": False, "expires_on": None}

    except Exception as e:
        logger.error(f"License check DB error: {e}")
        data = read_license_from_file()
        if data and data.get("expires_on") and data["expires_on"] > datetime.utcnow():
            return data
        return {"valid": False, "expires_on": None}
