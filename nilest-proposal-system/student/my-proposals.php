<?php
require_once __DIR__ . '/../includes/auth.php';
require_once __DIR__ . '/../includes/functions.php';
require_once __DIR__ . '/../includes/notifications.php';

$currentUser = requireRole('student');
$conn = getDB();
$studentId = (int)$currentUser['user_id'];

$search = trim((string)($_GET['q'] ?? ''));
$statusFilter = trim((string)($_GET['status'] ?? ''));
$page = max(1, (int)($_GET['page'] ?? 1));

$where = array('p.student_id = ?');
$types = 'i';
$params = array($studentId);
if ($search !== '') {
    $where[] = '(p.title LIKE ? OR p.department LIKE ?)';
    $like = '%' . $search . '%';
    $types .= 'ss';
    array_push($params, $like, $like);
}
if ($statusFilter !== '' && in_array($statusFilter, PROPOSAL_STATUSES, true)) {
    $where[] = 'p.status = ?';
    $types .= 's';
    $params[] = $statusFilter;
}
$whereSql = implode(' AND ', $where);

$total = (int)db_scalar($conn, "SELECT COUNT(*) FROM proposals p WHERE $whereSql", $types, $params);
$pag = buildPagination($total, $page, 10);

$sql = "SELECT p.*, sup.full_name AS supervisor_name,
        (SELECT COUNT(*) FROM proposal_versions pv WHERE pv.proposal_id = p.proposal_id) AS version_count
        FROM proposals p
        LEFT JOIN users sup ON sup.user_id = p.supervisor_id
        WHERE $whereSql
        ORDER BY p.updated_at DESC
        LIMIT {$pag['per_page']} OFFSET {$pag['offset']}";
$proposals = db_fetch_all($conn, $sql, $types, $params);

$pageTitle = 'My Proposals';
$breadcrumb = 'Student Portal / My Proposals';
$activeNav = 'proposals';
require __DIR__ . '/../includes/header.php';
?>

<section class="panel-card">
  <div class="panel-header">
    <h2 class="panel-title">Submitted &amp; Draft Proposals (<?= $total ?>)</h2>
    <a href="submit-proposal.php" class="btn btn-primary btn-sm">
      <i class="fa-solid fa-file-circle-plus" aria-hidden="true"></i>
      <span>Submit New Proposal</span>
    </a>
  </div>

  <form method="GET" action="my-proposals.php" class="filter-bar">
    <div class="filter-field">
      <label for="q">Search Title or Department</label>
      <input type="text" id="q" name="q" class="form-control" value="<?= e($search) ?>" placeholder="Search your proposals...">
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
    <button type="submit" class="btn btn-navy btn-sm">Filter</button>
    <a href="my-proposals.php" class="btn btn-outline btn-sm">Reset</a>
  </form>

  <?php if (empty($proposals)): ?>
    <div class="empty-state">
      <i class="fa-regular fa-folder-open" aria-hidden="true"></i>
      <h3>No Proposals Found</h3>
      <p>You have not submitted any proposals matching your filter.</p>
      <a href="submit-proposal.php" class="btn btn-primary btn-sm">Submit New Proposal</a>
    </div>
  <?php else: ?>
    <div class="table-responsive">
      <table class="data-table">
        <thead>
          <tr>
            <th>Project Title</th>
            <th>Supervisor</th>
            <th>Version</th>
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
              <td><?= e($p['supervisor_name'] ?? 'Awaiting Assignment') ?></td>
              <td class="tabular-nums">v<?= (int)$p['version_count'] ?></td>
              <td><?= getStatusBadgeHtml($p['status']) ?></td>
              <td class="tabular-nums"><?= e(formatDateTime($p['submitted_at'] ?? $p['updated_at'])) ?></td>
              <td>
                <div class="table-actions">
                  <a href="proposal-details.php?id=<?= (int)$p['proposal_id'] ?>" class="btn btn-outline btn-sm">Details</a>
                  <a href="../download.php?proposal_id=<?= (int)$p['proposal_id'] ?>" class="btn btn-navy btn-sm">Download</a>
                  <?php if (in_array($p['status'], ['Revision Required', 'Draft'], true)): ?>
                    <a href="revision.php?id=<?= (int)$p['proposal_id'] ?>" class="btn btn-warning btn-sm">
                      <?= $p['status'] === 'Draft' ? 'Submit' : 'Upload Revision' ?>
                    </a>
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
          <a href="?page=<?= $p ?>&q=<?= urlencode($search) ?>&status=<?= urlencode($statusFilter) ?>"
             class="page-btn <?= $p === $pag['page'] ? 'is-current' : '' ?>"><?= $p ?></a>
        <?php endfor; ?>
      </div>
    </div>
  <?php endif; ?>
</section>

<?php require __DIR__ . '/../includes/footer.php'; ?>
