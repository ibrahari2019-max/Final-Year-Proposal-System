<?php
require_once __DIR__ . '/../includes/auth.php';
require_once __DIR__ . '/../includes/functions.php';
require_once __DIR__ . '/../includes/notifications.php';

$currentUser = requireRole('supervisor');
$conn = getDB();
$supId = (int)$currentUser['user_id'];

$proposalId = (int)($_GET['id'] ?? 0);
$proposal = db_fetch_one(
    $conn,
    "SELECT p.*, s.full_name AS student_name, s.email AS student_email, s.registration_number
     FROM proposals p
     INNER JOIN users s ON s.user_id = p.student_id
     WHERE p.proposal_id = ? AND p.supervisor_id = ? AND p.status != 'Draft' LIMIT 1",
    'ii',
    array($proposalId, $supId)
);

if (!$proposal) {
    setFlash('error', 'Proposal not found or you do not have permission to review it.');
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

$csrfToken = getCsrfToken();
$pageTitle = 'Review Proposal';
$breadcrumb = 'Supervisor Workspace / Proposals / Review';
$activeNav = 'proposals';
require __DIR__ . '/../includes/header.php';
?>

<div style="margin-bottom: 16px;">
  <a href="proposals.php" class="btn btn-outline btn-sm"><i class="fa-solid fa-arrow-left" aria-hidden="true"></i> Back to Proposals</a>
</div>

<section class="panel-card">
  <div class="panel-header">
    <h2 class="panel-title"><?= e($proposal['title']) ?></h2>
    <div style="display: flex; align-items: center; gap: 10px;">
      <?= getStatusBadgeHtml($proposal['status']) ?>
      <a href="../download.php?proposal_id=<?= (int)$proposal['proposal_id'] ?>" class="btn btn-navy btn-sm">
        <i class="fa-solid fa-download" aria-hidden="true"></i> Download Document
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
        <label>Submission Date</label>
        <div class="value tabular-nums"><?= e(formatDateTime($proposal['submitted_at'])) ?></div>
      </div>
      <div class="detail-meta-item">
        <label>Current Version</label>
        <div class="value tabular-nums">v<?= count($versions) ?></div>
      </div>
      <div class="detail-meta-item">
        <label>Last Updated</label>
        <div class="value tabular-nums"><?= e(formatDateTime($proposal['updated_at'])) ?></div>
      </div>
    </div>

    <h3 style="font-size: 0.95rem; font-weight: 600; color: var(--navy-900); margin: 0 0 10px;">Project Abstract</h3>
    <div class="abstract-box"><?= e($proposal['abstract']) ?></div>
  </div>
</section>

<?php if ($proposal['status'] !== 'Approved'): ?>
  <section class="panel-card">
    <div class="panel-header">
      <h3 class="panel-title">Supervisor Evaluation &amp; Decision</h3>
    </div>
    <div class="panel-body">
      <form method="POST" action="../actions/review-proposal.php">
        <input type="hidden" name="csrf_token" value="<?= e($csrfToken) ?>">
        <input type="hidden" name="proposal_id" value="<?= (int)$proposal['proposal_id'] ?>">

        <div class="form-group">
          <label for="comments" class="form-label">Review Comments / Correction Remarks / Rejection Explanation</label>
          <textarea id="comments" name="comments" class="form-control" rows="5" placeholder="Enter detailed academic feedback, required methodology corrections, or approval remarks..."></textarea>
          <p class="form-hint">Comments are mandatory when requesting corrections or rejecting a proposal.</p>
        </div>

        <div style="display: flex; align-items: center; gap: 12px; flex-wrap: wrap;">
          <?php if ($proposal['status'] !== 'Under Review'): ?>
            <button type="submit" name="decision" value="under_review" class="btn btn-outline">
              <i class="fa-solid fa-magnifying-glass" aria-hidden="true"></i>
              <span>Mark Under Review</span>
            </button>
          <?php endif; ?>
          <button type="submit" name="decision" value="approve" class="btn btn-success">
            <i class="fa-solid fa-circle-check" aria-hidden="true"></i>
            <span>Approve Proposal</span>
          </button>
          <button type="submit" name="decision" value="request_correction" class="btn btn-warning">
            <i class="fa-solid fa-rotate-left" aria-hidden="true"></i>
            <span>Request Correction</span>
          </button>
          <button type="submit" name="decision" value="reject" class="btn btn-danger">
            <i class="fa-solid fa-circle-xmark" aria-hidden="true"></i>
            <span>Reject Proposal</span>
          </button>
        </div>
      </form>
    </div>
  </section>
<?php endif; ?>

<div class="dashboard-grid-equal">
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
            <span class="timeline-date">Uploaded <?= e(formatDateTime($v['uploaded_at'])) ?></span>
          </li>
        <?php endforeach; ?>
      </ul>
    </div>
  </section>

  <section class="panel-card">
    <div class="panel-header">
      <h3 class="panel-title">Previous Review Comments</h3>
    </div>
    <div class="panel-body">
      <?php if (empty($reviews)): ?>
        <p style="color: var(--text-muted); margin: 0;">No prior review remarks recorded for this proposal.</p>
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

<?php require __DIR__ . '/../includes/footer.php'; ?>
