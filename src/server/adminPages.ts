import { db, type DbUser } from './db.ts';
import { escapeHtml, formatDateTime, renderStatusBadge } from './templates.ts';
import {
  NILEST_DEPARTMENTS,
  PROPOSAL_STATUSES,
  buildReportSummary,
  calculatePagination,
  isValidProposalStatus,
  type ProposalStatus,
} from '../lib/proposalLogic.ts';

export function renderAdminDashboard(user: DbUser, csrfToken: string): string {
  const totalStudents = (db.prepare("SELECT COUNT(*) AS c FROM users WHERE role = 'student'").get() as { c: number }).c;
  const totalSupervisors = (db.prepare("SELECT COUNT(*) AS c FROM users WHERE role = 'supervisor'").get() as { c: number }).c;
  const totalProposals = (db.prepare('SELECT COUNT(*) AS c FROM proposals').get() as { c: number }).c;

  const statusCounts: Record<ProposalStatus, number> = {
    Draft: 0,
    'Pending Review': 0,
    'Under Review': 0,
    'Revision Required': 0,
    Resubmitted: 0,
    Approved: 0,
    Rejected: 0,
  };
  const stRows = db.prepare('SELECT status, COUNT(*) AS cnt FROM proposals GROUP BY status').all() as Array<{
    status: string;
    cnt: number;
  }>;
  for (const r of stRows) {
    if (isValidProposalStatus(r.status)) statusCounts[r.status] = r.cnt;
  }

  const pendingProposals = statusCounts['Pending Review'] + statusCounts.Resubmitted;
  const underReview = statusCounts['Under Review'];
  const approved = statusCounts.Approved;
  const rejected = statusCounts.Rejected;
  const revision = statusCounts['Revision Required'];

  const deptRows = db.prepare('SELECT department, COUNT(*) AS cnt FROM proposals GROUP BY department ORDER BY cnt DESC LIMIT 6').all() as Array<{
    department: string;
    cnt: number;
  }>;

  const recentProposals = db
    .prepare(
      `SELECT p.proposal_id, p.title, p.department, p.status, p.updated_at,
              s.full_name AS student_name, s.registration_number, sup.full_name AS supervisor_name
       FROM proposals p
       INNER JOIN users s ON s.user_id = p.student_id
       LEFT JOIN users sup ON sup.user_id = p.supervisor_id
       ORDER BY p.updated_at DESC
       LIMIT 8`,
    )
    .all() as Array<{
    proposal_id: number;
    title: string;
    department: string;
    status: string;
    updated_at: string;
    student_name: string;
    registration_number: string | null;
    supervisor_name: string | null;
  }>;

  const notifications = db
    .prepare('SELECT * FROM notifications WHERE user_id = ? ORDER BY created_at DESC, notification_id DESC LIMIT 8')
    .all(user.user_id) as Array<{ notification_id: number; message: string; is_read: number; created_at: string }>;

  const chartItems = [
    { label: 'Pending Review', count: statusCounts['Pending Review'], color: 'orange' },
    { label: 'Under Review', count: statusCounts['Under Review'], color: '' },
    { label: 'Revision Required', count: statusCounts['Revision Required'], color: 'purple' },
    { label: 'Resubmitted', count: statusCounts.Resubmitted, color: 'teal' },
    { label: 'Approved', count: statusCounts.Approved, color: 'green' },
    { label: 'Rejected', count: statusCounts.Rejected, color: 'red' },
    { label: 'Draft', count: statusCounts.Draft, color: 'grey' },
  ];

  return `
  <section class="welcome-banner">
    <div>
      <h2>Welcome, ${escapeHtml(user.full_name)}</h2>
      <p>Institutional overview of student registrations, supervisor assignments, and project proposal progress across NILEST, Zaria.</p>
    </div>
    <div style="display: flex; gap: 10px; flex-wrap: wrap;">
      <a href="/admin/students.php" class="btn btn-outline btn-sm"><i class="fa-solid fa-user-plus" aria-hidden="true"></i> Register Student</a>
      <a href="/admin/assign-supervisor.php" class="btn btn-outline btn-sm"><i class="fa-solid fa-link" aria-hidden="true"></i> Assign Supervisor</a>
      <a href="/admin/reports.php" class="btn btn-primary btn-sm"><i class="fa-solid fa-file-contract" aria-hidden="true"></i> Generate Report</a>
    </div>
  </section>

  <section class="stats-grid" aria-label="Dashboard Statistics">
    <div class="stat-card"><div><p class="stat-label">Total Students</p><p class="stat-value">${totalStudents}</p></div><div class="stat-icon navy"><i class="fa-solid fa-user-graduate" aria-hidden="true"></i></div></div>
    <div class="stat-card"><div><p class="stat-label">Total Supervisors</p><p class="stat-value">${totalSupervisors}</p></div><div class="stat-icon"><i class="fa-solid fa-chalkboard-user" aria-hidden="true"></i></div></div>
    <div class="stat-card"><div><p class="stat-label">Total Proposals</p><p class="stat-value">${totalProposals}</p></div><div class="stat-icon navy"><i class="fa-solid fa-folder-open" aria-hidden="true"></i></div></div>
    <div class="stat-card"><div><p class="stat-label">Pending Proposals</p><p class="stat-value">${pendingProposals}</p></div><div class="stat-icon orange"><i class="fa-solid fa-clock" aria-hidden="true"></i></div></div>
    <div class="stat-card"><div><p class="stat-label">Under Review</p><p class="stat-value">${underReview}</p></div><div class="stat-icon"><i class="fa-solid fa-magnifying-glass" aria-hidden="true"></i></div></div>
    <div class="stat-card"><div><p class="stat-label">Approved Proposals</p><p class="stat-value">${approved}</p></div><div class="stat-icon green"><i class="fa-solid fa-circle-check" aria-hidden="true"></i></div></div>
    <div class="stat-card"><div><p class="stat-label">Rejected Proposals</p><p class="stat-value">${rejected}</p></div><div class="stat-icon red"><i class="fa-solid fa-circle-xmark" aria-hidden="true"></i></div></div>
    <div class="stat-card"><div><p class="stat-label">Awaiting Correction</p><p class="stat-value">${revision}</p></div><div class="stat-icon purple"><i class="fa-solid fa-rotate-left" aria-hidden="true"></i></div></div>
  </section>

  <div class="dashboard-grid-equal">
    <section class="panel-card">
      <div class="panel-header">
        <h3 class="panel-title">Proposal Status Distribution</h3>
        <span class="tabular-nums" style="font-size: 0.82rem; color: var(--text-muted);">${totalProposals} total</span>
      </div>
      <div class="panel-body">
        <div class="chart-bars">
          ${chartItems
            .map((item) => {
              const pct = totalProposals > 0 ? Number(((item.count / totalProposals) * 100).toFixed(1)) : 0;
              return `<div class="chart-row">
                <div class="chart-row-head"><span class="chart-row-label">${escapeHtml(item.label)}</span><span class="chart-row-value">${item.count} (${pct}%)</span></div>
                <div class="chart-track"><div class="chart-fill ${item.color}" data-percent="${pct}" style="width: 0%;"></div></div>
              </div>`;
            })
            .join('')}
        </div>
      </div>
    </section>

    <section class="panel-card">
      <div class="panel-header">
        <h3 class="panel-title">Proposals by Department</h3>
        <a href="/admin/reports.php" style="font-size: 0.84rem; font-weight: 500;">Full Report</a>
      </div>
      <div class="panel-body">
        ${
          deptRows.length === 0
            ? '<div class="empty-state" style="padding: 24px 0;"><p style="margin: 0;">No departmental proposals recorded yet.</p></div>'
            : `<div class="chart-bars">${deptRows
                .map((d) => {
                  const pct = totalProposals > 0 ? Number(((d.cnt / totalProposals) * 100).toFixed(1)) : 0;
                  return `<div class="chart-row">
                    <div class="chart-row-head"><span class="chart-row-label">${escapeHtml(d.department)}</span><span class="chart-row-value">${d.cnt}</span></div>
                    <div class="chart-track"><div class="chart-fill navy" data-percent="${pct}" style="width: 0%;"></div></div>
                  </div>`;
                })
                .join('')}</div>`
        }
      </div>
    </section>
  </div>

  <div class="dashboard-grid-2">
    <section class="panel-card">
      <div class="panel-header">
        <h3 class="panel-title">Recent Proposal Activity</h3>
        <a href="/admin/proposals.php" class="btn btn-outline btn-sm">View All Proposals</a>
      </div>
      ${
        recentProposals.length === 0
          ? `<div class="empty-state"><i class="fa-regular fa-folder-open" aria-hidden="true"></i><h3>No Proposals Submitted Yet</h3><p>Submitted student proposals will appear here for institutional tracking.</p></div>`
          : `<div class="table-responsive"><table class="data-table">
              <thead><tr><th>Proposal</th><th>Student</th><th>Supervisor</th><th>Status</th><th>Updated</th><th>Action</th></tr></thead>
              <tbody>
                ${recentProposals
                  .map(
                    (p) => `<tr>
                    <td><div class="cell-primary">${escapeHtml(p.title)}</div><div class="cell-secondary">${escapeHtml(p.department)}</div></td>
                    <td><div>${escapeHtml(p.student_name)}</div><div class="cell-secondary tabular-nums">${escapeHtml(p.registration_number ?? '—')}</div></td>
                    <td>${escapeHtml(p.supervisor_name ?? 'Unassigned')}</td>
                    <td>${renderStatusBadge(p.status)}</td>
                    <td class="tabular-nums">${escapeHtml(formatDateTime(p.updated_at))}</td>
                    <td><a href="/admin/proposal-details.php?id=${p.proposal_id}" class="btn btn-outline btn-sm">Details</a></td>
                  </tr>`,
                  )
                  .join('')}
              </tbody>
            </table></div>`
      }
    </section>

    <section class="panel-card" id="notifications">
      <div class="panel-header">
        <h3 class="panel-title">System Notifications</h3>
        ${notifications.length > 0 ? `<button type="button" id="markAllReadBtn" class="btn btn-outline btn-sm" data-csrf="${escapeHtml(csrfToken)}" data-endpoint="/actions/mark-notification-read.php">Mark All Read</button>` : ''}
      </div>
      ${
        notifications.length === 0
          ? `<div class="empty-state"><i class="fa-regular fa-bell" aria-hidden="true"></i><h3>No Notifications</h3><p>System activity alerts will appear here.</p></div>`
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

export function renderAdminStudents(query: Record<string, string>, csrfToken: string): string {
  const search = (query.q ?? '').trim();
  const deptFilter = (query.department ?? '').trim();
  const reqPage = Number(query.page ?? 1);

  const where = ["u.role = 'student'"];
  const params: Array<string | number> = [];
  if (search) {
    where.push('(u.full_name LIKE ? OR u.email LIKE ? OR u.registration_number LIKE ?)');
    const like = `%${search}%`;
    params.push(like, like, like);
  }
  if (deptFilter) {
    where.push('u.department = ?');
    params.push(deptFilter);
  }
  const whereSql = where.join(' AND ');
  const total = (db.prepare(`SELECT COUNT(*) AS c FROM users u WHERE ${whereSql}`).get(...params) as { c: number }).c;
  const pag = calculatePagination(total, reqPage, 10);

  const students = db
    .prepare(
      `SELECT u.*, sup.full_name AS supervisor_name
       FROM users u
       LEFT JOIN supervisor_assignments sa ON sa.student_id = u.user_id
       LEFT JOIN users sup ON sup.user_id = sa.supervisor_id
       WHERE ${whereSql}
       ORDER BY u.created_at DESC
       LIMIT ? OFFSET ?`,
    )
    .all(...params, pag.perPage, pag.offset) as unknown as Array<DbUser & { supervisor_name: string | null }>;

  const deptOptions = NILEST_DEPARTMENTS.map(
    (d) => `<option value="${escapeHtml(d)}" ${deptFilter === d ? 'selected' : ''}>${escapeHtml(d)}</option>`,
  ).join('');

  return `
  <section class="panel-card">
    <div class="panel-header"><h2 class="panel-title">Register New Student</h2></div>
    <div class="panel-body">
      <form method="POST" action="/actions/register-user.php">
        <input type="hidden" name="csrf_token" value="${escapeHtml(csrfToken)}">
        <input type="hidden" name="mode" value="create">
        <input type="hidden" name="role" value="student">
        <input type="hidden" name="redirect_to" value="/admin/students.php">
        <div class="dashboard-grid-equal" style="margin-bottom: 0;">
          <div class="form-group">
            <label for="stu_full_name" class="form-label">Full Name <span class="required-mark">*</span></label>
            <input type="text" id="stu_full_name" name="full_name" class="form-control" required placeholder="e.g. Amina Yusuf">
          </div>
          <div class="form-group">
            <label for="stu_reg" class="form-label">Registration Number <span class="required-mark">*</span></label>
            <input type="text" id="stu_reg" name="registration_number" class="form-control" required placeholder="e.g. NILEST/SLT/2026/001">
          </div>
          <div class="form-group">
            <label for="stu_email" class="form-label">Email Address <span class="required-mark">*</span></label>
            <input type="email" id="stu_email" name="email" class="form-control" required placeholder="student@nilest.edu.ng">
          </div>
          <div class="form-group">
            <label for="stu_dept" class="form-label">Department <span class="required-mark">*</span></label>
            <select id="stu_dept" name="department" class="form-control" required>
              <option value="">Select Department</option>
              ${NILEST_DEPARTMENTS.map((d) => `<option value="${escapeHtml(d)}">${escapeHtml(d)}</option>`).join('')}
            </select>
          </div>
        </div>
        <div class="form-group" style="max-width: 420px;">
          <label for="stu_pass" class="form-label">Initial Password <span class="required-mark">*</span></label>
          <input type="password" id="stu_pass" name="password" class="form-control" required minlength="6" placeholder="Minimum 6 characters">
        </div>
        <button type="submit" class="btn btn-primary"><i class="fa-solid fa-user-plus" aria-hidden="true"></i><span>Register Student</span></button>
      </form>
    </div>
  </section>

  <section class="panel-card">
    <div class="panel-header"><h2 class="panel-title">Registered Students (${total})</h2></div>
    <form method="GET" action="/admin/students.php" class="filter-bar">
      <div class="filter-field"><label for="q">Search Name, Email, or Reg No.</label><input type="text" id="q" name="q" class="form-control" value="${escapeHtml(search)}" placeholder="Search students..."></div>
      <div class="filter-field"><label for="department">Department</label><select id="department" name="department" class="form-control"><option value="">All Departments</option>${deptOptions}</select></div>
      <button type="submit" class="btn btn-navy btn-sm">Filter</button>
      <a href="/admin/students.php" class="btn btn-outline btn-sm">Reset</a>
    </form>
    ${
      students.length === 0
        ? `<div class="empty-state"><i class="fa-solid fa-user-graduate" aria-hidden="true"></i><h3>No Students Found</h3><p>Register a new student above or adjust your search filters.</p></div>`
        : `<div class="table-responsive"><table class="data-table">
            <thead><tr><th>Student</th><th>Reg. Number</th><th>Department</th><th>Assigned Supervisor</th><th>Status</th><th>Actions</th></tr></thead>
            <tbody>
              ${students
                .map(
                  (stu) => `<tr>
                  <td><div class="cell-primary">${escapeHtml(stu.full_name)}</div><div class="cell-secondary">${escapeHtml(stu.email)}</div></td>
                  <td class="tabular-nums">${escapeHtml(stu.registration_number ?? '—')}</td>
                  <td>${escapeHtml(stu.department)}</td>
                  <td>${escapeHtml(stu.supervisor_name ?? 'Not assigned')}</td>
                  <td><span class="status-badge ${stu.account_status === 'active' ? 'status-active' : 'status-inactive'}">${stu.account_status === 'active' ? 'Active' : 'Inactive'}</span></td>
                  <td><div class="table-actions">
                    <button type="button" class="btn btn-outline btn-sm" data-edit-user="1" data-user-id="${stu.user_id}" data-full-name="${escapeHtml(stu.full_name)}" data-email="${escapeHtml(stu.email)}" data-department="${escapeHtml(stu.department)}" data-reg-number="${escapeHtml(stu.registration_number ?? '')}" data-role="student" data-status="${stu.account_status}">Edit</button>
                    <form method="POST" action="/actions/register-user.php" data-confirm="Change account status for ${escapeHtml(stu.full_name)}?" data-confirm-title="Update Account Status">
                      <input type="hidden" name="csrf_token" value="${escapeHtml(csrfToken)}">
                      <input type="hidden" name="mode" value="toggle_status">
                      <input type="hidden" name="user_id" value="${stu.user_id}">
                      <input type="hidden" name="redirect_to" value="/admin/students.php">
                      <button type="submit" class="btn btn-outline btn-sm">${stu.account_status === 'active' ? 'Deactivate' : 'Activate'}</button>
                    </form>
                  </div></td>
                </tr>`,
                )
                .join('')}
            </tbody>
          </table></div>
          <div class="pagination-bar tabular-nums">
            <span>Showing ${pag.startItem}–${pag.endItem} of ${pag.totalItems}</span>
            <div class="pagination-links">
              ${Array.from({ length: pag.totalPages }, (_, i) => i + 1)
                .map((p) => `<a href="?page=${p}&q=${encodeURIComponent(search)}&department=${encodeURIComponent(deptFilter)}" class="page-btn ${p === pag.page ? 'is-current' : ''}">${p}</a>`)
                .join('')}
            </div>
          </div>`
    }
  </section>

  ${renderEditUserModal('/admin/students.php', csrfToken, true)}`;
}

export function renderAdminSupervisors(query: Record<string, string>, csrfToken: string): string {
  const search = (query.q ?? '').trim();
  const deptFilter = (query.department ?? '').trim();
  const reqPage = Number(query.page ?? 1);

  const where = ["u.role = 'supervisor'"];
  const params: Array<string | number> = [];
  if (search) {
    where.push('(u.full_name LIKE ? OR u.email LIKE ?)');
    const like = `%${search}%`;
    params.push(like, like);
  }
  if (deptFilter) {
    where.push('u.department = ?');
    params.push(deptFilter);
  }
  const whereSql = where.join(' AND ');
  const total = (db.prepare(`SELECT COUNT(*) AS c FROM users u WHERE ${whereSql}`).get(...params) as { c: number }).c;
  const pag = calculatePagination(total, reqPage, 10);

  const supervisors = db
    .prepare(
      `SELECT u.*,
        (SELECT COUNT(*) FROM supervisor_assignments sa WHERE sa.supervisor_id = u.user_id) AS assigned_students_count,
        (SELECT COUNT(*) FROM proposals p WHERE p.supervisor_id = u.user_id) AS proposals_count
       FROM users u
       WHERE ${whereSql}
       ORDER BY u.created_at DESC
       LIMIT ? OFFSET ?`,
    )
    .all(...params, pag.perPage, pag.offset) as unknown as Array<
    DbUser & { assigned_students_count: number; proposals_count: number }
  >;

  return `
  <section class="panel-card">
    <div class="panel-header"><h2 class="panel-title">Register New Supervisor</h2></div>
    <div class="panel-body">
      <form method="POST" action="/actions/register-user.php">
        <input type="hidden" name="csrf_token" value="${escapeHtml(csrfToken)}">
        <input type="hidden" name="mode" value="create">
        <input type="hidden" name="role" value="supervisor">
        <input type="hidden" name="redirect_to" value="/admin/supervisors.php">
        <div class="dashboard-grid-equal" style="margin-bottom: 0;">
          <div class="form-group"><label for="sup_full_name" class="form-label">Full Name <span class="required-mark">*</span></label><input type="text" id="sup_full_name" name="full_name" class="form-control" required placeholder="e.g. Dr. Ibrahim Bello"></div>
          <div class="form-group"><label for="sup_email" class="form-label">Email Address <span class="required-mark">*</span></label><input type="email" id="sup_email" name="email" class="form-control" required placeholder="supervisor@nilest.edu.ng"></div>
          <div class="form-group"><label for="sup_dept" class="form-label">Department <span class="required-mark">*</span></label>
            <select id="sup_dept" name="department" class="form-control" required>
              <option value="">Select Department</option>
              ${NILEST_DEPARTMENTS.map((d) => `<option value="${escapeHtml(d)}">${escapeHtml(d)}</option>`).join('')}
            </select>
          </div>
          <div class="form-group"><label for="sup_pass" class="form-label">Initial Password <span class="required-mark">*</span></label><input type="password" id="sup_pass" name="password" class="form-control" required minlength="6" placeholder="Minimum 6 characters"></div>
        </div>
        <button type="submit" class="btn btn-primary"><i class="fa-solid fa-user-plus" aria-hidden="true"></i><span>Register Supervisor</span></button>
      </form>
    </div>
  </section>

  <section class="panel-card">
    <div class="panel-header"><h2 class="panel-title">Registered Supervisors (${total})</h2></div>
    <form method="GET" action="/admin/supervisors.php" class="filter-bar">
      <div class="filter-field"><label for="q">Search Name or Email</label><input type="text" id="q" name="q" class="form-control" value="${escapeHtml(search)}" placeholder="Search supervisors..."></div>
      <div class="filter-field"><label for="department">Department</label><select id="department" name="department" class="form-control"><option value="">All Departments</option>${NILEST_DEPARTMENTS.map((d) => `<option value="${escapeHtml(d)}" ${deptFilter === d ? 'selected' : ''}>${escapeHtml(d)}</option>`).join('')}</select></div>
      <button type="submit" class="btn btn-navy btn-sm">Filter</button>
      <a href="/admin/supervisors.php" class="btn btn-outline btn-sm">Reset</a>
    </form>
    ${
      supervisors.length === 0
        ? `<div class="empty-state"><i class="fa-solid fa-chalkboard-user" aria-hidden="true"></i><h3>No Supervisors Found</h3><p>Register a supervisor using the form above.</p></div>`
        : `<div class="table-responsive"><table class="data-table">
            <thead><tr><th>Supervisor</th><th>Department</th><th>Assigned Students</th><th>Proposals</th><th>Status</th><th>Actions</th></tr></thead>
            <tbody>
              ${supervisors
                .map(
                  (sup) => `<tr>
                  <td><div class="cell-primary">${escapeHtml(sup.full_name)}</div><div class="cell-secondary">${escapeHtml(sup.email)}</div></td>
                  <td>${escapeHtml(sup.department)}</td>
                  <td class="tabular-nums">${sup.assigned_students_count}</td>
                  <td class="tabular-nums">${sup.proposals_count}</td>
                  <td><span class="status-badge ${sup.account_status === 'active' ? 'status-active' : 'status-inactive'}">${sup.account_status === 'active' ? 'Active' : 'Inactive'}</span></td>
                  <td><div class="table-actions">
                    <button type="button" class="btn btn-outline btn-sm" data-edit-user="1" data-user-id="${sup.user_id}" data-full-name="${escapeHtml(sup.full_name)}" data-email="${escapeHtml(sup.email)}" data-department="${escapeHtml(sup.department)}" data-reg-number="" data-role="supervisor" data-status="${sup.account_status}">Edit</button>
                    <form method="POST" action="/actions/register-user.php" data-confirm="Change account status for ${escapeHtml(sup.full_name)}?" data-confirm-title="Update Account Status">
                      <input type="hidden" name="csrf_token" value="${escapeHtml(csrfToken)}">
                      <input type="hidden" name="mode" value="toggle_status">
                      <input type="hidden" name="user_id" value="${sup.user_id}">
                      <input type="hidden" name="redirect_to" value="/admin/supervisors.php">
                      <button type="submit" class="btn btn-outline btn-sm">${sup.account_status === 'active' ? 'Deactivate' : 'Activate'}</button>
                    </form>
                  </div></td>
                </tr>`,
                )
                .join('')}
            </tbody>
          </table></div>`
    }
  </section>

  ${renderEditUserModal('/admin/supervisors.php', csrfToken, false)}`;
}

export function renderAdminUsers(user: DbUser, query: Record<string, string>, csrfToken: string): string {
  const search = (query.q ?? '').trim();
  const roleFilter = (query.role ?? '').trim();
  const statusFilter = (query.status ?? '').trim();
  const reqPage = Number(query.page ?? 1);

  const where = ['1=1'];
  const params: Array<string | number> = [];
  if (search) {
    where.push('(full_name LIKE ? OR email LIKE ? OR registration_number LIKE ?)');
    const like = `%${search}%`;
    params.push(like, like, like);
  }
  if (['admin', 'student', 'supervisor'].includes(roleFilter)) {
    where.push('role = ?');
    params.push(roleFilter);
  }
  if (['active', 'inactive'].includes(statusFilter)) {
    where.push('account_status = ?');
    params.push(statusFilter);
  }
  const whereSql = where.join(' AND ');
  const total = (db.prepare(`SELECT COUNT(*) AS c FROM users WHERE ${whereSql}`).get(...params) as { c: number }).c;
  const pag = calculatePagination(total, reqPage, 12);
  const users = db.prepare(`SELECT * FROM users WHERE ${whereSql} ORDER BY created_at DESC LIMIT ? OFFSET ?`).all(...params, pag.perPage, pag.offset) as unknown as DbUser[];

  return `
  <section class="panel-card">
    <div class="panel-header">
      <h2 class="panel-title">All System Users (${total})</h2>
      <div style="display: flex; gap: 10px;"><a href="/admin/students.php" class="btn btn-outline btn-sm">Add Student</a><a href="/admin/supervisors.php" class="btn btn-primary btn-sm">Add Supervisor</a></div>
    </div>
    <form method="GET" action="/admin/users.php" class="filter-bar">
      <div class="filter-field"><label for="q">Search</label><input type="text" id="q" name="q" class="form-control" value="${escapeHtml(search)}" placeholder="Name, email, or reg. number"></div>
      <div class="filter-field"><label for="role">Role</label><select id="role" name="role" class="form-control"><option value="">All Roles</option><option value="admin" ${roleFilter === 'admin' ? 'selected' : ''}>Admin</option><option value="supervisor" ${roleFilter === 'supervisor' ? 'selected' : ''}>Supervisor</option><option value="student" ${roleFilter === 'student' ? 'selected' : ''}>Student</option></select></div>
      <div class="filter-field"><label for="status">Account Status</label><select id="status" name="status" class="form-control"><option value="">All Statuses</option><option value="active" ${statusFilter === 'active' ? 'selected' : ''}>Active</option><option value="inactive" ${statusFilter === 'inactive' ? 'selected' : ''}>Inactive</option></select></div>
      <button type="submit" class="btn btn-navy btn-sm">Filter</button>
      <a href="/admin/users.php" class="btn btn-outline btn-sm">Reset</a>
    </form>
    ${
      users.length === 0
        ? `<div class="empty-state"><i class="fa-solid fa-users" aria-hidden="true"></i><h3>No Matching Users</h3><p>Adjust your filters to view user accounts.</p></div>`
        : `<div class="table-responsive"><table class="data-table">
            <thead><tr><th>User</th><th>Role</th><th>Department</th><th>Reg. Number</th><th>Status</th><th>Created</th><th>Actions</th></tr></thead>
            <tbody>
              ${users
                .map(
                  (u) => `<tr>
                  <td><div class="cell-primary">${escapeHtml(u.full_name)}</div><div class="cell-secondary">${escapeHtml(u.email)}</div></td>
                  <td style="text-transform: capitalize;">${escapeHtml(u.role)}</td>
                  <td>${escapeHtml(u.department)}</td>
                  <td class="tabular-nums">${escapeHtml(u.registration_number ?? '—')}</td>
                  <td><span class="status-badge ${u.account_status === 'active' ? 'status-active' : 'status-inactive'}">${u.account_status === 'active' ? 'Active' : 'Inactive'}</span></td>
                  <td class="tabular-nums">${escapeHtml(formatDateTime(u.created_at))}</td>
                  <td><div class="table-actions">
                    <button type="button" class="btn btn-outline btn-sm" data-edit-user="1" data-user-id="${u.user_id}" data-full-name="${escapeHtml(u.full_name)}" data-email="${escapeHtml(u.email)}" data-department="${escapeHtml(u.department)}" data-reg-number="${escapeHtml(u.registration_number ?? '')}" data-role="${u.role}" data-status="${u.account_status}">Edit</button>
                    ${
                      u.user_id !== user.user_id
                        ? `<form method="POST" action="/actions/register-user.php" data-confirm="Toggle account status for ${escapeHtml(u.full_name)}?" data-confirm-title="Update Account Status">
                            <input type="hidden" name="csrf_token" value="${escapeHtml(csrfToken)}">
                            <input type="hidden" name="mode" value="toggle_status">
                            <input type="hidden" name="user_id" value="${u.user_id}">
                            <input type="hidden" name="redirect_to" value="/admin/users.php">
                            <button type="submit" class="btn btn-outline btn-sm">${u.account_status === 'active' ? 'Deactivate' : 'Activate'}</button>
                          </form>`
                        : ''
                    }
                  </div></td>
                </tr>`,
                )
                .join('')}
            </tbody>
          </table></div>`
    }
  </section>
  ${renderEditUserModal('/admin/users.php', csrfToken, true, true)}`;
}

export function renderAdminAssignSupervisor(csrfToken: string): string {
  const students = db.prepare("SELECT user_id, full_name, registration_number, department FROM users WHERE role = 'student' AND account_status = 'active' ORDER BY full_name ASC").all() as unknown as DbUser[];
  const supervisors = db.prepare("SELECT user_id, full_name, department FROM users WHERE role = 'supervisor' AND account_status = 'active' ORDER BY full_name ASC").all() as unknown as DbUser[];
  const assignments = db
    .prepare(
      `SELECT sa.assignment_id, sa.assigned_at,
              stu.full_name AS student_name, stu.registration_number, stu.department AS student_dept,
              sup.full_name AS supervisor_name, sup.department AS supervisor_dept,
              adm.full_name AS assigned_by_name
       FROM supervisor_assignments sa
       INNER JOIN users stu ON stu.user_id = sa.student_id
       INNER JOIN users sup ON sup.user_id = sa.supervisor_id
       INNER JOIN users adm ON adm.user_id = sa.assigned_by
       ORDER BY sa.assigned_at DESC`,
    )
    .all() as Array<{
    assignment_id: number;
    assigned_at: string;
    student_name: string;
    registration_number: string | null;
    student_dept: string;
    supervisor_name: string;
    supervisor_dept: string;
    assigned_by_name: string;
  }>;

  return `
  <section class="panel-card">
    <div class="panel-header"><h2 class="panel-title">Assign Supervisor to Student</h2></div>
    <div class="panel-body">
      ${
        students.length === 0 || supervisors.length === 0
          ? `<div class="notice-box">Both active students and active supervisors are required before creating an assignment. <a href="/admin/students.php">Manage Students</a> or <a href="/admin/supervisors.php">Manage Supervisors</a>.</div>`
          : `<form method="POST" action="/actions/assign-supervisor.php">
              <input type="hidden" name="csrf_token" value="${escapeHtml(csrfToken)}">
              <div class="dashboard-grid-equal" style="margin-bottom: 0;">
                <div class="form-group">
                  <label for="student_id" class="form-label">Select Student <span class="required-mark">*</span></label>
                  <select id="student_id" name="student_id" class="form-control" required>
                    <option value="">Choose a student...</option>
                    ${students.map((s) => `<option value="${s.user_id}">${escapeHtml(s.full_name)} (${escapeHtml(s.registration_number ?? 'No Reg')} — ${escapeHtml(s.department)})</option>`).join('')}
                  </select>
                </div>
                <div class="form-group">
                  <label for="supervisor_id" class="form-label">Select Supervisor <span class="required-mark">*</span></label>
                  <select id="supervisor_id" name="supervisor_id" class="form-control" required>
                    <option value="">Choose a supervisor...</option>
                    ${supervisors.map((sup) => `<option value="${sup.user_id}">${escapeHtml(sup.full_name)} (${escapeHtml(sup.department)})</option>`).join('')}
                  </select>
                </div>
              </div>
              <button type="submit" class="btn btn-primary"><i class="fa-solid fa-link" aria-hidden="true"></i><span>Save Supervisor Assignment</span></button>
            </form>`
      }
    </div>
  </section>

  <section class="panel-card">
    <div class="panel-header"><h2 class="panel-title">Current Student-Supervisor Assignments (${assignments.length})</h2></div>
    ${
      assignments.length === 0
        ? `<div class="empty-state"><i class="fa-solid fa-link" aria-hidden="true"></i><h3>No Assignments Recorded</h3><p>Use the form above to pair a student with an academic supervisor.</p></div>`
        : `<div class="table-responsive"><table class="data-table">
            <thead><tr><th>Student</th><th>Reg. Number</th><th>Department</th><th>Assigned Supervisor</th><th>Assigned By</th><th>Assigned Date</th></tr></thead>
            <tbody>
              ${assignments
                .map(
                  (a) => `<tr>
                  <td class="cell-primary">${escapeHtml(a.student_name)}</td>
                  <td class="tabular-nums">${escapeHtml(a.registration_number ?? '—')}</td>
                  <td>${escapeHtml(a.student_dept)}</td>
                  <td><div class="cell-primary">${escapeHtml(a.supervisor_name)}</div><div class="cell-secondary">${escapeHtml(a.supervisor_dept)}</div></td>
                  <td>${escapeHtml(a.assigned_by_name)}</td>
                  <td class="tabular-nums">${escapeHtml(formatDateTime(a.assigned_at))}</td>
                </tr>`,
                )
                .join('')}
            </tbody>
          </table></div>`
    }
  </section>`;
}

export function renderAdminProposals(query: Record<string, string>): string {
  const search = (query.q ?? '').trim();
  const statusFilter = (query.status ?? '').trim();
  const deptFilter = (query.department ?? '').trim();
  const supFilter = Number(query.supervisor_id ?? 0);
  const dateFrom = (query.date_from ?? '').trim();
  const dateTo = (query.date_to ?? '').trim();
  const reqPage = Number(query.page ?? 1);

  const where = ['1=1'];
  const params: Array<string | number> = [];
  if (search) {
    where.push('(p.title LIKE ? OR s.full_name LIKE ? OR s.registration_number LIKE ? OR sup.full_name LIKE ? OR p.department LIKE ?)');
    const like = `%${search}%`;
    params.push(like, like, like, like, like);
  }
  if (isValidProposalStatus(statusFilter)) {
    where.push('p.status = ?');
    params.push(statusFilter);
  }
  if (deptFilter) {
    where.push('p.department = ?');
    params.push(deptFilter);
  }
  if (supFilter > 0) {
    where.push('p.supervisor_id = ?');
    params.push(supFilter);
  }
  if (dateFrom) {
    where.push('date(COALESCE(p.submitted_at, p.updated_at)) >= ?');
    params.push(dateFrom);
  }
  if (dateTo) {
    where.push('date(COALESCE(p.submitted_at, p.updated_at)) <= ?');
    params.push(dateTo);
  }

  const whereSql = where.join(' AND ');
  const total = (
    db
      .prepare(
        `SELECT COUNT(*) AS c FROM proposals p INNER JOIN users s ON s.user_id = p.student_id LEFT JOIN users sup ON sup.user_id = p.supervisor_id WHERE ${whereSql}`,
      )
      .get(...params) as { c: number }
  ).c;

  const pag = calculatePagination(total, reqPage, 10);
  const proposals = db
    .prepare(
      `SELECT p.*, s.full_name AS student_name, s.registration_number, sup.full_name AS supervisor_name,
              (SELECT COUNT(*) FROM proposal_versions pv WHERE pv.proposal_id = p.proposal_id) AS version_count
       FROM proposals p
       INNER JOIN users s ON s.user_id = p.student_id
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
    student_name: string;
    registration_number: string | null;
    supervisor_name: string | null;
    version_count: number;
  }>;

  const supervisors = db.prepare("SELECT user_id, full_name FROM users WHERE role = 'supervisor' ORDER BY full_name ASC").all() as Array<{
    user_id: number;
    full_name: string;
  }>;

  return `
  <section class="panel-card">
    <div class="panel-header">
      <h2 class="panel-title">Proposal Directory (${total})</h2>
      <a href="/admin/reports.php" class="btn btn-outline btn-sm"><i class="fa-solid fa-file-contract" aria-hidden="true"></i> Open Reports</a>
    </div>
    <form method="GET" action="/admin/proposals.php" class="filter-bar">
      <div class="filter-field" style="flex: 1.5 1 220px;"><label for="q">Search (Title, Student, Reg No., Supervisor)</label><input type="text" id="q" name="q" class="form-control" value="${escapeHtml(search)}" placeholder="Search proposals..."></div>
      <div class="filter-field"><label for="status">Status</label><select id="status" name="status" class="form-control"><option value="">All Statuses</option>${PROPOSAL_STATUSES.map((st) => `<option value="${escapeHtml(st)}" ${statusFilter === st ? 'selected' : ''}>${escapeHtml(st)}</option>`).join('')}</select></div>
      <div class="filter-field"><label for="department">Department</label><select id="department" name="department" class="form-control"><option value="">All Departments</option>${NILEST_DEPARTMENTS.map((d) => `<option value="${escapeHtml(d)}" ${deptFilter === d ? 'selected' : ''}>${escapeHtml(d)}</option>`).join('')}</select></div>
      <div class="filter-field"><label for="supervisor_id">Supervisor</label><select id="supervisor_id" name="supervisor_id" class="form-control"><option value="">All Supervisors</option>${supervisors.map((sup) => `<option value="${sup.user_id}" ${supFilter === sup.user_id ? 'selected' : ''}>${escapeHtml(sup.full_name)}</option>`).join('')}</select></div>
      <div class="filter-field" style="flex: 0 1 140px;"><label for="date_from">From</label><input type="date" id="date_from" name="date_from" class="form-control" value="${escapeHtml(dateFrom)}"></div>
      <div class="filter-field" style="flex: 0 1 140px;"><label for="date_to">To</label><input type="date" id="date_to" name="date_to" class="form-control" value="${escapeHtml(dateTo)}"></div>
      <button type="submit" class="btn btn-navy btn-sm">Filter</button>
      <a href="/admin/proposals.php" class="btn btn-outline btn-sm">Reset</a>
    </form>
    ${
      proposals.length === 0
        ? `<div class="empty-state"><i class="fa-regular fa-folder-open" aria-hidden="true"></i><h3>No Proposals Found</h3><p>No proposals match the current search or filter criteria.</p></div>`
        : `<div class="table-responsive"><table class="data-table">
            <thead><tr><th>Project Title</th><th>Student</th><th>Supervisor</th><th>Versions</th><th>Status</th><th>Submitted</th><th>Actions</th></tr></thead>
            <tbody>
              ${proposals
                .map(
                  (p) => `<tr>
                  <td><div class="cell-primary">${escapeHtml(p.title)}</div><div class="cell-secondary">${escapeHtml(p.department)}</div></td>
                  <td><div>${escapeHtml(p.student_name)}</div><div class="cell-secondary tabular-nums">${escapeHtml(p.registration_number ?? '—')}</div></td>
                  <td>${escapeHtml(p.supervisor_name ?? 'Unassigned')}</td>
                  <td class="tabular-nums">v${p.version_count}</td>
                  <td>${renderStatusBadge(p.status)}</td>
                  <td class="tabular-nums">${escapeHtml(formatDateTime(p.submitted_at ?? p.updated_at))}</td>
                  <td><div class="table-actions">
                    <a href="/admin/proposal-details.php?id=${p.proposal_id}" class="btn btn-outline btn-sm">View</a>
                    <a href="/download.php?proposal_id=${p.proposal_id}" class="btn btn-navy btn-sm">Download</a>
                  </div></td>
                </tr>`,
                )
                .join('')}
            </tbody>
          </table></div>
          <div class="pagination-bar tabular-nums">
            <span>Showing ${pag.startItem}–${pag.endItem} of ${pag.totalItems}</span>
            <div class="pagination-links">
              ${Array.from({ length: pag.totalPages }, (_, i) => i + 1)
                .map((p) => `<a href="?page=${p}&q=${encodeURIComponent(search)}&status=${encodeURIComponent(statusFilter)}&department=${encodeURIComponent(deptFilter)}" class="page-btn ${p === pag.page ? 'is-current' : ''}">${p}</a>`)
                .join('')}
            </div>
          </div>`
    }
  </section>`;
}

export function renderAdminProposalDetails(proposalId: number): string | null {
  const proposal = db
    .prepare(
      `SELECT p.*, s.full_name AS student_name, s.registration_number, sup.full_name AS supervisor_name
       FROM proposals p
       INNER JOIN users s ON s.user_id = p.student_id
       LEFT JOIN users sup ON sup.user_id = p.supervisor_id
       WHERE p.proposal_id = ? LIMIT 1`,
    )
    .get(proposalId) as {
    proposal_id: number;
    title: string;
    abstract: string;
    department: string;
    status: string;
    submitted_at: string | null;
    updated_at: string;
    student_name: string;
    registration_number: string | null;
    supervisor_name: string | null;
  } | undefined;

  if (!proposal) return null;

  const versions = db
    .prepare('SELECT pv.*, u.full_name AS uploader_name FROM proposal_versions pv INNER JOIN users u ON u.user_id = pv.uploaded_by WHERE pv.proposal_id = ? ORDER BY pv.version_number DESC')
    .all(proposalId) as Array<{ version_id: number; version_number: number; uploaded_at: string; uploader_name: string }>;

  const reviews = db
    .prepare('SELECT r.*, u.full_name AS supervisor_name FROM reviews r INNER JOIN users u ON u.user_id = r.supervisor_id WHERE r.proposal_id = ? ORDER BY r.reviewed_at DESC')
    .all(proposalId) as Array<{ supervisor_name: string; decision: string; comments: string; reviewed_at: string }>;

  const history = db
    .prepare('SELECT h.*, u.full_name AS changed_by_name, u.role AS changed_by_role FROM proposal_status_history h INNER JOIN users u ON u.user_id = h.changed_by WHERE h.proposal_id = ? ORDER BY h.changed_at DESC, h.history_id DESC')
    .all(proposalId) as Array<{ previous_status: string | null; new_status: string; changed_by_name: string; changed_by_role: string; remarks: string | null; changed_at: string }>;

  return `
  <div style="margin-bottom: 16px;"><a href="/admin/proposals.php" class="btn btn-outline btn-sm"><i class="fa-solid fa-arrow-left" aria-hidden="true"></i> Back to Proposals</a></div>
  <section class="panel-card">
    <div class="panel-header">
      <h2 class="panel-title">${escapeHtml(proposal.title)}</h2>
      <div style="display: flex; align-items: center; gap: 10px;">
        ${renderStatusBadge(proposal.status)}
        <a href="/download.php?proposal_id=${proposal.proposal_id}" class="btn btn-primary btn-sm"><i class="fa-solid fa-download" aria-hidden="true"></i> Download Latest</a>
      </div>
    </div>
    <div class="panel-body">
      <div class="detail-meta-grid">
        <div class="detail-meta-item"><label>Student Name</label><div class="value">${escapeHtml(proposal.student_name)}</div></div>
        <div class="detail-meta-item"><label>Registration Number</label><div class="value tabular-nums">${escapeHtml(proposal.registration_number ?? '—')}</div></div>
        <div class="detail-meta-item"><label>Department</label><div class="value">${escapeHtml(proposal.department)}</div></div>
        <div class="detail-meta-item"><label>Assigned Supervisor</label><div class="value">${escapeHtml(proposal.supervisor_name ?? 'Unassigned')}</div></div>
        <div class="detail-meta-item"><label>Submitted Date</label><div class="value tabular-nums">${escapeHtml(formatDateTime(proposal.submitted_at))}</div></div>
        <div class="detail-meta-item"><label>Last Updated</label><div class="value tabular-nums">${escapeHtml(formatDateTime(proposal.updated_at))}</div></div>
      </div>
      <h3 style="font-size: 0.95rem; font-weight: 600; color: var(--navy-900); margin: 0 0 10px;">Project Abstract / Summary</h3>
      <div class="abstract-box">${escapeHtml(proposal.abstract)}</div>
    </div>
  </section>

  <div class="dashboard-grid-equal">
    <section class="panel-card">
      <div class="panel-header"><h3 class="panel-title">Document Version History (${versions.length})</h3></div>
      <div class="panel-body"><ul class="timeline-list">
        ${versions.map((v) => `<li class="timeline-item">
          <div class="timeline-head">
            <span class="timeline-actor">Version ${v.version_number} — ${v.version_number === 1 ? 'Initial Submission' : 'Revision ' + (v.version_number - 1)}</span>
            <a href="/download.php?version_id=${v.version_id}" class="btn btn-outline btn-sm"><i class="fa-solid fa-download" aria-hidden="true"></i> Download</a>
          </div>
          <p class="timeline-body">Uploaded by ${escapeHtml(v.uploader_name)} &middot; <span class="tabular-nums">${escapeHtml(formatDateTime(v.uploaded_at))}</span></p>
        </li>`).join('')}
      </ul></div>
    </section>

    <section class="panel-card">
      <div class="panel-header"><h3 class="panel-title">Supervisor Review Comments</h3></div>
      <div class="panel-body">
        ${reviews.length === 0 ? '<p style="color: var(--text-muted); margin: 0;">No supervisor review feedback recorded yet.</p>' : `<ul class="timeline-list">${reviews.map((r) => `<li class="timeline-item">
          <div class="timeline-head"><span class="timeline-actor">${escapeHtml(r.supervisor_name)}</span>${renderStatusBadge(r.decision)}</div>
          <p class="timeline-body" style="margin-bottom: 6px;">${escapeHtml(r.comments)}</p>
          <span class="timeline-date">${escapeHtml(formatDateTime(r.reviewed_at))}</span>
        </li>`).join('')}</ul>`}
      </div>
    </section>
  </div>

  <section class="panel-card">
    <div class="panel-header"><h3 class="panel-title">Status Change Audit Trail</h3></div>
    <div class="panel-body"><ul class="timeline-list">
      ${history.map((h) => `<li class="timeline-item">
        <div class="timeline-head"><span class="timeline-actor">${h.previous_status ? escapeHtml(h.previous_status) + ' &rarr; ' : ''}${escapeHtml(h.new_status)}</span><span class="timeline-date">${escapeHtml(formatDateTime(h.changed_at))}</span></div>
        <p class="timeline-body">Updated by ${escapeHtml(h.changed_by_name)} (${escapeHtml(h.changed_by_role)})${h.remarks ? ' — ' + escapeHtml(h.remarks) : ''}</p>
      </li>`).join('')}
    </ul></div>
  </section>`;
}

export function renderAdminReports(query: Record<string, string>): string {
  const search = (query.q ?? '').trim();
  const statusFilter = (query.status ?? '').trim();
  const deptFilter = (query.department ?? '').trim();
  const supFilter = Number(query.supervisor_id ?? 0);
  const dateFrom = (query.date_from ?? '').trim();
  const dateTo = (query.date_to ?? '').trim();

  const where = ['1=1'];
  const params: Array<string | number> = [];
  if (search) {
    where.push('(p.title LIKE ? OR s.full_name LIKE ? OR s.registration_number LIKE ?)');
    const like = `%${search}%`;
    params.push(like, like, like);
  }
  if (isValidProposalStatus(statusFilter)) {
    where.push('p.status = ?');
    params.push(statusFilter);
  }
  if (deptFilter) {
    where.push('p.department = ?');
    params.push(deptFilter);
  }
  if (supFilter > 0) {
    where.push('p.supervisor_id = ?');
    params.push(supFilter);
  }
  if (dateFrom) {
    where.push('date(COALESCE(p.submitted_at, p.updated_at)) >= ?');
    params.push(dateFrom);
  }
  if (dateTo) {
    where.push('date(COALESCE(p.submitted_at, p.updated_at)) <= ?');
    params.push(dateTo);
  }

  const rows = db
    .prepare(
      `SELECT p.*, s.full_name AS student_name, s.registration_number, sup.full_name AS supervisor_name
       FROM proposals p
       INNER JOIN users s ON s.user_id = p.student_id
       LEFT JOIN users sup ON sup.user_id = p.supervisor_id
       WHERE ${where.join(' AND ')}
       ORDER BY COALESCE(p.submitted_at, p.updated_at) DESC`,
    )
    .all(...params) as Array<{
    proposal_id: number;
    title: string;
    department: string;
    status: ProposalStatus;
    submitted_at: string | null;
    updated_at: string;
    student_name: string;
    registration_number: string | null;
    supervisor_name: string | null;
  }>;

  const summary = buildReportSummary(rows);
  const pendingCount = summary.byStatus['Pending Review'] + summary.byStatus['Under Review'] + summary.byStatus.Resubmitted;
  const supervisors = db.prepare("SELECT user_id, full_name FROM users WHERE role = 'supervisor' ORDER BY full_name ASC").all() as Array<{ user_id: number; full_name: string }>;

  return `
  <section class="welcome-banner no-print">
    <div><h2>Administrative Proposal Reports</h2><p>Filter proposal records by date range, department, supervisor, or status and print institutional summaries.</p></div>
    <button type="button" id="printReportBtn" class="btn btn-navy"><i class="fa-solid fa-print" aria-hidden="true"></i><span>Print Report</span></button>
  </section>

  <section class="panel-card no-print">
    <form method="GET" action="/admin/reports.php" class="filter-bar">
      <div class="filter-field"><label for="q">Search</label><input type="text" id="q" name="q" class="form-control" value="${escapeHtml(search)}" placeholder="Title, student, or reg no."></div>
      <div class="filter-field"><label for="status">Status</label><select id="status" name="status" class="form-control"><option value="">All Statuses</option>${PROPOSAL_STATUSES.map((st) => `<option value="${escapeHtml(st)}" ${statusFilter === st ? 'selected' : ''}>${escapeHtml(st)}</option>`).join('')}</select></div>
      <div class="filter-field"><label for="department">Department</label><select id="department" name="department" class="form-control"><option value="">All Departments</option>${NILEST_DEPARTMENTS.map((d) => `<option value="${escapeHtml(d)}" ${deptFilter === d ? 'selected' : ''}>${escapeHtml(d)}</option>`).join('')}</select></div>
      <div class="filter-field"><label for="supervisor_id">Supervisor</label><select id="supervisor_id" name="supervisor_id" class="form-control"><option value="">All Supervisors</option>${supervisors.map((sup) => `<option value="${sup.user_id}" ${supFilter === sup.user_id ? 'selected' : ''}>${escapeHtml(sup.full_name)}</option>`).join('')}</select></div>
      <div class="filter-field" style="flex: 0 1 140px;"><label for="date_from">From</label><input type="date" id="date_from" name="date_from" class="form-control" value="${escapeHtml(dateFrom)}"></div>
      <div class="filter-field" style="flex: 0 1 140px;"><label for="date_to">To</label><input type="date" id="date_to" name="date_to" class="form-control" value="${escapeHtml(dateTo)}"></div>
      <button type="submit" class="btn btn-primary btn-sm">Apply Filters</button>
      <a href="/admin/reports.php" class="btn btn-outline btn-sm">Reset</a>
    </form>
  </section>

  <section class="stats-grid">
    <div class="stat-card"><div><p class="stat-label">Total Proposals</p><p class="stat-value">${summary.total}</p></div><div class="stat-icon navy"><i class="fa-solid fa-folder-open" aria-hidden="true"></i></div></div>
    <div class="stat-card"><div><p class="stat-label">Approved</p><p class="stat-value">${summary.byStatus.Approved}</p></div><div class="stat-icon green"><i class="fa-solid fa-circle-check" aria-hidden="true"></i></div></div>
    <div class="stat-card"><div><p class="stat-label">Pending / Active Review</p><p class="stat-value">${pendingCount}</p></div><div class="stat-icon orange"><i class="fa-solid fa-clock" aria-hidden="true"></i></div></div>
    <div class="stat-card"><div><p class="stat-label">Corrections / Rejected</p><p class="stat-value">${summary.byStatus['Revision Required']} / ${summary.byStatus.Rejected}</p></div><div class="stat-icon purple"><i class="fa-solid fa-rotate-left" aria-hidden="true"></i></div></div>
  </section>

  <section class="panel-card">
    <div class="panel-header"><h3 class="panel-title">Proposals Grouped by Department</h3></div>
    ${
      summary.byDepartment.length === 0
        ? '<div class="empty-state"><p style="margin: 0;">No departmental records found.</p></div>'
        : `<div class="panel-body">
            <div class="chart-bars" style="margin-bottom: 20px;">
              ${summary.byDepartment
                .map((d) => {
                  const pct = summary.total > 0 ? Number(((d.total / summary.total) * 100).toFixed(1)) : 0;
                  return `<div class="chart-row"><div class="chart-row-head"><span class="chart-row-label">${escapeHtml(d.department)}</span><span class="chart-row-value">${d.total} (${pct}%)</span></div><div class="chart-track"><div class="chart-fill navy" data-percent="${pct}" style="width: 0%;"></div></div></div>`;
                })
                .join('')}
            </div>
            <div class="table-responsive"><table class="data-table">
              <thead><tr><th>Department</th><th>Total</th><th>Approved</th><th>Pending</th><th>Revision</th><th>Rejected</th></tr></thead>
              <tbody class="tabular-nums">
                ${summary.byDepartment.map((d) => `<tr><td class="cell-primary">${escapeHtml(d.department)}</td><td>${d.total}</td><td>${d.approved}</td><td>${d.pending}</td><td>${d.revision}</td><td>${d.rejected}</td></tr>`).join('')}
              </tbody>
            </table></div>
          </div>`
    }
  </section>

  <section class="panel-card">
    <div class="panel-header"><h3 class="panel-title">Proposals Grouped by Supervisor</h3></div>
    ${
      summary.bySupervisor.length === 0
        ? '<div class="empty-state"><p style="margin: 0;">No supervisor records found.</p></div>'
        : `<div class="table-responsive"><table class="data-table">
            <thead><tr><th>Supervisor</th><th>Total</th><th>Approved</th><th>Pending</th><th>Revision</th><th>Rejected</th></tr></thead>
            <tbody class="tabular-nums">
              ${summary.bySupervisor.map((s) => `<tr><td class="cell-primary">${escapeHtml(s.supervisor)}</td><td>${s.total}</td><td>${s.approved}</td><td>${s.pending}</td><td>${s.revision}</td><td>${s.rejected}</td></tr>`).join('')}
            </tbody>
          </table></div>`
    }
  </section>

  <section class="panel-card">
    <div class="panel-header"><h3 class="panel-title">Detailed Proposal Submission Report (${summary.total})</h3></div>
    ${
      rows.length === 0
        ? '<div class="empty-state"><p style="margin: 0;">No proposal records match the selected report filters.</p></div>'
        : `<div class="table-responsive"><table class="data-table">
            <thead><tr><th>Title</th><th>Student</th><th>Reg. Number</th><th>Department</th><th>Supervisor</th><th>Status</th><th>Submission Date</th></tr></thead>
            <tbody>
              ${rows.map((r) => `<tr><td class="cell-primary">${escapeHtml(r.title)}</td><td>${escapeHtml(r.student_name)}</td><td class="tabular-nums">${escapeHtml(r.registration_number ?? '—')}</td><td>${escapeHtml(r.department)}</td><td>${escapeHtml(r.supervisor_name ?? 'Unassigned')}</td><td>${renderStatusBadge(r.status)}</td><td class="tabular-nums">${escapeHtml(formatDateTime(r.submitted_at ?? r.updated_at))}</td></tr>`).join('')}
            </tbody>
          </table></div>`
    }
  </section>`;
}

export function renderProfileSettings(user: DbUser, csrfToken: string, isStudent: boolean): string {
  return `
  <div class="dashboard-grid-equal">
    <section class="panel-card">
      <div class="panel-header"><h2 class="panel-title">Profile Information</h2></div>
      <div class="panel-body">
        <form method="POST" action="/actions/update-profile.php">
          <input type="hidden" name="csrf_token" value="${escapeHtml(csrfToken)}">
          <input type="hidden" name="action_type" value="profile">
          <div class="form-group"><label for="full_name" class="form-label">Full Name <span class="required-mark">*</span></label><input type="text" id="full_name" name="full_name" class="form-control" required value="${escapeHtml(user.full_name)}"></div>
          ${isStudent ? `<div class="form-group"><label for="registration_number" class="form-label">Registration Number</label><input type="text" id="registration_number" class="form-control" readonly value="${escapeHtml(user.registration_number ?? '—')}"></div>` : ''}
          <div class="form-group"><label for="email" class="form-label">Email Address</label><input type="email" id="email" class="form-control" readonly value="${escapeHtml(user.email)}"></div>
          <div class="form-group">
            <label for="department" class="form-label">Department <span class="required-mark">*</span></label>
            ${
              user.role === 'admin'
                ? `<input type="text" id="department" name="department" class="form-control" required value="${escapeHtml(user.department)}">`
                : `<select id="department" name="department" class="form-control" required>${NILEST_DEPARTMENTS.map((d) => `<option value="${escapeHtml(d)}" ${user.department === d ? 'selected' : ''}>${escapeHtml(d)}</option>`).join('')}</select>`
            }
          </div>
          <button type="submit" class="btn btn-primary">Save Profile</button>
        </form>
      </div>
    </section>

    <section class="panel-card">
      <div class="panel-header"><h2 class="panel-title">Change Password</h2></div>
      <div class="panel-body">
        <form method="POST" action="/actions/update-profile.php">
          <input type="hidden" name="csrf_token" value="${escapeHtml(csrfToken)}">
          <input type="hidden" name="action_type" value="password">
          <div class="form-group"><label for="current_password" class="form-label">Current Password <span class="required-mark">*</span></label><input type="password" id="current_password" name="current_password" class="form-control" required></div>
          <div class="form-group"><label for="new_password" class="form-label">New Password <span class="required-mark">*</span></label><input type="password" id="new_password" name="new_password" class="form-control" required minlength="6"></div>
          <div class="form-group"><label for="confirm_password" class="form-label">Confirm New Password <span class="required-mark">*</span></label><input type="password" id="confirm_password" name="confirm_password" class="form-control" required minlength="6"></div>
          <button type="submit" class="btn btn-navy">Update Password</button>
        </form>
      </div>
    </section>
  </div>`;
}

function renderEditUserModal(redirectTo: string, csrfToken: string, showReg: boolean, freeTextDept = false): string {
  return `
  <div class="modal-backdrop" id="editUserModal" role="dialog" aria-modal="true" aria-labelledby="editUserModalTitle" aria-hidden="true">
    <div class="modal-dialog" style="max-width: 500px;">
      <div class="modal-header">
        <h3 class="modal-title" id="editUserModalTitle">Edit User Information</h3>
        <button type="button" class="modal-close" data-close-modal="editUserModal" aria-label="Close modal"><i class="fa-solid fa-xmark" aria-hidden="true"></i></button>
      </div>
      <form method="POST" action="/actions/register-user.php">
        <input type="hidden" name="csrf_token" value="${escapeHtml(csrfToken)}">
        <input type="hidden" name="mode" value="update">
        <input type="hidden" name="redirect_to" value="${escapeHtml(redirectTo)}">
        <input type="hidden" name="user_id" id="editUserId">
        <div class="form-group"><label for="editFullName" class="form-label">Full Name</label><input type="text" id="editFullName" name="full_name" class="form-control" required></div>
        <div class="form-group"><label for="editEmail" class="form-label">Email Address</label><input type="email" id="editEmail" name="email" class="form-control" required></div>
        <div class="form-group" id="editRegWrap" style="${showReg ? '' : 'display: none;'}"><label for="editRegNumber" class="form-label">Registration Number</label><input type="text" id="editRegNumber" name="registration_number" class="form-control"></div>
        <div class="form-group"><label for="editDepartment" class="form-label">Department</label>
          ${
            freeTextDept
              ? `<input type="text" id="editDepartment" name="department" class="form-control" required>`
              : `<select id="editDepartment" name="department" class="form-control" required>${NILEST_DEPARTMENTS.map((d) => `<option value="${escapeHtml(d)}">${escapeHtml(d)}</option>`).join('')}</select>`
          }
        </div>
        <div class="form-group"><label for="editAccountStatus" class="form-label">Account Status</label><select id="editAccountStatus" name="account_status" class="form-control"><option value="active">Active</option><option value="inactive">Inactive</option></select></div>
        <div class="modal-actions">
          <button type="button" class="btn btn-outline btn-sm" data-close-modal="editUserModal">Cancel</button>
          <button type="submit" class="btn btn-primary btn-sm">Save Changes</button>
        </div>
      </form>
    </div>
  </div>`;
}
