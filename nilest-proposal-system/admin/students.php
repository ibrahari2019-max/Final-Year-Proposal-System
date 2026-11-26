<?php
require_once __DIR__ . '/../includes/auth.php';
require_once __DIR__ . '/../includes/functions.php';
require_once __DIR__ . '/../includes/notifications.php';

$currentUser = requireRole('admin');
$conn = getDB();

$search = trim((string)($_GET['q'] ?? ''));
$deptFilter = trim((string)($_GET['department'] ?? ''));
$page = max(1, (int)($_GET['page'] ?? 1));

$where = array("u.role = 'student'");
$types = '';
$params = array();
if ($search !== '') {
    $where[] = '(u.full_name LIKE ? OR u.email LIKE ? OR u.registration_number LIKE ?)';
    $like = '%' . $search . '%';
    $types .= 'sss';
    array_push($params, $like, $like, $like);
}
if ($deptFilter !== '') {
    $where[] = 'u.department = ?';
    $types .= 's';
    $params[] = $deptFilter;
}
$whereSql = implode(' AND ', $where);

$total = (int)db_scalar($conn, "SELECT COUNT(*) FROM users u WHERE $whereSql", $types, $params);
$pag = buildPagination($total, $page, 10);

$sql = "SELECT u.*, sup.full_name AS supervisor_name
        FROM users u
        LEFT JOIN supervisor_assignments sa ON sa.student_id = u.user_id
        LEFT JOIN users sup ON sup.user_id = sa.supervisor_id
        WHERE $whereSql
        ORDER BY u.created_at DESC
        LIMIT {$pag['per_page']} OFFSET {$pag['offset']}";
$students = db_fetch_all($conn, $sql, $types, $params);

$csrfToken = getCsrfToken();
$pageTitle = 'Manage Students';
$breadcrumb = 'Administration / Students';
$activeNav = 'students';
require __DIR__ . '/../includes/header.php';
?>

<section class="panel-card">
  <div class="panel-header">
    <h2 class="panel-title">Register New Student</h2>
  </div>
  <div class="panel-body">
    <form method="POST" action="../actions/register-user.php">
      <input type="hidden" name="csrf_token" value="<?= e($csrfToken) ?>">
      <input type="hidden" name="mode" value="create">
      <input type="hidden" name="role" value="student">
      <input type="hidden" name="redirect_to" value="../admin/students.php">

      <div class="dashboard-grid-equal" style="margin-bottom: 0;">
        <div class="form-group">
          <label for="stu_full_name" class="form-label">Full Name <span class="required-mark">*</span></label>
          <input type="text" id="stu_full_name" name="full_name" class="form-control" required placeholder="e.g. Amina Yusuf">
        </div>
        <div class="form-group">
          <label for="stu_reg" class="form-label">Registration Number <span class="required-mark">*</span></label>
          <input type="text" id="stu_reg" name="registration_number" class="form-control" required placeholder="e.g. NILEST/SLT/2026/001">
        </div>
        <div class="form-group">
          <label for="stu_email" class="form-label">Email Address <span class="required-mark">*</span></label>
          <input type="email" id="stu_email" name="email" class="form-control" required placeholder="student@nilest.edu.ng">
        </div>
        <div class="form-group">
          <label for="stu_dept" class="form-label">Department <span class="required-mark">*</span></label>
          <select id="stu_dept" name="department" class="form-control" required>
            <option value="">Select Department</option>
            <?php foreach (NILEST_DEPARTMENTS as $dept): ?>
              <option value="<?= e($dept) ?>"><?= e($dept) ?></option>
            <?php endforeach; ?>
          </select>
        </div>
      </div>
      <div class="form-group" style="max-width: 420px;">
        <label for="stu_pass" class="form-label">Initial Password <span class="required-mark">*</span></label>
        <input type="password" id="stu_pass" name="password" class="form-control" required minlength="6" placeholder="Minimum 6 characters">
      </div>
      <button type="submit" class="btn btn-primary">
        <i class="fa-solid fa-user-plus" aria-hidden="true"></i>
        <span>Register Student</span>
      </button>
    </form>
  </div>
</section>

<section class="panel-card">
  <div class="panel-header">
    <h2 class="panel-title">Registered Students (<?= $total ?>)</h2>
  </div>
  <form method="GET" action="students.php" class="filter-bar">
    <div class="filter-field">
      <label for="q">Search Name, Email, or Reg No.</label>
      <input type="text" id="q" name="q" class="form-control" value="<?= e($search) ?>" placeholder="Search students...">
    </div>
    <div class="filter-field">
      <label for="department">Department</label>
      <select id="department" name="department" class="form-control">
        <option value="">All Departments</option>
        <?php foreach (NILEST_DEPARTMENTS as $dept): ?>
          <option value="<?= e($dept) ?>" <?= $deptFilter === $dept ? 'selected' : '' ?>><?= e($dept) ?></option>
        <?php endforeach; ?>
      </select>
    </div>
    <button type="submit" class="btn btn-navy btn-sm">Filter</button>
    <a href="students.php" class="btn btn-outline btn-sm">Reset</a>
  </form>

  <?php if (empty($students)): ?>
    <div class="empty-state">
      <i class="fa-solid fa-user-graduate" aria-hidden="true"></i>
      <h3>No Students Found</h3>
      <p>Register a new student above or adjust your search filters.</p>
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
            <th>Status</th>
            <th>Actions</th>
          </tr>
        </thead>
        <tbody>
          <?php foreach ($students as $stu): ?>
            <tr>
              <td>
                <div class="cell-primary"><?= e($stu['full_name']) ?></div>
                <div class="cell-secondary"><?= e($stu['email']) ?></div>
              </td>
              <td class="tabular-nums"><?= e($stu['registration_number'] ?? '—') ?></td>
              <td><?= e($stu['department']) ?></td>
              <td><?= e($stu['supervisor_name'] ?? 'Not assigned') ?></td>
              <td>
                <span class="status-badge <?= $stu['account_status'] === 'active' ? 'status-active' : 'status-inactive' ?>">
                  <?= e(ucfirst($stu['account_status'])) ?>
                </span>
              </td>
              <td>
                <div class="table-actions">
                  <button type="button" class="btn btn-outline btn-sm"
                    data-edit-user="1"
                    data-user-id="<?= (int)$stu['user_id'] ?>"
                    data-full-name="<?= e($stu['full_name']) ?>"
                    data-email="<?= e($stu['email']) ?>"
                    data-department="<?= e($stu['department']) ?>"
                    data-reg-number="<?= e($stu['registration_number'] ?? '') ?>"
                    data-role="student"
                    data-status="<?= e($stu['account_status']) ?>">
                    Edit
                  </button>
                  <form method="POST" action="../actions/register-user.php"
                    data-confirm="Change account status for <?= e($stu['full_name']) ?>?"
                    data-confirm-title="Update Account Status">
                    <input type="hidden" name="csrf_token" value="<?= e($csrfToken) ?>">
                    <input type="hidden" name="mode" value="toggle_status">
                    <input type="hidden" name="user_id" value="<?= (int)$stu['user_id'] ?>">
                    <input type="hidden" name="redirect_to" value="../admin/students.php">
                    <button type="submit" class="btn btn-outline btn-sm">
                      <?= $stu['account_status'] === 'active' ? 'Deactivate' : 'Activate' ?>
                    </button>
                  </form>
                </div>
              </td>
            </tr>
          <?php endforeach; ?>
        </tbody>
      </table>
    </div>
    <div class="pagination-bar tabular-nums">
      <span>Showing <?= $pag['start'] ?>–<?= $pag['end'] ?> of <?= $pag['total'] ?></span>
      <div class="pagination-links">
        <?php for ($p = 1; $p <= $pag['total_pages']; $p++): ?>
          <a href="?page=<?= $p ?>&q=<?= urlencode($search) ?>&department=<?= urlencode($deptFilter) ?>"
             class="page-btn <?= $p === $pag['page'] ? 'is-current' : '' ?>"><?= $p ?></a>
        <?php endfor; ?>
      </div>
    </div>
  <?php endif; ?>
</section>

<!-- Edit User Modal -->
<div class="modal-backdrop" id="editUserModal" role="dialog" aria-modal="true" aria-labelledby="editUserModalTitle" aria-hidden="true">
  <div class="modal-dialog" style="max-width: 500px;">
    <div class="modal-header">
      <h3 class="modal-title" id="editUserModalTitle">Edit Student Information</h3>
      <button type="button" class="modal-close" data-close-modal="editUserModal" aria-label="Close modal">
        <i class="fa-solid fa-xmark" aria-hidden="true"></i>
      </button>
    </div>
    <form method="POST" action="../actions/register-user.php">
      <input type="hidden" name="csrf_token" value="<?= e($csrfToken) ?>">
      <input type="hidden" name="mode" value="update">
      <input type="hidden" name="redirect_to" value="../admin/students.php">
      <input type="hidden" name="user_id" id="editUserId">

      <div class="form-group">
        <label for="editFullName" class="form-label">Full Name</label>
        <input type="text" id="editFullName" name="full_name" class="form-control" required>
      </div>
      <div class="form-group">
        <label for="editEmail" class="form-label">Email Address</label>
        <input type="email" id="editEmail" name="email" class="form-control" required>
      </div>
      <div class="form-group" id="editRegWrap">
        <label for="editRegNumber" class="form-label">Registration Number</label>
        <input type="text" id="editRegNumber" name="registration_number" class="form-control">
      </div>
      <div class="form-group">
        <label for="editDepartment" class="form-label">Department</label>
        <select id="editDepartment" name="department" class="form-control" required>
          <?php foreach (NILEST_DEPARTMENTS as $dept): ?>
            <option value="<?= e($dept) ?>"><?= e($dept) ?></option>
          <?php endforeach; ?>
        </select>
      </div>
      <div class="form-group">
        <label for="editAccountStatus" class="form-label">Account Status</label>
        <select id="editAccountStatus" name="account_status" class="form-control">
          <option value="active">Active</option>
          <option value="inactive">Inactive</option>
        </select>
      </div>
      <div class="modal-actions">
        <button type="button" class="btn btn-outline btn-sm" data-close-modal="editUserModal">Cancel</button>
        <button type="submit" class="btn btn-primary btn-sm">Save Changes</button>
      </div>
    </form>
  </div>
</div>

<?php require __DIR__ . '/../includes/footer.php'; ?>
