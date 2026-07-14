"use client";

import {
  ArrowDownToLine,
  BriefcaseBusiness,
  Building2,
  ChevronRight,
  ExternalLink,
  Loader2,
  MailCheck,
  MailPlus,
  SearchX,
  Sparkles,
  UsersRound,
  UserRoundSearch,
} from "lucide-react";
import type { ClayRecord, SearchSourceType } from "./prospector-types";
import { displayValue, rowIdentity, safeExternalUrl, valueAtFirstPath } from "./prospector-utils";

interface ResultsTableProps {
  rows: ClayRecord[];
  sourceType: SearchSourceType;
  selected: Set<string>;
  onSelectedChange: (selected: Set<string>) => void;
  onOpenProfile: (row: ClayRecord) => void;
  onRunRoutine: () => void;
  onRunWorkEmailRoutine?: () => void;
  workEmailRoutineName?: string;
  onRunJobsRoutine?: () => void;
  jobRoutineName?: string;
  onExport: (scope: "selected" | "loaded") => void;
  onAddToBook?: () => void;
  onFindPeople?: () => void;
  hasMore: boolean;
  onLoadMore: () => void;
  loading: boolean;
  hasSearched: boolean;
  activeFilterCount: number;
  appendedColumns: string[];
}

interface ColumnSpec {
  id: string;
  label: string;
  paths: string[];
  primary?: boolean;
}

const PEOPLE_COLUMNS: ColumnSpec[] = [
  { id: "person", label: "Person", paths: ["name", "full_name", "first_name"], primary: true },
  { id: "title", label: "Title", paths: ["latest_experience_title", "job_title", "title"] },
  { id: "company", label: "Company", paths: ["latest_experience_company", "company_name", "company.name"] },
  { id: "location", label: "Location", paths: ["structured_location", "location"] },
  { id: "started", label: "In role since", paths: ["latest_experience_start_date", "start_date"] },
];

const COMPANY_COLUMNS: ColumnSpec[] = [
  { id: "company", label: "Company", paths: ["name", "company_name"], primary: true },
  { id: "domain", label: "Domain", paths: ["domain", "website", "company_domain"] },
  { id: "industry", label: "Industry", paths: ["industry", "industries", "linkedin_industry"] },
  { id: "size", label: "Company size", paths: ["employee_count", "headcount", "company_size", "size"] },
  { id: "location", label: "HQ", paths: ["structured_location", "headquarters", "location"] },
];

function initials(row: ClayRecord) {
  const name = displayValue(valueAtFirstPath(row, ["name", "full_name", "company_name"]));
  if (name === "—") return "?";
  return name.split(/\s+/).slice(0, 2).map((part) => part[0]).join("").toUpperCase();
}

function socialUrl(row: ClayRecord) {
  return safeExternalUrl(valueAtFirstPath(row, ["url", "linkedin_url", "linkedinUrl"]), "linkedin");
}

export function ResultsTable({
  rows,
  sourceType,
  selected,
  onSelectedChange,
  onOpenProfile,
  onRunRoutine,
  onRunWorkEmailRoutine,
  workEmailRoutineName,
  onRunJobsRoutine,
  jobRoutineName,
  onExport,
  onAddToBook,
  onFindPeople,
  hasMore,
  onLoadMore,
  loading,
  hasSearched,
  activeFilterCount,
  appendedColumns,
}: ResultsTableProps) {
  const baseColumns = sourceType === "people" ? PEOPLE_COLUMNS : COMPANY_COLUMNS;
  const basePaths = new Set(baseColumns.flatMap((column) => column.paths));
  const columns: ColumnSpec[] = [
    ...baseColumns,
    ...appendedColumns
      .filter((column) => !basePaths.has(column))
      .map((column) => ({ id: `appended-${column}`, label: column, paths: [column] })),
  ];
  const enrichmentColumns = columns.filter((column) => column.id.startsWith("appended-"));
  const rowKeys = rows.map(rowIdentity);
  const allSelected = rows.length > 0 && rowKeys.every((key) => selected.has(key));

  function toggleAll() {
    if (allSelected) onSelectedChange(new Set());
    else onSelectedChange(new Set(rowKeys));
  }

  function toggleRow(key: string) {
    const next = new Set(selected);
    if (next.has(key)) next.delete(key);
    else next.add(key);
    onSelectedChange(next);
  }

  if (!hasSearched && !loading) {
    return (
      <div className="results-empty-state">
        <div className="empty-orbit" aria-hidden="true">
          <span className="orbit-card orbit-one"><Building2 size={19} /></span>
          <span className="orbit-card orbit-two"><UserRoundSearch size={19} /></span>
          <span className="orbit-card orbit-three"><Sparkles size={19} /></span>
          <div className="orbit-center"><span /><span /><span /><span /></div>
        </div>
        <p className="eyebrow">Your next best prospects</p>
        <h3>Build a search to reveal your market.</h3>
        <p>{sourceType === "companies" ? "Choose the account signals that matter. Clay returns companies you can inspect, turn into a People search, or save to an account list." : "Choose the scope, persona, and optional timing signals that matter. Clay returns people you can inspect, enrich, and export."}</p>
        <div className="empty-tips">
          {sourceType === "companies" ? <>
            <span><strong>01</strong> Set account scope</span>
            <span><strong>02</strong> Add account signals</span>
            <span><strong>03</strong> Review &amp; search</span>
          </> : <>
            <span><strong>01</strong> Set search scope</span>
            <span><strong>02</strong> Define people &amp; roles</span>
            <span><strong>03</strong> Review &amp; enrich</span>
          </>}
        </div>
      </div>
    );
  }

  if (loading && rows.length === 0) {
    return (
      <div className="results-loading" aria-live="polite">
        <div className="clay-loader"><span /><span /><span /><span /></div>
        <h3>Clay is mapping your market…</h3>
        <p>Applying {activeFilterCount} {activeFilterCount === 1 ? "filter" : "filters"} across the GTM graph.</p>
        <div className="result-skeleton-table"><span /><span /><span /><span /><span /></div>
      </div>
    );
  }

  if (hasSearched && rows.length === 0) {
    return (
      <div className="results-empty-state compact-empty">
        <div className="empty-icon"><SearchX size={26} /></div>
        <h3>No matches yet.</h3>
        <p>{sourceType === "companies" ? "Try removing one criterion or broadening an industry, size, location, or technology signal." : "Try removing one criterion or broadening a title, seniority, location, or company signal."}</p>
      </div>
    );
  }

  return (
    <section className="results-table-shell" aria-label="Prospecting results">
      <div className="results-toolbar">
        <div className="result-count"><strong>{rows.length.toLocaleString()}</strong> loaded {selected.size > 0 && <span>· {selected.size} selected</span>}</div>
        <div className="results-actions">
          {sourceType === "companies" && onAddToBook && (
            <button type="button" className="secondary-button compact-button" disabled={selected.size === 0} onClick={onAddToBook}>
              <Building2 size={15} /> Add to account list
            </button>
          )}
          {sourceType === "companies" && onFindPeople && (
            <button type="button" className="secondary-button compact-button" disabled={selected.size === 0} onClick={onFindPeople}>
              <UsersRound size={15} /> Find people
            </button>
          )}
          {onRunJobsRoutine && (
            <button type="button" className="secondary-button compact-button jobs-action-button" disabled={selected.size === 0} onClick={onRunJobsRoutine} title={jobRoutineName ? `Run ${jobRoutineName}` : undefined}>
              <BriefcaseBusiness size={15} /> Find job signals
            </button>
          )}
          {sourceType === "people" && onRunWorkEmailRoutine && (
            <button type="button" className="secondary-button compact-button" disabled={selected.size === 0} onClick={onRunWorkEmailRoutine} title={workEmailRoutineName ? `Run ${workEmailRoutineName}` : undefined}>
              <MailCheck size={15} /> Find work emails
            </button>
          )}
          <button type="button" className="secondary-button compact-button" disabled={selected.size === 0} onClick={onRunRoutine}>
            <MailPlus size={15} /> Enrich
          </button>
          <div className="export-button-group">
            <button type="button" className="secondary-button compact-button" onClick={() => onExport(selected.size > 0 ? "selected" : "loaded")}>
              <ArrowDownToLine size={15} /> Export {selected.size > 0 ? "selected" : "CSV"}
            </button>
          </div>
        </div>
      </div>

      <div className="table-scroll">
        <table className="prospect-table" style={{ minWidth: `${Math.max(880, 300 + columns.length * 150)}px` }}>
          <thead>
            <tr>
              <th className="checkbox-column"><input type="checkbox" checked={allSelected} onChange={toggleAll} aria-label="Select all loaded rows" /></th>
              {columns.map((column) => <th key={column.id}>{column.label}</th>)}
              <th className="profile-column"><span className="sr-only">Profile</span></th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row, index) => {
              const key = rowIdentity(row, index);
              const linkedin = socialUrl(row);
              return (
                <tr key={key} className={selected.has(key) ? "selected-row" : ""}>
                  <td className="checkbox-column"><input type="checkbox" checked={selected.has(key)} onChange={() => toggleRow(key)} aria-label={`Select ${displayValue(valueAtFirstPath(row, columns[0].paths))}`} /></td>
                  {columns.map((column) => {
                    const value = valueAtFirstPath(row, column.paths);
                    return (
                      <td key={column.id} className={column.primary ? "primary-cell" : ""}>
                        {column.primary ? (
                          <button type="button" className="identity-cell" onClick={() => onOpenProfile(row)}>
                            <span className={`record-avatar ${sourceType === "companies" ? "company-avatar" : ""}`}>{initials(row)}</span>
                            <span><strong>{displayValue(value)}</strong><small>{sourceType === "people" ? displayValue(valueAtFirstPath(row, ["headline", "latest_experience_company"])) : displayValue(valueAtFirstPath(row, ["description", "domain"]))}</small></span>
                          </button>
                        ) : column.id === "domain" && value ? (
                          <a className="table-link" href={safeExternalUrl(value) ?? undefined} target="_blank" rel="noopener noreferrer">{displayValue(value)} <ExternalLink size={12} /></a>
                        ) : (
                          <span className="cell-value">{displayValue(value)}</span>
                        )}
                      </td>
                    );
                  })}
                  <td className="profile-column">
                    <div className="profile-links">
                      {linkedin && <a href={linkedin} target="_blank" rel="noopener noreferrer" className="linkedin-link" aria-label="Open LinkedIn profile">in</a>}
                      <button type="button" className="icon-button small" onClick={() => onOpenProfile(row)} aria-label="View profile"><ChevronRight size={17} /></button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <div className="mobile-result-cards">
        <label className="mobile-results-toolbar">
          <input type="checkbox" checked={allSelected} onChange={toggleAll} />
          <span>Select all {rows.length.toLocaleString()} loaded results</span>
          {selected.size > 0 && <strong>{selected.size} selected</strong>}
        </label>
        {rows.map((row, index) => {
          const key = rowIdentity(row, index);
          const linkedin = socialUrl(row);
          return (
            <article className={`mobile-result-card ${selected.has(key) ? "selected-row" : ""}`} key={`mobile-${key}`}>
              <header>
                <input type="checkbox" checked={selected.has(key)} onChange={() => toggleRow(key)} aria-label={`Select ${displayValue(valueAtFirstPath(row, columns[0].paths))}`} />
                <button type="button" className="identity-cell" onClick={() => onOpenProfile(row)}>
                  <span className={`record-avatar ${sourceType === "companies" ? "company-avatar" : ""}`}>{initials(row)}</span>
                  <span><strong>{displayValue(valueAtFirstPath(row, columns[0].paths))}</strong><small>{sourceType === "people" ? displayValue(valueAtFirstPath(row, ["headline", "latest_experience_title"])) : displayValue(valueAtFirstPath(row, ["domain", "industry"]))}</small></span>
                </button>
              </header>
              <dl>
                {columns.slice(1, 4).map((column) => <div key={column.id}><dt>{column.label}</dt><dd>{displayValue(valueAtFirstPath(row, column.paths))}</dd></div>)}
              </dl>
              {enrichmentColumns.length > 0 && (
                <details className="mobile-enrichment-details">
                  <summary>Enrichment results ({enrichmentColumns.length})</summary>
                  <dl>
                    {enrichmentColumns.map((column) => <div key={column.id}><dt>{column.label}</dt><dd>{displayValue(valueAtFirstPath(row, column.paths))}</dd></div>)}
                  </dl>
                </details>
              )}
              <footer>
                {linkedin && <a href={linkedin} target="_blank" rel="noopener noreferrer" className="text-button">LinkedIn <ExternalLink size={12} /></a>}
                <button type="button" className="text-button" onClick={() => onOpenProfile(row)}>View profile <ChevronRight size={14} /></button>
              </footer>
            </article>
          );
        })}
      </div>

      <div className="table-footer">
        <span>Showing {rows.length.toLocaleString()} loaded records</span>
        {hasMore ? (
          <button type="button" className="secondary-button" onClick={onLoadMore} disabled={loading}>
            {loading ? <><Loader2 className="spin" size={16} /> Loading…</> : "Load 100 more"}
          </button>
        ) : <span className="end-of-results">You&apos;ve reached the end</span>}
      </div>
    </section>
  );
}
