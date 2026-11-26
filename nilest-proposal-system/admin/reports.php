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

$where = array('1=1');
$types = '';
$params = array();

if ($search !== '') {
    $where[] = '(p.title LIKE ? OR s.full_name LIKE ? OR s.registration_number LIKE ?)';
    $like = '%' . $search . '%';
    $types .= 'sss';
    array_push($params, $like, $like, $like);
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
$sql = "SELECT p.*, s.full_name AS student_name, s.registration_number, sup.full_name AS supervisor_name
        FROM proposals p
        INNER JOIN users s ON s.user_id = p.student_id
        LEFT JOIN users sup ON sup.user_id = p.supervisor_id
        WHERE $whereSql
        ORDER BY COALESCE(p.submitted_at, p.updated_at) DESC";
$rows = db_fetch_all($conn, $sql, $types, $params);

$total = count($rows);
$approved = 0;
$rejected = 0;
$pending = 0;
$revision = 0;
$deptGroups = array();
$supGroups = array();

foreach ($rows as $r) {
    if ($r['status'] === 'Approved') $approved++;
    elseif ($r['status'] === 'Rejected') $rejected++;
    elseif ($r['status'] === 'Revision Required') $revision++;
    elseif (in_array($r['status'], array('Pending Review', 'Under Review', 'Resubmitted'), true)) $pending++;

    $d = $r['department'] ? $r['department'] : 'Unassigned';
    if (!isset($deptGroups[$d])) {
        $deptGroups[$d] = array('total' => 0, 'approved' => 0, 'pending' => 0, 'revision' => 0, 'rejected' => 0);
    }
    $deptGroups[$d]['total']++;
    if ($r['status'] === 'Approved') $deptGroups[$d]['approved']++;
    elseif ($r['status'] === 'Rejected') $deptGroups[$d]['rejected']++;
    elseif ($r['status'] === 'Revision Required') $deptGroups[$d]['revision']++;
    elseif (in_array($r['status'], array('Pending Review', 'Under Review', 'Resubmitted'), true)) $deptGroups[$d]['pending']++;

    $supName = $r['supervisor_name'] ? $r['supervisor_name'] : 'Unassigned';
    if (!isset($supGroups[$supName])) {
        $supGroups[$supName] = array('total' => 0, 'approved' => 0, 'pending' => 0, 'revision' => 0, 'rejected' => 0);
    }
    $supGroups[$supName]['total']++;
    if ($r['status'] === 'Approved') $supGroups[$supName]['approved']++;
    elseif ($r['status'] === 'Rejected') $supGroups[$supName]['rejected']++;
    elseif ($r['status'] === 'Revision Required') $supGroups[$supName]['revision']++;
    elseif (in_array($r['status'], array('Pending Review', 'Under Review', 'Resubmitted'), true)) $supGroups[$supName]['pending']++;
}

$supervisors = db_fetch_all($conn, "SELECT user_id, full_name FROM users WHERE role = 'supervisor' ORDER BY full_name ASC");

$pageTitle = 'Proposal Management Reports';
$breadcrumb = 'Administration / Reports';
$activeNav = 'reports';
require __DIR__ . '/../includes/header.php';
?>

<section class="welcome-banner no-print">
  <div>
    <h2>Administrative Proposal Reports</h2>
    <p>Filter proposal records by date range, department, supervisor, or status and print institutional summaries.</p>
  </div>
  <button type="button" id="printReportBtn" class="btn btn-navy">
    <i class="fa-solid fa-print" aria-hidden="true"></i>
    <span>Print Report</span>
  </button>
</section>

<section class="panel-card no-print">
  <form method="GET" action="reports.php" class="filter-bar">
    <div class="filter-field">
      <label for="q">Search</label>
      <input type="text" id="q" name="q" class="form-control" value="<?= e($search) ?>" placeholder="Title, student, or reg no.">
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
    <button type="submit" class="btn btn-primary btn-sm">Apply Filters</button>
    <a href="reports.php" class="btn btn-outline btn-sm">Reset</a>
  </form>
</section>

<section class="stats-grid">
  <div class="stat-card">
    <div><p class="stat-label">Total Proposals</p><p class="stat-value"><?= $total ?></p></div>
    <div class="stat-icon navy"><i class="fa-solid fa-folder-open" aria-hidden="true"></i></div>
  </div>
  <div class="stat-card">
    <div><p class="stat-label">Approved</p><p class="stat-value"><?= $approved ?></p></div>
    <div class="stat-icon green"><i class="fa-solid fa-circle-check" aria-hidden="true"></i></div>
  </div>
  <div class="stat-card">
    <div><p class="stat-label">Pending / Active Review</p><p class="stat-value"><?= $pending ?></p></div>
    <div class="stat-icon orange"><i class="fa-solid fa-clock" aria-hidden="true"></i></div>
  </div>
  <div class="stat-card">
    <div><p class="stat-label">Corrections / Rejected</p><p class="stat-value"><?= $revision ?> / <?= $rejected ?></p></div>
    <div class="stat-icon purple"><i class="fa-solid fa-rotate-left" aria-hidden="true"></i></div>
  </div>
</section>

<section class="panel-card">
  <div class="panel-header">
    <h3 class="panel-title">Proposals Grouped by Department</h3>
  </div>
  <?php if (empty($deptGroups)): ?>
    <div class="empty-state"><p style="margin: 0;">No departmental records found.</p></div>
  <?php else: ?>
    <div class="panel-body">
      <div class="chart-bars" style="margin-bottom: 20px;">
        <?php foreach ($deptGroups as $deptName => $g):
            $pct = $total > 0 ? round(($g['total'] / $total) * 100, 1) : 0;
        ?>
          <div class="chart-row">
            <div class="chart-row-head">
              <span class="chart-row-label"><?= e($deptName) ?></span>
              <span class="chart-row-value"><?= $g['total'] ?> (<?= $pct ?>%)</span>
            </div>
            <div class="chart-track"><div class="chart-fill navy" data-percent="<?= $pct ?>" style="width: 0%;"></div></div>
          </div>
        <?php endforeach; ?>
      </div>
      <div class="table-responsive">
        <table class="data-table">
          <thead>
            <tr><th>Department</th><th>Total</th><th>Approved</th><th>Pending</th><th>Revision</th><th>Rejected</th></tr>
          </thead>
          <tbody class="tabular-nums">
            <?php foreach ($deptGroups as $deptName => $g): ?>
              <tr>
                <td class="cell-primary"><?= e($deptName) ?></td>
                <td><?= $g['total'] ?></td>
                <td><?= $g['approved'] ?></td>
                <td><?= $g['pending'] ?></td>
                <td><?= $g['revision'] ?></td>
                <td><?= $g['rejected'] ?></td>
              </tr>
            <?php endforeach; ?>
          </tbody>
        </table>
      </div>
    </div>
  <?php endif; ?>
</section>

<section class="panel-card">
  <div class="panel-header">
    <h3 class="panel-title">Proposals Grouped by Supervisor</h3>
  </div>
  <?php if (empty($supGroups)): ?>
    <div class="empty-state"><p style="margin: 0;">No supervisor records found.</p></div>
  <?php else: ?>
    <div class="table-responsive">
      <table class="data-table">
        <thead>
          <tr><th>Supervisor</th><th>Total</th><th>Approved</th><th>Pending</th><th>Revision</th><th>Rejected</th></tr>
        </thead>
        <tbody class="tabular-nums">
          <?php foreach ($supGroups as $supName => $g): ?>
            <tr>
              <td class="cell-primary"><?= e($supName) ?></td>
              <td><?= $g['total'] ?></td>
              <td><?= $g['approved'] ?></td>
              <td><?= $g['pending'] ?></td>
              <td><?= $g['revision'] ?></td>
              <td><?= $g['rejected'] ?></td>
            </tr>
          <?php endforeach; ?>
        </tbody>
      </table>
    </div>
  <?php endif; ?>
</section>

<section class="panel-card">
  <div class="panel-header">
    <h3 class="panel-title">Detailed Proposal Submission Report (<?= $total ?>)</h3>
  </div>
  <?php if (empty($rows)): ?>
    <div class="empty-state"><p style="margin: 0;">No proposal records match the selected report filters.</p></div>
  <?php else: ?>
    <div class="table-responsive">
      <table class="data-table">
        <thead>
          <tr>
            <th>Title</th>
            <th>Student</th>
            <th>Reg. Number</th>
            <th>Department</th>
            <th>Supervisor</th>
            <th>Status</th>
            <th>Submission Date</th>
          </tr>
        </thead>
        <tbody>
          <?php foreach ($rows as $r): ?>
            <tr>
              <td class="cell-primary"><?= e($r['title']) ?></td>
              <td><?= e($r['student_name']) ?></td>
              <td class="tabular-nums"><?= e($r['registration_number'] ?? '—') ?></td>
              <td><?= e($r['department']) ?></td>
              <td><?= e($r['supervisor_name'] ?? 'Unassigned') ?></td>
              <td><?= getStatusBadgeHtml($r['status']) ?></td>
              <td class="tabular-nums"><?= e(formatDateTime($r['submitted_at'] ?? $r['updated_at'])) ?></td>
            </tr>
          <?php endforeach; ?>
        </tbody>
      </table>
    </div>
  <?php endif; ?>
</section>

<?php require __DIR__ . '/../includes/footer.php'; ?>
