<?php
require_once __DIR__ . '/../includes/auth.php';
require_once __DIR__ . '/../includes/functions.php';
require_once __DIR__ . '/../includes/notifications.php';

$currentUser = requireRole('student');
$conn = getDB();
$notifications = getUserNotifications($conn, (int)$currentUser['user_id'], 100);
$csrfToken = getCsrfToken();

$pageTitle = 'Notifications';
$breadcrumb = 'Student Portal / Notifications';
$activeNav = 'notifications';
require __DIR__ . '/../includes/header.php';
?>

<section class="panel-card">
  <div class="panel-header">
    <h2 class="panel-title">My Notifications</h2>
    <?php if (!empty($notifications)): ?>
      <button type="button" id="markAllReadBtn" class="btn btn-outline btn-sm" data-csrf="<?= e($csrfToken) ?>" data-endpoint="../actions/mark-notification-read.php">
        Mark All as Read
      </button>
    <?php endif; ?>
  </div>
  <?php if (empty($notifications)): ?>
    <div class="empty-state">
      <i class="fa-regular fa-bell" aria-hidden="true"></i>
      <h3>No Notifications</h3>
      <p>You will be notified when your supervisor reviews your proposals or an administrator assigns a supervisor.</p>
    </div>
  <?php else: ?>
    <ul class="notification-list">
      <?php foreach ($notifications as $n): ?>
        <li class="notification-item <?= ((int)$n['is_read'] === 0) ? 'is-unread' : '' ?>">
          <div>
            <p class="notification-msg"><?= e($n['message']) ?></p>
            <div class="notification-time">
              <?= e(formatDateTime($n['created_at'])) ?>
              <?php if (!empty($n['proposal_id'])): ?>
                &middot; <a href="proposal-details.php?id=<?= (int)$n['proposal_id'] ?>">View Proposal</a>
              <?php endif; ?>
            </div>
          </div>
          <?php if ((int)$n['is_read'] === 0): ?>
            <button type="button" class="btn btn-outline btn-sm js-mark-read"
              data-notification-id="<?= (int)$n['notification_id'] ?>"
              data-csrf="<?= e($csrfToken) ?>"
              data-endpoint="../actions/mark-notification-read.php">
              Mark Read
            </button>
          <?php endif; ?>
        </li>
      <?php endforeach; ?>
    </ul>
  <?php endif; ?>
</section>

<?php require __DIR__ . '/../includes/footer.php'; ?>
