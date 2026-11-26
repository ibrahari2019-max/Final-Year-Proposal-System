<?php
require_once __DIR__ . '/../includes/auth.php';
require_once __DIR__ . '/../includes/functions.php';
require_once __DIR__ . '/../includes/notifications.php';

$currentUser = requireRole('supervisor');
$conn = getDB();
$supId = (int)$currentUser['user_id'];

$students = db_fetch_all(
    $conn,
    "SELECT u.user_id, u.full_name, u.email, u.registration_number, u.department, u.account_status, sa.assigned_at,
            (SELECT COUNT(*) FROM proposals p WHERE p.student_id = u.user_id AND p.status != 'Draft') AS proposal_count
     FROM supervisor_assignments sa
     INNER JOIN users u ON u.user_id = sa.student_id
     WHERE sa.supervisor_id = ?
     ORDER BY u.full_name ASC",
    'i',
    array($supId)
);

$pageTitle = 'Assigned Students';
$breadcrumb = 'Supervisor Workspace / Students';
$activeNav = 'students';
require __DIR__ . '/../includes/header.php';
?>

<section class="panel-card">
  <div class="panel-header">
    <h2 class="panel-title">Students Under My Supervision (<?= count($students) ?>)</h2>
  </div>
  <?php if (empty($students)): ?>
    <div class="empty-state">
      <i class="fa-solid fa-user-graduate" aria-hidden="true"></i>
      <h3>No Assigned Students</h3>
      <p>The administrator has not assigned any students to you yet.</p>
    </div>
  <?php else: ?>
    <div class="table-responsive">
      <table class="data-table">
        <thead>
          <tr>
            <th>Student</th>
            <th>Reg. Number</th>
            <th>Department</th>
            <th>Submitted Proposals</th>
            <th>Assigned Date</th>
            <th>Action</th>
          </tr>
        </thead>
        <tbody>
          <?php foreach ($students as $s): ?>
            <tr>
              <td>
                <div class="cell-primary"><?= e($s['full_name']) ?></div>
                <div class="cell-secondary"><?= e($s['email']) ?></div>
              </td>
              <td class="tabular-nums"><?= e($s['registration_number'] ?? '—') ?></td>
              <td><?= e($s['department']) ?></td>
              <td class="tabular-nums"><?= (int)$s['proposal_count'] ?></td>
              <td class="tabular-nums"><?= e(formatDateTime($s['assigned_at'])) ?></td>
              <td>
                <a href="proposals.php?q=<?= urlencode($s['registration_number'] ?: $s['full_name']) ?>" class="btn btn-outline btn-sm">
                  View Proposals
                </a>
              </td>
            </tr>
          <?php endforeach; ?>
        </tbody>
      </table>
    </div>
  <?php endif; ?>
</section>

<?php require __DIR__ . '/../includes/footer.php'; ?>
