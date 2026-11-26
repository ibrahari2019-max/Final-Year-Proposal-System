<?php
require_once __DIR__ . '/../includes/auth.php';
require_once __DIR__ . '/../includes/functions.php';
require_once __DIR__ . '/../includes/notifications.php';

$currentUser = requireRole('admin');
$conn = getDB();

$proposalId = (int)($_GET['id'] ?? 0);
if ($proposalId <= 0) {
    setFlash('error', 'Invalid proposal ID.');
    header('Location: proposals.php');
    exit;
}

$proposal = db_fetch_one(
    $conn,
    'SELECT p.*, s.full_name AS student_name, s.email AS student_email, s.registration_number,
            sup.full_name AS supervisor_name, sup.email AS supervisor_email
     FROM proposals p
     INNER JOIN users s ON s.user_id = p.student_id
     LEFT JOIN users sup ON sup.user_id = p.supervisor_id
     WHERE p.proposal_id = ? LIMIT 1',
    'i',
    array($proposalId)
);

if (!$proposal) {
    setFlash('error', 'Proposal record not found.');
    header('Location: proposals.php');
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
    'SELECT h.*, u.full_name AS changed_by_name, u.role AS changed_by_role
     FROM proposal_status_history h
     INNER JOIN users u ON u.user_id = h.changed_by
     WHERE h.proposal_id = ?
     ORDER BY h.changed_at DESC, h.history_id DESC',
    'i',
    array($proposalId)
);

$pageTitle = 'Proposal Details';
$breadcrumb = 'Administration / Proposals / Details';
$activeNav = 'proposals';
require __DIR__ . '/../includes/header.php';
?>

<div style="margin-bottom: 16px;">
  <a href="proposals.php" class="btn btn-outline btn-sm"><i class="fa-solid fa-arrow-left" aria-hidden="true"></i> Back to Proposals</a>
</div>

<section class="panel-card">
  <div class="panel-header">
    <div>
      <h2 class="panel-title"><?= e($proposal['title']) ?></h2>
    </div>
    <div style="display: flex; align-items: center; gap: 10px;">
      <?= getStatusBadgeHtml($proposal['status']) ?>
      <a href="../download.php?proposal_id=<?= (int)$proposal['proposal_id'] ?>" class="btn btn-primary btn-sm">
        <i class="fa-solid fa-download" aria-hidden="true"></i> Download Latest
      </a>
    </div>
  </div>
  <div class="panel-body">
    <div class="detail-meta-grid">
      <div class="detail-meta-item">
        <label>Student Name</label>
        <div class="value"><?= e($proposal['student_name']) ?></div>
      </div>
      <div class="detail-meta-item">
        <label>Registration Number</label>
        <div class="value tabular-nums"><?= e($proposal['registration_number'] ?? '—') ?></div>
      </div>
      <div class="detail-meta-item">
        <label>Department</label>
        <div class="value"><?= e($proposal['department']) ?></div>
      </div>
      <div class="detail-meta-item">
        <label>Assigned Supervisor</label>
        <div class="value"><?= e($proposal['supervisor_name'] ?? 'Unassigned') ?></div>
      </div>
      <div class="detail-meta-item">
        <label>Submitted Date</label>
        <div class="value tabular-nums"><?= e(formatDateTime($proposal['submitted_at'])) ?></div>
      </div>
      <div class="detail-meta-item">
        <label>Last Updated</label>
        <div class="value tabular-nums"><?= e(formatDateTime($proposal['updated_at'])) ?></div>
      </div>
    </div>

    <h3 style="font-size: 0.95rem; font-weight: 600; color: var(--navy-900); margin: 0 0 10px;">Project Abstract / Summary</h3>
    <div class="abstract-box"><?= e($proposal['abstract']) ?></div>
  </div>
</section>

<div class="dashboard-grid-equal">
  <section class="panel-card">
    <div class="panel-header">
      <h3 class="panel-title">Document Version History (<?= count($versions) ?>)</h3>
    </div>
    <div class="panel-body">
      <ul class="timeline-list">
        <?php foreach ($versions as $v): ?>
          <li class="timeline-item">
            <div class="timeline-head">
              <span class="timeline-actor">
                Version <?= (int)$v['version_number'] ?> — <?= (int)$v['version_number'] === 1 ? 'Initial Submission' : 'Revision ' . ((int)$v['version_number'] - 1) ?>
              </span>
              <a href="../download.php?version_id=<?= (int)$v['version_id'] ?>" class="btn btn-outline btn-sm">
                <i class="fa-solid fa-download" aria-hidden="true"></i> Download
              </a>
            </div>
            <p class="timeline-body">
              Uploaded by <?= e($v['uploader_name']) ?> · <span class="tabular-nums"><?= e(formatDateTime($v['uploaded_at'])) ?></span>
            </p>
          </li>
        <?php endforeach; ?>
      </ul>
    </div>
  </section>

  <section class="panel-card">
    <div class="panel-header">
      <h3 class="panel-title">Supervisor Review Comments</h3>
    </div>
    <div class="panel-body">
      <?php if (empty($reviews)): ?>
        <p style="color: var(--text-muted); margin: 0;">No supervisor review feedback recorded yet.</p>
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
</div>

<section class="panel-card">
  <div class="panel-header">
    <h3 class="panel-title">Status Change Audit Trail</h3>
  </div>
  <div class="panel-body">
    <ul class="timeline-list">
      <?php foreach ($history as $h): ?>
        <li class="timeline-item">
          <div class="timeline-head">
            <span class="timeline-actor">
              <?= $h['previous_status'] ? e($h['previous_status']) . ' &rarr; ' : '' ?><?= e($h['new_status']) ?>
            </span>
            <span class="timeline-date"><?= e(formatDateTime($h['changed_at'])) ?></span>
          </div>
          <p class="timeline-body">
            Updated by <?= e($h['changed_by_name']) ?> (<?= e($h['changed_by_role']) ?>)
            <?php if (!empty($h['remarks'])): ?> — <?= e($h['remarks']) ?><?php endif; ?>
          </p>
        </li>
      <?php endforeach; ?>
    </ul>
  </div>
</section>

<?php require __DIR__ . '/../includes/footer.php'; ?>
