import { db, type DbUser } from './db.ts';
import { escapeHtml, formatDateTime, renderStatusBadge } from './templates.ts';
import { PROPOSAL_STATUSES, calculatePagination, isValidProposalStatus } from '../lib/proposalLogic.ts';

export function renderSupervisorDashboard(user: DbUser, csrfToken: string): string {
  const assignedCount = (db.prepare('SELECT COUNT(*) AS c FROM supervisor_assignments WHERE supervisor_id = ?').get(user.user_id) as { c: number }).c;

  let total = 0;
  let pending = 0;
  let underReview = 0;
  let approved = 0;
  let rejected = 0;
  let revision = 0;
  const rows = db
    .prepare("SELECT status, COUNT(*) AS cnt FROM proposals WHERE supervisor_id = ? AND status != 'Draft' GROUP BY status")
    .all(user.user_id) as Array<{ status: string; cnt: number }>;

  for (const r of rows) {
    total += r.cnt;
    if (['Pending Review', 'Resubmitted'].includes(r.status)) pending += r.cnt;
    else if (r.status === 'Under Review') underReview += r.cnt;
    else if (r.status === 'Approved') approved += r.cnt;
    else if (r.status === 'Rejected') rejected += r.cnt;
    else if (r.status === 'Revision Required') revision += r.cnt;
  }

  const recentProposals = db
    .prepare(
      `SELECT p.*, s.full_name AS student_name, s.registration_number
       FROM proposals p
       INNER JOIN users s ON s.user_id = p.student_id
       WHERE p.supervisor_id = ? AND p.status != 'Draft'
       ORDER BY p.updated_at DESC
       LIMIT 8`,
    )
    .all(user.user_id) as Array<{
    proposal_id: number;
    title: string;
    department: string;
    status: string;
    updated_at: string;
    student_name: string;
    registration_number: string | null;
  }>;

  const notifications = db
    .prepare('SELECT * FROM notifications WHERE user_id = ? ORDER BY created_at DESC, notification_id DESC LIMIT 6')
    .all(user.user_id) as Array<{ notification_id: number; message: string; is_read: number; created_at: string }>;

  return `
  <section class="welcome-banner">
    <div>
      <h2>Welcome, ${escapeHtml(user.full_name)}</h2>
      <p>Department of <strong>${escapeHtml(user.department)}</strong> &middot; Manage assigned student proposals and reviews.</p>
    </div>
    <a href="/supervisor/proposals.php" class="btn btn-primary btn-sm"><i class="fa-solid fa-folder-open" aria-hidden="true"></i><span>Review Proposals</span></a>
  </section>

  <section class="stats-grid" aria-label="Supervisor Statistics">
    <div class="stat-card"><div><p class="stat-label">Assigned Students</p><p class="stat-value">${assignedCount}</p></div><div class="stat-icon navy"><i class="fa-solid fa-user-graduate" aria-hidden="true"></i></div></div>
    <div class="stat-card"><div><p class="stat-label">Proposals Received</p><p class="stat-value">${total}</p></div><div class="stat-icon"><i class="fa-solid fa-folder-open" aria-hidden="true"></i></div></div>
    <div class="stat-card"><div><p class="stat-label">Pending Reviews</p><p class="stat-value">${pending}</p></div><div class="stat-icon orange"><i class="fa-solid fa-clock" aria-hidden="true"></i></div></div>
    <div class="stat-card"><div><p class="stat-label">Under Review</p><p class="stat-value">${underReview}</p></div><div class="stat-icon"><i class="fa-solid fa-magnifying-glass" aria-hidden="true"></i></div></div>
    <div class="stat-card"><div><p class="stat-label">Approved Proposals</p><p class="stat-value">${approved}</p></div><div class="stat-icon green"><i class="fa-solid fa-circle-check" aria-hidden="true"></i></div></div>
    <div class="stat-card"><div><p class="stat-label">Rejected Proposals</p><p class="stat-value">${rejected}</p></div><div class="stat-icon red"><i class="fa-solid fa-circle-xmark" aria-hidden="true"></i></div></div>
    <div class="stat-card"><div><p class="stat-label">Awaiting Student Corrections</p><p class="stat-value">${revision}</p></div><div class="stat-icon purple"><i class="fa-solid fa-rotate-left" aria-hidden="true"></i></div></div>
  </section>

  <div class="dashboard-grid-2">
    <section class="panel-card">
      <div class="panel-header"><h3 class="panel-title">Recent Assigned Proposals</h3><a href="/supervisor/proposals.php" class="btn btn-outline btn-sm">View All</a></div>
      ${
        recentProposals.length === 0
          ? `<div class="empty-state"><i class="fa-regular fa-folder-open" aria-hidden="true"></i><h3>No Proposals Assigned Yet</h3><p>Proposals submitted by your assigned students will appear here.</p></div>`
          : `<div class="table-responsive"><table class="data-table">
              <thead><tr><th>Proposal</th><th>Student</th><th>Status</th><th>Updated</th><th>Action</th></tr></thead>
              <tbody>
                ${recentProposals
                  .map(
                    (p) => `<tr>
                    <td><div class="cell-primary">${escapeHtml(p.title)}</div><div class="cell-secondary">${escapeHtml(p.department)}</div></td>
                    <td><div>${escapeHtml(p.student_name)}</div><div class="cell-secondary tabular-nums">${escapeHtml(p.registration_number ?? '—')}</div></td>
                    <td>${renderStatusBadge(p.status)}</td>
                    <td class="tabular-nums">${escapeHtml(formatDateTime(p.updated_at))}</td>
                    <td><a href="/supervisor/review-proposal.php?id=${p.proposal_id}" class="btn btn-primary btn-sm">Review</a></td>
                  </tr>`,
                  )
                  .join('')}
              </tbody>
            </table></div>`
      }
    </section>

    <section class="panel-card">
      <div class="panel-header"><h3 class="panel-title">Recent Notifications</h3><a href="/supervisor/notifications.php" class="btn btn-outline btn-sm">View All</a></div>
      ${
        notifications.length === 0
          ? `<div class="empty-state"><i class="fa-regular fa-bell" aria-hidden="true"></i><h3>No Notifications</h3><p>Alerts about new submissions and revisions will appear here.</p></div>`
          : `<ul class="notification-list">${notifications
              .map(
                (n) => `<li class="notification-item ${n.is_read === 0 ? 'is-unread' : ''}">
                  <div><p class="notification-msg">${escapeHtml(n.message)}</p><span class="notification-time">${escapeHtml(formatDateTime(n.created_at))}</span></div>
                  ${n.is_read === 0 ? `<button type="button" class="btn btn-outline btn-sm js-mark-read" data-notification-id="${n.notification_id}" data-csrf="${escapeHtml(csrfToken)}" data-endpoint="/actions/mark-notification-read.php">Read</button>` : ''}
                </li>`,
              )
              .join('')}</ul>`
      }
    </section>
  </div>`;
}

export function renderSupervisorAssignedStudents(user: DbUser): string {
  const students = db
    .prepare(
      `SELECT u.user_id, u.full_name, u.email, u.registration_number, u.department, sa.assigned_at,
              (SELECT COUNT(*) FROM proposals p WHERE p.student_id = u.user_id AND p.status != 'Draft') AS proposal_count
       FROM supervisor_assignments sa
       INNER JOIN users u ON u.user_id = sa.student_id
       WHERE sa.supervisor_id = ?
       ORDER BY u.full_name ASC`,
    )
    .all(user.user_id) as Array<{
    full_name: string;
    email: string;
    registration_number: string | null;
    department: string;
    assigned_at: string;
    proposal_count: number;
  }>;

  return `
  <section class="panel-card">
    <div class="panel-header"><h2 class="panel-title">Students Under My Supervision (${students.length})</h2></div>
    ${
      students.length === 0
        ? `<div class="empty-state"><i class="fa-solid fa-user-graduate" aria-hidden="true"></i><h3>No Assigned Students</h3><p>The administrator has not assigned any students to you yet.</p></div>`
        : `<div class="table-responsive"><table class="data-table">
            <thead><tr><th>Student</th><th>Reg. Number</th><th>Department</th><th>Submitted Proposals</th><th>Assigned Date</th><th>Action</th></tr></thead>
            <tbody>
              ${students
                .map(
                  (s) => `<tr>
                  <td><div class="cell-primary">${escapeHtml(s.full_name)}</div><div class="cell-secondary">${escapeHtml(s.email)}</div></td>
                  <td class="tabular-nums">${escapeHtml(s.registration_number ?? '—')}</td>
                  <td>${escapeHtml(s.department)}</td>
                  <td class="tabular-nums">${s.proposal_count}</td>
                  <td class="tabular-nums">${escapeHtml(formatDateTime(s.assigned_at))}</td>
                  <td><a href="/supervisor/proposals.php?q=${encodeURIComponent(s.registration_number || s.full_name)}" class="btn btn-outline btn-sm">View Proposals</a></td>
                </tr>`,
                )
                .join('')}
            </tbody>
          </table></div>`
    }
  </section>`;
}

export function renderSupervisorProposals(user: DbUser, query: Record<string, string>): string {
  const search = (query.q ?? '').trim();
  const statusFilter = (query.status ?? '').trim();
  const dateFrom = (query.date_from ?? '').trim();
  const reqPage = Number(query.page ?? 1);

  const where = ["p.supervisor_id = ?", "p.status != 'Draft'"];
  const params: Array<string | number> = [user.user_id];
  if (search) {
    where.push('(p.title LIKE ? OR s.full_name LIKE ? OR s.registration_number LIKE ?)');
    const like = `%${search}%`;
    params.push(like, like, like);
  }
  if (isValidProposalStatus(statusFilter)) {
    where.push('p.status = ?');
    params.push(statusFilter);
  }
  if (dateFrom) {
    where.push('date(COALESCE(p.submitted_at, p.updated_at)) >= ?');
    params.push(dateFrom);
  }
  const whereSql = where.join(' AND ');
  const total = (db.prepare(`SELECT COUNT(*) AS c FROM proposals p INNER JOIN users s ON s.user_id = p.student_id WHERE ${whereSql}`).get(...params) as { c: number }).c;
  const pag = calculatePagination(total, reqPage, 10);

  const proposals = db
    .prepare(
      `SELECT p.*, s.full_name AS student_name, s.registration_number,
              (SELECT COUNT(*) FROM proposal_versions pv WHERE pv.proposal_id = p.proposal_id) AS version_count
       FROM proposals p
       INNER JOIN users s ON s.user_id = p.student_id
       WHERE ${whereSql}
       ORDER BY p.updated_at DESC
       LIMIT ? OFFSET ?`,
    )
    .all(...params, pag.perPage, pag.offset) as Array<{
    proposal_id: number;
    title: string;
    department: string;
    status: string;
    submitted_at: string | null;
    updated_at: string;
    student_name: string;
    registration_number: string | null;
    version_count: number;
  }>;

  return `
  <section class="panel-card">
    <div class="panel-header"><h2 class="panel-title">Proposals Submitted by Assigned Students (${total})</h2></div>
    <form method="GET" action="/supervisor/proposals.php" class="filter-bar">
      <div class="filter-field"><label for="q">Search Title, Student, or Reg No.</label><input type="text" id="q" name="q" class="form-control" value="${escapeHtml(search)}" placeholder="Search assigned proposals..."></div>
      <div class="filter-field"><label for="status">Status</label><select id="status" name="status" class="form-control"><option value="">All Statuses</option>${PROPOSAL_STATUSES.filter((s) => s !== 'Draft').map((st) => `<option value="${escapeHtml(st)}" ${statusFilter === st ? 'selected' : ''}>${escapeHtml(st)}</option>`).join('')}</select></div>
      <div class="filter-field" style="flex: 0 1 160px;"><label for="date_from">Submitted From</label><input type="date" id="date_from" name="date_from" class="form-control" value="${escapeHtml(dateFrom)}"></div>
      <button type="submit" class="btn btn-navy btn-sm">Filter</button>
      <a href="/supervisor/proposals.php" class="btn btn-outline btn-sm">Reset</a>
    </form>
    ${
      proposals.length === 0
        ? `<div class="empty-state"><i class="fa-regular fa-folder-open" aria-hidden="true"></i><h3>No Proposals Found</h3><p>No assigned student proposals match your current filter.</p></div>`
        : `<div class="table-responsive"><table class="data-table">
            <thead><tr><th>Project Title</th><th>Student</th><th>Versions</th><th>Status</th><th>Submitted</th><th>Actions</th></tr></thead>
            <tbody>
              ${proposals
                .map(
                  (p) => `<tr>
                  <td><div class="cell-primary">${escapeHtml(p.title)}</div><div class="cell-secondary">${escapeHtml(p.department)}</div></td>
                  <td><div>${escapeHtml(p.student_name)}</div><div class="cell-secondary tabular-nums">${escapeHtml(p.registration_number ?? '—')}</div></td>
                  <td class="tabular-nums">v${p.version_count}</td>
                  <td>${renderStatusBadge(p.status)}</td>
                  <td class="tabular-nums">${escapeHtml(formatDateTime(p.submitted_at ?? p.updated_at))}</td>
                  <td><div class="table-actions">
                    <a href="/supervisor/review-proposal.php?id=${p.proposal_id}" class="btn btn-primary btn-sm">Review</a>
                    <a href="/download.php?proposal_id=${p.proposal_id}" class="btn btn-outline btn-sm">Download</a>
                  </div></td>
                </tr>`,
                )
                .join('')}
            </tbody>
          </table></div>`
    }
  </section>`;
}

export function renderSupervisorReviewProposal(user: DbUser, proposalId: number, csrfToken: string): string | null {
  const proposal = db
    .prepare(
      `SELECT p.*, s.full_name AS student_name, s.registration_number
       FROM proposals p
       INNER JOIN users s ON s.user_id = p.student_id
       WHERE p.proposal_id = ? AND p.supervisor_id = ? AND p.status != 'Draft' LIMIT 1`,
    )
    .get(proposalId, user.user_id) as {
    proposal_id: number;
    title: string;
    abstract: string;
    department: string;
    status: string;
    submitted_at: string | null;
    updated_at: string;
    student_name: string;
    registration_number: string | null;
  } | undefined;
  if (!proposal) return null;

  const versions = db
    .prepare('SELECT pv.* FROM proposal_versions pv WHERE pv.proposal_id = ? ORDER BY pv.version_number DESC')
    .all(proposalId) as Array<{ version_id: number; version_number: number; uploaded_at: string }>;

  const reviews = db
    .prepare('SELECT r.*, u.full_name AS supervisor_name FROM reviews r INNER JOIN users u ON u.user_id = r.supervisor_id WHERE r.proposal_id = ? ORDER BY r.reviewed_at DESC')
    .all(proposalId) as Array<{ supervisor_name: string; decision: string; comments: string; reviewed_at: string }>;

  return `
  <div style="margin-bottom: 16px;"><a href="/supervisor/proposals.php" class="btn btn-outline btn-sm"><i class="fa-solid fa-arrow-left" aria-hidden="true"></i> Back to Proposals</a></div>

  <section class="panel-card">
    <div class="panel-header">
      <h2 class="panel-title">${escapeHtml(proposal.title)}</h2>
      <div style="display: flex; align-items: center; gap: 10px;">
        ${renderStatusBadge(proposal.status)}
        <a href="/download.php?proposal_id=${proposal.proposal_id}" class="btn btn-navy btn-sm"><i class="fa-solid fa-download" aria-hidden="true"></i> Download Document</a>
      </div>
    </div>
    <div class="panel-body">
      <div class="detail-meta-grid">
        <div class="detail-meta-item"><label>Student Name</label><div class="value">${escapeHtml(proposal.student_name)}</div></div>
        <div class="detail-meta-item"><label>Registration Number</label><div class="value tabular-nums">${escapeHtml(proposal.registration_number ?? '—')}</div></div>
        <div class="detail-meta-item"><label>Department</label><div class="value">${escapeHtml(proposal.department)}</div></div>
        <div class="detail-meta-item"><label>Submission Date</label><div class="value tabular-nums">${escapeHtml(formatDateTime(proposal.submitted_at))}</div></div>
        <div class="detail-meta-item"><label>Current Version</label><div class="value tabular-nums">v${versions.length}</div></div>
        <div class="detail-meta-item"><label>Last Updated</label><div class="value tabular-nums">${escapeHtml(formatDateTime(proposal.updated_at))}</div></div>
      </div>
      <h3 style="font-size: 0.95rem; font-weight: 600; color: var(--navy-900); margin: 0 0 10px;">Project Abstract</h3>
      <div class="abstract-box">${escapeHtml(proposal.abstract)}</div>
    </div>
  </section>

  ${
    proposal.status !== 'Approved'
      ? `<section class="panel-card">
          <div class="panel-header"><h3 class="panel-title">Supervisor Evaluation &amp; Decision</h3></div>
          <div class="panel-body">
            <form method="POST" action="/actions/review-proposal.php">
              <input type="hidden" name="csrf_token" value="${escapeHtml(csrfToken)}">
              <input type="hidden" name="proposal_id" value="${proposal.proposal_id}">
              <div class="form-group">
                <label for="comments" class="form-label">Review Comments / Correction Remarks / Rejection Explanation</label>
                <textarea id="comments" name="comments" class="form-control" rows="5" placeholder="Enter detailed academic feedback, required methodology corrections, or approval remarks..."></textarea>
                <p class="form-hint">Comments are mandatory when requesting corrections or rejecting a proposal.</p>
              </div>
              <div style="display: flex; align-items: center; gap: 12px; flex-wrap: wrap;">
                ${proposal.status !== 'Under Review' ? '<button type="submit" name="decision" value="under_review" class="btn btn-outline"><i class="fa-solid fa-magnifying-glass" aria-hidden="true"></i><span>Mark Under Review</span></button>' : ''}
                <button type="submit" name="decision" value="approve" class="btn btn-success"><i class="fa-solid fa-circle-check" aria-hidden="true"></i><span>Approve Proposal</span></button>
                <button type="submit" name="decision" value="request_correction" class="btn btn-warning"><i class="fa-solid fa-rotate-left" aria-hidden="true"></i><span>Request Correction</span></button>
                <button type="submit" name="decision" value="reject" class="btn btn-danger"><i class="fa-solid fa-circle-xmark" aria-hidden="true"></i><span>Reject Proposal</span></button>
              </div>
            </form>
          </div>
        </section>`
      : ''
  }

  <div class="dashboard-grid-equal">
    <section class="panel-card">
      <div class="panel-header"><h3 class="panel-title">Document Versions (${versions.length})</h3></div>
      <div class="panel-body"><ul class="timeline-list">
        ${versions.map((v) => `<li class="timeline-item"><div class="timeline-head"><span class="timeline-actor">Version ${v.version_number} — ${v.version_number === 1 ? 'Initial Submission' : 'Correction ' + (v.version_number - 1)}</span><a href="/download.php?version_id=${v.version_id}" class="btn btn-outline btn-sm"><i class="fa-solid fa-download" aria-hidden="true"></i> Download</a></div><span class="timeline-date">Uploaded ${escapeHtml(formatDateTime(v.uploaded_at))}</span></li>`).join('')}
      </ul></div>
    </section>

    <section class="panel-card">
      <div class="panel-header"><h3 class="panel-title">Previous Review Comments</h3></div>
      <div class="panel-body">
        ${reviews.length === 0 ? '<p style="color: var(--text-muted); margin: 0;">No prior review remarks recorded for this proposal.</p>' : `<ul class="timeline-list">${reviews.map((r) => `<li class="timeline-item"><div class="timeline-head"><span class="timeline-actor">${escapeHtml(r.supervisor_name)}</span>${renderStatusBadge(r.decision)}</div><p class="timeline-body" style="margin-bottom: 6px;">${escapeHtml(r.comments)}</p><span class="timeline-date">${escapeHtml(formatDateTime(r.reviewed_at))}</span></li>`).join('')}</ul>`}
      </div>
    </section>
  </div>`;
}

export function renderSupervisorHistory(user: DbUser): string {
  const reviews = db
    .prepare(
      `SELECT r.*, p.title AS proposal_title, s.full_name AS student_name, s.registration_number
       FROM reviews r
       INNER JOIN proposals p ON p.proposal_id = r.proposal_id
       INNER JOIN users s ON s.user_id = p.student_id
       WHERE r.supervisor_id = ?
       ORDER BY r.reviewed_at DESC`,
    )
    .all(user.user_id) as Array<{
    proposal_id: number;
    proposal_title: string;
    student_name: string;
    registration_number: string | null;
    decision: string;
    comments: string;
    reviewed_at: string;
  }>;

  return `
  <section class="panel-card">
    <div class="panel-header"><h2 class="panel-title">Recorded Review Decisions (${reviews.length})</h2></div>
    ${
      reviews.length === 0
        ? `<div class="empty-state"><i class="fa-solid fa-clock-rotate-left" aria-hidden="true"></i><h3>No Review History Yet</h3><p>Your recorded approvals, correction requests, and rejections will appear here.</p></div>`
        : `<div class="table-responsive"><table class="data-table">
            <thead><tr><th>Proposal Title</th><th>Student</th><th>Decision</th><th>Comments</th><th>Reviewed At</th><th>Action</th></tr></thead>
            <tbody>
              ${reviews
                .map(
                  (r) => `<tr>
                  <td class="cell-primary">${escapeHtml(r.proposal_title)}</td>
                  <td><div>${escapeHtml(r.student_name)}</div><div class="cell-secondary tabular-nums">${escapeHtml(r.registration_number ?? '—')}</div></td>
                  <td>${renderStatusBadge(r.decision)}</td>
                  <td style="max-width: 320px;">${escapeHtml(r.comments)}</td>
                  <td class="tabular-nums">${escapeHtml(formatDateTime(r.reviewed_at))}</td>
                  <td><a href="/supervisor/review-proposal.php?id=${r.proposal_id}" class="btn btn-outline btn-sm">Open</a></td>
                </tr>`,
                )
                .join('')}
            </tbody>
          </table></div>`
    }
  </section>`;
}
