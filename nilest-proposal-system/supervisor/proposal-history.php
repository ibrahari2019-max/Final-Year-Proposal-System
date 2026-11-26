<?php
require_once __DIR__ . '/../includes/auth.php';
require_once __DIR__ . '/../includes/functions.php';
require_once __DIR__ . '/../includes/notifications.php';

$currentUser = requireRole('supervisor');
$conn = getDB();
$supId = (int)$currentUser['user_id'];

$reviews = db_fetch_all(
    $conn,
    'SELECT r.*, p.title AS proposal_title, s.full_name AS student_name, s.registration_number
     FROM reviews r
     INNER JOIN proposals p ON p.proposal_id = r.proposal_id
     INNER JOIN users s ON s.user_id = p.student_id
     WHERE r.supervisor_id = ?
     ORDER BY r.reviewed_at DESC',
    'i',
    array($supId)
);

$pageTitle = 'Proposal Review History';
$breadcrumb = 'Supervisor Workspace / Review History';
$activeNav = 'history';
require __DIR__ . '/../includes/header.php';
?>

<section class="panel-card">
  <div class="panel-header">
    <h2 class="panel-title">Recorded Review Decisions (<?= count($reviews) ?>)</h2>
  </div>
  <?php if (empty($reviews)): ?>
    <div class="empty-state">
      <i class="fa-solid fa-clock-rotate-left" aria-hidden="true"></i>
      <h3>No Review History Yet</h3>
      <p>Your recorded approvals, correction requests, and rejections will appear here.</p>
    </div>
  <?php else: ?>
    <div class="table-responsive">
      <table class="data-table">
        <thead>
          <tr>
            <th>Proposal Title</th>
            <th>Student</th>
            <th>Decision</th>
            <th>Comments</th>
            <th>Reviewed At</th>
            <th>Action</th>
          </tr>
        </thead>
        <tbody>
          <?php foreach ($reviews as $r): ?>
            <tr>
              <td class="cell-primary"><?= e($r['proposal_title']) ?></td>
              <td>
                <div><?= e($r['student_name']) ?></div>
                <div class="cell-secondary tabular-nums"><?= e($r['registration_number'] ?? '—') ?></div>
              </td>
              <td><?= getStatusBadgeHtml($r['decision']) ?></td>
              <td style="max-width: 320px;"><?= e($r['comments']) ?></td>
              <td class="tabular-nums"><?= e(formatDateTime($r['reviewed_at'])) ?></td>
              <td>
                <a href="review-proposal.php?id=<?= (int)$r['proposal_id'] ?>" class="btn btn-outline btn-sm">Open</a>
              </td>
            </tr>
          <?php endforeach; ?>
        </tbody>
      </table>
    </div>
  <?php endif; ?>
</section>

<?php require __DIR__ . '/../includes/footer.php'; ?>
