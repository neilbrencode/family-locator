"""Shared fixtures."""

import os

import pytest
from pytest_homeassistant_custom_component.common import get_test_config_dir


@pytest.fixture(autouse=True)
def auto_enable_custom_integrations(enable_custom_integrations):
    """Let Home Assistant load custom_components/family_locator in every test."""
    yield


@pytest.fixture(autouse=True)
def empty_points_db():
    """Every test starts with an empty points.db: the test config folder is shared, so points
    one test stored would otherwise still be there for the next (and keep their member ids taken)."""
    for suffix in ("", "-wal", "-shm"):
        try:
            os.remove(get_test_config_dir("family_locator", "points.db" + suffix))
        except FileNotFoundError:
            pass
    yield
