<?php
require_once __DIR__ . '/../includes/auth.php';
require_once __DIR__ . '/../includes/functions.php';
require_once __DIR__ . '/../includes/notifications.php';

$currentUser = requireRole('admin');
$conn = getDB();

$students = db_fetch_all($conn, "SELECT user_id, full_name, registration_number, department FROM users WHERE role = 'student' AND account_status = 'active' ORDER BY full_name ASC");
$supervisors = db_fetch_all($conn, "SELECT user_id, full_name, department FROM users WHERE role = 'supervisor' AND account_status = 'active' ORDER BY full_name ASC");

$assignments = db_fetch_all(
    $conn,
    "SELECT sa.assignment_id, sa.assigned_at,
            stu.user_id AS student_id, stu.full_name AS student_name, stu.registration_number, stu.department AS student_dept,
            sup.full_name AS supervisor_name, sup.department AS supervisor_dept,
            adm.full_name AS assigned_by_name
     FROM supervisor_assignments sa
     INNER JOIN users stu ON stu.user_id = sa.student_id
     INNER JOIN users sup ON sup.user_id = sa.supervisor_id
     INNER JOIN users adm ON adm.user_id = sa.assigned_by
     ORDER BY sa.assigned_at DESC"
);

$csrfToken = getCsrfToken();
$pageTitle = 'Assign Supervisor';
$breadcrumb = 'Administration / Assign Supervisor';
$activeNav = 'assign';
require __DIR__ . '/../includes/header.php';
?>

<section class="panel-card">
  <div class="panel-header">
    <h2 class="panel-title">Assign Supervisor to Student</h2>
  </div>
  <div class="panel-body">
    <?php if (empty($students) || empty($supervisors)): ?>
      <div class="notice-box">
        Both active students and active supervisors are required before creating an assignment.
        <a href="students.php">Manage Students</a> or <a href="supervisors.php">Manage Supervisors</a>.
      </div>
    <?php else: ?>
      <form method="POST" action="../actions/assign-supervisor.php">
        <input type="hidden" name="csrf_token" value="<?= e($csrfToken) ?>">
        <div class="dashboard-grid-equal" style="margin-bottom: 0;">
          <div class="form-group">
            <label for="student_id" class="form-label">Select Student <span class="required-mark">*</span></label>
            <select id="student_id" name="student_id" class="form-control" required>
              <option value="">Choose a student...</option>
              <?php foreach ($students as $s): ?>
                <option value="<?= (int)$s['user_id'] ?>">
                  <?= e($s['full_name']) ?> (<?= e($s['registration_number'] ?? 'No Reg') ?> — <?= e($s['department']) ?>)
                </option>
              <?php endforeach; ?>
            </select>
          </div>
          <div class="form-group">
            <label for="supervisor_id" class="form-label">Select Supervisor <span class="required-mark">*</span></label>
            <select id="supervisor_id" name="supervisor_id" class="form-control" required>
              <option value="">Choose a supervisor...</option>
              <?php foreach ($supervisors as $sup): ?>
                <option value="<?= (int)$sup['user_id'] ?>">
                  <?= e($sup['full_name']) ?> (<?= e($sup['department']) ?>)
                </option>
              <?php endforeach; ?>
            </select>
          </div>
        </div>
        <button type="submit" class="btn btn-primary">
          <i class="fa-solid fa-link" aria-hidden="true"></i>
          <span>Save Supervisor Assignment</span>
        </button>
      </form>
    <?php endif; ?>
  </div>
</section>

<section class="panel-card">
  <div class="panel-header">
    <h2 class="panel-title">Current Student-Supervisor Assignments (<?= count($assignments) ?>)</h2>
  </div>
  <?php if (empty($assignments)): ?>
    <div class="empty-state">
      <i class="fa-solid fa-link" aria-hidden="true"></i>
      <h3>No Assignments Recorded</h3>
      <p>Use the form above to pair a student with an academic supervisor.</p>
    </div>
  <?php else: ?>
    <div class="table-responsive">
      <table class="data-table">
        <thead>
          <tr>
            <th>Student</th>
            <th>Reg. Number</th>
            <th>Department</th>
            <th>Assigned Supervisor</th>
            <th>Assigned By</th>
            <th>Assigned Date</th>
          </tr>
        </thead>
        <tbody>
          <?php foreach ($assignments as $a): ?>
            <tr>
              <td class="cell-primary"><?= e($a['student_name']) ?></td>
              <td class="tabular-nums"><?= e($a['registration_number'] ?? '—') ?></td>
              <td><?= e($a['student_dept']) ?></td>
              <td>
                <div class="cell-primary"><?= e($a['supervisor_name']) ?></div>
                <div class="cell-secondary"><?= e($a['supervisor_dept']) ?></div>
              </td>
              <td><?= e($a['assigned_by_name']) ?></td>
              <td class="tabular-nums"><?= e(formatDateTime($a['assigned_at'])) ?></td>
            </tr>
          <?php endforeach; ?>
        </tbody>
      </table>
    </div>
  <?php endif; ?>
</section>

<?php require __DIR__ . '/../includes/footer.php'; ?>
