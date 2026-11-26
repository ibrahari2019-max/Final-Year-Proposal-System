<?php
require_once __DIR__ . '/../includes/auth.php';
require_once __DIR__ . '/../includes/functions.php';
require_once __DIR__ . '/../includes/notifications.php';

$currentUser = requireRole('student');
$conn = getDB();
$assignedSupervisor = getAssignedSupervisorForStudent($conn, (int)$currentUser['user_id']);
$csrfToken = getCsrfToken();

$pageTitle = 'Submit New Proposal';
$breadcrumb = 'Student Portal / Submit Proposal';
$activeNav = 'submit';
require __DIR__ . '/../includes/header.php';
?>

<section class="panel-card" style="max-width: 860px;">
  <div class="panel-header">
    <h2 class="panel-title">Project Proposal Submission Form</h2>
  </div>
  <div class="panel-body">
    <form method="POST" action="../actions/submit-proposal.php" enctype="multipart/form-data">
      <input type="hidden" name="csrf_token" value="<?= e($csrfToken) ?>">

      <div class="form-group">
        <label for="title" class="form-label">Project Title <span class="required-mark">*</span></label>
        <input type="text" id="title" name="title" class="form-control" required maxlength="255" placeholder="Enter your full approved or proposed project title">
      </div>

      <div class="dashboard-grid-equal" style="margin-bottom: 0;">
        <div class="form-group">
          <label for="department" class="form-label">Department <span class="required-mark">*</span></label>
          <select id="department" name="department" class="form-control" required>
            <?php foreach (NILEST_DEPARTMENTS as $dept): ?>
              <option value="<?= e($dept) ?>" <?= $currentUser['department'] === $dept ? 'selected' : '' ?>><?= e($dept) ?></option>
            <?php endforeach; ?>
            <?php if (!in_array($currentUser['department'], NILEST_DEPARTMENTS, true)): ?>
              <option value="<?= e($currentUser['department']) ?>" selected><?= e($currentUser['department']) ?></option>
            <?php endif; ?>
          </select>
        </div>

        <div class="form-group">
          <label for="assigned_supervisor" class="form-label">Assigned Supervisor</label>
          <input type="text" id="assigned_supervisor" class="form-control" readonly
            value="<?= e($assignedSupervisor ? $assignedSupervisor['full_name'] . ' (' . $assignedSupervisor['department'] . ')' : 'Not yet assigned by Administrator') ?>">
        </div>
      </div>

      <div class="form-group">
        <label for="abstract" class="form-label">Project Abstract / Summary <span class="required-mark">*</span></label>
        <textarea id="abstract" name="abstract" class="form-control" rows="7" required placeholder="Provide a clear summary of your research problem, objectives, methodology, and expected outcomes..."></textarea>
      </div>

      <div class="form-group">
        <label for="document" class="form-label">Upload Proposal Document (PDF, DOC, DOCX — Max 10MB) <span class="required-mark">*</span></label>
        <input type="file" id="document" name="document" class="form-control" accept=".pdf,.doc,.docx,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document" data-max-mb="10" required>
        <p class="form-hint">Supported formats: PDF, DOC, DOCX. Maximum allowed file size is 10MB.</p>
      </div>

      <div style="display: flex; align-items: center; gap: 12px; flex-wrap: wrap; margin-top: 24px;">
        <button type="submit" name="submit_mode" value="submit" class="btn btn-primary">
          <i class="fa-solid fa-paper-plane" aria-hidden="true"></i>
          <span>Submit Proposal for Review</span>
        </button>
        <button type="submit" name="submit_mode" value="draft" class="btn btn-outline">
          <i class="fa-regular fa-floppy-disk" aria-hidden="true"></i>
          <span>Save as Draft</span>
        </button>
        <a href="dashboard.php" class="btn btn-outline">Cancel</a>
      </div>
    </form>
  </div>
</section>

<?php require __DIR__ . '/../includes/footer.php'; ?>
