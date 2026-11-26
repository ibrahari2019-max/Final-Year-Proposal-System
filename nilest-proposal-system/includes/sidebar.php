<?php
$basePath = getBasePath();
$role = $currentUser['role'] ?? 'student';
$activeNav = $activeNav ?? 'dashboard';
$csrfToken = getCsrfToken();
?>
<aside class="sidebar" aria-label="Primary Sidebar Navigation">
  <div class="sidebar-brand">
    <img src="<?= e($basePath) ?>/assets/images/logo.png" alt="NILEST Emblem">
    <span class="sidebar-brand-text">NILEST Portal</span>
  </div>

  <nav class="sidebar-nav">
    <?php if ($role === 'admin'): ?>
      <div class="sidebar-section-label">Administration</div>
      <a href="<?= e($basePath) ?>/admin/dashboard.php" class="sidebar-link <?= $activeNav === 'dashboard' ? 'is-active' : '' ?>">
        <i class="fa-solid fa-chart-line" aria-hidden="true"></i><span>Dashboard</span>
      </a>
      <a href="<?= e($basePath) ?>/admin/proposals.php" class="sidebar-link <?= $activeNav === 'proposals' ? 'is-active' : '' ?>">
        <i class="fa-solid fa-folder-open" aria-hidden="true"></i><span>Proposals</span>
      </a>
      <a href="<?= e($basePath) ?>/admin/students.php" class="sidebar-link <?= $activeNav === 'students' ? 'is-active' : '' ?>">
        <i class="fa-solid fa-user-graduate" aria-hidden="true"></i><span>Students</span>
      </a>
      <a href="<?= e($basePath) ?>/admin/supervisors.php" class="sidebar-link <?= $activeNav === 'supervisors' ? 'is-active' : '' ?>">
        <i class="fa-solid fa-chalkboard-user" aria-hidden="true"></i><span>Supervisors</span>
      </a>
      <a href="<?= e($basePath) ?>/admin/assign-supervisor.php" class="sidebar-link <?= $activeNav === 'assign' ? 'is-active' : '' ?>">
        <i class="fa-solid fa-link" aria-hidden="true"></i><span>Assign Supervisor</span>
      </a>
      <a href="<?= e($basePath) ?>/admin/users.php" class="sidebar-link <?= $activeNav === 'users' ? 'is-active' : '' ?>">
        <i class="fa-solid fa-users-gear" aria-hidden="true"></i><span>Users</span>
      </a>
      <a href="<?= e($basePath) ?>/admin/reports.php" class="sidebar-link <?= $activeNav === 'reports' ? 'is-active' : '' ?>">
        <i class="fa-solid fa-file-contract" aria-hidden="true"></i><span>Reports</span>
      </a>
      <a href="<?= e($basePath) ?>/admin/settings.php" class="sidebar-link <?= $activeNav === 'settings' ? 'is-active' : '' ?>">
        <i class="fa-solid fa-gear" aria-hidden="true"></i><span>Settings</span>
      </a>
    <?php elseif ($role === 'supervisor'): ?>
      <div class="sidebar-section-label">Supervisor Workspace</div>
      <a href="<?= e($basePath) ?>/supervisor/dashboard.php" class="sidebar-link <?= $activeNav === 'dashboard' ? 'is-active' : '' ?>">
        <i class="fa-solid fa-chart-line" aria-hidden="true"></i><span>Dashboard</span>
      </a>
      <a href="<?= e($basePath) ?>/supervisor/proposals.php" class="sidebar-link <?= $activeNav === 'proposals' ? 'is-active' : '' ?>">
        <i class="fa-solid fa-folder-open" aria-hidden="true"></i><span>Proposals</span>
      </a>
      <a href="<?= e($basePath) ?>/supervisor/assigned-students.php" class="sidebar-link <?= $activeNav === 'students' ? 'is-active' : '' ?>">
        <i class="fa-solid fa-user-graduate" aria-hidden="true"></i><span>Students</span>
      </a>
      <a href="<?= e($basePath) ?>/supervisor/proposal-history.php" class="sidebar-link <?= $activeNav === 'history' ? 'is-active' : '' ?>">
        <i class="fa-solid fa-clock-rotate-left" aria-hidden="true"></i><span>Review History</span>
      </a>
      <a href="<?= e($basePath) ?>/supervisor/notifications.php" class="sidebar-link <?= $activeNav === 'notifications' ? 'is-active' : '' ?>">
        <i class="fa-regular fa-bell" aria-hidden="true"></i><span>Notifications</span>
      </a>
      <a href="<?= e($basePath) ?>/supervisor/profile.php" class="sidebar-link <?= $activeNav === 'settings' ? 'is-active' : '' ?>">
        <i class="fa-solid fa-gear" aria-hidden="true"></i><span>Settings</span>
      </a>
    <?php else: ?>
      <div class="sidebar-section-label">Student Portal</div>
      <a href="<?= e($basePath) ?>/student/dashboard.php" class="sidebar-link <?= $activeNav === 'dashboard' ? 'is-active' : '' ?>">
        <i class="fa-solid fa-house" aria-hidden="true"></i><span>Dashboard</span>
      </a>
      <a href="<?= e($basePath) ?>/student/submit-proposal.php" class="sidebar-link <?= $activeNav === 'submit' ? 'is-active' : '' ?>">
        <i class="fa-solid fa-file-circle-plus" aria-hidden="true"></i><span>Submit Proposal</span>
      </a>
      <a href="<?= e($basePath) ?>/student/my-proposals.php" class="sidebar-link <?= $activeNav === 'proposals' ? 'is-active' : '' ?>">
        <i class="fa-solid fa-folder-open" aria-hidden="true"></i><span>My Proposals</span>
      </a>
      <a href="<?= e($basePath) ?>/student/notifications.php" class="sidebar-link <?= $activeNav === 'notifications' ? 'is-active' : '' ?>">
        <i class="fa-regular fa-bell" aria-hidden="true"></i><span>Notifications</span>
      </a>
      <a href="<?= e($basePath) ?>/student/profile.php" class="sidebar-link <?= $activeNav === 'settings' ? 'is-active' : '' ?>">
        <i class="fa-solid fa-gear" aria-hidden="true"></i><span>Settings</span>
      </a>
    <?php endif; ?>
  </nav>

  <div class="sidebar-footer">
    <form method="POST" action="<?= e($basePath) ?>/logout.php">
      <input type="hidden" name="csrf_token" value="<?= e($csrfToken) ?>">
      <button type="submit" class="sidebar-link sidebar-logout-btn">
        <i class="fa-solid fa-right-from-bracket" aria-hidden="true"></i><span>Logout</span>
      </button>
    </form>
  </div>
</aside>
