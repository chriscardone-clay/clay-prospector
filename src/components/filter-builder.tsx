"use client";

import { Check, ChevronDown, ChevronRight, Info, Plus, Search, Sparkles, X } from "lucide-react";
import { useMemo, useState } from "react";
import type { FilterValue, SearchFilterField } from "./prospector-types";
import { displayValue, titleCase } from "./prospector-utils";
import { isFilledFilterValue } from "./prospecting-flow";

interface FilterBuilderProps {
  title: string;
  eyebrow: string;
  fields: SearchFilterField[];
  values: Record<string, FilterValue>;
  onChange: (values: Record<string, FilterValue>) => void;
  accent?: "coral" | "lavender" | "blue";
  loading?: boolean;
  description?: string;
  stepNumber?: number;
  expanded?: boolean;
  onToggle?: () => void;
  onContinue?: () => void;
  continueLabel?: string;
  summary?: string;
  emptyCatalogMessage?: string;
}

const PEOPLE_PRIORITIES = ["job_title", "seniority", "function", "location", "company", "experience"];
const COMPANY_PRIORITIES = ["industry", "employee", "headcount", "revenue", "technolog", "location", "domain"];
const JOB_PRIORITIES = ["start_date", "tenure", "promotion", "job_change", "open_to_work", "recent"];

function fieldLabel(name: string) {
  return titleCase(
    name
      .replace(/^(?:current_)?compan(?:y|ies)_/, "")
      .replace(/_include$/, "")
      .replace(/_exclude$/, " to exclude")
      .replace(/_min$/, " minimum")
      .replace(/_max$/, " maximum"),
  );
}

function fieldScore(field: SearchFilterField, title: string) {
  const haystack = `${field.name} ${field.description ?? ""}`.toLowerCase();
  const normalizedTitle = title.toLowerCase();
  const priorities = normalizedTitle.includes("jobs")
    ? JOB_PRIORITIES
    : normalizedTitle.includes("people")
      ? PEOPLE_PRIORITIES
      : COMPANY_PRIORITIES;
  const index = priorities.findIndex((term) => haystack.includes(term));
  return index === -1 ? 99 : index;
}

function emptyValue(field: SearchFilterField): FilterValue {
  const type = field.type.toLowerCase();
  if (type.includes("[]") || type.includes("array")) return [];
  if (type.includes("boolean")) return true;
  if (type.includes("number") || type.includes("integer")) return "";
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

function ArrayTextEditor({
  value,
  onChange,
  label,
}: {
  value: FilterValue;
  onChange: (value: FilterValue) => void;
  label: string;
}) {
  const externalValue = Array.isArray(value) ? value.map(String).join(", ") : "";
  const [draft, setDraft] = useState(externalValue);

  return (
    <input
      className="filter-input"
      type="text"
      value={draft}
      onChange={(event) => {
        const input = event.target.value;
        setDraft(input);
        onChange(input.split(",").map((item) => item.trim()).filter(Boolean));
      }}
      placeholder="Add values, separated by commas"
      aria-label={`${label} value`}
    />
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
            aria-label={`Choose ${fieldLabel(field.name)}`}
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
      <div className="segmented-control tiny" role="group" aria-label={`${fieldLabel(field.name)} value`}>
        <button type="button" className={value === true ? "active" : ""} onClick={() => onChange(true)}>Yes</button>
        <button type="button" className={value === false ? "active" : ""} onClick={() => onChange(false)}>No</button>
      </div>
    );
  }

  if ((type.includes("object") || type.includes("json")) && !Array.isArray(value)) {
    return <JsonEditor key={JSON.stringify(value)} value={value} onChange={onChange} />;
  }

  if ((type.includes("number") || type.includes("integer")) && !expectsArray) {
    return (
      <input
        className="filter-input"
        type="number"
        value={typeof value === "number" ? value : ""}
        onChange={(event) => onChange(event.target.value === "" ? "" : Number(event.target.value))}
        placeholder="Enter a number"
        aria-label={`${fieldLabel(field.name)} value`}
      />
    );
  }

  if (expectsArray) {
    return <ArrayTextEditor value={value} onChange={onChange} label={fieldLabel(field.name)} />;
  }

  return (
    <input
      className="filter-input"
      type="text"
      value={displayValue(value) === "—" ? "" : String(value)}
      onChange={(event) => {
        const input = event.target.value;
        onChange(input);
      }}
      placeholder="Enter a value"
      aria-label={`${fieldLabel(field.name)} value`}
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
  description = "Add only the criteria that matter for this search.",
  stepNumber,
  expanded = true,
  onToggle,
  onContinue,
  continueLabel = "Continue",
  summary,
  emptyCatalogMessage = "Clay did not return filters for this section.",
}: FilterBuilderProps) {
  const [query, setQuery] = useState("");
  const [showAll, setShowAll] = useState(false);
  const activeNames = Object.keys(values);
  const completedCount = activeNames.filter((name) => isFilledFilterValue(values[name])).length;
  const incompleteCount = activeNames.length - completedCount;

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
    <section className={`filter-builder journey-filter accent-${accent} ${expanded ? "is-expanded" : "is-collapsed"}`}>
      <button type="button" className="journey-stage-header" onClick={onToggle} aria-expanded={expanded}>
        {stepNumber ? <span className="journey-step-number">{stepNumber}</span> : null}
        <span className="journey-stage-copy">
          <span className="filter-eyebrow">{eyebrow}</span>
          <strong>{title}</strong>
          <small>{expanded ? description : summary || description}</small>
        </span>
        <span className={`journey-stage-status ${incompleteCount > 0 ? "has-error" : completedCount > 0 ? "has-values" : ""}`}>
          {incompleteCount > 0
            ? `${incompleteCount} ${incompleteCount === 1 ? "needs" : "need"} value`
            : completedCount > 0
              ? <><Check size={13} /> {completedCount} set</>
              : "Optional"}
        </span>
        <ChevronDown size={17} className="journey-stage-chevron" />
      </button>

      {expanded ? (
        <div className="filter-builder-body">
          <div className="active-filters">
            {activeNames.length === 0 ? (
              <div className="empty-filter-state">
                <Sparkles size={18} />
                <span><strong>No criteria added yet</strong>Choose a recommended filter below, or continue without one.</span>
              </div>
            ) : activeNames.map((name) => {
              const field = fields.find((candidate) => candidate.name === name) ?? { name, type: typeof values[name] };
              const complete = isFilledFilterValue(values[name]);
              return (
                <div className={`active-filter-card ${complete ? "is-complete" : "needs-value"}`} key={name}>
                  <div className="active-filter-title">
                    <span>{fieldLabel(name)}</span>
                    <span className={`filter-value-status ${complete ? "complete" : "incomplete"}`}>{complete ? "Set" : "Add a value"}</span>
                    <button type="button" className="icon-button small" onClick={() => removeFilter(name)} aria-label={`Remove ${fieldLabel(name)}`}><X size={15} /></button>
                  </div>
                  {field.description && <p>{field.description}</p>}
                  <FilterValueEditor field={field} value={values[name]} onChange={(value) => setFilter(name, value)} />
                </div>
              );
            })}
          </div>

          <div className="filter-library">
            <div className="filter-library-heading"><span>Recommended filters</span><small>{fields.length} available from Clay</small></div>
            <label className="filter-search">
              <Search size={16} />
              <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Find a filter" aria-label={`Search ${title} filters`} />
            </label>

            {loading ? (
              <div className="filter-skeletons" aria-label="Loading filters"><span /><span /><span /></div>
            ) : fields.length === 0 ? (
              <div className="catalog-note"><Info size={16} /> {emptyCatalogMessage}</div>
            ) : (
              <div className="filter-options">
                {availableFields.slice(0, showAll || query ? undefined : 6).map((field) => (
                  <button type="button" className="filter-option" key={field.name} onClick={() => setFilter(field.name, emptyValue(field))}>
                    <span><strong>{fieldLabel(field.name)}</strong><small>{field.description || "Add this criterion"}</small></span>
                    <Plus size={16} />
                  </button>
                ))}
                {availableFields.length === 0 && <p className="no-filter-results">No matching filters.</p>}
              </div>
            )}

            {!query && availableFields.length > 6 && (
              <button type="button" className="show-all-button" onClick={() => setShowAll((value) => !value)}>
                {showAll ? "Show recommended" : `Browse all ${availableFields.length} filters`} <ChevronDown size={14} className={showAll ? "rotate" : ""} />
              </button>
            )}
          </div>

          {onContinue ? (
            <div className="filter-stage-footer">
              <span>{incompleteCount > 0 ? `Complete or remove ${incompleteCount} unfinished ${incompleteCount === 1 ? "criterion" : "criteria"}` : completedCount > 0 ? `${completedCount} ${completedCount === 1 ? "criterion" : "criteria"} ready` : "This step is optional"}</span>
              <button type="button" className="secondary-button compact-button" onClick={onContinue} disabled={incompleteCount > 0}>{continueLabel} <ChevronRight size={15} /></button>
            </div>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}
