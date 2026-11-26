<?php
/**
 * Expected variables before including header.php:
 * $pageTitle (string), $breadcrumb (string), $activeNav (string), $currentUser (array)
 */
$basePath = getBasePath();
$conn = getDB();
$unreadCount = getUnreadNotificationCount($conn, (int)$currentUser['user_id']);
switch ($currentUser['role']) {
    case 'admin':
        $notifPage = $basePath . '/admin/dashboard.php#notifications';
        $profilePage = $basePath . '/admin/settings.php';
        break;
    case 'supervisor':
        $notifPage = $basePath . '/supervisor/notifications.php';
        $profilePage = $basePath . '/supervisor/profile.php';
        break;
    default:
        $notifPage = $basePath . '/student/notifications.php';
        $profilePage = $basePath . '/student/profile.php';
        break;
}
$csrfToken = getCsrfToken();
?>
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title><?= e($pageTitle ?? 'Dashboard') ?> — NILEST Proposal Portal</title>
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Poppins:wght@300;400;500;600;700&display=swap" rel="stylesheet">
  <link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.5.2/css/all.min.css">
  <link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/izitoast@1.4.0/dist/css/iziToast.min.css">
  <link rel="icon" type="image/png" href="<?= e($basePath) ?>/assets/images/logo.png">
  <link rel="stylesheet" href="<?= e($basePath) ?>/assets/css/style.css">
  <link rel="stylesheet" href="<?= e($basePath) ?>/assets/css/dashboard.css">
  <link rel="stylesheet" href="<?= e($basePath) ?>/assets/css/responsive.css">
</head>
<body>
<div class="app-shell" id="appShell">
  <?php require __DIR__ . '/sidebar.php'; ?>
  <div class="sidebar-backdrop" id="sidebarBackdrop" aria-hidden="true"></div>
  <div class="workspace-main">
    <header class="topbar">
      <div class="topbar-left">
        <button type="button" class="sidebar-toggle-btn" id="sidebarToggleBtn" aria-label="Toggle navigation sidebar">
          <i class="fa-solid fa-bars" aria-hidden="true"></i>
        </button>
        <div class="topbar-title-group">
          <div class="topbar-breadcrumb"><?= e($breadcrumb ?? 'Portal') ?></div>
          <h1 class="topbar-page-title"><?= e($pageTitle ?? 'Dashboard') ?></h1>
        </div>
      </div>

      <div class="topbar-right">
        <a href="<?= e($notifPage) ?>" class="notif-bell-link" aria-label="Notifications (<?= $unreadCount ?> unread)">
          <i class="fa-regular fa-bell" aria-hidden="true"></i>
          <span class="notif-count-badge" id="topbarNotifBadge" data-count="<?= $unreadCount ?>"><?= $unreadCount ?></span>
        </a>

        <div class="profile-dropdown-wrap">
          <button type="button" class="profile-trigger" id="profileDropdownBtn" aria-expanded="false" aria-haspopup="true">
            <span class="profile-avatar"><?= e(getUserInitials($currentUser['full_name'])) ?></span>
            <span class="profile-meta">
              <span class="profile-name"><?= e($currentUser['full_name']) ?></span>
              <span class="profile-role"><?= e($currentUser['role']) ?></span>
            </span>
            <i class="fa-solid fa-chevron-down" style="font-size: 0.72rem; color: #6B7280;" aria-hidden="true"></i>
          </button>
          <div class="profile-menu" id="profileDropdownMenu" role="menu">
            <a href="<?= e($profilePage) ?>" role="menuitem">
              <i class="fa-regular fa-user" aria-hidden="true"></i>
              <span>Profile &amp; Settings</span>
            </a>
            <form method="POST" action="<?= e($basePath) ?>/logout.php">
              <input type="hidden" name="csrf_token" value="<?= e($csrfToken) ?>">
              <button type="submit" role="menuitem">
                <i class="fa-solid fa-right-from-bracket" aria-hidden="true"></i>
                <span>Logout</span>
              </button>
            </form>
          </div>
        </div>
      </div>
    </header>
    <main class="content-area">
      <div class="print-only-header">
        <strong>Nigerian Institute of Leather and Science Technology (NILEST), Zaria</strong><br>
        <span>Online Project Proposal Submission and Approval System — <?= e($pageTitle ?? 'Report') ?></span>
      </div>
