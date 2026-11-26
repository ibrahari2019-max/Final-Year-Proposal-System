<?php
require_once __DIR__ . '/../includes/auth.php';
require_once __DIR__ . '/../includes/functions.php';
require_once __DIR__ . '/../includes/notifications.php';

$currentUser = requireRole('admin');
$conn = getDB();

$totalStudents = (int)db_scalar($conn, "SELECT COUNT(*) FROM users WHERE role = 'student'");
$totalSupervisors = (int)db_scalar($conn, "SELECT COUNT(*) FROM users WHERE role = 'supervisor'");
$totalProposals = (int)db_scalar($conn, 'SELECT COUNT(*) FROM proposals');

$statusCounts = array();
foreach (PROPOSAL_STATUSES as $st) {
    $statusCounts[$st] = 0;
}
$stRows = db_fetch_all($conn, 'SELECT status, COUNT(*) AS cnt FROM proposals GROUP BY status');
foreach ($stRows as $row) {
    $statusCounts[$row['status']] = (int)$row['cnt'];
}

$pendingProposals = $statusCounts['Pending Review'] + $statusCounts['Resubmitted'];
$underReviewProposals = $statusCounts['Under Review'];
$approvedProposals = $statusCounts['Approved'];
$rejectedProposals = $statusCounts['Rejected'];
$revisionProposals = $statusCounts['Revision Required'];

$deptRows = db_fetch_all($conn, 'SELECT department, COUNT(*) AS cnt FROM proposals GROUP BY department ORDER BY cnt DESC LIMIT 6');

$recentProposals = db_fetch_all(
    $conn,
    'SELECT p.proposal_id, p.title, p.department, p.status, p.updated_at,
            s.full_name AS student_name, s.registration_number,
            sup.full_name AS supervisor_name
     FROM proposals p
     INNER JOIN users s ON s.user_id = p.student_id
     LEFT JOIN users sup ON sup.user_id = p.supervisor_id
     ORDER BY p.updated_at DESC
     LIMIT 8'
);
$notifications = getUserNotifications($conn, (int)$currentUser['user_id'], 8);

$pageTitle = 'Administrator Dashboard';
$breadcrumb = 'Administration / Overview';
$activeNav = 'dashboard';
require __DIR__ . '/../includes/header.php';
?>

<section class="welcome-banner">
  <div>
    <h2>Welcome, <?= e($currentUser['full_name']) ?></h2>
    <p>Institutional overview of student registrations, supervisor assignments, and project proposal progress across NILEST, Zaria.</p>
  </div>
  <div style="display: flex; gap: 10px; flex-wrap: wrap;">
    <a href="students.php" class="btn btn-outline btn-sm"><i class="fa-solid fa-user-plus" aria-hidden="true"></i> Register Student</a>
    <a href="assign-supervisor.php" class="btn btn-outline btn-sm"><i class="fa-solid fa-link" aria-hidden="true"></i> Assign Supervisor</a>
    <a href="reports.php" class="btn btn-primary btn-sm"><i class="fa-solid fa-file-contract" aria-hidden="true"></i> Generate Report</a>
  </div>
</section>

<section class="stats-grid" aria-label="Dashboard Statistics">
  <div class="stat-card">
    <div>
      <p class="stat-label">Total Students</p>
      <p class="stat-value"><?= $totalStudents ?></p>
    </div>
    <div class="stat-icon navy"><i class="fa-solid fa-user-graduate" aria-hidden="true"></i></div>
  </div>
  <div class="stat-card">
    <div>
      <p class="stat-label">Total Supervisors</p>
      <p class="stat-value"><?= $totalSupervisors ?></p>
    </div>
    <div class="stat-icon"><i class="fa-solid fa-chalkboard-user" aria-hidden="true"></i></div>
  </div>
  <div class="stat-card">
    <div>
      <p class="stat-label">Total Proposals</p>
      <p class="stat-value"><?= $totalProposals ?></p>
    </div>
    <div class="stat-icon navy"><i class="fa-solid fa-folder-open" aria-hidden="true"></i></div>
  </div>
  <div class="stat-card">
    <div>
      <p class="stat-label">Pending Proposals</p>
      <p class="stat-value"><?= $pendingProposals ?></p>
    </div>
    <div class="stat-icon orange"><i class="fa-solid fa-clock" aria-hidden="true"></i></div>
  </div>
  <div class="stat-card">
    <div>
      <p class="stat-label">Under Review</p>
      <p class="stat-value"><?= $underReviewProposals ?></p>
    </div>
    <div class="stat-icon"><i class="fa-solid fa-magnifying-glass" aria-hidden="true"></i></div>
  </div>
  <div class="stat-card">
    <div>
      <p class="stat-label">Approved Proposals</p>
      <p class="stat-value"><?= $approvedProposals ?></p>
    </div>
    <div class="stat-icon green"><i class="fa-solid fa-circle-check" aria-hidden="true"></i></div>
  </div>
  <div class="stat-card">
    <div>
      <p class="stat-label">Rejected Proposals</p>
      <p class="stat-value"><?= $rejectedProposals ?></p>
    </div>
    <div class="stat-icon red"><i class="fa-solid fa-circle-xmark" aria-hidden="true"></i></div>
  </div>
  <div class="stat-card">
    <div>
      <p class="stat-label">Awaiting Correction</p>
      <p class="stat-value"><?= $revisionProposals ?></p>
    </div>
    <div class="stat-icon purple"><i class="fa-solid fa-rotate-left" aria-hidden="true"></i></div>
  </div>
</section>

<div class="dashboard-grid-equal">
  <section class="panel-card">
    <div class="panel-header">
      <h3 class="panel-title">Proposal Status Distribution</h3>
      <span class="tabular-nums" style="font-size: 0.82rem; color: var(--text-muted);"><?= $totalProposals ?> total</span>
    </div>
    <div class="panel-body">
      <div class="chart-bars">
        <?php
        $chartItems = [
            ['label' => 'Pending Review', 'count' => $statusCounts['Pending Review'], 'color' => 'orange'],
            ['label' => 'Under Review', 'count' => $statusCounts['Under Review'], 'color' => ''],
            ['label' => 'Revision Required', 'count' => $statusCounts['Revision Required'], 'color' => 'purple'],
            ['label' => 'Resubmitted', 'count' => $statusCounts['Resubmitted'], 'color' => 'teal'],
            ['label' => 'Approved', 'count' => $statusCounts['Approved'], 'color' => 'green'],
            ['label' => 'Rejected', 'count' => $statusCounts['Rejected'], 'color' => 'red'],
            ['label' => 'Draft', 'count' => $statusCounts['Draft'], 'color' => 'grey'],
        ];
        foreach ($chartItems as $item):
            $pct = $totalProposals > 0 ? round(($item['count'] / $totalProposals) * 100, 1) : 0;
        ?>
          <div class="chart-row">
            <div class="chart-row-head">
              <span class="chart-row-label"><?= e($item['label']) ?></span>
              <span class="chart-row-value"><?= $item['count'] ?> (<?= $pct ?>%)</span>
            </div>
            <div class="chart-track">
              <div class="chart-fill <?= e($item['color']) ?>" data-percent="<?= $pct ?>" style="width: 0%;"></div>
            </div>
          </div>
        <?php endforeach; ?>
      </div>
    </div>
  </section>

  <section class="panel-card">
    <div class="panel-header">
      <h3 class="panel-title">Proposals by Department</h3>
      <a href="reports.php" style="font-size: 0.84rem; font-weight: 500;">Full Report</a>
    </div>
    <div class="panel-body">
      <?php if (empty($deptRows)): ?>
        <div class="empty-state" style="padding: 24px 0;">
          <p style="margin: 0;">No departmental proposals recorded yet.</p>
        </div>
      <?php else: ?>
        <div class="chart-bars">
          <?php foreach ($deptRows as $d):
              $pct = $totalProposals > 0 ? round(((int)$d['cnt'] / $totalProposals) * 100, 1) : 0;
          ?>
            <div class="chart-row">
              <div class="chart-row-head">
                <span class="chart-row-label"><?= e($d['department']) ?></span>
                <span class="chart-row-value"><?= (int)$d['cnt'] ?></span>
              </div>
              <div class="chart-track">
                <div class="chart-fill navy" data-percent="<?= $pct ?>" style="width: 0%;"></div>
              </div>
            </div>
          <?php endforeach; ?>
        </div>
      <?php endif; ?>
    </div>
  </section>
</div>

<div class="dashboard-grid-2">
  <section class="panel-card">
    <div class="panel-header">
      <h3 class="panel-title">Recent Proposal Activity</h3>
      <a href="proposals.php" class="btn btn-outline btn-sm">View All Proposals</a>
    </div>
    <?php if (empty($recentProposals)): ?>
      <div class="empty-state">
        <i class="fa-regular fa-folder-open" aria-hidden="true"></i>
        <h3>No Proposals Submitted Yet</h3>
        <p>Submitted student proposals will appear here for institutional tracking.</p>
      </div>
    <?php else: ?>
      <div class="table-responsive">
        <table class="data-table">
          <thead>
            <tr>
              <th>Proposal</th>
              <th>Student</th>
              <th>Supervisor</th>
              <th>Status</th>
              <th>Updated</th>
              <th>Action</th>
            </tr>
          </thead>
          <tbody>
            <?php foreach ($recentProposals as $prop): ?>
              <tr>
                <td>
                  <div class="cell-primary"><?= e($prop['title']) ?></div>
                  <div class="cell-secondary"><?= e($prop['department']) ?></div>
                </td>
                <td>
                  <div><?= e($prop['student_name']) ?></div>
                  <div class="cell-secondary tabular-nums"><?= e($prop['registration_number'] ?? '—') ?></div>
                </td>
                <td><?= e($prop['supervisor_name'] ?? 'Unassigned') ?></td>
                <td><?= getStatusBadgeHtml($prop['status']) ?></td>
                <td class="tabular-nums"><?= e(formatDateTime($prop['updated_at'])) ?></td>
                <td>
                  <a href="proposal-details.php?id=<?= (int)$prop['proposal_id'] ?>" class="btn btn-outline btn-sm">Details</a>
                </td>
              </tr>
            <?php endforeach; ?>
          </tbody>
        </table>
      </div>
    <?php endif; ?>
  </section>

  <section class="panel-card" id="notifications">
    <div class="panel-header">
      <h3 class="panel-title">System Notifications</h3>
      <?php if (!empty($notifications)): ?>
        <button type="button" id="markAllReadBtn" class="btn btn-outline btn-sm" data-csrf="<?= e(getCsrfToken()) ?>" data-endpoint="../actions/mark-notification-read.php">
          Mark All Read
        </button>
      <?php endif; ?>
    </div>
    <?php if (empty($notifications)): ?>
      <div class="empty-state">
        <i class="fa-regular fa-bell" aria-hidden="true"></i>
        <h3>No Notifications</h3>
        <p>System activity alerts will appear here.</p>
      </div>
    <?php else: ?>
      <ul class="notification-list">
        <?php foreach ($notifications as $n): ?>
          <li class="notification-item <?= ((int)$n['is_read'] === 0) ? 'is-unread' : '' ?>">
            <div>
              <p class="notification-msg"><?= e($n['message']) ?></p>
              <span class="notification-time"><?= e(formatDateTime($n['created_at'])) ?></span>
            </div>
            <?php if ((int)$n['is_read'] === 0): ?>
              <button type="button" class="btn btn-outline btn-sm js-mark-read"
                data-notification-id="<?= (int)$n['notification_id'] ?>"
                data-csrf="<?= e(getCsrfToken()) ?>"
                data-endpoint="../actions/mark-notification-read.php">
                Read
              </button>
            <?php endif; ?>
          </li>
        <?php endforeach; ?>
      </ul>
    <?php endif; ?>
  </section>
</div>

<?php require __DIR__ . '/../includes/footer.php'; ?>
