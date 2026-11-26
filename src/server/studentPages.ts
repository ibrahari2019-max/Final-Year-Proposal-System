import { db, getAssignedSupervisorForStudent, type DbUser } from './db.ts';
import { escapeHtml, formatDateTime, renderStatusBadge } from './templates.ts';
import {
  NILEST_DEPARTMENTS,
  PROPOSAL_STATUSES,
  calculatePagination,
  isValidProposalStatus,
} from '../lib/proposalLogic.ts';

export function renderStudentDashboard(user: DbUser, csrfToken: string): string {
  const assignedSupervisor = getAssignedSupervisorForStudent(user.user_id);

  let total = 0;
  let pending = 0;
  let approved = 0;
  let revision = 0;
  const rows = db.prepare('SELECT status, COUNT(*) AS cnt FROM proposals WHERE student_id = ? GROUP BY status').all(user.user_id) as Array<{ status: string; cnt: number }>;
  for (const r of rows) {
    total += r.cnt;
    if (['Pending Review', 'Under Review', 'Resubmitted'].includes(r.status)) pending += r.cnt;
    else if (r.status === 'Approved') approved += r.cnt;
    else if (r.status === 'Revision Required') revision += r.cnt;
  }

  const recentProposals = db
    .prepare(
      `SELECT p.*, (SELECT COUNT(*) FROM proposal_versions pv WHERE pv.proposal_id = p.proposal_id) AS version_count
       FROM proposals p WHERE p.student_id = ? ORDER BY p.updated_at DESC LIMIT 6`,
    )
    .all(user.user_id) as Array<{
    proposal_id: number;
    title: string;
    department: string;
    status: string;
    updated_at: string;
    version_count: number;
  }>;

  const notifications = db
    .prepare('SELECT * FROM notifications WHERE user_id = ? ORDER BY created_at DESC, notification_id DESC LIMIT 6')
    .all(user.user_id) as Array<{ notification_id: number; message: string; is_read: number; created_at: string }>;

  return `
  <section class="welcome-banner">
    <div>
      <h2>Welcome, ${escapeHtml(user.full_name)}</h2>
      <p>Reg. No: <strong class="tabular-nums">${escapeHtml(user.registration_number ?? '—')}</strong> &middot; Department: <strong>${escapeHtml(user.department)}</strong></p>
    </div>
    <a href="/student/submit-proposal.php" class="btn btn-primary"><i class="fa-solid fa-file-circle-plus" aria-hidden="true"></i><span>Submit New Proposal</span></a>
  </section>

  <section class="panel-card">
    <div class="panel-header"><h3 class="panel-title">Assigned Project Supervisor</h3></div>
    <div class="panel-body">
      ${
        assignedSupervisor
          ? `<div style="display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 16px;">
              <div>
                <div style="font-size: 1.05rem; font-weight: 600; color: var(--navy-900);">${escapeHtml(assignedSupervisor.full_name)}</div>
                <div style="font-size: 0.88rem; color: var(--text-secondary);">${escapeHtml(assignedSupervisor.department)} &middot; ${escapeHtml(assignedSupervisor.email)}</div>
              </div>
              <span class="status-badge status-active"><i class="fa-solid fa-user-check" aria-hidden="true"></i><span>Supervisor Assigned</span></span>
            </div>`
          : `<div style="display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 12px;">
              <p style="margin: 0; color: var(--text-secondary);">No project supervisor has been assigned to your account yet. You may still prepare or submit a proposal; an administrator will assign your supervisor.</p>
              <span class="status-badge status-draft"><span>Awaiting Assignment</span></span>
            </div>`
      }
    </div>
  </section>

  <section class="stats-grid" aria-label="Student Proposal Statistics">
    <div class="stat-card"><div><p class="stat-label">Total Proposals Submitted</p><p class="stat-value">${total}</p></div><div class="stat-icon navy"><i class="fa-solid fa-folder-open" aria-hidden="true"></i></div></div>
    <div class="stat-card"><div><p class="stat-label">Pending Proposals</p><p class="stat-value">${pending}</p></div><div class="stat-icon orange"><i class="fa-solid fa-clock" aria-hidden="true"></i></div></div>
    <div class="stat-card"><div><p class="stat-label">Approved Proposals</p><p class="stat-value">${approved}</p></div><div class="stat-icon green"><i class="fa-solid fa-circle-check" aria-hidden="true"></i></div></div>
    <div class="stat-card"><div><p class="stat-label">Requiring Corrections</p><p class="stat-value">${revision}</p></div><div class="stat-icon purple"><i class="fa-solid fa-rotate-left" aria-hidden="true"></i></div></div>
  </section>

  <div class="dashboard-grid-2">
    <section class="panel-card">
      <div class="panel-header"><h3 class="panel-title">Recent Proposal Activities</h3><a href="/student/my-proposals.php" class="btn btn-outline btn-sm">View All</a></div>
      ${
        recentProposals.length === 0
          ? `<div class="empty-state"><i class="fa-solid fa-file-circle-plus" aria-hidden="true"></i><h3>No Proposals Yet</h3><p>Submit your project proposal to begin supervisor review.</p><a href="/student/submit-proposal.php" class="btn btn-primary btn-sm">Submit New Proposal</a></div>`
          : `<div class="table-responsive"><table class="data-table">
              <thead><tr><th>Title</th><th>Version</th><th>Status</th><th>Updated</th><th>Action</th></tr></thead>
              <tbody>
                ${recentProposals
                  .map(
                    (p) => `<tr>
                    <td><div class="cell-primary">${escapeHtml(p.title)}</div><div class="cell-secondary">${escapeHtml(p.department)}</div></td>
                    <td class="tabular-nums">v${p.version_count}</td>
                    <td>${renderStatusBadge(p.status)}</td>
                    <td class="tabular-nums">${escapeHtml(formatDateTime(p.updated_at))}</td>
                    <td><div class="table-actions">
                      <a href="/student/proposal-details.php?id=${p.proposal_id}" class="btn btn-outline btn-sm">View</a>
                      ${p.status === 'Revision Required' ? `<a href="/student/revision.php?id=${p.proposal_id}" class="btn btn-warning btn-sm">Revise</a>` : ''}
                    </div></td>
                  </tr>`,
                  )
                  .join('')}
              </tbody>
            </table></div>`
      }
    </section>

    <section class="panel-card">
      <div class="panel-header"><h3 class="panel-title">Notifications</h3><a href="/student/notifications.php" class="btn btn-outline btn-sm">View All</a></div>
      ${
        notifications.length === 0
          ? `<div class="empty-state"><i class="fa-regular fa-bell" aria-hidden="true"></i><h3>No Notifications</h3><p>Updates on your proposals will appear here.</p></div>`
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

export function renderStudentSubmitProposal(user: DbUser, csrfToken: string): string {
  const assignedSupervisor = getAssignedSupervisorForStudent(user.user_id);
  const deptOptions = NILEST_DEPARTMENTS.map(
    (d) => `<option value="${escapeHtml(d)}" ${user.department === d ? 'selected' : ''}>${escapeHtml(d)}</option>`,
  ).join('');

  return `
  <section class="panel-card" style="max-width: 860px;">
    <div class="panel-header"><h2 class="panel-title">Project Proposal Submission Form</h2></div>
    <div class="panel-body">
      <form method="POST" action="/actions/submit-proposal.php" enctype="multipart/form-data">
        <input type="hidden" name="csrf_token" value="${escapeHtml(csrfToken)}">

        <div class="form-group">
          <label for="title" class="form-label">Project Title <span class="required-mark">*</span></label>
          <input type="text" id="title" name="title" class="form-control" required maxlength="255" placeholder="Enter your full approved or proposed project title">
        </div>

        <div class="dashboard-grid-equal" style="margin-bottom: 0;">
          <div class="form-group">
            <label for="department" class="form-label">Department <span class="required-mark">*</span></label>
            <select id="department" name="department" class="form-control" required>${deptOptions}</select>
          </div>
          <div class="form-group">
            <label for="assigned_supervisor" class="form-label">Assigned Supervisor</label>
            <input type="text" id="assigned_supervisor" class="form-control" readonly value="${escapeHtml(assignedSupervisor ? `${assignedSupervisor.full_name} (${assignedSupervisor.department})` : 'Not yet assigned by Administrator')}">
          </div>
        </div>

        <div class="form-group">
          <label for="abstract" class="form-label">Project Abstract / Summary <span class="required-mark">*</span></label>
          <textarea id="abstract" name="abstract" class="form-control" rows="7" required placeholder="Provide a clear summary of your research problem, objectives, methodology, and expected outcomes..."></textarea>
        </div>

        <div class="form-group">
          <label for="document" class="form-label">Upload Proposal Document (PDF, DOC, DOCX — Max 10MB) <span class="required-mark">*</span></label>
          <input type="file" id="document" name="document" class="form-control" accept=".pdf,.doc,.docx" data-max-mb="10" required>
          <p class="form-hint">Supported formats: PDF, DOC, DOCX. Maximum allowed file size is 10MB.</p>
        </div>

        <div style="display: flex; align-items: center; gap: 12px; flex-wrap: wrap; margin-top: 24px;">
          <button type="submit" name="submit_mode" value="submit" class="btn btn-primary"><i class="fa-solid fa-paper-plane" aria-hidden="true"></i><span>Submit Proposal for Review</span></button>
          <button type="submit" name="submit_mode" value="draft" class="btn btn-outline"><i class="fa-regular fa-floppy-disk" aria-hidden="true"></i><span>Save as Draft</span></button>
          <a href="/student/dashboard.php" class="btn btn-outline">Cancel</a>
        </div>
      </form>
    </div>
  </section>`;
}

export function renderStudentMyProposals(user: DbUser, query: Record<string, string>): string {
  const search = (query.q ?? '').trim();
  const statusFilter = (query.status ?? '').trim();
  const reqPage = Number(query.page ?? 1);

  const where = ['p.student_id = ?'];
  const params: Array<string | number> = [user.user_id];
  if (search) {
    where.push('(p.title LIKE ? OR p.department LIKE ?)');
    const like = `%${search}%`;
    params.push(like, like);
  }
  if (isValidProposalStatus(statusFilter)) {
    where.push('p.status = ?');
    params.push(statusFilter);
  }
  const whereSql = where.join(' AND ');
  const total = (db.prepare(`SELECT COUNT(*) AS c FROM proposals p WHERE ${whereSql}`).get(...params) as { c: number }).c;
  const pag = calculatePagination(total, reqPage, 10);

  const proposals = db
    .prepare(
      `SELECT p.*, sup.full_name AS supervisor_name,
              (SELECT COUNT(*) FROM proposal_versions pv WHERE pv.proposal_id = p.proposal_id) AS version_count
       FROM proposals p
       LEFT JOIN users sup ON sup.user_id = p.supervisor_id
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
    supervisor_name: string | null;
    version_count: number;
  }>;

  return `
  <section class="panel-card">
    <div class="panel-header">
      <h2 class="panel-title">Submitted &amp; Draft Proposals (${total})</h2>
      <a href="/student/submit-proposal.php" class="btn btn-primary btn-sm"><i class="fa-solid fa-file-circle-plus" aria-hidden="true"></i><span>Submit New Proposal</span></a>
    </div>
    <form method="GET" action="/student/my-proposals.php" class="filter-bar">
      <div class="filter-field"><label for="q">Search Title or Department</label><input type="text" id="q" name="q" class="form-control" value="${escapeHtml(search)}" placeholder="Search your proposals..."></div>
      <div class="filter-field"><label for="status">Status</label><select id="status" name="status" class="form-control"><option value="">All Statuses</option>${PROPOSAL_STATUSES.map((st) => `<option value="${escapeHtml(st)}" ${statusFilter === st ? 'selected' : ''}>${escapeHtml(st)}</option>`).join('')}</select></div>
      <button type="submit" class="btn btn-navy btn-sm">Filter</button>
      <a href="/student/my-proposals.php" class="btn btn-outline btn-sm">Reset</a>
    </form>
    ${
      proposals.length === 0
        ? `<div class="empty-state"><i class="fa-regular fa-folder-open" aria-hidden="true"></i><h3>No Proposals Found</h3><p>You have not submitted any proposals matching your filter.</p><a href="/student/submit-proposal.php" class="btn btn-primary btn-sm">Submit New Proposal</a></div>`
        : `<div class="table-responsive"><table class="data-table">
            <thead><tr><th>Project Title</th><th>Supervisor</th><th>Version</th><th>Status</th><th>Submitted</th><th>Actions</th></tr></thead>
            <tbody>
              ${proposals
                .map(
                  (p) => `<tr>
                  <td><div class="cell-primary">${escapeHtml(p.title)}</div><div class="cell-secondary">${escapeHtml(p.department)}</div></td>
                  <td>${escapeHtml(p.supervisor_name ?? 'Awaiting Assignment')}</td>
                  <td class="tabular-nums">v${p.version_count}</td>
                  <td>${renderStatusBadge(p.status)}</td>
                  <td class="tabular-nums">${escapeHtml(formatDateTime(p.submitted_at ?? p.updated_at))}</td>
                  <td><div class="table-actions">
                    <a href="/student/proposal-details.php?id=${p.proposal_id}" class="btn btn-outline btn-sm">Details</a>
                    <a href="/download.php?proposal_id=${p.proposal_id}" class="btn btn-navy btn-sm">Download</a>
                    ${['Revision Required', 'Draft'].includes(p.status) ? `<a href="/student/revision.php?id=${p.proposal_id}" class="btn btn-warning btn-sm">${p.status === 'Draft' ? 'Submit' : 'Upload Revision'}</a>` : ''}
                  </div></td>
                </tr>`,
                )
                .join('')}
            </tbody>
          </table></div>`
    }
  </section>`;
}

export function renderStudentProposalDetails(user: DbUser, proposalId: number): string | null {
  const proposal = db
    .prepare('SELECT p.*, sup.full_name AS supervisor_name FROM proposals p LEFT JOIN users sup ON sup.user_id = p.supervisor_id WHERE p.proposal_id = ? AND p.student_id = ? LIMIT 1')
    .get(proposalId, user.user_id) as {
    proposal_id: number;
    title: string;
    abstract: string;
    department: string;
    status: string;
    submitted_at: string | null;
    supervisor_name: string | null;
  } | undefined;
  if (!proposal) return null;

  const versions = db
    .prepare('SELECT pv.*, u.full_name AS uploader_name FROM proposal_versions pv INNER JOIN users u ON u.user_id = pv.uploaded_by WHERE pv.proposal_id = ? ORDER BY pv.version_number DESC')
    .all(proposalId) as Array<{ version_id: number; version_number: number; uploaded_at: string }>;

  const reviews = db
    .prepare('SELECT r.*, u.full_name AS supervisor_name FROM reviews r INNER JOIN users u ON u.user_id = r.supervisor_id WHERE r.proposal_id = ? ORDER BY r.reviewed_at DESC')
    .all(proposalId) as Array<{ supervisor_name: string; decision: string; comments: string; reviewed_at: string }>;

  const history = db
    .prepare('SELECT h.*, u.full_name AS changed_by_name FROM proposal_status_history h INNER JOIN users u ON u.user_id = h.changed_by WHERE h.proposal_id = ? ORDER BY h.changed_at DESC, h.history_id DESC')
    .all(proposalId) as Array<{ previous_status: string | null; new_status: string; changed_by_name: string; remarks: string | null; changed_at: string }>;

  return `
  <div style="margin-bottom: 16px; display: flex; gap: 10px; flex-wrap: wrap;">
    <a href="/student/my-proposals.php" class="btn btn-outline btn-sm"><i class="fa-solid fa-arrow-left" aria-hidden="true"></i> Back to My Proposals</a>
    ${['Revision Required', 'Draft'].includes(proposal.status) ? `<a href="/student/revision.php?id=${proposal.proposal_id}" class="btn btn-warning btn-sm"><i class="fa-solid fa-upload" aria-hidden="true"></i><span>${proposal.status === 'Draft' ? 'Finalize & Submit Draft' : 'Upload Revised Proposal'}</span></a>` : ''}
  </div>

  <section class="panel-card">
    <div class="panel-header">
      <h2 class="panel-title">${escapeHtml(proposal.title)}</h2>
      <div style="display: flex; align-items: center; gap: 10px;">
        ${renderStatusBadge(proposal.status)}
        <a href="/download.php?proposal_id=${proposal.proposal_id}" class="btn btn-navy btn-sm"><i class="fa-solid fa-download" aria-hidden="true"></i> Download Current</a>
      </div>
    </div>
    <div class="panel-body">
      <div class="detail-meta-grid">
        <div class="detail-meta-item"><label>Department</label><div class="value">${escapeHtml(proposal.department)}</div></div>
        <div class="detail-meta-item"><label>Assigned Supervisor</label><div class="value">${escapeHtml(proposal.supervisor_name ?? 'Awaiting Assignment')}</div></div>
        <div class="detail-meta-item"><label>Submission Date</label><div class="value tabular-nums">${escapeHtml(formatDateTime(proposal.submitted_at))}</div></div>
      </div>
      <h3 style="font-size: 0.95rem; font-weight: 600; color: var(--navy-900); margin: 0 0 10px;">Project Abstract</h3>
      <div class="abstract-box">${escapeHtml(proposal.abstract)}</div>
    </div>
  </section>

  <div class="dashboard-grid-equal">
    <section class="panel-card">
      <div class="panel-header"><h3 class="panel-title">Supervisor Feedback &amp; Decisions</h3></div>
      <div class="panel-body">
        ${reviews.length === 0 ? '<p style="color: var(--text-muted); margin: 0;">No supervisor comments or decisions have been recorded yet.</p>' : `<ul class="timeline-list">${reviews.map((r) => `<li class="timeline-item"><div class="timeline-head"><span class="timeline-actor">${escapeHtml(r.supervisor_name)}</span>${renderStatusBadge(r.decision)}</div><p class="timeline-body" style="margin-bottom: 6px;">${escapeHtml(r.comments)}</p><span class="timeline-date">${escapeHtml(formatDateTime(r.reviewed_at))}</span></li>`).join('')}</ul>`}
      </div>
    </section>

    <section class="panel-card">
      <div class="panel-header"><h3 class="panel-title">Document Versions (${versions.length})</h3></div>
      <div class="panel-body"><ul class="timeline-list">
        ${versions.map((v) => `<li class="timeline-item"><div class="timeline-head"><span class="timeline-actor">Version ${v.version_number} — ${v.version_number === 1 ? 'Initial Submission' : 'Correction ' + (v.version_number - 1)}</span><a href="/download.php?version_id=${v.version_id}" class="btn btn-outline btn-sm"><i class="fa-solid fa-download" aria-hidden="true"></i> Download</a></div><span class="timeline-date">${escapeHtml(formatDateTime(v.uploaded_at))}</span></li>`).join('')}
      </ul></div>
    </section>
  </div>

  <section class="panel-card">
    <div class="panel-header"><h3 class="panel-title">Submission &amp; Status History</h3></div>
    <div class="panel-body"><ul class="timeline-list">
      ${history.map((h) => `<li class="timeline-item"><div class="timeline-head"><span class="timeline-actor">${h.previous_status ? escapeHtml(h.previous_status) + ' &rarr; ' : ''}${escapeHtml(h.new_status)}</span><span class="timeline-date">${escapeHtml(formatDateTime(h.changed_at))}</span></div><p class="timeline-body">By ${escapeHtml(h.changed_by_name)}${h.remarks ? ' — ' + escapeHtml(h.remarks) : ''}</p></li>`).join('')}
    </ul></div>
  </section>`;
}

export function renderStudentRevisionPage(user: DbUser, proposalId: number, csrfToken: string): { html?: string; redirect?: string } {
  const proposal = db.prepare('SELECT * FROM proposals WHERE proposal_id = ? AND student_id = ? LIMIT 1').get(proposalId, user.user_id) as {
    proposal_id: number;
    title: string;
    abstract: string;
    status: string;
  } | undefined;
  if (!proposal) return { redirect: '/student/my-proposals.php' };
  if (!['Revision Required', 'Draft'].includes(proposal.status)) {
    return { redirect: `/student/proposal-details.php?id=${proposalId}` };
  }

  const reviews = db
    .prepare('SELECT r.*, u.full_name AS supervisor_name FROM reviews r INNER JOIN users u ON u.user_id = r.supervisor_id WHERE r.proposal_id = ? ORDER BY r.reviewed_at DESC LIMIT 3')
    .all(proposalId) as Array<{ supervisor_name: string; decision: string; comments: string }>;

  return {
    html: `
    <div style="margin-bottom: 16px;"><a href="/student/proposal-details.php?id=${proposal.proposal_id}" class="btn btn-outline btn-sm"><i class="fa-solid fa-arrow-left" aria-hidden="true"></i> Back to Proposal Details</a></div>
    ${
      reviews.length > 0
        ? `<section class="panel-card" style="max-width: 860px;">
            <div class="panel-header"><h2 class="panel-title">Supervisor Feedback to Address</h2></div>
            <div class="panel-body"><ul class="timeline-list">${reviews.map((r) => `<li class="timeline-item"><div class="timeline-head"><span class="timeline-actor">${escapeHtml(r.supervisor_name)}</span>${renderStatusBadge(r.decision)}</div><p class="timeline-body">${escapeHtml(r.comments)}</p></li>`).join('')}</ul></div>
          </section>`
        : ''
    }
    <section class="panel-card" style="max-width: 860px;">
      <div class="panel-header"><h2 class="panel-title">Submit Corrected Document</h2>${renderStatusBadge(proposal.status)}</div>
      <div class="panel-body">
        <form method="POST" action="/actions/upload-revision.php" enctype="multipart/form-data">
          <input type="hidden" name="csrf_token" value="${escapeHtml(csrfToken)}">
          <input type="hidden" name="proposal_id" value="${proposal.proposal_id}">
          <div class="form-group"><label for="title" class="form-label">Project Title <span class="required-mark">*</span></label><input type="text" id="title" name="title" class="form-control" required value="${escapeHtml(proposal.title)}"></div>
          <div class="form-group"><label for="abstract" class="form-label">Updated Abstract <span class="required-mark">*</span></label><textarea id="abstract" name="abstract" class="form-control" rows="6" required>${escapeHtml(proposal.abstract)}</textarea></div>
          <div class="form-group"><label for="revision_notes" class="form-label">Summary of Corrections Made</label><input type="text" id="revision_notes" name="revision_notes" class="form-control" placeholder="Briefly describe the changes made in this revision"></div>
          <div class="form-group"><label for="document" class="form-label">Upload Revised Document (PDF, DOC, DOCX — Max 10MB) <span class="required-mark">*</span></label><input type="file" id="document" name="document" class="form-control" accept=".pdf,.doc,.docx" data-max-mb="10" required><p class="form-hint">Previous uploaded versions are automatically preserved in the proposal archive.</p></div>
          <button type="submit" class="btn btn-primary"><i class="fa-solid fa-cloud-arrow-up" aria-hidden="true"></i><span>Upload Revised Version &amp; Resubmit</span></button>
        </form>
      </div>
    </section>`,
  };
}

export function renderNotificationsPage(user: DbUser, csrfToken: string, detailBaseUrl: string): string {
  const notifications = db
    .prepare('SELECT * FROM notifications WHERE user_id = ? ORDER BY created_at DESC, notification_id DESC LIMIT 100')
    .all(user.user_id) as Array<{ notification_id: number; proposal_id: number | null; message: string; is_read: number; created_at: string }>;

  return `
  <section class="panel-card">
    <div class="panel-header">
      <h2 class="panel-title">Notifications</h2>
      ${notifications.length > 0 ? `<button type="button" id="markAllReadBtn" class="btn btn-outline btn-sm" data-csrf="${escapeHtml(csrfToken)}" data-endpoint="/actions/mark-notification-read.php">Mark All as Read</button>` : ''}
    </div>
    ${
      notifications.length === 0
        ? `<div class="empty-state"><i class="fa-regular fa-bell" aria-hidden="true"></i><h3>No Notifications</h3><p>System activity notifications will appear here.</p></div>`
        : `<ul class="notification-list">${notifications
            .map(
              (n) => `<li class="notification-item ${n.is_read === 0 ? 'is-unread' : ''}">
                <div>
                  <p class="notification-msg">${escapeHtml(n.message)}</p>
                  <div class="notification-time">${escapeHtml(formatDateTime(n.created_at))}${n.proposal_id ? ` &middot; <a href="${detailBaseUrl}${n.proposal_id}">Open Proposal</a>` : ''}</div>
                </div>
                ${n.is_read === 0 ? `<button type="button" class="btn btn-outline btn-sm js-mark-read" data-notification-id="${n.notification_id}" data-csrf="${escapeHtml(csrfToken)}" data-endpoint="/actions/mark-notification-read.php">Mark Read</button>` : ''}
              </li>`,
            )
            .join('')}</ul>`
    }
  </section>`;
}
