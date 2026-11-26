<?php
require_once __DIR__ . '/../includes/auth.php';
require_once __DIR__ . '/../includes/functions.php';
require_once __DIR__ . '/../includes/notifications.php';

$currentUser = requireRole('admin');
$conn = getDB();

$search = trim((string)($_GET['q'] ?? ''));
$roleFilter = trim((string)($_GET['role'] ?? ''));
$statusFilter = trim((string)($_GET['status'] ?? ''));
$page = max(1, (int)($_GET['page'] ?? 1));

$where = array('1=1');
$types = '';
$params = array();
if ($search !== '') {
    $where[] = '(full_name LIKE ? OR email LIKE ? OR registration_number LIKE ?)';
    $like = '%' . $search . '%';
    $types .= 'sss';
    array_push($params, $like, $like, $like);
}
if (in_array($roleFilter, array('admin', 'student', 'supervisor'), true)) {
    $where[] = 'role = ?';
    $types .= 's';
    $params[] = $roleFilter;
}
if (in_array($statusFilter, array('active', 'inactive'), true)) {
    $where[] = 'account_status = ?';
    $types .= 's';
    $params[] = $statusFilter;
}
$whereSql = implode(' AND ', $where);

$total = (int)db_scalar($conn, "SELECT COUNT(*) FROM users WHERE $whereSql", $types, $params);
$pag = buildPagination($total, $page, 12);

$users = db_fetch_all(
    $conn,
    "SELECT * FROM users WHERE $whereSql ORDER BY created_at DESC LIMIT {$pag['per_page']} OFFSET {$pag['offset']}",
    $types,
    $params
);

$csrfToken = getCsrfToken();
$pageTitle = 'User Accounts';
$breadcrumb = 'Administration / Users';
$activeNav = 'users';
require __DIR__ . '/../includes/header.php';
?>

<section class="panel-card">
  <div class="panel-header">
    <h2 class="panel-title">All System Users (<?= $total ?>)</h2>
    <div style="display: flex; gap: 10px;">
      <a href="students.php" class="btn btn-outline btn-sm">Add Student</a>
      <a href="supervisors.php" class="btn btn-primary btn-sm">Add Supervisor</a>
    </div>
  </div>

  <form method="GET" action="users.php" class="filter-bar">
    <div class="filter-field">
      <label for="q">Search</label>
      <input type="text" id="q" name="q" class="form-control" value="<?= e($search) ?>" placeholder="Name, email, or reg. number">
    </div>
    <div class="filter-field">
      <label for="role">Role</label>
      <select id="role" name="role" class="form-control">
        <option value="">All Roles</option>
        <option value="admin" <?= $roleFilter === 'admin' ? 'selected' : '' ?>>Admin</option>
        <option value="supervisor" <?= $roleFilter === 'supervisor' ? 'selected' : '' ?>>Supervisor</option>
        <option value="student" <?= $roleFilter === 'student' ? 'selected' : '' ?>>Student</option>
      </select>
    </div>
    <div class="filter-field">
      <label for="status">Account Status</label>
      <select id="status" name="status" class="form-control">
        <option value="">All Statuses</option>
        <option value="active" <?= $statusFilter === 'active' ? 'selected' : '' ?>>Active</option>
        <option value="inactive" <?= $statusFilter === 'inactive' ? 'selected' : '' ?>>Inactive</option>
      </select>
    </div>
    <button type="submit" class="btn btn-navy btn-sm">Filter</button>
    <a href="users.php" class="btn btn-outline btn-sm">Reset</a>
  </form>

  <?php if (empty($users)): ?>
    <div class="empty-state">
      <i class="fa-solid fa-users" aria-hidden="true"></i>
      <h3>No Matching Users</h3>
      <p>Adjust your filters to view user accounts.</p>
    </div>
  <?php else: ?>
    <div class="table-responsive">
      <table class="data-table">
        <thead>
          <tr>
            <th>User</th>
            <th>Role</th>
            <th>Department</th>
            <th>Reg. Number</th>
            <th>Status</th>
            <th>Created</th>
            <th>Actions</th>
          </tr>
        </thead>
        <tbody>
          <?php foreach ($users as $u): ?>
            <tr>
              <td>
                <div class="cell-primary"><?= e($u['full_name']) ?></div>
                <div class="cell-secondary"><?= e($u['email']) ?></div>
              </td>
              <td style="text-transform: capitalize;"><?= e($u['role']) ?></td>
              <td><?= e($u['department']) ?></td>
              <td class="tabular-nums"><?= e($u['registration_number'] ?? '—') ?></td>
              <td>
                <span class="status-badge <?= $u['account_status'] === 'active' ? 'status-active' : 'status-inactive' ?>">
                  <?= e(ucfirst($u['account_status'])) ?>
                </span>
              </td>
              <td class="tabular-nums"><?= e(formatDateTime($u['created_at'])) ?></td>
              <td>
                <div class="table-actions">
                  <button type="button" class="btn btn-outline btn-sm"
                    data-edit-user="1"
                    data-user-id="<?= (int)$u['user_id'] ?>"
                    data-full-name="<?= e($u['full_name']) ?>"
                    data-email="<?= e($u['email']) ?>"
                    data-department="<?= e($u['department']) ?>"
                    data-reg-number="<?= e($u['registration_number'] ?? '') ?>"
                    data-role="<?= e($u['role']) ?>"
                    data-status="<?= e($u['account_status']) ?>">
                    Edit
                  </button>
                  <?php if ((int)$u['user_id'] !== (int)$currentUser['user_id']): ?>
                    <form method="POST" action="../actions/register-user.php"
                      data-confirm="Toggle account status for <?= e($u['full_name']) ?>?"
                      data-confirm-title="Update Account Status">
                      <input type="hidden" name="csrf_token" value="<?= e($csrfToken) ?>">
                      <input type="hidden" name="mode" value="toggle_status">
                      <input type="hidden" name="user_id" value="<?= (int)$u['user_id'] ?>">
                      <input type="hidden" name="redirect_to" value="../admin/users.php">
                      <button type="submit" class="btn btn-outline btn-sm">
                        <?= $u['account_status'] === 'active' ? 'Deactivate' : 'Activate' ?>
                      </button>
                    </form>
                  <?php endif; ?>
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
          <a href="?page=<?= $p ?>&q=<?= urlencode($search) ?>&role=<?= urlencode($roleFilter) ?>&status=<?= urlencode($statusFilter) ?>"
             class="page-btn <?= $p === $pag['page'] ? 'is-current' : '' ?>"><?= $p ?></a>
        <?php endfor; ?>
      </div>
    </div>
  <?php endif; ?>
</section>

<div class="modal-backdrop" id="editUserModal" role="dialog" aria-modal="true" aria-labelledby="editUserModalTitle" aria-hidden="true">
  <div class="modal-dialog" style="max-width: 500px;">
    <div class="modal-header">
      <h3 class="modal-title" id="editUserModalTitle">Edit User Account</h3>
      <button type="button" class="modal-close" data-close-modal="editUserModal" aria-label="Close modal">
        <i class="fa-solid fa-xmark" aria-hidden="true"></i>
      </button>
    </div>
    <form method="POST" action="../actions/register-user.php">
      <input type="hidden" name="csrf_token" value="<?= e($csrfToken) ?>">
      <input type="hidden" name="mode" value="update">
      <input type="hidden" name="redirect_to" value="../admin/users.php">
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
        <input type="text" id="editDepartment" name="department" class="form-control" required>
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
