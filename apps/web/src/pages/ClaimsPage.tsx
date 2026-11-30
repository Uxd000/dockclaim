import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { getClaims } from "../api/client";
import type { Claim } from "../api/client";

function formatCurrency(value: string | number): string {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2,
  }).format(Number(value));
}

function formatDate(value: string): string {
  return new Date(value).toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

function formatStatus(status: string): string {
  return status.replaceAll("_", " ");
}

export default function ClaimsPage() {
  const [claims, setClaims] = useState<Claim[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    async function loadClaims() {
      try {
        const result = await getClaims();
        setClaims(result.claims);
      } catch (err) {
        setError(
          err instanceof Error ? err.message : "Unable to load claims.",
        );
      } finally {
        setLoading(false);
      }
    }

    void loadClaims();
  }, []);

  const totalValue = claims.reduce(
    (sum, claim) => sum + Number(claim.claimValue),
    0,
  );

  const openClaims = claims.filter(
    (claim) => !["RESOLVED", "REJECTED"].includes(claim.status),
  ).length;

  const draftClaims = claims.filter(
    (claim) => claim.status === "DRAFT",
  ).length;

  return (
    <div className="page-container">
      <div className="page-heading">
        <div>
          <p className="eyebrow">OVERVIEW</p>
          <h1>Supplier claims</h1>
          <p className="muted">
            Track discrepancies and manage supplier recoveries.
          </p>
        </div>

        <span className="record-count">
          {loading ? "Loading..." : `${claims.length} total claims`}
        </span>
      </div>

      {error && <div className="error-message">{error}</div>}

      <section className="stats-grid">
        <article className="stat-card">
          <span className="stat-label">Total claims</span>
          <strong>{loading ? "—" : claims.length}</strong>
        </article>

        <article className="stat-card">
          <span className="stat-label">Open claims</span>
          <strong>{loading ? "—" : openClaims}</strong>
        </article>

        <article className="stat-card">
          <span className="stat-label">Draft claims</span>
          <strong>{loading ? "—" : draftClaims}</strong>
        </article>

        <article className="stat-card">
          <span className="stat-label">Total recovery value</span>
          <strong>{loading ? "—" : formatCurrency(totalValue)}</strong>
        </article>
      </section>

      <section className="content-card">
        <div className="section-heading">
          <div>
            <h2>All claims</h2>
            <p className="muted">
              Select a claim to view or edit its details.
            </p>
          </div>
        </div>

        {loading ? (
          <div className="empty-state">Loading claims...</div>
        ) : claims.length === 0 ? (
          <div className="empty-state">
            No claims have been created yet.
          </div>
        ) : (
          <div className="table-wrapper">
            <table>
              <thead>
                <tr>
                  <th>Claim</th>
                  <th>Supplier</th>
                  <th>Purchase order</th>
                  <th>Discrepancy</th>
                  <th>Recovery value</th>
                  <th>Assignee</th>
                  <th>Status</th>
                  <th>Created</th>
                </tr>
              </thead>

              <tbody>
                {claims.map((claim) => (
                  <tr key={claim.id}>
                    <td>
                      <Link
                        className="claim-link"
                        to={`/claims/${claim.id}`}
                      >
                        {claim.claimNumber}
                      </Link>

                      <span className="table-subtext">
                        {claim.itemDescription}
                      </span>
                    </td>

                    <td>{claim.supplier?.name ?? "—"}</td>
                    <td>{claim.purchaseOrderNumber}</td>
                    <td>{claim.discrepancyQuantity}</td>

                    <td className="value-cell">
                      {formatCurrency(claim.claimValue)}
                    </td>

                    <td>{claim.assignee?.name ?? "Unassigned"}</td>

                    <td>
                      <span
                        className={`status-badge status-${claim.status.toLowerCase()}`}
                      >
                        {formatStatus(claim.status)}
                      </span>
                    </td>

                    <td>{formatDate(claim.createdAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}