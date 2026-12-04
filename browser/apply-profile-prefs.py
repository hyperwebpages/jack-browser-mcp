#!/usr/bin/env python3
"""Apply Chromium profile preferences before launch (zoom, session restore, clean exit)."""
from __future__ import annotations

import json
import sys
from pathlib import Path
from typing import Any


def _prefs_path(profile: Path) -> Path:
    return profile / "Default" / "Preferences"


def _load_prefs(prefs_path: Path) -> dict[str, Any]:
    if prefs_path.is_file():
        try:
            data = json.loads(prefs_path.read_text(encoding="utf-8"))
            if isinstance(data, dict):
                return data
        except (json.JSONDecodeError, OSError):
            pass
    return {}


def _save_prefs(prefs_path: Path, data: dict[str, Any], changed: bool) -> None:
    if not changed:
        return
    prefs_path.parent.mkdir(parents=True, exist_ok=True)
    prefs_path.write_text(json.dumps(data, separators=(",", ":")), encoding="utf-8")


def apply_zoom_reset(data: dict[str, Any]) -> bool:
    changed = False
    partition = data.get("partition")
    if isinstance(partition, dict):
        if partition.pop("per_host_zoom_levels", None) is not None:
            changed = True
        if partition.get("default_zoom_level") not in (None, 0):
            partition["default_zoom_level"] = 0
            changed = True
    return changed


def apply_session_restore_on_startup(data: dict[str, Any]) -> bool:
    """Continue where you left off — session cookies survive browser restarts."""
    session = data.setdefault("session", {})
    if not isinstance(session, dict):
        session = {}
        data["session"] = session
    if session.get("restore_on_startup") != 1:
        session["restore_on_startup"] = 1
        return True
    return False


def apply_clean_last_exit(data: dict[str, Any]) -> bool:
    """Mark last exit normal so crash recovery does not discard the session."""
    profile = data.setdefault("profile", {})
    if not isinstance(profile, dict):
        profile = {}
        data["profile"] = profile
    changed = False
    if profile.get("exit_type") != "Normal":
        profile["exit_type"] = "Normal"
        changed = True
    if profile.get("exited_cleanly") is not True:
        profile["exited_cleanly"] = True
        changed = True
    return changed


def apply_all(profile_dir: Path) -> int:
    prefs_path = _prefs_path(profile_dir)
    data = _load_prefs(prefs_path)
    changed = (
        apply_zoom_reset(data)
        | apply_session_restore_on_startup(data)
        | apply_clean_last_exit(data)
    )
    _save_prefs(prefs_path, data, changed)
    if changed:
        print("Applied Chromium profile preferences in", prefs_path)
    return 0


def main() -> int:
    profile = Path(sys.argv[1] if len(sys.argv) > 1 else "/data/profile")
    return apply_all(profile)


if __name__ == "__main__":
    raise SystemExit(main())