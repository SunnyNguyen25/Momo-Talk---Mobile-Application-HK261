from typing import Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, model_validator

WordType = Literal["person", "action", "object", "feeling", "place", "descriptor", "expression"]


class _Base(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True, extra="forbid")


class ProfileUpdate(_Base):
    full_name: str | None = Field(None, max_length=100)
    language: Literal["vi", "en"] | None = None
    grid_columns: Literal[3, 4, 6] | None = None


class CategoryCreate(_Base):
    name_vi: str | None = Field(None, min_length=1, max_length=40)
    name_en: str | None = Field(None, min_length=1, max_length=40)
    sort_order: int = 0

    @model_validator(mode="after")
    def _one_name(self):
        if not (self.name_vi or self.name_en):
            raise ValueError("Provide name_vi or name_en.")
        return self


class CategoryUpdate(_Base):
    name_vi: str | None = Field(None, min_length=1, max_length=40)
    name_en: str | None = Field(None, min_length=1, max_length=40)
    sort_order: int | None = None


class CardCreate(_Base):
    label_vi: str | None = Field(None, min_length=1, max_length=60)
    label_en: str | None = Field(None, min_length=1, max_length=60)
    category_id: UUID | None = None
    word_type: WordType | None = None  # the Add New Card popup does not ask; None means 'object'
    arasaac_id: int | None = Field(None, ge=1)  # a suggested picture chosen by the caregiver
    sort_order: int = 0

    @model_validator(mode="after")
    def _one_label(self):
        if not (self.label_vi or self.label_en):
            raise ValueError("Provide label_vi or label_en.")
        return self


class CardUpdate(_Base):
    label_vi: str | None = Field(None, min_length=1, max_length=60)
    label_en: str | None = Field(None, min_length=1, max_length=60)
    category_id: UUID | None = None
    word_type: WordType | None = None
    arasaac_id: int | None = Field(None, ge=1)
    sort_order: int | None = None
    is_hidden: bool | None = None
