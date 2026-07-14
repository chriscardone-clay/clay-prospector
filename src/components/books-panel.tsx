"use client";

import Papa from "papaparse";
import {
  BookOpen,
  Building2,
  Check,
  FileUp,
  Pencil,
  Plus,
  Trash2,
  X,
} from "lucide-react";
import {
  type ChangeEvent,
  type FormEvent,
  useEffect,
  useId,
  useMemo,
  useState,
} from "react";

import type { BookOfBusiness } from "./prospector-types";
import { createId } from "./prospector-utils";

export interface BooksPanelProps {
  books: BookOfBusiness[];
  onChange: (books: BookOfBusiness[]) => void;
  onUseBook: (id: string) => void;
  activeBookId: string | null;
}

interface BookEditorState {
  bookId: string | null;
  name: string;
  rawDomains: string;
}

interface ParsedDomains {
  domains: string[];
  duplicates: number;
  ignored: number;
}

const MAX_BOOK_DOMAINS = 5_000;

const HEADER_WORDS = new Set([
  "account",
  "accounts",
  "company",
  "companies",
  "domain",
  "domains",
  "url",
  "urls",
  "website",
  "websites",
]);

function normalizeDomain(rawValue: string): string | null {
  let value = rawValue
    .replace(/^\uFEFF/, "")
    .trim()
    .replace(/^["'`]+|["'`]+$/g, "")
    .trim();

  if (!value || HEADER_WORDS.has(value.toLowerCase())) return null;

  const emailMatch = value.match(/^[^\s@]+@([^\s@]+)$/);
  if (emailMatch) value = emailMatch[1];

  value = value.replace(/^\*\./, "");

  try {
    const url = new URL(
      /^[a-z][a-z\d+.-]*:\/\//i.test(value) ? value : `https://${value}`,
    );
    if (url.protocol !== "http:" && url.protocol !== "https:") return null;

    const hostname = url.hostname.toLowerCase().replace(/^www\./, "").replace(/\.$/, "");
    const labels = hostname.split(".");
    const isDomain =
      hostname.length <= 253 &&
      labels.length > 1 &&
      labels.every(
        (label) =>
          label.length > 0 &&
          label.length <= 63 &&
          /^[a-z\d](?:[a-z\d-]*[a-z\d])?$/i.test(label),
      );

    return isDomain ? hostname : null;
  } catch {
    return null;
  }
}

function parseDomains(rawText: string): ParsedDomains {
  if (!rawText.trim()) return { domains: [], duplicates: 0, ignored: 0 };

  const parsed = Papa.parse<string[]>(rawText, {
    skipEmptyLines: "greedy",
  });
  const candidates = parsed.data
    .flatMap((row) => row)
    .flatMap((cell) => String(cell ?? "").split(/[\s;|]+/))
    .map((value) => value.trim())
    .filter(Boolean);

  const domains: string[] = [];
  const seen = new Set<string>();
  let duplicates = 0;
  let ignored = parsed.errors.length;

  for (const candidate of candidates) {
    const domain = normalizeDomain(candidate);
    if (!domain) {
      ignored += 1;
      continue;
    }
    if (seen.has(domain)) {
      duplicates += 1;
      continue;
    }
    seen.add(domain);
    domains.push(domain);
  }

  return { domains, duplicates, ignored };
}

export function BooksPanel({
  books,
  onChange,
  onUseBook,
  activeBookId,
}: BooksPanelProps) {
  const [editor, setEditor] = useState<BookEditorState | null>(null);
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);
  const [fileName, setFileName] = useState<string | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const titleId = useId();
  const editorTitleId = useId();
  const importHintId = useId();

  const parsedDomains = useMemo(
    () => parseDomains(editor?.rawDomains ?? ""),
    [editor?.rawDomains],
  );
  const totalAccounts = useMemo(
    () => new Set(books.flatMap((book) => book.domains)).size,
    [books],
  );
  const activeBook = books.find((book) => book.id === activeBookId) ?? null;

  useEffect(() => {
    if (!editor) return;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setEditor(null);
    };
    document.addEventListener("keydown", closeOnEscape);
    return () => document.removeEventListener("keydown", closeOnEscape);
  }, [editor]);

  function openCreateEditor() {
    setPendingDeleteId(null);
    setFileName(null);
    setFileError(null);
    setEditor({ bookId: null, name: "", rawDomains: "" });
  }

  function openEditEditor(book: BookOfBusiness) {
    setPendingDeleteId(null);
    setFileName(null);
    setFileError(null);
    setEditor({
      bookId: book.id,
      name: book.name,
      rawDomains: book.domains.join("\n"),
    });
  }

  async function importFile(event: ChangeEvent<HTMLInputElement>) {
    const input = event.currentTarget;
    const file = input.files?.[0];
    if (!file) return;

    setFileName(file.name);
    setFileError(null);
    try {
      const text = await file.text();
      setEditor((current) => {
        if (!current) return current;
        const currentText = current.rawDomains.trim();
        return {
          ...current,
          rawDomains: currentText ? `${currentText}\n${text}` : text,
        };
      });
    } catch {
      setFileError("We could not read that file. Try a UTF-8 CSV or text file.");
    } finally {
      input.value = "";
    }
  }

  function saveBook(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editor) return;

    const name = editor.name.trim();
    if (!name) return;
    if (!parsedDomains.domains.length) {
      setFileError("Add at least one valid company domain before saving this account list.");
      return;
    }
    if (parsedDomains.domains.length > MAX_BOOK_DOMAINS) {
      setFileError(`Account lists can contain up to ${MAX_BOOK_DOMAINS.toLocaleString()} domains.`);
      return;
    }

    const now = new Date().toISOString();
    if (editor.bookId) {
      onChange(
        books.map((book) =>
          book.id === editor.bookId
            ? {
                ...book,
                name,
                domains: parsedDomains.domains,
                updatedAt: now,
              }
            : book,
        ),
      );
    } else {
      const newBook: BookOfBusiness = {
        id: createId("book"),
        name,
        domains: parsedDomains.domains,
        createdAt: now,
        updatedAt: now,
      };
      onChange([...books, newBook]);
      onUseBook(newBook.id);
    }

    setEditor(null);
  }

  function deleteBook(id: string) {
    onChange(books.filter((book) => book.id !== id));
    setPendingDeleteId(null);
  }

  return (
    <section className="books-panel" aria-labelledby={titleId}>
      <header className="panel-header books-panel-header">
        <div className="panel-header-copy">
          <p className="panel-eyebrow">Territory control</p>
          <h1 className="panel-title" id={titleId}>
            Account lists
          </h1>
          <p className="panel-description">
            Keep every rep focused on a clear, reusable account list.
          </p>
        </div>
        <button className="primary-button" type="button" onClick={openCreateEditor}>
          <Plus aria-hidden="true" size={17} strokeWidth={2.25} />
          New account list
        </button>
      </header>

      <div className="books-summary" aria-label="Account list summary">
        <div className="summary-stat books-summary-stat">
          <span className="summary-stat-label">Lists</span>
          <strong className="summary-stat-value">{books.length}</strong>
        </div>
        <div className="summary-stat books-summary-stat">
          <span className="summary-stat-label">Unique accounts</span>
          <strong className="summary-stat-value">{totalAccounts.toLocaleString()}</strong>
        </div>
        <div className="summary-stat books-summary-stat books-summary-active">
          <span className="summary-stat-label">Searching within</span>
          <strong className="summary-stat-value summary-stat-value-text">
            {activeBook?.name ?? "All accessible accounts"}
          </strong>
        </div>
      </div>

      {books.length ? (
        <div className="book-grid">
          {books.map((book) => {
            const isActive = book.id === activeBookId;
            const isConfirmingDelete = pendingDeleteId === book.id;

            return (
              <article
                className={`book-card${isActive ? " is-active" : ""}`}
                key={book.id}
              >
                <div className="book-card-topline">
                  <span className="book-card-icon" aria-hidden="true">
                    <BookOpen size={19} strokeWidth={2} />
                  </span>
                  {isActive ? (
                    <span className="status-pill status-pill-active">
                      <Check aria-hidden="true" size={13} strokeWidth={2.5} />
                      In use
                    </span>
                  ) : null}
                </div>

                <div className="book-card-copy">
                  <h2 className="book-card-title">{book.name}</h2>
                  <p className="book-card-count">
                    <Building2 aria-hidden="true" size={15} strokeWidth={2} />
                    {book.domains.length.toLocaleString()} {book.domains.length === 1 ? "account" : "accounts"}
                  </p>
                </div>

                {book.domains.length ? (
                  <ul className="book-domain-preview" aria-label={`Sample accounts in ${book.name}`}>
                    {book.domains.slice(0, 3).map((domain) => (
                      <li key={domain}>{domain}</li>
                    ))}
                    {book.domains.length > 3 ? (
                      <li className="book-domain-more">+{book.domains.length - 3} more</li>
                    ) : null}
                  </ul>
                ) : (
                  <p className="book-domain-empty">No domains added yet</p>
                )}

                {isConfirmingDelete ? (
                  <div className="inline-confirm book-delete-confirm" role="alert">
                    <p>Delete “{book.name}”? This removes its saved domain list.</p>
                    <div className="inline-confirm-actions">
                      <button
                        className="ghost-button"
                        type="button"
                        onClick={() => setPendingDeleteId(null)}
                      >
                        Keep list
                      </button>
                      <button
                        className="danger-button"
                        type="button"
                        onClick={() => deleteBook(book.id)}
                      >
                        Delete
                      </button>
                    </div>
                  </div>
                ) : (
                  <footer className="book-card-actions">
                    <button
                      className={isActive ? "secondary-button" : "primary-button"}
                      type="button"
                      aria-pressed={isActive}
                      onClick={() => onUseBook(book.id)}
                    >
                      {isActive ? "Using this list" : "Use for prospecting"}
                    </button>
                    <div className="icon-button-group" aria-label={`Manage ${book.name}`}>
                      <button
                        className="icon-button"
                        type="button"
                        aria-label={`Edit ${book.name}`}
                        title="Edit account list"
                        onClick={() => openEditEditor(book)}
                      >
                        <Pencil aria-hidden="true" size={16} strokeWidth={2} />
                      </button>
                      <button
                        className="icon-button icon-button-danger"
                        type="button"
                        aria-label={`Delete ${book.name}`}
                        title="Delete account list"
                        onClick={() => setPendingDeleteId(book.id)}
                      >
                        <Trash2 aria-hidden="true" size={16} strokeWidth={2} />
                      </button>
                    </div>
                  </footer>
                )}
              </article>
            );
          })}
        </div>
      ) : (
        <div className="empty-state books-empty-state">
          <span className="empty-state-icon" aria-hidden="true">
            <BookOpen size={24} strokeWidth={1.8} />
          </span>
          <h2>No account lists yet</h2>
          <p>Import a clean account list to give reps a focused prospecting lane.</p>
          <button className="primary-button" type="button" onClick={openCreateEditor}>
            <Plus aria-hidden="true" size={17} strokeWidth={2.25} />
            Create your first account list
          </button>
        </div>
      )}

      {editor ? (
        <div
          className="modal-backdrop book-editor-backdrop"
          role="presentation"
          onMouseDown={(event) => {
            if (event.currentTarget === event.target) setEditor(null);
          }}
        >
          <section
            className="modal-card book-editor-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby={editorTitleId}
          >
            <header className="modal-header">
              <div>
                <p className="panel-eyebrow">Account list setup</p>
                <h2 id={editorTitleId}>
                  {editor.bookId ? "Edit account list" : "Create an account list"}
                </h2>
              </div>
              <button
                className="icon-button modal-close-button"
                type="button"
                aria-label="Close account list editor"
                onClick={() => setEditor(null)}
              >
                <X aria-hidden="true" size={18} strokeWidth={2} />
              </button>
            </header>

            <form className="book-editor-form" onSubmit={saveBook}>
              <label className="form-field">
                <span className="form-label">Account list name</span>
                <input
                  autoFocus
                  required
                  maxLength={80}
                  value={editor.name}
                  placeholder="e.g. UK Enterprise — Q3"
                  onChange={(event) =>
                    setEditor((current) =>
                      current ? { ...current, name: event.target.value } : current,
                    )
                  }
                />
              </label>

              <div className="book-import-heading">
                <div>
                  <span className="form-label">Account domains</span>
                  <p className="form-hint" id={importHintId}>
                    Paste domains or upload a CSV/TXT. URLs are normalized and duplicates are removed.
                  </p>
                </div>
                <label className="secondary-button file-input-button">
                  <FileUp aria-hidden="true" size={16} strokeWidth={2} />
                  Import file
                  <input
                    className="visually-hidden"
                    type="file"
                    accept=".csv,.txt,text/csv,text/plain"
                    onChange={importFile}
                  />
                </label>
              </div>

              <label className="form-field book-domain-field">
                <span className="visually-hidden">Paste account domains</span>
                <textarea
                  rows={10}
                  spellCheck={false}
                  aria-describedby={importHintId}
                  value={editor.rawDomains}
                  placeholder={"domain\nacme.com\nclay.com\nhttps://example.com/about"}
                  onChange={(event) => {
                    setFileError(null);
                    setEditor((current) =>
                      current ? { ...current, rawDomains: event.target.value } : current,
                    );
                  }}
                />
              </label>

              <div className="book-import-result" aria-live="polite">
                <div className="book-import-count">
                  <strong>{parsedDomains.domains.length.toLocaleString()}</strong>
                  <span>unique domains ready</span>
                </div>
                <div className="book-import-notes">
                  {fileName ? <span>Added {fileName}</span> : null}
                  {parsedDomains.duplicates ? (
                    <span>{parsedDomains.duplicates.toLocaleString()} duplicates removed</span>
                  ) : null}
                  {parsedDomains.ignored ? (
                    <span>{parsedDomains.ignored.toLocaleString()} non-domain values ignored</span>
                  ) : null}
                </div>
              </div>

              {fileError ? (
                <p className="form-error" role="alert">
                  {fileError}
                </p>
              ) : null}

              <footer className="modal-footer">
                <button
                  className="ghost-button"
                  type="button"
                  onClick={() => setEditor(null)}
                >
                  Cancel
                </button>
                <button className="primary-button" type="submit">
                  {editor.bookId ? "Save changes" : "Create and use list"}
                </button>
              </footer>
            </form>
          </section>
        </div>
      ) : null}
    </section>
  );
}
