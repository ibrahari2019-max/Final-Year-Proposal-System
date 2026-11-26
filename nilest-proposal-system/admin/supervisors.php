<?php
require_once __DIR__ . '/../includes/auth.php';
require_once __DIR__ . '/../includes/functions.php';
require_once __DIR__ . '/../includes/notifications.php';

$currentUser = requireRole('admin');
$conn = getDB();

$search = trim((string)($_GET['q'] ?? ''));
$deptFilter = trim((string)($_GET['department'] ?? ''));
$page = max(1, (int)($_GET['page'] ?? 1));

$where = array("u.role = 'supervisor'");
$types = '';
$params = array();
if ($search !== '') {
    $where[] = '(u.full_name LIKE ? OR u.email LIKE ?)';
    $like = '%' . $search . '%';
    $types .= 'ss';
    array_push($params, $like, $like);
}
if ($deptFilter !== '') {
    $where[] = 'u.department = ?';
    $types .= 's';
    $params[] = $deptFilter;
}
$whereSql = implode(' AND ', $where);

$total = (int)db_scalar($conn, "SELECT COUNT(*) FROM users u WHERE $whereSql", $types, $params);
$pag = buildPagination($total, $page, 10);

$sql = "SELECT u.*,
        (SELECT COUNT(*) FROM supervisor_assignments sa WHERE sa.supervisor_id = u.user_id) AS assigned_students_count,
        (SELECT COUNT(*) FROM proposals p WHERE p.supervisor_id = u.user_id) AS proposals_count
        FROM users u
        WHERE $whereSql
        ORDER BY u.created_at DESC
        LIMIT {$pag['per_page']} OFFSET {$pag['offset']}";
$supervisors = db_fetch_all($conn, $sql, $types, $params);

$csrfToken = getCsrfToken();
$pageTitle = 'Manage Supervisors';
$breadcrumb = 'Administration / Supervisors';
$activeNav = 'supervisors';
require __DIR__ . '/../includes/header.php';
?>

<section class="panel-card">
  <div class="panel-header">
    <h2 class="panel-title">Register New Supervisor</h2>
  </div>
  <div class="panel-body">
    <form method="POST" action="../actions/register-user.php">
      <input type="hidden" name="csrf_token" value="<?= e($csrfToken) ?>">
      <input type="hidden" name="mode" value="create">
      <input type="hidden" name="role" value="supervisor">
      <input type="hidden" name="redirect_to" value="../admin/supervisors.php">

      <div class="dashboard-grid-equal" style="margin-bottom: 0;">
        <div class="form-group">
          <label for="sup_full_name" class="form-label">Full Name <span class="required-mark">*</span></label>
          <input type="text" id="sup_full_name" name="full_name" class="form-control" required placeholder="e.g. Dr. Ibrahim Bello">
        </div>
        <div class="form-group">
          <label for="sup_email" class="form-label">Email Address <span class="required-mark">*</span></label>
          <input type="email" id="sup_email" name="email" class="form-control" required placeholder="supervisor@nilest.edu.ng">
        </div>
        <div class="form-group">
          <label for="sup_dept" class="form-label">Department <span class="required-mark">*</span></label>
          <select id="sup_dept" name="department" class="form-control" required>
            <option value="">Select Department</option>
            <?php foreach (NILEST_DEPARTMENTS as $dept): ?>
              <option value="<?= e($dept) ?>"><?= e($dept) ?></option>
            <?php endforeach; ?>
          </select>
        </div>
        <div class="form-group">
          <label for="sup_pass" class="form-label">Initial Password <span class="required-mark">*</span></label>
          <input type="password" id="sup_pass" name="password" class="form-control" required minlength="6" placeholder="Minimum 6 characters">
        </div>
      </div>

      <button type="submit" class="btn btn-primary">
        <i class="fa-solid fa-user-plus" aria-hidden="true"></i>
        <span>Register Supervisor</span>
      </button>
    </form>
  </div>
</section>

<section class="panel-card">
  <div class="panel-header">
    <h2 class="panel-title">Registered Supervisors (<?= $total ?>)</h2>
  </div>
  <form method="GET" action="supervisors.php" class="filter-bar">
    <div class="filter-field">
      <label for="q">Search Name or Email</label>
      <input type="text" id="q" name="q" class="form-control" value="<?= e($search) ?>" placeholder="Search supervisors...">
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
    <a href="supervisors.php" class="btn btn-outline btn-sm">Reset</a>
  </form>

  <?php if (empty($supervisors)): ?>
    <div class="empty-state">
      <i class="fa-solid fa-chalkboard-user" aria-hidden="true"></i>
      <h3>No Supervisors Found</h3>
      <p>Register a supervisor using the form above.</p>
    </div>
  <?php else: ?>
    <div class="table-responsive">
      <table class="data-table">
        <thead>
          <tr>
            <th>Supervisor</th>
            <th>Department</th>
            <th>Assigned Students</th>
            <th>Proposals</th>
            <th>Status</th>
            <th>Actions</th>
          </tr>
        </thead>
        <tbody>
          <?php foreach ($supervisors as $sup): ?>
            <tr>
              <td>
                <div class="cell-primary"><?= e($sup['full_name']) ?></div>
                <div class="cell-secondary"><?= e($sup['email']) ?></div>
              </td>
              <td><?= e($sup['department']) ?></td>
              <td class="tabular-nums"><?= (int)$sup['assigned_students_count'] ?></td>
              <td class="tabular-nums"><?= (int)$sup['proposals_count'] ?></td>
              <td>
                <span class="status-badge <?= $sup['account_status'] === 'active' ? 'status-active' : 'status-inactive' ?>">
                  <?= e(ucfirst($sup['account_status'])) ?>
                </span>
              </td>
              <td>
                <div class="table-actions">
                  <button type="button" class="btn btn-outline btn-sm"
                    data-edit-user="1"
                    data-user-id="<?= (int)$sup['user_id'] ?>"
                    data-full-name="<?= e($sup['full_name']) ?>"
                    data-email="<?= e($sup['email']) ?>"
                    data-department="<?= e($sup['department']) ?>"
                    data-reg-number=""
                    data-role="supervisor"
                    data-status="<?= e($sup['account_status']) ?>">
                    Edit
                  </button>
                  <form method="POST" action="../actions/register-user.php"
                    data-confirm="Change account status for <?= e($sup['full_name']) ?>?"
                    data-confirm-title="Update Account Status">
                    <input type="hidden" name="csrf_token" value="<?= e($csrfToken) ?>">
                    <input type="hidden" name="mode" value="toggle_status">
                    <input type="hidden" name="user_id" value="<?= (int)$sup['user_id'] ?>">
                    <input type="hidden" name="redirect_to" value="../admin/supervisors.php">
                    <button type="submit" class="btn btn-outline btn-sm">
                      <?= $sup['account_status'] === 'active' ? 'Deactivate' : 'Activate' ?>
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

<!-- Edit Supervisor Modal -->
<div class="modal-backdrop" id="editUserModal" role="dialog" aria-modal="true" aria-labelledby="editUserModalTitle" aria-hidden="true">
  <div class="modal-dialog" style="max-width: 500px;">
    <div class="modal-header">
      <h3 class="modal-title" id="editUserModalTitle">Edit Supervisor Information</h3>
      <button type="button" class="modal-close" data-close-modal="editUserModal" aria-label="Close modal">
        <i class="fa-solid fa-xmark" aria-hidden="true"></i>
      </button>
    </div>
    <form method="POST" action="../actions/register-user.php">
      <input type="hidden" name="csrf_token" value="<?= e($csrfToken) ?>">
      <input type="hidden" name="mode" value="update">
      <input type="hidden" name="redirect_to" value="../admin/supervisors.php">
      <input type="hidden" name="user_id" id="editUserId">

      <div class="form-group">
        <label for="editFullName" class="form-label">Full Name</label>
        <input type="text" id="editFullName" name="full_name" class="form-control" required>
      </div>
      <div class="form-group">
        <label for="editEmail" class="form-label">Email Address</label>
        <input type="email" id="editEmail" name="email" class="form-control" required>
      </div>
      <div id="editRegWrap" style="display: none;">
        <input type="hidden" id="editRegNumber" name="registration_number">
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
