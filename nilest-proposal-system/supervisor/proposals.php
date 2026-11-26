<?php
require_once __DIR__ . '/../includes/auth.php';
require_once __DIR__ . '/../includes/functions.php';
require_once __DIR__ . '/../includes/notifications.php';

$currentUser = requireRole('supervisor');
$conn = getDB();
$supId = (int)$currentUser['user_id'];

$search = trim((string)($_GET['q'] ?? ''));
$statusFilter = trim((string)($_GET['status'] ?? ''));
$dateFrom = trim((string)($_GET['date_from'] ?? ''));
$page = max(1, (int)($_GET['page'] ?? 1));

$where = array('p.supervisor_id = ?', "p.status != 'Draft'");
$types = 'i';
$params = array($supId);

if ($search !== '') {
    $where[] = '(p.title LIKE ? OR s.full_name LIKE ? OR s.registration_number LIKE ?)';
    $like = '%' . $search . '%';
    $types .= 'sss';
    $params[] = $like;
    $params[] = $like;
    $params[] = $like;
}
if ($statusFilter !== '' && in_array($statusFilter, PROPOSAL_STATUSES, true)) {
    $where[] = 'p.status = ?';
    $types .= 's';
    $params[] = $statusFilter;
}
if ($dateFrom !== '') {
    $where[] = 'DATE(COALESCE(p.submitted_at, p.updated_at)) >= ?';
    $types .= 's';
    $params[] = $dateFrom;
}

$whereSql = implode(' AND ', $where);
$total = (int)db_scalar($conn, "SELECT COUNT(*) FROM proposals p INNER JOIN users s ON s.user_id = p.student_id WHERE $whereSql", $types, $params);
$pag = buildPagination($total, $page, 10);

$limit = (int)$pag['per_page'];
$offset = (int)$pag['offset'];
$sql = "SELECT p.*, s.full_name AS student_name, s.registration_number,
        (SELECT COUNT(*) FROM proposal_versions pv WHERE pv.proposal_id = p.proposal_id) AS version_count
        FROM proposals p
        INNER JOIN users s ON s.user_id = p.student_id
        WHERE $whereSql
        ORDER BY p.updated_at DESC
        LIMIT $limit OFFSET $offset";
$proposals = db_fetch_all($conn, $sql, $types, $params);

$pageTitle = 'Assigned Proposals';
$breadcrumb = 'Supervisor Workspace / Proposals';
$activeNav = 'proposals';
require __DIR__ . '/../includes/header.php';
?>

<section class="panel-card">
  <div class="panel-header">
    <h2 class="panel-title">Proposals Submitted by Assigned Students (<?= $total ?>)</h2>
  </div>

  <form method="GET" action="proposals.php" class="filter-bar">
    <div class="filter-field">
      <label for="q">Search Title, Student, or Reg No.</label>
      <input type="text" id="q" name="q" class="form-control" value="<?= e($search) ?>" placeholder="Search assigned proposals...">
    </div>
    <div class="filter-field">
      <label for="status">Status</label>
      <select id="status" name="status" class="form-control">
        <option value="">All Statuses</option>
        <?php foreach (PROPOSAL_STATUSES as $st): if ($st === 'Draft') continue; ?>
          <option value="<?= e($st) ?>" <?= $statusFilter === $st ? 'selected' : '' ?>><?= e($st) ?></option>
        <?php endforeach; ?>
      </select>
    </div>
    <div class="filter-field" style="flex: 0 1 160px;">
      <label for="date_from">Submitted From</label>
      <input type="date" id="date_from" name="date_from" class="form-control" value="<?= e($dateFrom) ?>">
    </div>
    <button type="submit" class="btn btn-navy btn-sm">Filter</button>
    <a href="proposals.php" class="btn btn-outline btn-sm">Reset</a>
  </form>

  <?php if (empty($proposals)): ?>
    <div class="empty-state">
      <i class="fa-regular fa-folder-open" aria-hidden="true"></i>
      <h3>No Proposals Found</h3>
      <p>No assigned student proposals match your current filter.</p>
    </div>
  <?php else: ?>
    <div class="table-responsive">
      <table class="data-table">
        <thead>
          <tr>
            <th>Project Title</th>
            <th>Student</th>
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
              <td class="tabular-nums">v<?= (int)$p['version_count'] ?></td>
              <td><?= getStatusBadgeHtml($p['status']) ?></td>
              <td class="tabular-nums"><?= e(formatDateTime($p['submitted_at'] ?? $p['updated_at'])) ?></td>
              <td>
                <div class="table-actions">
                  <a href="review-proposal.php?id=<?= (int)$p['proposal_id'] ?>" class="btn btn-primary btn-sm">Review</a>
                  <a href="../download.php?proposal_id=<?= (int)$p['proposal_id'] ?>" class="btn btn-outline btn-sm">Download</a>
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
          <a href="?page=<?= $p ?>&q=<?= urlencode($search) ?>&status=<?= urlencode($statusFilter) ?>&date_from=<?= urlencode($dateFrom) ?>"
             class="page-btn <?= $p === $pag['page'] ? 'is-current' : '' ?>"><?= $p ?></a>
        <?php endfor; ?>
      </div>
    </div>
  <?php endif; ?>
</section>

<?php require __DIR__ . '/../includes/footer.php'; ?>
