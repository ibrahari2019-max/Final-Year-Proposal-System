<?php
require_once __DIR__ . '/../includes/auth.php';
require_once __DIR__ . '/../includes/functions.php';
require_once __DIR__ . '/../includes/notifications.php';

$currentUser = requireRole('supervisor');
$conn = getDB();
$supId = (int)$currentUser['user_id'];

$totalAssignedStudents = (int)db_scalar($conn, 'SELECT COUNT(*) FROM supervisor_assignments WHERE supervisor_id = ?', 'i', array($supId));

$counts = array(
    'total' => 0,
    'pending' => 0,
    'under_review' => 0,
    'approved' => 0,
    'rejected' => 0,
    'revision' => 0,
);
$pRows = db_fetch_all($conn, "SELECT status, COUNT(*) AS cnt FROM proposals WHERE supervisor_id = ? AND status != 'Draft' GROUP BY status", 'i', array($supId));
foreach ($pRows as $row) {
    $c = (int)$row['cnt'];
    $counts['total'] += $c;
    if (in_array($row['status'], array('Pending Review', 'Resubmitted'), true)) {
        $counts['pending'] += $c;
    } elseif ($row['status'] === 'Under Review') {
        $counts['under_review'] += $c;
    } elseif ($row['status'] === 'Approved') {
        $counts['approved'] += $c;
    } elseif ($row['status'] === 'Rejected') {
        $counts['rejected'] += $c;
    } elseif ($row['status'] === 'Revision Required') {
        $counts['revision'] += $c;
    }
}

$recentProposals = db_fetch_all(
    $conn,
    "SELECT p.*, s.full_name AS student_name, s.registration_number
     FROM proposals p
     INNER JOIN users s ON s.user_id = p.student_id
     WHERE p.supervisor_id = ? AND p.status != 'Draft'
     ORDER BY p.updated_at DESC
     LIMIT 8",
    'i',
    array($supId)
);

$notifications = getUserNotifications($conn, $supId, 6);

$pageTitle = 'Supervisor Dashboard';
$breadcrumb = 'Supervisor Workspace / Overview';
$activeNav = 'dashboard';
require __DIR__ . '/../includes/header.php';
?>

<section class="welcome-banner">
  <div>
    <h2>Welcome, <?= e($currentUser['full_name']) ?></h2>
    <p>Department of <strong><?= e($currentUser['department']) ?></strong> &middot; Manage assigned student proposals and reviews.</p>
  </div>
  <a href="proposals.php" class="btn btn-primary btn-sm">
    <i class="fa-solid fa-folder-open" aria-hidden="true"></i>
    <span>Review Proposals</span>
  </a>
</section>

<section class="stats-grid" aria-label="Supervisor Statistics">
  <div class="stat-card">
    <div><p class="stat-label">Assigned Students</p><p class="stat-value"><?= $totalAssignedStudents ?></p></div>
    <div class="stat-icon navy"><i class="fa-solid fa-user-graduate" aria-hidden="true"></i></div>
  </div>
  <div class="stat-card">
    <div><p class="stat-label">Proposals Received</p><p class="stat-value"><?= $counts['total'] ?></p></div>
    <div class="stat-icon"><i class="fa-solid fa-folder-open" aria-hidden="true"></i></div>
  </div>
  <div class="stat-card">
    <div><p class="stat-label">Pending Reviews</p><p class="stat-value"><?= $counts['pending'] ?></p></div>
    <div class="stat-icon orange"><i class="fa-solid fa-clock" aria-hidden="true"></i></div>
  </div>
  <div class="stat-card">
    <div><p class="stat-label">Under Review</p><p class="stat-value"><?= $counts['under_review'] ?></p></div>
    <div class="stat-icon"><i class="fa-solid fa-magnifying-glass" aria-hidden="true"></i></div>
  </div>
  <div class="stat-card">
    <div><p class="stat-label">Approved Proposals</p><p class="stat-value"><?= $counts['approved'] ?></p></div>
    <div class="stat-icon green"><i class="fa-solid fa-circle-check" aria-hidden="true"></i></div>
  </div>
  <div class="stat-card">
    <div><p class="stat-label">Rejected Proposals</p><p class="stat-value"><?= $counts['rejected'] ?></p></div>
    <div class="stat-icon red"><i class="fa-solid fa-circle-xmark" aria-hidden="true"></i></div>
  </div>
  <div class="stat-card">
    <div><p class="stat-label">Awaiting Student Corrections</p><p class="stat-value"><?= $counts['revision'] ?></p></div>
    <div class="stat-icon purple"><i class="fa-solid fa-rotate-left" aria-hidden="true"></i></div>
  </div>
</section>

<div class="dashboard-grid-2">
  <section class="panel-card">
    <div class="panel-header">
      <h3 class="panel-title">Recent Assigned Proposals</h3>
      <a href="proposals.php" class="btn btn-outline btn-sm">View All</a>
    </div>
    <?php if (empty($recentProposals)): ?>
      <div class="empty-state">
        <i class="fa-regular fa-folder-open" aria-hidden="true"></i>
        <h3>No Proposals Assigned Yet</h3>
        <p>Proposals submitted by your assigned students will appear here.</p>
      </div>
    <?php else: ?>
      <div class="table-responsive">
        <table class="data-table">
          <thead>
            <tr>
              <th>Proposal</th>
              <th>Student</th>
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
                <td>
                  <div><?= e($p['student_name']) ?></div>
                  <div class="cell-secondary tabular-nums"><?= e($p['registration_number'] ?? '—') ?></div>
                </td>
                <td><?= getStatusBadgeHtml($p['status']) ?></td>
                <td class="tabular-nums"><?= e(formatDateTime($p['updated_at'])) ?></td>
                <td>
                  <a href="review-proposal.php?id=<?= (int)$p['proposal_id'] ?>" class="btn btn-primary btn-sm">Review</a>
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
      <h3 class="panel-title">Recent Notifications</h3>
      <a href="notifications.php" class="btn btn-outline btn-sm">View All</a>
    </div>
    <?php if (empty($notifications)): ?>
      <div class="empty-state">
        <i class="fa-regular fa-bell" aria-hidden="true"></i>
        <h3>No Notifications</h3>
        <p>Alerts about new submissions and revisions will appear here.</p>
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
