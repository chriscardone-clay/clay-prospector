"use client";

import { ArrowDownToLine, Building2, ExternalLink, Sparkles, UserRound, X } from "lucide-react";
import { useEffect, useMemo } from "react";
import type { ClayRecord, SearchSourceType } from "./prospector-types";
import { displayValue, flattenRecord, safeExternalUrl, titleCase, valueAtFirstPath } from "./prospector-utils";

interface ProfileDrawerProps {
  row: ClayRecord | null;
  sourceType: SearchSourceType;
  onClose: () => void;
  onRunRoutine: (row: ClayRecord) => void;
  onExport: (row: ClayRecord) => void;
}

function profileInitials(row: ClayRecord) {
  const name = displayValue(valueAtFirstPath(row, ["name", "full_name", "company_name"]));
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]).join("").toUpperCase() || "?";
}

export function ProfileDrawer({ row, sourceType, onClose, onRunRoutine, onExport }: ProfileDrawerProps) {
  useEffect(() => {
    if (!row) return;
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose, row]);

  const flattened = useMemo(() => row ? Object.entries(flattenRecord(row)) : [], [row]);
  if (!row) return null;

  const name = displayValue(valueAtFirstPath(row, ["name", "full_name", "company_name"]));
  const subtitle = sourceType === "people"
    ? [valueAtFirstPath(row, ["latest_experience_title", "title"]), valueAtFirstPath(row, ["latest_experience_company", "company_name"])].filter(Boolean).map(displayValue).join(" at ")
    : displayValue(valueAtFirstPath(row, ["domain", "industry", "description"]));
  const linkedin = safeExternalUrl(valueAtFirstPath(row, ["url", "linkedin_url", "linkedinUrl"]), "linkedin");
  const website = safeExternalUrl(valueAtFirstPath(row, ["domain", "website", "company_domain"]));

  return (
    <div className="drawer-backdrop" role="presentation" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
      <aside className="profile-drawer" role="dialog" aria-modal="true" aria-label={`${name} profile`}>
        <div className="drawer-topbar">
          <span className="drawer-kicker">{sourceType === "people" ? "Person profile" : "Company profile"}</span>
          <button type="button" className="icon-button" onClick={onClose} aria-label="Close profile"><X size={19} /></button>
        </div>

        <header className="profile-hero">
          <div className={`profile-avatar-large ${sourceType === "companies" ? "company-avatar" : ""}`}>{profileInitials(row)}</div>
          <div>
            <span className="source-pill"><span /> Clay record</span>
            <h2>{name}</h2>
            <p>{subtitle || "Profile details from Clay"}</p>
          </div>
        </header>

        <div className="profile-action-grid">
          {linkedin && <a className="secondary-button" href={linkedin} target="_blank" rel="noopener noreferrer"><span className="linkedin-brand-icon">in</span> LinkedIn <ExternalLink size={13} /></a>}
          {website && sourceType === "companies" && <a className="secondary-button" href={website} target="_blank" rel="noopener noreferrer"><Building2 size={16} /> Website <ExternalLink size={13} /></a>}
          <button type="button" className="primary-button" onClick={() => onRunRoutine(row)}><Sparkles size={16} /> Run Routine</button>
          <button type="button" className="secondary-button" onClick={() => onExport(row)}><ArrowDownToLine size={16} /> Export</button>
        </div>

        <section className="profile-section">
          <div className="profile-section-heading">
            {sourceType === "people" ? <UserRound size={17} /> : <Building2 size={17} />}
            <h3>All profile data</h3>
            <span>{flattened.length} fields</span>
          </div>
          <dl className="profile-fields">
            {flattened.map(([key, value]) => (
              <div key={key}>
                <dt>{titleCase(key)}</dt>
                <dd>{displayValue(value)}</dd>
              </div>
            ))}
          </dl>
        </section>

        <footer className="profile-footer">
          Data returned by Clay&apos;s current search index. Run an enrichment Routine to verify or append fresh fields.
        </footer>
      </aside>
    </div>
  );
}
