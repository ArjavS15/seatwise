"""Reusable pagination primitives.

List endpoints share one envelope so the frontend can page any collection the same way:

    {"items": [...], "total": 123, "page": 1, "page_size": 20}
"""

from fastapi import Query


class PageParams:
    """Validated ``page`` / ``page_size`` query parameters."""

    def __init__(
        self,
        page: int = Query(1, ge=1, description="One-based page number."),
        page_size: int = Query(20, ge=1, le=100, description="Number of items per page (1-100)."),
    ) -> None:
        self.page = page
        self.page_size = page_size

    @property
    def offset(self) -> int:
        return (self.page - 1) * self.page_size
