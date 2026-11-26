<?php
require_once __DIR__ . '/../includes/auth.php';
require_once __DIR__ . '/../includes/functions.php';
require_once __DIR__ . '/../includes/notifications.php';

$currentUser = requireRole('student');
$conn = getDB();

$proposalId = (int)($_GET['id'] ?? 0);
if ($proposalId <= 0) {
    setFlash('error', 'Invalid proposal ID.');
    header('Location: my-proposals.php');
    exit;
}

$proposal = db_fetch_one(
    $conn,
    'SELECT p.*, sup.full_name AS supervisor_name, sup.email AS supervisor_email
     FROM proposals p
     LEFT JOIN users sup ON sup.user_id = p.supervisor_id
     WHERE p.proposal_id = ? AND p.student_id = ? LIMIT 1',
    'ii',
    array($proposalId, (int)$currentUser['user_id'])
);

if (!$proposal) {
    setFlash('error', 'Proposal not found or you do not have access.');
    header('Location: my-proposals.php');
    exit;
}

$versions = db_fetch_all(
    $conn,
    'SELECT pv.*, u.full_name AS uploader_name
     FROM proposal_versions pv
     INNER JOIN users u ON u.user_id = pv.uploaded_by
     WHERE pv.proposal_id = ?
     ORDER BY pv.version_number DESC',
    'i',
    array($proposalId)
);

$reviews = db_fetch_all(
    $conn,
    'SELECT r.*, u.full_name AS supervisor_name
     FROM reviews r
     INNER JOIN users u ON u.user_id = r.supervisor_id
     WHERE r.proposal_id = ?
     ORDER BY r.reviewed_at DESC',
    'i',
    array($proposalId)
);

$history = db_fetch_all(
    $conn,
    'SELECT h.*, u.full_name AS changed_by_name
     FROM proposal_status_history h
     INNER JOIN users u ON u.user_id = h.changed_by
     WHERE h.proposal_id = ?
     ORDER BY h.changed_at DESC, h.history_id DESC',
    'i',
    array($proposalId)
);

$pageTitle = 'Proposal Details';
$breadcrumb = 'Student Portal / My Proposals / Details';
$activeNav = 'proposals';
require __DIR__ . '/../includes/header.php';
?>

<div style="margin-bottom: 16px; display: flex; gap: 10px; flex-wrap: wrap;">
  <a href="my-proposals.php" class="btn btn-outline btn-sm"><i class="fa-solid fa-arrow-left" aria-hidden="true"></i> Back to My Proposals</a>
  <?php if (in_array($proposal['status'], ['Revision Required', 'Draft'], true)): ?>
    <a href="revision.php?id=<?= (int)$proposal['proposal_id'] ?>" class="btn btn-warning btn-sm">
      <i class="fa-solid fa-upload" aria-hidden="true"></i>
      <span><?= $proposal['status'] === 'Draft' ? 'Finalize & Submit Draft' : 'Upload Revised Proposal' ?></span>
    </a>
  <?php endif; ?>
</div>

<section class="panel-card">
  <div class="panel-header">
    <h2 class="panel-title"><?= e($proposal['title']) ?></h2>
    <div style="display: flex; align-items: center; gap: 10px;">
      <?= getStatusBadgeHtml($proposal['status']) ?>
      <a href="../download.php?proposal_id=<?= (int)$proposal['proposal_id'] ?>" class="btn btn-navy btn-sm">
        <i class="fa-solid fa-download" aria-hidden="true"></i> Download Current
      </a>
    </div>
  </div>
  <div class="panel-body">
    <div class="detail-meta-grid">
      <div class="detail-meta-item">
        <label>Department</label>
        <div class="value"><?= e($proposal['department']) ?></div>
      </div>
      <div class="detail-meta-item">
        <label>Assigned Supervisor</label>
        <div class="value"><?= e($proposal['supervisor_name'] ?? 'Awaiting Assignment') ?></div>
      </div>
      <div class="detail-meta-item">
        <label>Submission Date</label>
        <div class="value tabular-nums"><?= e(formatDateTime($proposal['submitted_at'])) ?></div>
      </div>
    </div>

    <h3 style="font-size: 0.95rem; font-weight: 600; color: var(--navy-900); margin: 0 0 10px;">Project Abstract</h3>
    <div class="abstract-box"><?= e($proposal['abstract']) ?></div>
  </div>
</section>

<div class="dashboard-grid-equal">
  <section class="panel-card">
    <div class="panel-header">
      <h3 class="panel-title">Supervisor Feedback &amp; Decisions</h3>
    </div>
    <div class="panel-body">
      <?php if (empty($reviews)): ?>
        <p style="color: var(--text-muted); margin: 0;">No supervisor comments or decisions have been recorded yet.</p>
      <?php else: ?>
        <ul class="timeline-list">
          <?php foreach ($reviews as $r): ?>
            <li class="timeline-item">
              <div class="timeline-head">
                <span class="timeline-actor"><?= e($r['supervisor_name']) ?></span>
                <?= getStatusBadgeHtml($r['decision']) ?>
              </div>
              <p class="timeline-body" style="margin-bottom: 6px;"><?= e($r['comments']) ?></p>
              <span class="timeline-date"><?= e(formatDateTime($r['reviewed_at'])) ?></span>
            </li>
          <?php endforeach; ?>
        </ul>
      <?php endif; ?>
    </div>
  </section>

  <section class="panel-card">
    <div class="panel-header">
      <h3 class="panel-title">Document Versions (<?= count($versions) ?>)</h3>
    </div>
    <div class="panel-body">
      <ul class="timeline-list">
        <?php foreach ($versions as $v): ?>
          <li class="timeline-item">
            <div class="timeline-head">
              <span class="timeline-actor">
                Version <?= (int)$v['version_number'] ?> — <?= (int)$v['version_number'] === 1 ? 'Initial Submission' : 'Correction ' . ((int)$v['version_number'] - 1) ?>
              </span>
              <a href="../download.php?version_id=<?= (int)$v['version_id'] ?>" class="btn btn-outline btn-sm">
                <i class="fa-solid fa-download" aria-hidden="true"></i> Download
              </a>
            </div>
            <span class="timeline-date"><?= e(formatDateTime($v['uploaded_at'])) ?></span>
          </li>
        <?php endforeach; ?>
      </ul>
    </div>
  </section>
</div>

<section class="panel-card">
  <div class="panel-header">
    <h3 class="panel-title">Submission &amp; Status History</h3>
  </div>
  <div class="panel-body">
    <ul class="timeline-list">
      <?php foreach ($history as $h): ?>
        <li class="timeline-item">
          <div class="timeline-head">
            <span class="timeline-actor"><?= $h['previous_status'] ? e($h['previous_status']) . ' &rarr; ' : '' ?><?= e($h['new_status']) ?></span>
            <span class="timeline-date"><?= e(formatDateTime($h['changed_at'])) ?></span>
          </div>
          <p class="timeline-body">
            By <?= e($h['changed_by_name']) ?><?php if (!empty($h['remarks'])): ?> — <?= e($h['remarks']) ?><?php endif; ?>
          </p>
        </li>
      <?php endforeach; ?>
    </ul>
  </div>
</section>

<?php require __DIR__ . '/../includes/footer.php'; ?>
