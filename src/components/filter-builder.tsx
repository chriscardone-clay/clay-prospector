"use client";

import { ChevronDown, Info, Plus, Search, SlidersHorizontal, Sparkles, X } from "lucide-react";
import { useMemo, useState } from "react";
import type { FilterValue, SearchFilterField } from "./prospector-types";
import { displayValue, titleCase } from "./prospector-utils";

interface FilterBuilderProps {
  title: string;
  eyebrow: string;
  fields: SearchFilterField[];
  values: Record<string, FilterValue>;
  onChange: (values: Record<string, FilterValue>) => void;
  accent?: "coral" | "lavender";
  loading?: boolean;
}

const PEOPLE_PRIORITIES = ["job_title", "seniority", "function", "location", "company", "experience"];
const COMPANY_PRIORITIES = ["industry", "employee", "headcount", "revenue", "technolog", "location", "domain"];

function fieldScore(field: SearchFilterField, title: string) {
  const haystack = `${field.name} ${field.description ?? ""}`.toLowerCase();
  const priorities = title.toLowerCase().includes("people") ? PEOPLE_PRIORITIES : COMPANY_PRIORITIES;
  const index = priorities.findIndex((term) => haystack.includes(term));
  return index === -1 ? 99 : index;
}

function emptyValue(field: SearchFilterField): FilterValue {
  const type = field.type.toLowerCase();
  if (type.includes("[]") || type.includes("array")) return [];
  if (type.includes("boolean")) return true;
  if (type.includes("number") || type.includes("integer")) return 0;
  if (type.includes("object") || type.includes("json")) return {};
  return "";
}

function JsonEditor({ value, onChange }: { value: FilterValue; onChange: (value: FilterValue) => void }) {
  const [draft, setDraft] = useState(() => JSON.stringify(value, null, 2));
  const [error, setError] = useState(false);

  function commit() {
    try {
      const parsed = JSON.parse(draft);
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error("Object required");
      onChange(parsed);
      setError(false);
    } catch {
      setError(true);
    }
  }

  return (
    <div>
      <textarea
        className={`filter-json ${error ? "has-error" : ""}`}
        value={draft}
        onChange={(event) => setDraft(event.target.value)}
        onBlur={commit}
        rows={4}
        spellCheck={false}
        aria-label="JSON filter value"
      />
      {error && <span className="field-error">Enter a valid JSON object.</span>}
    </div>
  );
}

function FilterValueEditor({
  field,
  value,
  onChange,
}: {
  field: SearchFilterField;
  value: FilterValue;
  onChange: (value: FilterValue) => void;
}) {
  const type = field.type.toLowerCase();
  const expectsArray = type.includes("[]") || type.includes("array");
  const allowed = field.allowed_values ?? [];

  if (allowed.length > 0) {
    const selected = Array.isArray(value) ? value.map(String) : value ? [String(value)] : [];
    return (
      <div className="enum-editor">
        {selected.length > 0 && (
          <div className="value-chips">
            {selected.map((item) => (
              <button
                type="button"
                key={item}
                className="value-chip"
                onClick={() => {
                  const next = selected.filter((candidate) => candidate !== item);
                  onChange(expectsArray ? next : "");
                }}
                aria-label={`Remove ${item}`}
              >
                {item}<X size={12} />
              </button>
            ))}
          </div>
        )}
        <div className="select-shell compact">
          <select
            aria-label={`Choose ${titleCase(field.name)}`}
            value=""
            onChange={(event) => {
              const nextValue = event.target.value;
              if (!nextValue) return;
              if (expectsArray) onChange(Array.from(new Set([...selected, nextValue])));
              else onChange(nextValue);
            }}
          >
            <option value="">Select a value…</option>
            {allowed.filter((item) => !selected.includes(item)).map((item) => <option key={item} value={item}>{item}</option>)}
          </select>
          <ChevronDown size={15} />
        </div>
      </div>
    );
  }

  if (type.includes("boolean")) {
    return (
      <div className="segmented-control tiny" role="group" aria-label={`${titleCase(field.name)} value`}>
        <button type="button" className={value === true ? "active" : ""} onClick={() => onChange(true)}>Yes</button>
        <button type="button" className={value === false ? "active" : ""} onClick={() => onChange(false)}>No</button>
      </div>
    );
  }

  if ((type.includes("object") || type.includes("json")) && !Array.isArray(value)) {
    return <JsonEditor value={value} onChange={onChange} />;
  }

  if ((type.includes("number") || type.includes("integer")) && !expectsArray) {
    return (
      <input
        className="filter-input"
        type="number"
        value={typeof value === "number" ? value : 0}
        onChange={(event) => onChange(Number(event.target.value))}
        aria-label={`${titleCase(field.name)} value`}
      />
    );
  }

  return (
    <input
      className="filter-input"
      type="text"
      value={Array.isArray(value) ? value.join(", ") : displayValue(value) === "—" ? "" : String(value)}
      onChange={(event) => {
        const input = event.target.value;
        onChange(expectsArray ? input.split(",").map((item) => item.trim()).filter(Boolean) : input);
      }}
      placeholder={expectsArray ? "Add values, separated by commas" : "Enter a value"}
      aria-label={`${titleCase(field.name)} value`}
    />
  );
}

export function FilterBuilder({
  title,
  eyebrow,
  fields,
  values,
  onChange,
  accent = "coral",
  loading = false,
}: FilterBuilderProps) {
  const [query, setQuery] = useState("");
  const [showAll, setShowAll] = useState(false);
  const activeNames = Object.keys(values);

  const availableFields = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();
    return fields
      .filter((field) => !activeNames.includes(field.name))
      .filter((field) => !normalizedQuery || `${field.name} ${field.description ?? ""}`.toLowerCase().includes(normalizedQuery))
      .sort((a, b) => fieldScore(a, title) - fieldScore(b, title) || a.name.localeCompare(b.name));
  }, [activeNames, fields, query, title]);

  function setFilter(name: string, value: FilterValue) {
    onChange({ ...values, [name]: value });
  }

  function removeFilter(name: string) {
    const next = { ...values };
    delete next[name];
    onChange(next);
  }

  return (
    <section className={`filter-builder accent-${accent}`}>
      <div className="filter-builder-heading">
        <span className="filter-step"><SlidersHorizontal size={16} /></span>
        <span><span className="filter-eyebrow">{eyebrow}</span><h3>{title}</h3></span>
        {activeNames.length > 0 && <span className="count-badge">{activeNames.length}</span>}
      </div>

      <div className="active-filters">
        {activeNames.length === 0 ? (
          <div className="empty-filter-state">
            <Sparkles size={18} />
            <span><strong>Start with a signal</strong>Add the filters that define your target.</span>
          </div>
        ) : activeNames.map((name) => {
          const field = fields.find((candidate) => candidate.name === name) ?? { name, type: typeof values[name] };
          return (
            <div className="active-filter-card" key={name}>
              <div className="active-filter-title">
                <span>{titleCase(name)}</span>
                <span className="field-type">{field.type}</span>
                <button type="button" className="icon-button small" onClick={() => removeFilter(name)} aria-label={`Remove ${titleCase(name)}`}><X size={15} /></button>
              </div>
              {field.description && <p>{field.description}</p>}
              <FilterValueEditor field={field} value={values[name]} onChange={(value) => setFilter(name, value)} />
            </div>
          );
        })}
      </div>

      <div className="filter-library">
        <label className="filter-search">
          <Search size={16} />
          <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder={`Search ${fields.length || ""} available filters`} aria-label={`Search ${title} filters`} />
        </label>

        {loading ? (
          <div className="filter-skeletons" aria-label="Loading filters"><span /><span /><span /></div>
        ) : fields.length === 0 ? (
          <div className="catalog-note"><Info size={16} /> Connect to Clay to load the current filter catalog.</div>
        ) : (
          <div className="filter-options">
            {availableFields.slice(0, showAll || query ? 40 : 7).map((field) => (
              <button type="button" className="filter-option" key={field.name} onClick={() => setFilter(field.name, emptyValue(field))}>
                <span><strong>{titleCase(field.name)}</strong><small>{field.description || field.type}</small></span>
                <Plus size={16} />
              </button>
            ))}
            {availableFields.length === 0 && <p className="no-filter-results">No matching filters.</p>}
          </div>
        )}

        {!query && availableFields.length > 7 && (
          <button type="button" className="show-all-button" onClick={() => setShowAll((value) => !value)}>
            {showAll ? "Show recommended" : `Browse all ${availableFields.length} filters`} <ChevronDown size={14} className={showAll ? "rotate" : ""} />
          </button>
        )}
      </div>
    </section>
  );
}
