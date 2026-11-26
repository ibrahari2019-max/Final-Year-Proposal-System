<?php
require_once __DIR__ . '/../includes/auth.php';
require_once __DIR__ . '/../includes/functions.php';
require_once __DIR__ . '/../includes/notifications.php';

$currentUser = requireRole('student');
$conn = getDB();

$proposalId = (int)($_GET['id'] ?? 0);
$proposal = db_fetch_one(
    $conn,
    'SELECT * FROM proposals WHERE proposal_id = ? AND student_id = ? LIMIT 1',
    'ii',
    array($proposalId, (int)$currentUser['user_id'])
);

if (!$proposal) {
    setFlash('error', 'Proposal not found.');
    header('Location: my-proposals.php');
    exit;
}

if (!in_array($proposal['status'], array('Revision Required', 'Draft'), true)) {
    setFlash('warning', 'This proposal is not currently open for revision uploads.');
    header('Location: proposal-details.php?id=' . $proposalId);
    exit;
}

$reviews = db_fetch_all(
    $conn,
    'SELECT r.*, u.full_name AS supervisor_name FROM reviews r INNER JOIN users u ON u.user_id = r.supervisor_id WHERE r.proposal_id = ? ORDER BY r.reviewed_at DESC LIMIT 3',
    'i',
    array($proposalId)
);

$csrfToken = getCsrfToken();
$pageTitle = 'Upload Proposal Revision';
$breadcrumb = 'Student Portal / Upload Revision';
$activeNav = 'proposals';
require __DIR__ . '/../includes/header.php';
?>

<div style="margin-bottom: 16px;">
  <a href="proposal-details.php?id=<?= (int)$proposal['proposal_id'] ?>" class="btn btn-outline btn-sm">
    <i class="fa-solid fa-arrow-left" aria-hidden="true"></i> Back to Proposal Details
  </a>
</div>

<?php if (!empty($reviews)): ?>
  <section class="panel-card" style="max-width: 860px;">
    <div class="panel-header">
      <h2 class="panel-title">Supervisor Feedback to Address</h2>
    </div>
    <div class="panel-body">
      <ul class="timeline-list">
        <?php foreach ($reviews as $r): ?>
          <li class="timeline-item">
            <div class="timeline-head">
              <span class="timeline-actor"><?= e($r['supervisor_name']) ?></span>
              <?= getStatusBadgeHtml($r['decision']) ?>
            </div>
            <p class="timeline-body"><?= e($r['comments']) ?></p>
          </li>
        <?php endforeach; ?>
      </ul>
    </div>
  </section>
<?php endif; ?>

<section class="panel-card" style="max-width: 860px;">
  <div class="panel-header">
    <h2 class="panel-title">Submit Corrected Document</h2>
    <?= getStatusBadgeHtml($proposal['status']) ?>
  </div>
  <div class="panel-body">
    <form method="POST" action="../actions/upload-revision.php" enctype="multipart/form-data">
      <input type="hidden" name="csrf_token" value="<?= e($csrfToken) ?>">
      <input type="hidden" name="proposal_id" value="<?= (int)$proposal['proposal_id'] ?>">

      <div class="form-group">
        <label for="title" class="form-label">Project Title <span class="required-mark">*</span></label>
        <input type="text" id="title" name="title" class="form-control" required value="<?= e($proposal['title']) ?>">
      </div>

      <div class="form-group">
        <label for="abstract" class="form-label">Updated Abstract <span class="required-mark">*</span></label>
        <textarea id="abstract" name="abstract" class="form-control" rows="6" required><?= e($proposal['abstract']) ?></textarea>
      </div>

      <div class="form-group">
        <label for="revision_notes" class="form-label">Summary of Corrections Made</label>
        <input type="text" id="revision_notes" name="revision_notes" class="form-control" placeholder="Briefly describe the changes made in this revision">
      </div>

      <div class="form-group">
        <label for="document" class="form-label">Upload Revised Document (PDF, DOC, DOCX — Max 10MB) <span class="required-mark">*</span></label>
        <input type="file" id="document" name="document" class="form-control" accept=".pdf,.doc,.docx" data-max-mb="10" required>
        <p class="form-hint">Previous uploaded versions are automatically preserved in the proposal archive.</p>
      </div>

      <button type="submit" class="btn btn-primary">
        <i class="fa-solid fa-cloud-arrow-up" aria-hidden="true"></i>
        <span>Upload Revised Version &amp; Resubmit</span>
      </button>
    </form>
  </div>
</section>

<?php require __DIR__ . '/../includes/footer.php'; ?>
