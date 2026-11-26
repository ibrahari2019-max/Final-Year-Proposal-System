<?php
require_once __DIR__ . '/../includes/auth.php';
require_once __DIR__ . '/../includes/functions.php';
require_once __DIR__ . '/../includes/notifications.php';

$currentUser = requireRole('student');
$conn = getDB();
$studentId = (int)$currentUser['user_id'];

$assignedSupervisor = getAssignedSupervisorForStudent($conn, $studentId);

$totalProposals = 0;
$pendingProposals = 0;
$approvedProposals = 0;
$revisionProposals = 0;

$stRows = db_fetch_all($conn, 'SELECT status, COUNT(*) AS cnt FROM proposals WHERE student_id = ? GROUP BY status', 'i', array($studentId));
foreach ($stRows as $row) {
    $c = (int)$row['cnt'];
    $totalProposals += $c;
    if (in_array($row['status'], array('Pending Review', 'Under Review', 'Resubmitted'), true)) {
        $pendingProposals += $c;
    } elseif ($row['status'] === 'Approved') {
        $approvedProposals += $c;
    } elseif ($row['status'] === 'Revision Required') {
        $revisionProposals += $c;
    }
}

$recentProposals = db_fetch_all(
    $conn,
    'SELECT p.*, sup.full_name AS supervisor_name,
     (SELECT COUNT(*) FROM proposal_versions pv WHERE pv.proposal_id = p.proposal_id) AS version_count
     FROM proposals p
     LEFT JOIN users sup ON sup.user_id = p.supervisor_id
     WHERE p.student_id = ?
     ORDER BY p.updated_at DESC
     LIMIT 6',
    'i',
    array($studentId)
);

$notifications = getUserNotifications($conn, $studentId, 6);

$pageTitle = 'Student Dashboard';
$breadcrumb = 'Student Portal / Dashboard';
$activeNav = 'dashboard';
require __DIR__ . '/../includes/header.php';
?>

<section class="welcome-banner">
  <div>
    <h2>Welcome, <?= e($currentUser['full_name']) ?></h2>
    <p>
      Reg. No: <strong class="tabular-nums"><?= e($currentUser['registration_number'] ?? '—') ?></strong>
      &middot; Department: <strong><?= e($currentUser['department']) ?></strong>
    </p>
  </div>
  <a href="submit-proposal.php" class="btn btn-primary">
    <i class="fa-solid fa-file-circle-plus" aria-hidden="true"></i>
    <span>Submit New Proposal</span>
  </a>
</section>

<section class="panel-card">
  <div class="panel-header">
    <h3 class="panel-title">Assigned Project Supervisor</h3>
  </div>
  <div class="panel-body">
    <?php if ($assignedSupervisor): ?>
      <div style="display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 16px;">
        <div>
          <div style="font-size: 1.05rem; font-weight: 600; color: var(--navy-900);"><?= e($assignedSupervisor['full_name']) ?></div>
          <div style="font-size: 0.88rem; color: var(--text-secondary);">
            <?= e($assignedSupervisor['department']) ?> &middot; <?= e($assignedSupervisor['email']) ?>
          </div>
        </div>
        <span class="status-badge status-active"><i class="fa-solid fa-user-check" aria-hidden="true"></i><span>Supervisor Assigned</span></span>
      </div>
    <?php else: ?>
      <div style="display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 12px;">
        <p style="margin: 0; color: var(--text-secondary);">No project supervisor has been assigned to your account yet. You may still prepare or submit a proposal; an administrator will assign your supervisor.</p>
        <span class="status-badge status-draft"><span>Awaiting Assignment</span></span>
      </div>
    <?php endif; ?>
  </div>
</section>

<section class="stats-grid" aria-label="Student Proposal Statistics">
  <div class="stat-card">
    <div>
      <p class="stat-label">Total Proposals Submitted</p>
      <p class="stat-value"><?= $totalProposals ?></p>
    </div>
    <div class="stat-icon navy"><i class="fa-solid fa-folder-open" aria-hidden="true"></i></div>
  </div>
  <div class="stat-card">
    <div>
      <p class="stat-label">Pending Proposals</p>
      <p class="stat-value"><?= $pendingProposals ?></p>
    </div>
    <div class="stat-icon orange"><i class="fa-solid fa-clock" aria-hidden="true"></i></div>
  </div>
  <div class="stat-card">
    <div>
      <p class="stat-label">Approved Proposals</p>
      <p class="stat-value"><?= $approvedProposals ?></p>
    </div>
    <div class="stat-icon green"><i class="fa-solid fa-circle-check" aria-hidden="true"></i></div>
  </div>
  <div class="stat-card">
    <div>
      <p class="stat-label">Requiring Corrections</p>
      <p class="stat-value"><?= $revisionProposals ?></p>
    </div>
    <div class="stat-icon purple"><i class="fa-solid fa-rotate-left" aria-hidden="true"></i></div>
  </div>
</section>

<div class="dashboard-grid-2">
  <section class="panel-card">
    <div class="panel-header">
      <h3 class="panel-title">Recent Proposal Activities</h3>
      <a href="my-proposals.php" class="btn btn-outline btn-sm">View All</a>
    </div>
    <?php if (empty($recentProposals)): ?>
      <div class="empty-state">
        <i class="fa-solid fa-file-circle-plus" aria-hidden="true"></i>
        <h3>No Proposals Yet</h3>
        <p>Submit your project proposal to begin supervisor review.</p>
        <a href="submit-proposal.php" class="btn btn-primary btn-sm">Submit New Proposal</a>
      </div>
    <?php else: ?>
      <div class="table-responsive">
        <table class="data-table">
          <thead>
            <tr>
              <th>Title</th>
              <th>Version</th>
              <th>Status</th>
              <th>Updated</th>
              <th>Action</th>
            </tr>
          </thead>
          <tbody>
            <?php foreach ($recentProposals as $p): ?>
              <tr>
                <td>
                  <div class="cell-primary"><?= e($p['title']) ?></div>
                  <div class="cell-secondary"><?= e($p['department']) ?></div>
                </td>
                <td class="tabular-nums">v<?= (int)$p['version_count'] ?></td>
                <td><?= getStatusBadgeHtml($p['status']) ?></td>
                <td class="tabular-nums"><?= e(formatDateTime($p['updated_at'])) ?></td>
                <td>
                  <div class="table-actions">
                    <a href="proposal-details.php?id=<?= (int)$p['proposal_id'] ?>" class="btn btn-outline btn-sm">View</a>
                    <?php if ($p['status'] === 'Revision Required'): ?>
                      <a href="revision.php?id=<?= (int)$p['proposal_id'] ?>" class="btn btn-warning btn-sm">Revise</a>
                    <?php endif; ?>
                  </div>
                </td>
              </tr>
            <?php endforeach; ?>
          </tbody>
        </table>
      </div>
    <?php endif; ?>
  </section>

  <section class="panel-card">
    <div class="panel-header">
      <h3 class="panel-title">Notifications</h3>
      <a href="notifications.php" class="btn btn-outline btn-sm">View All</a>
    </div>
    <?php if (empty($notifications)): ?>
      <div class="empty-state">
        <i class="fa-regular fa-bell" aria-hidden="true"></i>
        <h3>No Notifications</h3>
        <p>Updates on your proposals will appear here.</p>
      </div>
    <?php else: ?>
      <ul class="notification-list">
        <?php foreach ($notifications as $n): ?>
          <li class="notification-item <?= ((int)$n['is_read'] === 0) ? 'is-unread' : '' ?>">
            <div>
              <p class="notification-msg"><?= e($n['message']) ?></p>
              <span class="notification-time"><?= e(formatDateTime($n['created_at'])) ?></span>
            </div>
            <?php if ((int)$n['is_read'] === 0): ?>
              <button type="button" class="btn btn-outline btn-sm js-mark-read"
                data-notification-id="<?= (int)$n['notification_id'] ?>"
                data-csrf="<?= e(getCsrfToken()) ?>"
                data-endpoint="../actions/mark-notification-read.php">
                Read
              </button>
            <?php endif; ?>
          </li>
        <?php endforeach; ?>
      </ul>
    <?php endif; ?>
  </section>
</div>

<?php require __DIR__ . '/../includes/footer.php'; ?>
