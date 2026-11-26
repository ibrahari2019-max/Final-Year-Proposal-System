<?php
require_once __DIR__ . '/../includes/auth.php';
require_once __DIR__ . '/../includes/functions.php';
require_once __DIR__ . '/../includes/notifications.php';

$currentUser = requireRole('student');
$csrfToken = getCsrfToken();

$pageTitle = 'My Profile';
$breadcrumb = 'Student Portal / Settings';
$activeNav = 'settings';
require __DIR__ . '/../includes/header.php';
?>

<div class="dashboard-grid-equal">
  <section class="panel-card">
    <div class="panel-header">
      <h2 class="panel-title">Personal Profile</h2>
    </div>
    <div class="panel-body">
      <form method="POST" action="../actions/update-profile.php">
        <input type="hidden" name="csrf_token" value="<?= e($csrfToken) ?>">
        <input type="hidden" name="action_type" value="profile">

        <div class="form-group">
          <label for="full_name" class="form-label">Full Name <span class="required-mark">*</span></label>
          <input type="text" id="full_name" name="full_name" class="form-control" required value="<?= e($currentUser['full_name']) ?>">
        </div>

        <div class="form-group">
          <label for="registration_number" class="form-label">Registration Number</label>
          <input type="text" id="registration_number" class="form-control" readonly value="<?= e($currentUser['registration_number'] ?? '—') ?>">
        </div>

        <div class="form-group">
          <label for="email" class="form-label">Email Address</label>
          <input type="email" id="email" class="form-control" readonly value="<?= e($currentUser['email']) ?>">
        </div>

        <div class="form-group">
          <label for="department" class="form-label">Department <span class="required-mark">*</span></label>
          <select id="department" name="department" class="form-control" required>
            <?php foreach (NILEST_DEPARTMENTS as $dept): ?>
              <option value="<?= e($dept) ?>" <?= $currentUser['department'] === $dept ? 'selected' : '' ?>><?= e($dept) ?></option>
            <?php endforeach; ?>
          </select>
        </div>

        <button type="submit" class="btn btn-primary">Save Profile</button>
      </form>
    </div>
  </section>

  <section class="panel-card">
    <div class="panel-header">
      <h2 class="panel-title">Change Password</h2>
    </div>
    <div class="panel-body">
      <form method="POST" action="../actions/update-profile.php">
        <input type="hidden" name="csrf_token" value="<?= e($csrfToken) ?>">
        <input type="hidden" name="action_type" value="password">

        <div class="form-group">
          <label for="current_password" class="form-label">Current Password <span class="required-mark">*</span></label>
          <input type="password" id="current_password" name="current_password" class="form-control" required>
        </div>

        <div class="form-group">
          <label for="new_password" class="form-label">New Password <span class="required-mark">*</span></label>
          <input type="password" id="new_password" name="new_password" class="form-control" required minlength="6">
        </div>

        <div class="form-group">
          <label for="confirm_password" class="form-label">Confirm New Password <span class="required-mark">*</span></label>
          <input type="password" id="confirm_password" name="confirm_password" class="form-control" required minlength="6">
        </div>

        <button type="submit" class="btn btn-navy">Change Password</button>
      </form>
    </div>
  </section>
</div>

<?php require __DIR__ . '/../includes/footer.php'; ?>
