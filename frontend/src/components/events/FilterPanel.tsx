import { SlidersHorizontal, X } from "lucide-react";

import { Field } from "@/components/common/Field";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/input";
import { EVENT_CATEGORIES, type EventCategory, type EventSearchQuery } from "@/types";
import { dateInputToIso } from "@/lib/format";

export interface EventFilterState {
  name: string;
  venue: string;
  category: EventCategory | "";
  dateFrom: string;
  dateTo: string;
  minPrice: string;
  maxPrice: string;
  includePast: boolean;
}

export const EMPTY_FILTERS: EventFilterState = {
  name: "",
  venue: "",
  category: "",
  dateFrom: "",
  dateTo: "",
  minPrice: "",
  maxPrice: "",
  includePast: false,
};

export function hasActiveFilters(filters: EventFilterState): boolean {
  return (
    Boolean(filters.name || filters.venue || filters.category || filters.dateFrom || filters.dateTo) ||
    Boolean(filters.minPrice || filters.maxPrice) ||
    filters.includePast
  );
}

/** Translate the form state into the API's query contract. */
export function toSearchQuery(filters: EventFilterState): EventSearchQuery {
  return {
    name: filters.name.trim() || undefined,
    venue: filters.venue.trim() || undefined,
    category: filters.category || undefined,
    date_from: dateInputToIso(filters.dateFrom),
    date_to: dateInputToIso(filters.dateTo, true),
    min_price: filters.minPrice || undefined,
    max_price: filters.maxPrice || undefined,
    include_past: filters.includePast || undefined,
  };
}

export function FilterPanel({
  filters,
  onChange,
  onClear,
}: {
  filters: EventFilterState;
  onChange: (next: EventFilterState) => void;
  onClear: () => void;
}) {
  const update = <Key extends keyof EventFilterState>(
    key: Key,
    value: EventFilterState[Key],
  ) => onChange({ ...filters, [key]: value });

  return (
    <section
      aria-label="Filters"
      className="rounded-xl border border-border bg-card p-5"
      data-testid="filter-panel"
    >
      <div className="mb-4 flex items-center justify-between">
        <p className="flex items-center gap-2 font-display text-sm font-semibold">
          <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
          Filters
        </p>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={onClear}
          disabled={!hasActiveFilters(filters)}
          data-testid="filters-clear-button"
        >
          <X className="h-4 w-4" aria-hidden="true" />
          Clear filters
        </Button>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Field label="Venue">
          {(props) => (
            <Input
              {...props}
              value={filters.venue}
              onChange={(event) => update("venue", event.target.value)}
              placeholder="e.g. Phoenix Arena"
              data-testid="filters-venue-input"
            />
          )}
        </Field>

        <Field label="Category">
          {(props) => (
            <Select
              {...props}
              value={filters.category}
              onChange={(event) => update("category", event.target.value as EventCategory | "")}
              data-testid="filters-category-select"
            >
              <option value="">All categories</option>
              {EVENT_CATEGORIES.map((category) => (
                <option key={category.value} value={category.value}>
                  {category.label}
                </option>
              ))}
            </Select>
          )}
        </Field>

        <Field label="From date">
          {(props) => (
            <Input
              {...props}
              type="date"
              value={filters.dateFrom}
              onChange={(event) => update("dateFrom", event.target.value)}
              data-testid="filters-date-from"
            />
          )}
        </Field>

        <Field label="To date">
          {(props) => (
            <Input
              {...props}
              type="date"
              value={filters.dateTo}
              onChange={(event) => update("dateTo", event.target.value)}
              data-testid="filters-date-to"
            />
          )}
        </Field>

        <Field label="Min price">
          {(props) => (
            <Input
              {...props}
              type="number"
              min="0"
              step="0.01"
              inputMode="decimal"
              value={filters.minPrice}
              onChange={(event) => update("minPrice", event.target.value)}
              placeholder="0.00"
              data-testid="filters-min-price"
            />
          )}
        </Field>

        <Field label="Max price">
          {(props) => (
            <Input
              {...props}
              type="number"
              min="0"
              step="0.01"
              inputMode="decimal"
              value={filters.maxPrice}
              onChange={(event) => update("maxPrice", event.target.value)}
              placeholder="No limit"
              data-testid="filters-max-price"
            />
          )}
        </Field>

        <label className="flex items-center gap-2 self-end text-sm text-muted-foreground sm:col-span-2">
          <input
            type="checkbox"
            className="h-4 w-4 rounded border-input"
            checked={filters.includePast}
            onChange={(event) => update("includePast", event.target.checked)}
            data-testid="filters-include-past"
          />
          Include events that have already started
        </label>
      </div>
    </section>
  );
}
