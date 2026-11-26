import { STATUS_META, isValidProposalStatus } from '../lib/proposalLogic.ts';
import type { DbUser } from './db.ts';

export interface FlashMessage {
  type: 'success' | 'error' | 'warning' | 'info';
  message: string;
}

export function escapeHtml(value: unknown): string {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

export function formatDateTime(dt: string | null | undefined): string {
  if (!dt) return '—';
  const normalized = dt.includes('T') ? dt : dt.replace(' ', 'T') + 'Z';
  const parsed = new Date(normalized);
  if (Number.isNaN(parsed.getTime())) return String(dt);
  return parsed.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

export function getUserInitials(fullName: string): string {
  const words = fullName.trim().split(/\s+/).filter(Boolean);
  let out = '';
  for (const w of words) {
    out += w[0].toUpperCase();
    if (out.length >= 2) break;
  }
  return out || 'NU';
}

export function renderStatusBadge(status: string): string {
  if (!isValidProposalStatus(status)) {
    return `<span class="status-badge status-draft"><span>${escapeHtml(status)}</span></span>`;
  }
  const meta = STATUS_META[status];
  return `<span class="status-badge status-${meta.slug}"><i class="fa-solid ${meta.icon}" aria-hidden="true"></i><span>${escapeHtml(meta.label)}</span></span>`;
}

export function renderSidebar(user: DbUser, activeNav: string, csrfToken: string): string {
  const role = user.role;
  const link = (href: string, key: string, icon: string, label: string) =>
    `<a href="${href}" class="sidebar-link ${activeNav === key ? 'is-active' : ''}"><i class="fa-solid ${icon}" aria-hidden="true"></i><span>${label}</span></a>`;

  let navHtml = '';
  if (role === 'admin') {
    navHtml = `
      <div class="sidebar-section-label">Administration</div>
      ${link('/admin/dashboard.php', 'dashboard', 'fa-chart-line', 'Dashboard')}
      ${link('/admin/proposals.php', 'proposals', 'fa-folder-open', 'Proposals')}
      ${link('/admin/students.php', 'students', 'fa-user-graduate', 'Students')}
      ${link('/admin/supervisors.php', 'supervisors', 'fa-chalkboard-user', 'Supervisors')}
      ${link('/admin/assign-supervisor.php', 'assign', 'fa-link', 'Assign Supervisor')}
      ${link('/admin/users.php', 'users', 'fa-users-gear', 'Users')}
      ${link('/admin/reports.php', 'reports', 'fa-file-contract', 'Reports')}
      ${link('/admin/settings.php', 'settings', 'fa-gear', 'Settings')}
    `;
  } else if (role === 'supervisor') {
    navHtml = `
      <div class="sidebar-section-label">Supervisor Workspace</div>
      ${link('/supervisor/dashboard.php', 'dashboard', 'fa-chart-line', 'Dashboard')}
      ${link('/supervisor/proposals.php', 'proposals', 'fa-folder-open', 'Proposals')}
      ${link('/supervisor/assigned-students.php', 'students', 'fa-user-graduate', 'Students')}
      ${link('/supervisor/proposal-history.php', 'history', 'fa-clock-rotate-left', 'Review History')}
      <a href="/supervisor/notifications.php" class="sidebar-link ${activeNav === 'notifications' ? 'is-active' : ''}"><i class="fa-regular fa-bell" aria-hidden="true"></i><span>Notifications</span></a>
      ${link('/supervisor/profile.php', 'settings', 'fa-gear', 'Settings')}
    `;
  } else {
    navHtml = `
      <div class="sidebar-section-label">Student Portal</div>
      ${link('/student/dashboard.php', 'dashboard', 'fa-house', 'Dashboard')}
      ${link('/student/submit-proposal.php', 'submit', 'fa-file-circle-plus', 'Submit Proposal')}
      ${link('/student/my-proposals.php', 'proposals', 'fa-folder-open', 'My Proposals')}
      <a href="/student/notifications.php" class="sidebar-link ${activeNav === 'notifications' ? 'is-active' : ''}"><i class="fa-regular fa-bell" aria-hidden="true"></i><span>Notifications</span></a>
      ${link('/student/profile.php', 'settings', 'fa-gear', 'Settings')}
    `;
  }

  return `
  <aside class="sidebar" aria-label="Primary Sidebar Navigation">
    <div class="sidebar-brand">
      <img src="/assets/images/logo.png" alt="NILEST Emblem">
      <span class="sidebar-brand-text">NILEST Portal</span>
    </div>
    <nav class="sidebar-nav">${navHtml}</nav>
    <div class="sidebar-footer">
      <form method="POST" action="/logout.php">
        <input type="hidden" name="csrf_token" value="${escapeHtml(csrfToken)}">
        <button type="submit" class="sidebar-link sidebar-logout-btn">
          <i class="fa-solid fa-right-from-bracket" aria-hidden="true"></i><span>Logout</span>
        </button>
      </form>
    </div>
  </aside>`;
}

export function renderDashboardShell(opts: {
  user: DbUser;
  pageTitle: string;
  breadcrumb: string;
  activeNav: string;
  unreadCount: number;
  csrfToken: string;
  flash: FlashMessage | null;
  content: string;
}): string {
  const { user, pageTitle, breadcrumb, activeNav, unreadCount, csrfToken, flash, content } = opts;
  const notifPage =
    user.role === 'admin'
      ? '/admin/dashboard.php#notifications'
      : user.role === 'supervisor'
        ? '/supervisor/notifications.php'
        : '/student/notifications.php';
  const profilePage =
    user.role === 'admin'
      ? '/admin/settings.php'
      : user.role === 'supervisor'
        ? '/supervisor/profile.php'
        : '/student/profile.php';

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${escapeHtml(pageTitle)} — NILEST Proposal Portal</title>
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Poppins:wght@300;400;500;600;700&display=swap" rel="stylesheet">
  <link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.5.2/css/all.min.css">
  <link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/izitoast@1.4.0/dist/css/iziToast.min.css">
  <link rel="icon" type="image/png" href="/assets/images/logo.png">
  <link rel="stylesheet" href="/assets/css/style.css">
  <link rel="stylesheet" href="/assets/css/dashboard.css">
  <link rel="stylesheet" href="/assets/css/responsive.css">
</head>
<body>
<div class="app-shell" id="appShell">
  ${renderSidebar(user, activeNav, csrfToken)}
  <div class="sidebar-backdrop" id="sidebarBackdrop" aria-hidden="true"></div>
  <div class="workspace-main">
    <header class="topbar">
      <div class="topbar-left">
        <button type="button" class="sidebar-toggle-btn" id="sidebarToggleBtn" aria-label="Toggle navigation sidebar">
          <i class="fa-solid fa-bars" aria-hidden="true"></i>
        </button>
        <div class="topbar-title-group">
          <div class="topbar-breadcrumb">${escapeHtml(breadcrumb)}</div>
          <h1 class="topbar-page-title">${escapeHtml(pageTitle)}</h1>
        </div>
      </div>

      <div class="topbar-right">
        <a href="${notifPage}" class="notif-bell-link" aria-label="Notifications (${unreadCount} unread)">
          <i class="fa-regular fa-bell" aria-hidden="true"></i>
          <span class="notif-count-badge" id="topbarNotifBadge" data-count="${unreadCount}">${unreadCount}</span>
        </a>

        <div class="profile-dropdown-wrap">
          <button type="button" class="profile-trigger" id="profileDropdownBtn" aria-expanded="false" aria-haspopup="true">
            <span class="profile-avatar">${escapeHtml(getUserInitials(user.full_name))}</span>
            <span class="profile-meta">
              <span class="profile-name">${escapeHtml(user.full_name)}</span>
              <span class="profile-role">${escapeHtml(user.role)}</span>
            </span>
            <i class="fa-solid fa-chevron-down" style="font-size: 0.72rem; color: #6B7280;" aria-hidden="true"></i>
          </button>
          <div class="profile-menu" id="profileDropdownMenu" role="menu">
            <a href="${profilePage}" role="menuitem">
              <i class="fa-regular fa-user" aria-hidden="true"></i>
              <span>Profile &amp; Settings</span>
            </a>
            <form method="POST" action="/logout.php">
              <input type="hidden" name="csrf_token" value="${escapeHtml(csrfToken)}">
              <button type="submit" role="menuitem">
                <i class="fa-solid fa-right-from-bracket" aria-hidden="true"></i>
                <span>Logout</span>
              </button>
            </form>
          </div>
        </div>
      </div>
    </header>
    <main class="content-area">
      <div class="print-only-header">
        <strong>Nigerian Institute of Leather and Science Technology (NILEST), Zaria</strong><br>
        <span>Online Project Proposal Submission and Approval System — ${escapeHtml(pageTitle)}</span>
      </div>
      ${content}
    </main>
  </div>
</div>

<div class="modal-backdrop" id="nilestConfirmModal" role="dialog" aria-modal="true" aria-labelledby="nilestConfirmTitle" aria-hidden="true">
  <div class="modal-dialog">
    <div class="modal-header">
      <h3 class="modal-title" id="nilestConfirmTitle">Confirm Action</h3>
      <button type="button" class="modal-close" id="nilestConfirmClose" aria-label="Close confirmation dialog">
        <i class="fa-solid fa-xmark" aria-hidden="true"></i>
      </button>
    </div>
    <div class="modal-body" id="nilestConfirmBody">Are you sure you want to continue?</div>
    <div class="modal-actions">
      <button type="button" class="btn btn-outline btn-sm" id="nilestConfirmCancel">Cancel</button>
      <button type="button" class="btn btn-navy btn-sm" id="nilestConfirmOk">Confirm</button>
    </div>
  </div>
</div>

${flash ? `<div id="nilestFlashData" data-type="${escapeHtml(flash.type)}" data-message="${escapeHtml(flash.message)}" hidden></div>` : ''}

<script src="https://cdn.jsdelivr.net/npm/izitoast@1.4.0/dist/js/iziToast.min.js"></script>
<script src="/assets/js/main.js"></script>
<script src="/assets/js/dashboard.js"></script>
<script src="/assets/js/notifications.js"></script>
</body>
</html>`;
}
