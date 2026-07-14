"use client";

import { ArrowRight, Check, ExternalLink, KeyRound, Loader2, LockKeyhole, ShieldCheck } from "lucide-react";
import { FormEvent, useState } from "react";
import { ClayLogo } from "./clay-logo";
import type { ClaySession } from "./prospector-types";

interface ConnectionGateProps {
  onConnected: (session: ClaySession) => void;
}

export function ConnectionGate({ onConnected }: ConnectionGateProps) {
  const [apiKey, setApiKey] = useState("");
  const [showKey, setShowKey] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function connect(event: FormEvent) {
    event.preventDefault();
    if (!apiKey.trim()) return;
    setLoading(true);
    setError(null);

    try {
      const response = await fetch("/api/session/connect", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ apiKey: apiKey.trim() }),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(payload?.error?.message ?? payload?.message ?? "Clay could not verify that API key.");
      }
      setApiKey("");
      onConnected({ connected: true, user: payload.user, workspace: payload.workspace });
    } catch (connectionError) {
      setApiKey("");
      setError(connectionError instanceof Error ? connectionError.message : "Clay could not verify that API key.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="connection-page">
      <div className="connection-glow connection-glow-one" aria-hidden="true" />
      <div className="connection-glow connection-glow-two" aria-hidden="true" />

      <header className="connection-header">
        <ClayLogo />
        <span className="connection-status"><span /> Secure connection</span>
      </header>

      <section className="connection-layout">
        <div className="connection-story">
          <p className="eyebrow"><span /> Prospect with the full power of Clay</p>
          <h1>Your book of business.<br /><em>Unfairly enriched.</em></h1>
          <p className="connection-lede">
            Search Clay&apos;s people and company graph, layer on your team&apos;s Functions and Workflows,
            then hand reps a clean, export-ready list.
          </p>

          <div className="connection-capabilities" aria-label="Product capabilities">
            <div><span className="capability-icon coral"><Check size={16} /></span><span><strong>People + companies</strong>Conjoin firmographic and persona filters</span></div>
            <div><span className="capability-icon lavender"><Check size={16} /></span><span><strong>Any Clay Routine</strong>Append enrichment directly to results</span></div>
            <div><span className="capability-icon lime"><Check size={16} /></span><span><strong>Rep-ready output</strong>Inspect profiles and export safe CSVs</span></div>
          </div>
        </div>

        <div className="connection-card-wrap">
          <div className="connection-card">
            <div className="connection-card-icon"><KeyRound size={24} /></div>
            <p className="eyebrow">Connect your workspace</p>
            <h2>Enter your Clay API key</h2>
            <p className="muted-copy">We&apos;ll verify it with Clay and open a private browser session.</p>

            <form onSubmit={connect} className="connection-form">
              <label htmlFor="clay-api-key">Clay API key</label>
              <div className={`key-input-shell ${error ? "has-error" : ""}`}>
                <LockKeyhole size={18} aria-hidden="true" />
                <input
                  id="clay-api-key"
                  type={showKey ? "text" : "password"}
                  value={apiKey}
                  onChange={(event) => setApiKey(event.target.value)}
                  placeholder="clay_api_••••••••••••••••"
                  autoComplete="off"
                  autoCapitalize="none"
                  spellCheck={false}
                  disabled={loading}
                  aria-describedby={error ? "connection-error" : "key-security-note"}
                  autoFocus
                />
                <button type="button" className="text-button" onClick={() => setShowKey((value) => !value)}>
                  {showKey ? "Hide" : "Show"}
                </button>
              </div>
              {error && <p id="connection-error" className="form-error" role="alert">{error}</p>}
              <button className="primary-button connection-button" type="submit" disabled={!apiKey.trim() || loading}>
                {loading ? <><Loader2 className="spin" size={18} /> Verifying with Clay…</> : <>Connect to Clay <ArrowRight size={18} /></>}
              </button>
            </form>

            <div className="security-note" id="key-security-note">
              <ShieldCheck size={20} />
              <span><strong>Your key is never saved to Vercel, Supabase, or this repository.</strong> It stays in a secure, HTTP-only browser session and is cleared when you disconnect.</span>
            </div>

            <a className="subtle-link" href="https://app.clay.com/settings/account" target="_blank" rel="noopener noreferrer">
              Create an API key in Clay <ExternalLink size={14} />
            </a>
          </div>
          <p className="connection-fineprint">By connecting, you&apos;re using your workspace&apos;s Clay credits and permissions.</p>
        </div>
      </section>
    </main>
  );
}
