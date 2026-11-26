<?php
require_once __DIR__ . '/../includes/auth.php';
require_once __DIR__ . '/../includes/functions.php';
require_once __DIR__ . '/../includes/notifications.php';

$currentUser = requireRole('admin');
$conn = getDB();

$search = trim((string)($_GET['q'] ?? ''));
$statusFilter = trim((string)($_GET['status'] ?? ''));
$deptFilter = trim((string)($_GET['department'] ?? ''));
$supervisorFilter = (int)($_GET['supervisor_id'] ?? 0);
$dateFrom = trim((string)($_GET['date_from'] ?? ''));
$dateTo = trim((string)($_GET['date_to'] ?? ''));
$page = max(1, (int)($_GET['page'] ?? 1));

$where = array('1=1');
$types = '';
$params = array();

if ($search !== '') {
    $where[] = '(p.title LIKE ? OR s.full_name LIKE ? OR s.registration_number LIKE ? OR sup.full_name LIKE ? OR p.department LIKE ?)';
    $like = '%' . $search . '%';
    $types .= 'sssss';
    array_push($params, $like, $like, $like, $like, $like);
}
if ($statusFilter !== '' && in_array($statusFilter, PROPOSAL_STATUSES, true)) {
    $where[] = 'p.status = ?';
    $types .= 's';
    $params[] = $statusFilter;
}
if ($deptFilter !== '') {
    $where[] = 'p.department = ?';
    $types .= 's';
    $params[] = $deptFilter;
}
if ($supervisorFilter > 0) {
    $where[] = 'p.supervisor_id = ?';
    $types .= 'i';
    $params[] = $supervisorFilter;
}
if ($dateFrom !== '') {
    $where[] = 'DATE(COALESCE(p.submitted_at, p.updated_at)) >= ?';
    $types .= 's';
    $params[] = $dateFrom;
}
if ($dateTo !== '') {
    $where[] = 'DATE(COALESCE(p.submitted_at, p.updated_at)) <= ?';
    $types .= 's';
    $params[] = $dateTo;
}

$whereSql = implode(' AND ', $where);

$countSql = "SELECT COUNT(*)
             FROM proposals p
             INNER JOIN users s ON s.user_id = p.student_id
             LEFT JOIN users sup ON sup.user_id = p.supervisor_id
             WHERE $whereSql";
$total = (int)db_scalar($conn, $countSql, $types, $params);
$pag = buildPagination($total, $page, 10);

$sql = "SELECT p.*, s.full_name AS student_name, s.registration_number, sup.full_name AS supervisor_name,
        (SELECT COUNT(*) FROM proposal_versions pv WHERE pv.proposal_id = p.proposal_id) AS version_count
        FROM proposals p
        INNER JOIN users s ON s.user_id = p.student_id
        LEFT JOIN users sup ON sup.user_id = p.supervisor_id
        WHERE $whereSql
        ORDER BY p.updated_at DESC
        LIMIT {$pag['per_page']} OFFSET {$pag['offset']}";
$proposals = db_fetch_all($conn, $sql, $types, $params);

$supervisors = db_fetch_all($conn, "SELECT user_id, full_name FROM users WHERE role = 'supervisor' ORDER BY full_name ASC");

$pageTitle = 'All Project Proposals';
$breadcrumb = 'Administration / Proposals';
$activeNav = 'proposals';
require __DIR__ . '/../includes/header.php';
?>

<section class="panel-card">
  <div class="panel-header">
    <h2 class="panel-title">Proposal Directory (<?= $total ?>)</h2>
    <a href="reports.php" class="btn btn-outline btn-sm"><i class="fa-solid fa-file-contract" aria-hidden="true"></i> Open Reports</a>
  </div>

  <form method="GET" action="proposals.php" class="filter-bar">
    <div class="filter-field" style="flex: 1.5 1 220px;">
      <label for="q">Search (Title, Student, Reg No., Supervisor)</label>
      <input type="text" id="q" name="q" class="form-control" value="<?= e($search) ?>" placeholder="Search proposals...">
    </div>
    <div class="filter-field">
      <label for="status">Status</label>
      <select id="status" name="status" class="form-control">
        <option value="">All Statuses</option>
        <?php foreach (PROPOSAL_STATUSES as $st): ?>
          <option value="<?= e($st) ?>" <?= $statusFilter === $st ? 'selected' : '' ?>><?= e($st) ?></option>
        <?php endforeach; ?>
      </select>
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
    <div class="filter-field">
      <label for="supervisor_id">Supervisor</label>
      <select id="supervisor_id" name="supervisor_id" class="form-control">
        <option value="">All Supervisors</option>
        <?php foreach ($supervisors as $sup): ?>
          <option value="<?= (int)$sup['user_id'] ?>" <?= $supervisorFilter === (int)$sup['user_id'] ? 'selected' : '' ?>><?= e($sup['full_name']) ?></option>
        <?php endforeach; ?>
      </select>
    </div>
    <div class="filter-field" style="flex: 0 1 140px;">
      <label for="date_from">From</label>
      <input type="date" id="date_from" name="date_from" class="form-control" value="<?= e($dateFrom) ?>">
    </div>
    <div class="filter-field" style="flex: 0 1 140px;">
      <label for="date_to">To</label>
      <input type="date" id="date_to" name="date_to" class="form-control" value="<?= e($dateTo) ?>">
    </div>
    <button type="submit" class="btn btn-navy btn-sm">Filter</button>
    <a href="proposals.php" class="btn btn-outline btn-sm">Reset</a>
  </form>

  <?php if (empty($proposals)): ?>
    <div class="empty-state">
      <i class="fa-regular fa-folder-open" aria-hidden="true"></i>
      <h3>No Proposals Found</h3>
      <p>No proposals match the current search or filter criteria.</p>
    </div>
  <?php else: ?>
    <div class="table-responsive">
      <table class="data-table">
        <thead>
          <tr>
            <th>Project Title</th>
            <th>Student</th>
            <th>Supervisor</th>
            <th>Versions</th>
            <th>Status</th>
            <th>Submitted</th>
            <th>Actions</th>
          </tr>
        </thead>
        <tbody>
          <?php foreach ($proposals as $p): ?>
            <tr>
              <td>
                <div class="cell-primary"><?= e($p['title']) ?></div>
                <div class="cell-secondary"><?= e($p['department']) ?></div>
              </td>
              <td>
                <div><?= e($p['student_name']) ?></div>
                <div class="cell-secondary tabular-nums"><?= e($p['registration_number'] ?? '—') ?></div>
              </td>
              <td><?= e($p['supervisor_name'] ?? 'Unassigned') ?></td>
              <td class="tabular-nums">v<?= (int)$p['version_count'] ?></td>
              <td><?= getStatusBadgeHtml($p['status']) ?></td>
              <td class="tabular-nums"><?= e(formatDateTime($p['submitted_at'] ?? $p['updated_at'])) ?></td>
              <td>
                <div class="table-actions">
                  <a href="proposal-details.php?id=<?= (int)$p['proposal_id'] ?>" class="btn btn-outline btn-sm">View</a>
                  <a href="../download.php?proposal_id=<?= (int)$p['proposal_id'] ?>" class="btn btn-navy btn-sm">Download</a>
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
          <a href="?page=<?= $p ?>&q=<?= urlencode($search) ?>&status=<?= urlencode($statusFilter) ?>&department=<?= urlencode($deptFilter) ?>&supervisor_id=<?= $supervisorFilter ?>&date_from=<?= urlencode($dateFrom) ?>&date_to=<?= urlencode($dateTo) ?>"
             class="page-btn <?= $p === $pag['page'] ? 'is-current' : '' ?>"><?= $p ?></a>
        <?php endfor; ?>
      </div>
    </div>
  <?php endif; ?>
</section>

<?php require __DIR__ . '/../includes/footer.php'; ?>
