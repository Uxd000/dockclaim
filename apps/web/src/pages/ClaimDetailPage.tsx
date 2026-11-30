
import { useCallback, useEffect, useState } from "react";
import type { FormEvent } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import {
  changeClaimStatus,
  getClaim,
  updateClaim,
} from "../api/client";
import type { Claim, ClaimStatus } from "../api/client";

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

export default function ClaimDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();

  const [claim, setClaim] = useState<Claim | null>(null);
  const [loadedClaimId, setLoadedClaimId] = useState<string | null>(null);

  const [requestedRemedy, setRequestedRemedy] = useState("");
  const [notes, setNotes] = useState("");
  const [assigneeName, setAssigneeName] = useState("");

  const [saving, setSaving] = useState(false);
  const [changingStatus, setChangingStatus] = useState(false);

  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const loading = Boolean(id) && loadedClaimId !== id;

  // Initial claim loading.
  useEffect(() => {
    if (!id) return;

    let active = true;

    getClaim(id)
      .then(({ claim: currentClaim }) => {
        if (!active) return;

        setClaim(currentClaim);
        setRequestedRemedy(currentClaim.requestedRemedy ?? "");
        setNotes(currentClaim.notes ?? "");
        setAssigneeName(currentClaim.assignee?.name ?? "");
        setError("");
      })
      .catch((err: unknown) => {
        if (!active) return;

        setError(
          err instanceof Error ? err.message : "Unable to load claim.",
        );
        setClaim(null);
      })
      .finally(() => {
        if (active) {
          setLoadedClaimId(id);
        }
      });

    return () => {
      active = false;
    };
  }, [id]);

  // Refresh claim after an update or status transition.
  const loadClaim = useCallback(async () => {
    if (!id) return;

    try {
      const result = await getClaim(id);
      const currentClaim = result.claim;

      setClaim(currentClaim);
      setRequestedRemedy(currentClaim.requestedRemedy ?? "");
      setNotes(currentClaim.notes ?? "");
      setAssigneeName(currentClaim.assignee?.name ?? "");
      setError("");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to load claim.",
      );
      throw err;
    }
  }, [id]);

  async function handleSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!id) return;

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
      setSuccess("Changes saved successfully.");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to save changes.",
      );
    } finally {
      setSaving(false);
    }
  }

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

  const nextStatuses = NEXT_STATUSES[claim.status];

  return (
    <div className="page-container">
      <Link to="/claims" className="back-link">
        Back to claims
      </Link>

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
              <span>Ordered quantity</span>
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
              <span>Recovery value</span>
              <strong>{formatCurrency(claim.claimValue)}</strong>
            </div>
          </div>
        </section>

        <section className="content-card">
          <div className="section-heading">
            <div>
              <h2>Manage claim</h2>
              <p className="muted">
                Edit the claim and save your changes.
              </p>
            </div>
          </div>

          <form onSubmit={handleSave} className="form-stack">
            <label>
              Assigned to
              <input
                value={assigneeName}
                onChange={(event) => setAssigneeName(event.target.value)}
                placeholder="Enter an existing team member's name"
              />
            </label>

            <label>
              Requested remedy
              <input
                value={requestedRemedy}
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
                onChange={(event) => setNotes(event.target.value)}
                placeholder="Add relevant notes..."
              />
            </label>

            <button
              type="submit"
              className="primary-button"
              disabled={saving}
            >
              {saving ? "Saving..." : "Save changes"}
            </button>
          </form>
        </section>
      </div>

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
