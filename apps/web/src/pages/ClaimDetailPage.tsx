
import { useCallback, useEffect, useState } from "react";
import type { FormEvent } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";

import {
  changeClaimStatus,
  getClaim,
  updateClaim,
  updateClaimDocument,
} from "../api/client";

import type {
  Claim,
  ClaimStatus,
  ClaimDocumentVersion,
} from "../api/client";

const NEXT_STATUSES: Record<ClaimStatus, ClaimStatus[]> = {
  DRAFT: ["SUBMITTED"],
  SUBMITTED: ["SUPPLIER_RESPONDED", "REJECTED"],
  SUPPLIER_RESPONDED: ["RESOLVED", "REJECTED"],
  RESOLVED: [],
  REJECTED: [],
};

function formatCurrency(
  value: string | number | undefined,
): string {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2,
  }).format(Number(value ?? 0));
}

function formatStatus(status: string): string {
  return status.replaceAll("_", " ");
}

function formatDate(value: string): string {
  return new Intl.DateTimeFormat("en-IN", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(value));
}

function getActorLabel(actorType: string): string {
  switch (actorType) {
    case "MCP":
      return "Created via MCP";
    case "HUMAN":
      return "Edited by human";
    case "SYSTEM":
      return "System generated";
    default:
      return actorType;
  }
}

export default function ClaimDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();

  const [claim, setClaim] = useState<Claim | null>(null);
  const [loadedClaimId, setLoadedClaimId] = useState<string | null>(null);

  // Existing claim fields.
  const [requestedRemedy, setRequestedRemedy] = useState("");
  const [notes, setNotes] = useState("");
  const [assigneeName, setAssigneeName] = useState("");

  // Supplier document fields.
  const [documentSubject, setDocumentSubject] = useState("");
  const [documentOpening, setDocumentOpening] = useState("");
  const [documentIncident, setDocumentIncident] = useState("");
  const [documentResolution, setDocumentResolution] = useState("");
  const [documentClosing, setDocumentClosing] = useState("");
  const [evidenceChecklistText, setEvidenceChecklistText] = useState("");

  // UI state.
  const [saving, setSaving] = useState(false);
  const [savingDocument, setSavingDocument] = useState(false);
  const [changingStatus, setChangingStatus] = useState(false);

  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const loading = Boolean(id) && loadedClaimId !== id;

  // ============================================================
  // INITIAL CLAIM LOADING
  // ============================================================

  useEffect(() => {
    if (!id) return;

    let active = true;

    getClaim(id)
      .then(({ claim: currentClaim }) => {
        if (!active) return;

        const currentVersion =
          currentClaim.document?.versions[0];

        setClaim(currentClaim);

        setRequestedRemedy(currentClaim.requestedRemedy ?? "");
        setNotes(currentClaim.notes ?? "");
        setAssigneeName(currentClaim.assignee?.name ?? "");

        setDocumentSubject(currentVersion?.subject ?? "");
        setDocumentOpening(currentVersion?.openingStatement ?? "");
        setDocumentIncident(currentVersion?.incidentDescription ?? "");
        setDocumentResolution(
          currentVersion?.requestedResolutionText ?? "",
        );
        setDocumentClosing(currentVersion?.closingStatement ?? "");

        setEvidenceChecklistText(
          currentVersion?.evidenceChecklist.join("\n") ?? "",
        );

        setError("");
        setLoadedClaimId(id);
      })
      .catch((err: unknown) => {
        if (!active) return;

        setError(
          err instanceof Error ? err.message : "Unable to load claim.",
        );
        setClaim(null);
        setLoadedClaimId(id);
      });

    return () => {
      active = false;
    };
  }, [id]);

  // ============================================================
  // REFRESH CLAIM
  // ============================================================

  const loadClaim = useCallback(async () => {
    if (!id) return;

    try {
      const result = await getClaim(id);
      const currentClaim = result.claim;

      const currentVersion =
        currentClaim.document?.versions[0];

      setClaim(currentClaim);

      setRequestedRemedy(currentClaim.requestedRemedy ?? "");
      setNotes(currentClaim.notes ?? "");
      setAssigneeName(currentClaim.assignee?.name ?? "");

      setDocumentSubject(currentVersion?.subject ?? "");
      setDocumentOpening(currentVersion?.openingStatement ?? "");
      setDocumentIncident(currentVersion?.incidentDescription ?? "");
      setDocumentResolution(
        currentVersion?.requestedResolutionText ?? "",
      );
      setDocumentClosing(currentVersion?.closingStatement ?? "");

      setEvidenceChecklistText(
        currentVersion?.evidenceChecklist.join("\n") ?? "",
      );

      setError("");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to load claim.",
      );
      throw err;
    }
  }, [id]);

  // ============================================================
  // SAVE CLAIM DETAILS
  // ============================================================

  async function handleSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!id || !claim || claim.status !== "DRAFT") return;

    setSaving(true);
    setError("");
    setSuccess("");

    try {
      await updateClaim(id, {
        requestedRemedy,
        notes,
        assigneeName: assigneeName.trim() || null,
      });

      await loadClaim();

      setSuccess("Claim details saved successfully.");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to save claim.",
      );
    } finally {
      setSaving(false);
    }
  }

  // ============================================================
  // SAVE SUPPLIER DOCUMENT AS A NEW VERSION
  // ============================================================

  async function handleDocumentSave(
    event: FormEvent<HTMLFormElement>,
  ) {
    event.preventDefault();

    if (!id || !claim || claim.status !== "DRAFT") return;

    const document = claim.document;
    const currentVersion = document?.versions[0];

    if (!document || !currentVersion) {
      setError("Supplier communication document was not found.");
      return;
    }

    const evidenceChecklist = evidenceChecklistText
      .split(/\r?\n/)
      .map((item) => item.trim())
      .filter(Boolean);

    if (evidenceChecklist.length > 12) {
      setError("The evidence checklist cannot contain more than 12 items.");
      return;
    }

    setSavingDocument(true);
    setError("");
    setSuccess("");

    try {
      const result = await updateClaimDocument(id, {
        expectedVersionNumber: document.currentVersionNumber,

        subject: documentSubject,
        openingStatement: documentOpening,
        incidentDescription: documentIncident,
        requestedResolutionText: documentResolution,
        closingStatement: documentClosing,
        evidenceChecklist,
      });

      await loadClaim();

      setSuccess(
        `Document version ${result.document.currentVersionNumber} saved successfully.`,
      );
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to save supplier communication.",
      );
    } finally {
      setSavingDocument(false);
    }
  }

  // ============================================================
  // STATUS TRANSITIONS
  // ============================================================

  async function handleStatusChange(status: ClaimStatus) {
    if (!id) return;

    setChangingStatus(true);
    setError("");
    setSuccess("");

    try {
      await changeClaimStatus(id, status);

      await loadClaim();

      setSuccess(`Claim moved to ${formatStatus(status)}.`);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to update claim status.",
      );
    } finally {
      setChangingStatus(false);
    }
  }

  // ============================================================
  // LOADING AND ERROR STATES
  // ============================================================

  if (!id) {
    return (
      <div className="page-container">
        <div className="error-message">Claim ID is missing.</div>

        <Link to="/claims" className="text-link">
          Back to claims
        </Link>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="page-container empty-state">
        Loading claim...
      </div>
    );
  }

  if (!claim) {
    return (
      <div className="page-container">
        <div className="error-message">
          {error || "Claim not found."}
        </div>

        <Link to="/claims" className="text-link">
          Back to claims
        </Link>
      </div>
    );
  }

  // ============================================================
  // DOCUMENT STATE
  // ============================================================

  const document = claim.document;
  const versions = document?.versions ?? [];

  // The API returns versions in descending order.
  const currentVersion = versions[0];
  const originalVersion = versions[versions.length - 1];

  const nextStatuses = NEXT_STATUSES[claim.status];

  const canEdit = claim.status === "DRAFT";

  const isOriginalDocumentFromMcp =
    originalVersion?.actorType === "MCP";

  // Only create a new version when actual document content changes.
  const documentDirty = currentVersion
    ? documentSubject !== currentVersion.subject ||
      documentOpening !== currentVersion.openingStatement ||
      documentIncident !== currentVersion.incidentDescription ||
      documentResolution !== currentVersion.requestedResolutionText ||
      documentClosing !== currentVersion.closingStatement ||
      JSON.stringify(
        evidenceChecklistText
          .split(/\r?\n/)
          .map((item) => item.trim())
          .filter(Boolean),
      ) !== JSON.stringify(currentVersion.evidenceChecklist)
    : false;

  // ============================================================
  // RENDER
  // ============================================================

  return (
    <div className="page-container">
      <Link to="/claims" className="back-link">
        Back to claims
      </Link>

      {/* ======================================================
          CLAIM HEADER
      ====================================================== */}

      <div className="page-heading detail-heading">
        <div>
          <p className="eyebrow">CLAIM DETAILS</p>
          <h1>{claim.claimNumber}</h1>

          <p className="muted">
            {claim.supplier?.name ?? "Unknown supplier"} - PO{" "}
            {claim.purchaseOrderNumber}
          </p>
        </div>

        <span
          className={`status-badge status-${claim.status.toLowerCase()}`}
        >
          {formatStatus(claim.status)}
        </span>
      </div>

      {error && <div className="error-message">{error}</div>}
      {success && <div className="success-message">{success}</div>}

      {/* ======================================================
          CLAIM SUMMARY
      ====================================================== */}

      <div className="detail-grid">
        <section className="content-card">
          <div className="section-heading">
            <div>
              <h2>Discrepancy summary</h2>
              <p className="muted">
                Calculated and stored by DockClaim.
              </p>
            </div>
          </div>

          <div className="detail-facts">
            <div>
              <span>Item</span>
              <strong>{claim.itemDescription}</strong>
            </div>

            <div>
              <span>Expected delivery quantity</span>
              <strong>{claim.orderedQuantity ?? "--"}</strong>
            </div>

            <div>
              <span>Good quantity</span>
              <strong>{claim.goodQuantity ?? "--"}</strong>
            </div>

            <div>
              <span>Damaged quantity</span>
              <strong>{claim.damagedQuantity ?? "--"}</strong>
            </div>

            <div>
              <span>Missing quantity</span>
              <strong>{claim.missingQuantity ?? "--"}</strong>
            </div>

            <div>
              <span>Discrepancy quantity</span>
              <strong>{claim.discrepancyQuantity}</strong>
            </div>

            <div>
              <span>Unit price</span>
              <strong>{formatCurrency(claim.unitPrice)}</strong>
            </div>

            <div className="highlight-fact">
              <span>Claim value</span>
              <strong>{formatCurrency(claim.claimValue)}</strong>
            </div>
          </div>
        </section>

        {/* ====================================================
            CLAIM MANAGEMENT
        ==================================================== */}

        <section className="content-card">
          <div className="section-heading">
            <div>
              <h2>Manage claim</h2>
              <p className="muted">
                Edit claim assignment and internal information.
              </p>
            </div>
          </div>

          <form onSubmit={handleSave} className="form-stack">
            <label>
              Assigned to

              <input
                value={assigneeName}
                disabled={!canEdit}
                onChange={(event) =>
                  setAssigneeName(event.target.value)
                }
                placeholder="Enter an existing team member's name"
              />
            </label>

            <label>
              Requested remedy

              <input
                value={requestedRemedy}
                disabled={!canEdit}
                onChange={(event) =>
                  setRequestedRemedy(event.target.value)
                }
                placeholder="e.g. Credit note for Rs. 4,000"
              />
            </label>

            <label>
              Internal notes

              <textarea
                rows={5}
                value={notes}
                disabled={!canEdit}
                onChange={(event) => setNotes(event.target.value)}
                placeholder="Add relevant notes..."
              />
            </label>

            {canEdit && (
              <button
                type="submit"
                className="primary-button"
                disabled={saving}
              >
                {saving ? "Saving..." : "Save claim details"}
              </button>
            )}

            {!canEdit && (
              <p className="muted">
                This claim is no longer in draft status.
                Claim details are read-only.
              </p>
            )}
          </form>
        </section>
      </div>

      {/* ======================================================
          SUPPLIER COMMUNICATION DOCUMENT
      ====================================================== */}

      <section className="content-card status-section">
        <div className="section-heading">
          <div>
            <p className="eyebrow">BUSINESS DOCUMENT</p>
            <h2>Supplier Communication Draft</h2>

            <p className="muted">
              Professional supplier communication created and
              maintained in DockClaim.
            </p>
          </div>

          {document && (
            <span className="status-badge status-draft">
              Version {document.currentVersionNumber}
            </span>
          )}
        </div>

        {!document || !currentVersion ? (
          <div className="empty-state">
            <p>No supplier communication document is attached to this claim.</p>
          </div>
        ) : (
          <>
            {isOriginalDocumentFromMcp && (
              <div className="success-message">
                Original document created through MCP.
                Claude-generated content is preserved in the version history.
              </div>
            )}

            <div className="detail-facts">
              <div>
                <span>Recipient</span>
                <strong>
                  {currentVersion.recipientName ?? "Supplier"}
                </strong>
              </div>

              <div>
                <span>Recipient email</span>
                <strong>
                  {currentVersion.recipientEmail ?? "Not available"}
                </strong>
              </div>

              <div>
                <span>Current version</span>
                <strong>{document.currentVersionNumber}</strong>
              </div>

              <div>
                <span>Last modified</span>
                <strong>{formatDate(currentVersion.createdAt)}</strong>
              </div>
            </div>

            {/* DOCUMENT EDITOR */}

            <form
              onSubmit={handleDocumentSave}
              className="form-stack"
            >
              <label>
                Subject

                <input
                  value={documentSubject}
                  disabled={!canEdit || savingDocument}
                  onChange={(event) =>
                    setDocumentSubject(event.target.value)
                  }
                  required
                  minLength={3}
                  maxLength={250}
                />
              </label>

              <label>
                Opening statement

                <textarea
                  rows={3}
                  value={documentOpening}
                  disabled={!canEdit || savingDocument}
                  onChange={(event) =>
                    setDocumentOpening(event.target.value)
                  }
                  required
                  minLength={2}
                  maxLength={2000}
                />
              </label>

              <label>
                Incident description

                <textarea
                  rows={5}
                  value={documentIncident}
                  disabled={!canEdit || savingDocument}
                  onChange={(event) =>
                    setDocumentIncident(event.target.value)
                  }
                  required
                  minLength={10}
                  maxLength={5000}
                />
              </label>

              <label>
                Discrepancy summary

                <textarea
                  rows={5}
                  value={currentVersion.discrepancySummary}
                  readOnly
                  disabled
                />

                <span className="muted">
                  Calculated by DockClaim. This field cannot be edited.
                </span>
              </label>

              <label>
                Requested resolution

                <textarea
                  rows={4}
                  value={documentResolution}
                  disabled={!canEdit || savingDocument}
                  onChange={(event) =>
                    setDocumentResolution(event.target.value)
                  }
                  required
                  minLength={10}
                  maxLength={3000}
                />
              </label>

              <label>
                Closing statement

                <textarea
                  rows={3}
                  value={documentClosing}
                  disabled={!canEdit || savingDocument}
                  onChange={(event) =>
                    setDocumentClosing(event.target.value)
                  }
                  required
                  minLength={2}
                  maxLength={1000}
                />
              </label>

              <label>
                Supporting evidence checklist

                <textarea
                  rows={4}
                  value={evidenceChecklistText}
                  disabled={!canEdit || savingDocument}
                  onChange={(event) =>
                    setEvidenceChecklistText(event.target.value)
                  }
                  placeholder={
                    "Enter one supporting evidence item per line"
                  }
                />

                <span className="muted">
                  Maximum 12 items. Each line becomes one checklist item.
                </span>
              </label>

              {canEdit && (
                <button
                  type="submit"
                  className="primary-button"
                  disabled={
                    savingDocument ||
                    !documentDirty
                  }
                >
                  {savingDocument
                    ? "Saving document..."
                    : `Save as version ${document.currentVersionNumber + 1}`}
                </button>
              )}

              {!canEdit && (
                <p className="muted">
                  Supplier communication is read-only because
                  this claim is no longer in DRAFT status.
                </p>
              )}
            </form>

            {/* DOCUMENT VERSION HISTORY */}

            <div className="status-section">
              <div className="section-heading">
                <div>
                  <h2>Document version history</h2>
                  <p className="muted">
                    Original and subsequently edited versions.
                  </p>
                </div>
              </div>

              {versions.map(
                (version: ClaimDocumentVersion) => (
                  <details
                    key={version.id}
                    className="content-card"
                  >
                    <summary>
                      <strong>
                        Version {version.versionNumber}
                      </strong>
                      {" - "}
                      {getActorLabel(version.actorType)}
                      {" - "}
                      {formatDate(version.createdAt)}
                    </summary>

                    <div className="form-stack">
                      <p>
                        <strong>Subject:</strong> {version.subject}
                      </p>

                      <p>
                        <strong>Edited by:</strong>{" "}
                        {version.createdBy?.name ??
                          getActorLabel(version.actorType)}
                      </p>

                      <p>
                        <strong>Opening:</strong>
                        <br />
                        {version.openingStatement}
                      </p>

                      <p>
                        <strong>Incident:</strong>
                        <br />
                        {version.incidentDescription}
                      </p>

                      <p>
                        <strong>Discrepancy:</strong>
                        <br />
                        {version.discrepancySummary}
                      </p>

                      <p>
                        <strong>Requested resolution:</strong>
                        <br />
                        {version.requestedResolutionText}
                      </p>

                      <p>
                        <strong>Closing:</strong>
                        <br />
                        {version.closingStatement}
                      </p>

                      <div>
                        <strong>Evidence checklist:</strong>

                        {version.evidenceChecklist.length === 0 ? (
                          <p className="muted">No evidence specified.</p>
                        ) : (
                          <ul>
                            {version.evidenceChecklist.map(
                              (item, index) => (
                                <li key={`${version.id}-${index}`}>
                                  {item}
                                </li>
                              ),
                            )}
                          </ul>
                        )}
                      </div>
                    </div>
                  </details>
                ),
              )}
            </div>
          </>
        )}
      </section>

      {/* ======================================================
          CLAIM STATUS
      ====================================================== */}

      <section className="content-card status-section">
        <div className="section-heading">
          <div>
            <h2>Claim status</h2>
            <p className="muted">
              Move the claim through its permitted workflow stages.
            </p>
          </div>
        </div>

        {nextStatuses.length === 0 ? (
          <p className="muted">
            This claim is in a terminal status.
          </p>
        ) : (
          <div className="status-actions">
            {nextStatuses.map((status) => (
              <button
                key={status}
                type="button"
                className={
                  status === "REJECTED"
                    ? "secondary-button danger-button"
                    : "secondary-button"
                }
                disabled={changingStatus}
                onClick={() => void handleStatusChange(status)}
              >
                {changingStatus
                  ? "Updating..."
                  : formatStatus(status)}
              </button>
            ))}
          </div>
        )}
      </section>

      <button
        type="button"
        className="text-button"
        onClick={() => navigate("/claims")}
      >
        Return to all claims
      </button>
    </div>
  );
}
