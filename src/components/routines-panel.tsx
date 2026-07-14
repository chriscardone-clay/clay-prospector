"use client";

import {
  Braces,
  BriefcaseBusiness,
  Boxes,
  Check,
  Pencil,
  Plus,
  Sparkles,
  Trash2,
  Workflow,
  X,
} from "lucide-react";
import {
  type FormEvent,
  type ReactNode,
  useEffect,
  useId,
  useState,
} from "react";

import type {
  RoutineConfig,
  RoutineInputMapping,
  RoutineKind,
  RoutineOutputMapping,
  RoutineUseCase,
} from "./prospector-types";
import { createId } from "./prospector-utils";

export interface RoutinesPanelProps {
  routines: RoutineConfig[];
  onChange: (routines: RoutineConfig[]) => void;
  onClose?: () => void;
  initialStarter?: RoutineUseCase | null;
  initialRoutineId?: string | null;
  onStarterOpened?: () => void;
}

interface RoutineDraft {
  name: string;
  routineId: string;
  kind: RoutineKind;
  useCase: RoutineUseCase;
  description: string;
  inputMappings: RoutineInputMapping[];
  outputMappings: RoutineOutputMapping[];
}

interface RoutineCardProps {
  routine: RoutineConfig;
  confirmingDelete: boolean;
  onEdit: () => void;
  onAskDelete: () => void;
  onCancelDelete: () => void;
  onDelete: () => void;
}

interface RoutineCollectionProps {
  title: string;
  description: string;
  routines: RoutineConfig[];
  emptyMessage: string;
  addLabel: string;
  onAdd: () => void;
  pendingDeleteId: string | null;
  onEdit: (routine: RoutineConfig) => void;
  onAskDelete: (id: string) => void;
  onCancelDelete: () => void;
  onDelete: (id: string) => void;
  children?: ReactNode;
}

const KIND_LABELS: Record<RoutineKind, string> = {
  clay_function: "Clay-managed function",
  custom_function: "Custom function",
  workflow: "Workflow (Alpha)",
};

const USE_CASE_LABELS: Record<RoutineUseCase, string> = {
  general: "General enrichment",
  work_email: "Work email action",
  company_job_openings: "Company jobs action",
};

function blankInputMapping(): RoutineInputMapping {
  return {
    id: createId("input"),
    inputKey: "",
    sourcePath: "",
    fallback: "",
  };
}

function blankOutputMapping(): RoutineOutputMapping {
  return {
    id: createId("output"),
    resultPath: "",
    columnLabel: "",
  };
}

function blankDraft(kind: RoutineKind): RoutineDraft {
  return {
    name: "",
    routineId: "",
    kind,
    useCase: "general",
    description: "",
    inputMappings: [blankInputMapping()],
    outputMappings: [blankOutputMapping()],
  };
}

function enrichWorkEmailDraft(): RoutineDraft {
  return {
    name: "Enrich work email",
    routineId: "",
    kind: "clay_function",
    useCase: "work_email",
    description:
      "Append a work email to a prospect row using a Clay-managed enrichment routine.",
    inputMappings: [
      {
        id: createId("input"),
        inputKey: "first_name",
        sourcePath: "first_name",
        fallback: "",
      },
      {
        id: createId("input"),
        inputKey: "last_name",
        sourcePath: "last_name",
        fallback: "",
      },
      {
        id: createId("input"),
        inputKey: "company_domain",
        sourcePath: "company.domain",
        fallback: "",
      },
    ],
    outputMappings: [
      {
        id: createId("output"),
        resultPath: "email",
        columnLabel: "Work email",
      },
    ],
  };
}

function companyJobOpeningsDraft(): RoutineDraft {
  return {
    name: "Company job openings",
    routineId: "",
    kind: "clay_function",
    useCase: "company_job_openings",
    description: "Append current company job openings and hiring signals to selected prospects.",
    inputMappings: [
      {
        id: createId("input"),
        inputKey: "company_domain",
        sourcePath: "company_domain",
        fallback: "",
      },
    ],
    outputMappings: [],
  };
}

function draftFromRoutine(routine: RoutineConfig): RoutineDraft {
  return {
    name: routine.name,
    routineId: routine.routineId,
    kind: routine.kind,
    useCase: routine.useCase ?? "general",
    description: routine.description,
    inputMappings: routine.inputMappings.map((mapping) => ({ ...mapping })),
    outputMappings: routine.outputMappings.map((mapping) => ({ ...mapping })),
  };
}

function RoutineCard({
  routine,
  confirmingDelete,
  onEdit,
  onAskDelete,
  onCancelDelete,
  onDelete,
}: RoutineCardProps) {
  const inputCount = routine.inputMappings.length;
  const outputCount = routine.outputMappings.length;

  return (
    <article className="routine-card">
      <div className="routine-card-topline">
        <span className={`routine-kind-mark routine-kind-mark-${routine.kind}`} aria-hidden="true">
          {routine.kind === "workflow" ? (
            <Workflow size={17} strokeWidth={2} />
          ) : (
            <Braces size={17} strokeWidth={2} />
          )}
        </span>
        <span className="routine-configured-pill">
          <Check aria-hidden="true" size={12} strokeWidth={2.5} />
          Configured
        </span>
      </div>

      <div className="routine-card-copy">
        <h4>{routine.name}</h4>
        <p>{routine.description || "No description added."}</p>
        {routine.useCase && routine.useCase !== "general" ? (
          <span className="routine-use-case-pill">Prospector · {USE_CASE_LABELS[routine.useCase]}</span>
        ) : null}
      </div>

      <dl className="routine-card-details">
        <div>
          <dt>Routine ID</dt>
          <dd>
            <code title={routine.routineId}>{routine.routineId}</code>
          </dd>
        </div>
        <div className="routine-mapping-counts">
          <div>
            <dt>Inputs</dt>
            <dd>{inputCount}</dd>
          </div>
          <div>
            <dt>Outputs</dt>
            <dd>{outputCount}</dd>
          </div>
        </div>
      </dl>

      {confirmingDelete ? (
        <div className="inline-confirm routine-delete-confirm" role="alert">
          <p>Remove “{routine.name}” from this prospector?</p>
          <div className="inline-confirm-actions">
            <button className="ghost-button" type="button" onClick={onCancelDelete}>
              Keep routine
            </button>
            <button className="danger-button" type="button" onClick={onDelete}>
              Remove
            </button>
          </div>
        </div>
      ) : (
        <footer className="routine-card-actions">
          <button className="secondary-button" type="button" onClick={onEdit}>
            <Pencil aria-hidden="true" size={15} strokeWidth={2} />
            Edit configuration
          </button>
          <button
            className="icon-button icon-button-danger"
            type="button"
            aria-label={`Remove ${routine.name}`}
            title="Remove routine"
            onClick={onAskDelete}
          >
            <Trash2 aria-hidden="true" size={16} strokeWidth={2} />
          </button>
        </footer>
      )}
    </article>
  );
}

function RoutineCollection({
  title,
  description,
  routines,
  emptyMessage,
  addLabel,
  onAdd,
  pendingDeleteId,
  onEdit,
  onAskDelete,
  onCancelDelete,
  onDelete,
  children,
}: RoutineCollectionProps) {
  return (
    <section className="routine-collection">
      <header className="routine-collection-header">
        <div>
          <div className="routine-collection-title-row">
            <h3>{title}</h3>
            <span className="count-pill">{routines.length}</span>
          </div>
          <p>{description}</p>
        </div>
        <button className="ghost-button routine-add-button" type="button" onClick={onAdd}>
          <Plus aria-hidden="true" size={15} strokeWidth={2.25} />
          {addLabel}
        </button>
      </header>

      <div className="routine-card-list">
        {children}
        {routines.map((routine) => (
          <RoutineCard
            key={routine.id}
            routine={routine}
            confirmingDelete={pendingDeleteId === routine.id}
            onEdit={() => onEdit(routine)}
            onAskDelete={() => onAskDelete(routine.id)}
            onCancelDelete={onCancelDelete}
            onDelete={() => onDelete(routine.id)}
          />
        ))}
        {!routines.length && !children ? (
          <div className="routine-collection-empty">
            <p>{emptyMessage}</p>
          </div>
        ) : null}
      </div>
    </section>
  );
}

export function RoutinesPanel({ routines, onChange, onClose, initialStarter, initialRoutineId, onStarterOpened }: RoutinesPanelProps) {
  const initialRoutine = routines.find((routine) => routine.id === initialRoutineId) ?? null;
  const [draft, setDraft] = useState<RoutineDraft | null>(() => {
    if (initialRoutine) return draftFromRoutine(initialRoutine);
    if (initialStarter === "company_job_openings") return companyJobOpeningsDraft();
    if (initialStarter === "work_email") return enrichWorkEmailDraft();
    if (initialStarter === "general") return blankDraft("clay_function");
    return null;
  });
  const [editingId, setEditingId] = useState<string | null>(initialRoutine?.id ?? null);
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const titleId = useId();
  const editorTitleId = useId();
  const routineIdHintId = useId();

  const clayFunctions = routines.filter((routine) => routine.kind === "clay_function");
  const customFunctions = routines.filter((routine) => routine.kind === "custom_function");
  const workflows = routines.filter((routine) => routine.kind === "workflow");
  const functionCount = clayFunctions.length + customFunctions.length;

  useEffect(() => {
    if (initialStarter || initialRoutineId) onStarterOpened?.();
  }, [initialRoutineId, initialStarter, onStarterOpened]);

  useEffect(() => {
    if (!draft) return;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setDraft(null);
    };
    document.addEventListener("keydown", closeOnEscape);
    return () => document.removeEventListener("keydown", closeOnEscape);
  }, [draft]);

  function openNew(kind: RoutineKind) {
    setPendingDeleteId(null);
    setEditingId(null);
    setFormError(null);
    setDraft(blankDraft(kind));
  }

  function openStarter() {
    setPendingDeleteId(null);
    setEditingId(null);
    setFormError(null);
    setDraft(enrichWorkEmailDraft());
  }

  function openJobsStarter() {
    setPendingDeleteId(null);
    setEditingId(null);
    setFormError(null);
    setDraft(companyJobOpeningsDraft());
  }

  function openEdit(routine: RoutineConfig) {
    setPendingDeleteId(null);
    setEditingId(routine.id);
    setFormError(null);
    setDraft(draftFromRoutine(routine));
  }

  function closeEditor() {
    setDraft(null);
    setEditingId(null);
    setFormError(null);
  }

  function updateInputMapping(id: string, patch: Partial<RoutineInputMapping>) {
    setDraft((current) =>
      current
        ? {
            ...current,
            inputMappings: current.inputMappings.map((mapping) =>
              mapping.id === id ? { ...mapping, ...patch } : mapping,
            ),
          }
        : current,
    );
  }

  function updateOutputMapping(id: string, patch: Partial<RoutineOutputMapping>) {
    setDraft((current) =>
      current
        ? {
            ...current,
            outputMappings: current.outputMappings.map((mapping) =>
              mapping.id === id ? { ...mapping, ...patch } : mapping,
            ),
          }
        : current,
    );
  }

  function saveRoutine(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!draft) return;

    const name = draft.name.trim();
    const routineId = draft.routineId.trim();
    if (!name || !routineId) {
      setFormError("Add a name and the full routine ID before saving.");
      return;
    }

    const inputMappings = draft.inputMappings
      .filter(
        (mapping) =>
          mapping.inputKey.trim() || mapping.sourcePath.trim() || mapping.fallback?.trim(),
      )
      .map((mapping) => ({
        ...mapping,
        inputKey: mapping.inputKey.trim(),
        sourcePath: mapping.sourcePath.trim(),
        fallback: mapping.fallback?.trim() || "",
      }));
    const outputMappings = draft.outputMappings
      .filter((mapping) => mapping.resultPath.trim() || mapping.columnLabel.trim())
      .map((mapping) => ({
        ...mapping,
        resultPath: mapping.resultPath.trim(),
        columnLabel: mapping.columnLabel.trim(),
      }));

    if (inputMappings.some((mapping) => !mapping.inputKey || !mapping.sourcePath)) {
      setFormError("Every input mapping needs both a routine input key and a prospect field path.");
      return;
    }
    if (
      draft.useCase === "company_job_openings" &&
      !inputMappings.some((mapping) => mapping.inputKey.toLowerCase() === "company_domain")
    ) {
      setFormError("The Company job openings action requires a company_domain input mapping.");
      return;
    }
    if (outputMappings.some((mapping) => !mapping.resultPath || !mapping.columnLabel)) {
      setFormError("Every output mapping needs both a result path and a column label.");
      return;
    }
    if (
      routines.some(
        (routine) => routine.id !== editingId && routine.routineId.trim() === routineId,
      )
    ) {
      setFormError("That routine ID is already configured. Edit the existing routine instead.");
      return;
    }
    if (
      draft.useCase !== "general" &&
      routines.some((routine) => routine.id !== editingId && routine.useCase === draft.useCase)
    ) {
      setFormError(`Another routine already owns the ${USE_CASE_LABELS[draft.useCase].toLowerCase()}. Edit that routine or mark it as general enrichment first.`);
      return;
    }

    const now = new Date().toISOString();
    if (editingId) {
      onChange(
        routines.map((routine) =>
          routine.id === editingId
            ? {
                ...routine,
                name,
                routineId,
                kind: draft.kind,
                useCase: draft.useCase,
                description: draft.description.trim(),
                inputMappings,
                outputMappings,
                updatedAt: now,
              }
            : routine,
        ),
      );
    } else {
      const routine: RoutineConfig = {
        id: createId("routine"),
        name,
        routineId,
        kind: draft.kind,
        useCase: draft.useCase,
        description: draft.description.trim(),
        inputMappings,
        outputMappings,
        createdAt: now,
        updatedAt: now,
      };
      onChange([...routines, routine]);
    }

    closeEditor();
  }

  function deleteRoutine(id: string) {
    onChange(routines.filter((routine) => routine.id !== id));
    setPendingDeleteId(null);
  }

  return (
    <section className="routines-panel" aria-labelledby={titleId}>
      <header className="panel-header routines-panel-header">
        <div className="panel-header-copy">
          <p className="panel-eyebrow">Reusable enrichment</p>
          <h1 className="panel-title" id={titleId}>
            Routines
          </h1>
          <p className="panel-description">
            Configure Functions and Workflows once, then append their outputs to prospect rows.
          </p>
        </div>
        <div className="panel-header-actions">
          <button
            className="primary-button"
            type="button"
            onClick={() => openNew("clay_function")}
          >
            <Plus aria-hidden="true" size={17} strokeWidth={2.25} />
            Add routine
          </button>
          {onClose ? (
            <button
              className="icon-button panel-close-button"
              type="button"
              aria-label="Close routines"
              onClick={onClose}
            >
              <X aria-hidden="true" size={18} strokeWidth={2} />
            </button>
          ) : null}
        </div>
      </header>

      <div className="routines-summary" aria-label="Routine summary">
        <div className="summary-stat routines-summary-stat">
          <span className="summary-stat-label">Configured</span>
          <strong className="summary-stat-value">{routines.length}</strong>
        </div>
        <div className="summary-stat routines-summary-stat">
          <span className="summary-stat-label">Functions</span>
          <strong className="summary-stat-value">{functionCount}</strong>
        </div>
        <div className="summary-stat routines-summary-stat">
          <span className="summary-stat-label">Workflows</span>
          <strong className="summary-stat-value">{workflows.length}</strong>
        </div>
      </div>

      <aside className="routine-safety-note">
        <Boxes aria-hidden="true" size={18} strokeWidth={1.9} />
        <div>
          <strong>Configuration only</strong>
          <p>
            This screen saves IDs and field mappings. It does not run a routine or consume Clay credits.
          </p>
        </div>
      </aside>

      <section className="routine-family routine-family-functions" aria-labelledby={`${titleId}-functions`}>
        <header className="routine-family-header">
          <div className="routine-family-icon" aria-hidden="true">
            <Braces size={20} strokeWidth={2} />
          </div>
          <div>
            <div className="routine-family-title-row">
              <h2 id={`${titleId}-functions`}>Functions</h2>
              <span className="count-pill">{functionCount}</span>
            </div>
            <p>Run a single enrichment with inputs mapped from each prospect row.</p>
          </div>
        </header>

        <div className="routine-collection-grid">
          <RoutineCollection
            title="Clay-managed"
            description="Functions maintained by Clay and addressed by their full routine ID."
            routines={clayFunctions}
            emptyMessage="No Clay-managed functions configured."
            addLabel="Add function"
            onAdd={() => openNew("clay_function")}
            pendingDeleteId={pendingDeleteId}
            onEdit={openEdit}
            onAskDelete={setPendingDeleteId}
            onCancelDelete={() => setPendingDeleteId(null)}
            onDelete={deleteRoutine}
          >
            <article className="routine-card routine-starter-card">
              <div className="routine-card-topline">
                <span className="routine-kind-mark routine-kind-mark-starter" aria-hidden="true">
                  <Sparkles size={17} strokeWidth={2} />
                </span>
                <span className="template-pill">Starter</span>
              </div>
              <div className="routine-card-copy">
                <h4>Enrich work email</h4>
                <p>
                  Start with suggested name, company-domain, and email-output mappings.
                </p>
              </div>
              <div className="routine-starter-note">
                <strong>Routine ID not included</strong>
                <p>
                  IDs are workspace-specific. You will paste the full ID from Clay before saving.
                </p>
              </div>
              <footer className="routine-card-actions">
                <button className="secondary-button" type="button" onClick={openStarter}>
                  Use starter
                </button>
              </footer>
            </article>
            <article className="routine-card routine-starter-card jobs-starter-card">
              <div className="routine-card-topline">
                <span className="routine-kind-mark routine-kind-mark-starter" aria-hidden="true">
                  <BriefcaseBusiness size={17} strokeWidth={2} />
                </span>
                <span className="template-pill">CPJ starter</span>
              </div>
              <div className="routine-card-copy">
                <h4>Company job openings</h4>
                <p>Append current openings once per unique company and share the result across its people.</p>
              </div>
              <div className="routine-starter-note">
                <strong>Routine ID not included</strong>
                <p>Paste your workspace Function ID, then confirm its company-domain input mapping.</p>
              </div>
              <footer className="routine-card-actions">
                <button className="secondary-button" type="button" onClick={openJobsStarter}>
                  Use jobs starter
                </button>
              </footer>
            </article>
          </RoutineCollection>

          <RoutineCollection
            title="Custom"
            description="Your workspace-specific functions, mapped to the fields reps already have."
            routines={customFunctions}
            emptyMessage="No custom functions configured yet."
            addLabel="Add custom"
            onAdd={() => openNew("custom_function")}
            pendingDeleteId={pendingDeleteId}
            onEdit={openEdit}
            onAskDelete={setPendingDeleteId}
            onCancelDelete={() => setPendingDeleteId(null)}
            onDelete={deleteRoutine}
          />
        </div>
      </section>

      <section className="routine-family routine-family-workflows" aria-labelledby={`${titleId}-workflows`}>
        <header className="routine-family-header">
          <div className="routine-family-icon routine-family-icon-workflow" aria-hidden="true">
            <Workflow size={20} strokeWidth={2} />
          </div>
          <div>
            <div className="routine-family-title-row">
              <h2 id={`${titleId}-workflows`}>Workflows</h2>
              <span className="alpha-pill">Alpha</span>
              <span className="count-pill">{workflows.length}</span>
            </div>
            <p>Configure multi-step Clay routines while workflow support is in Alpha.</p>
          </div>
        </header>

        <RoutineCollection
          title="Configured workflows"
          description="Paste a workflow routine ID and decide which results become prospecting columns."
          routines={workflows}
          emptyMessage="No workflows configured. Add one when your workspace has an eligible routine ID."
          addLabel="Add workflow"
          onAdd={() => openNew("workflow")}
          pendingDeleteId={pendingDeleteId}
          onEdit={openEdit}
          onAskDelete={setPendingDeleteId}
          onCancelDelete={() => setPendingDeleteId(null)}
          onDelete={deleteRoutine}
        />
      </section>

      {draft ? (
        <div
          className="modal-backdrop routine-editor-backdrop"
          role="presentation"
          onMouseDown={(event) => {
            if (event.currentTarget === event.target) closeEditor();
          }}
        >
          <section
            className="modal-card routine-editor-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby={editorTitleId}
          >
            <header className="modal-header routine-editor-header">
              <div>
                <p className="panel-eyebrow">Routine configuration</p>
                <h2 id={editorTitleId}>{editingId ? "Edit routine" : "Add a routine"}</h2>
              </div>
              <button
                className="icon-button modal-close-button"
                type="button"
                aria-label="Close routine editor"
                onClick={closeEditor}
              >
                <X aria-hidden="true" size={18} strokeWidth={2} />
              </button>
            </header>

            <form className="routine-editor-form" onSubmit={saveRoutine}>
              <div className="routine-editor-basics">
                <label className="form-field">
                  <span className="form-label">Display name</span>
                  <input
                    autoFocus
                    required
                    maxLength={100}
                    value={draft.name}
                    placeholder="e.g. Enrich work email"
                    onChange={(event) =>
                      setDraft((current) =>
                        current ? { ...current, name: event.target.value } : current,
                      )
                    }
                  />
                </label>

                <label className="form-field">
                  <span className="form-label">Routine type</span>
                  <select
                    value={draft.kind}
                    onChange={(event) =>
                      setDraft((current) =>
                        current
                          ? { ...current, kind: event.target.value as RoutineKind }
                          : current,
                      )
                    }
                  >
                    {(Object.keys(KIND_LABELS) as RoutineKind[]).map((kind) => (
                      <option value={kind} key={kind}>
                        {KIND_LABELS[kind]}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="form-field">
                  <span className="form-label">Use in Prospector</span>
                  <select
                    value={draft.useCase}
                    onChange={(event) =>
                      setDraft((current) =>
                        current
                          ? { ...current, useCase: event.target.value as RoutineUseCase }
                          : current,
                      )
                    }
                  >
                    <option value="general">General enrichment</option>
                    <option value="work_email">Work email</option>
                    <option value="company_job_openings">Company job openings</option>
                  </select>
                  <span className="form-hint">This controls which one-click action appears in prospect results.</span>
                </label>
              </div>

              <label className="form-field">
                <span className="form-label">Full routine ID</span>
                <input
                  required
                  spellCheck={false}
                  autoComplete="off"
                  aria-describedby={routineIdHintId}
                  value={draft.routineId}
                  placeholder="Paste the complete ID from Clay"
                  onChange={(event) =>
                    setDraft((current) =>
                      current ? { ...current, routineId: event.target.value } : current,
                    )
                  }
                />
                <span className="form-hint" id={routineIdHintId}>
                  Routine IDs are workspace-specific and are never guessed. Copy the complete value from your Clay workspace.
                </span>
              </label>

              <label className="form-field">
                <span className="form-label">Description</span>
                <textarea
                  rows={3}
                  maxLength={280}
                  value={draft.description}
                  placeholder="Tell reps what this appends and when to use it."
                  onChange={(event) =>
                    setDraft((current) =>
                      current ? { ...current, description: event.target.value } : current,
                    )
                  }
                />
              </label>

              <section className="routine-mapping-section" aria-labelledby={`${editorTitleId}-inputs`}>
                <header className="routine-mapping-header">
                  <div>
                    <h3 id={`${editorTitleId}-inputs`}>Input mappings</h3>
                    <p>Map each routine input key to a dot-path in the prospect record.</p>
                  </div>
                  <button
                    className="ghost-button"
                    type="button"
                    onClick={() =>
                      setDraft((current) =>
                        current
                          ? {
                              ...current,
                              inputMappings: [...current.inputMappings, blankInputMapping()],
                            }
                          : current,
                      )
                    }
                  >
                    <Plus aria-hidden="true" size={15} strokeWidth={2.25} />
                    Add input
                  </button>
                </header>

                <div className="routine-mapping-list">
                  {draft.inputMappings.length ? (
                    draft.inputMappings.map((mapping, index) => (
                      <div className="routine-mapping-row routine-input-row" key={mapping.id}>
                        <span className="routine-mapping-index" aria-hidden="true">
                          {index + 1}
                        </span>
                        <label className="form-field">
                          <span className="form-label">Routine input key</span>
                          <input
                            spellCheck={false}
                            value={mapping.inputKey}
                            placeholder="company_domain"
                            onChange={(event) =>
                              updateInputMapping(mapping.id, { inputKey: event.target.value })
                            }
                          />
                        </label>
                        <label className="form-field">
                          <span className="form-label">Prospect field path</span>
                          <input
                            spellCheck={false}
                            value={mapping.sourcePath}
                            placeholder="company.domain"
                            onChange={(event) =>
                              updateInputMapping(mapping.id, { sourcePath: event.target.value })
                            }
                          />
                        </label>
                        <label className="form-field">
                          <span className="form-label">Fallback (optional)</span>
                          <input
                            value={mapping.fallback ?? ""}
                            placeholder="Leave blank"
                            onChange={(event) =>
                              updateInputMapping(mapping.id, { fallback: event.target.value })
                            }
                          />
                        </label>
                        <button
                          className="icon-button routine-mapping-remove"
                          type="button"
                          aria-label={`Remove input mapping ${index + 1}`}
                          onClick={() =>
                            setDraft((current) =>
                              current
                                ? {
                                    ...current,
                                    inputMappings: current.inputMappings.filter(
                                      (item) => item.id !== mapping.id,
                                    ),
                                  }
                                : current,
                            )
                          }
                        >
                          <X aria-hidden="true" size={16} strokeWidth={2} />
                        </button>
                      </div>
                    ))
                  ) : (
                    <p className="routine-mapping-empty">No input mappings. Add one if this routine expects inputs.</p>
                  )}
                </div>
              </section>

              <section className="routine-mapping-section" aria-labelledby={`${editorTitleId}-outputs`}>
                <header className="routine-mapping-header">
                  <div>
                    <h3 id={`${editorTitleId}-outputs`}>Output mappings</h3>
                    <p>Choose which result paths should appear as appended prospect columns.</p>
                  </div>
                  <button
                    className="ghost-button"
                    type="button"
                    onClick={() =>
                      setDraft((current) =>
                        current
                          ? {
                              ...current,
                              outputMappings: [...current.outputMappings, blankOutputMapping()],
                            }
                          : current,
                      )
                    }
                  >
                    <Plus aria-hidden="true" size={15} strokeWidth={2.25} />
                    Add output
                  </button>
                </header>

                <div className="routine-mapping-list">
                  {draft.outputMappings.length ? (
                    draft.outputMappings.map((mapping, index) => (
                      <div className="routine-mapping-row routine-output-row" key={mapping.id}>
                        <span className="routine-mapping-index" aria-hidden="true">
                          {index + 1}
                        </span>
                        <label className="form-field">
                          <span className="form-label">Result path</span>
                          <input
                            spellCheck={false}
                            value={mapping.resultPath}
                            placeholder="email"
                            onChange={(event) =>
                              updateOutputMapping(mapping.id, { resultPath: event.target.value })
                            }
                          />
                        </label>
                        <label className="form-field">
                          <span className="form-label">Prospector column label</span>
                          <input
                            value={mapping.columnLabel}
                            placeholder="Work email"
                            onChange={(event) =>
                              updateOutputMapping(mapping.id, { columnLabel: event.target.value })
                            }
                          />
                        </label>
                        <button
                          className="icon-button routine-mapping-remove"
                          type="button"
                          aria-label={`Remove output mapping ${index + 1}`}
                          onClick={() =>
                            setDraft((current) =>
                              current
                                ? {
                                    ...current,
                                    outputMappings: current.outputMappings.filter(
                                      (item) => item.id !== mapping.id,
                                    ),
                                  }
                                : current,
                            )
                          }
                        >
                          <X aria-hidden="true" size={16} strokeWidth={2} />
                        </button>
                      </div>
                    ))
                  ) : (
                    <p className="routine-mapping-empty">No outputs will be appended until you add a mapping.</p>
                  )}
                </div>
              </section>

              {formError ? (
                <p className="form-error" role="alert">
                  {formError}
                </p>
              ) : null}

              <footer className="modal-footer routine-editor-footer">
                <button className="ghost-button" type="button" onClick={closeEditor}>
                  Cancel
                </button>
                <button className="primary-button" type="submit">
                  {editingId ? "Save changes" : "Save routine"}
                </button>
              </footer>
            </form>
          </section>
        </div>
      ) : null}
    </section>
  );
}
