<?php
require_once __DIR__ . '/includes/auth.php';

$conn = getDB();
$existing = currentUser();
if ($existing) {
    header('Location: ' . redirectByRole($existing['role']));
    exit;
}

$needsSetup = !hasAnyAdmin($conn);
$flash = popFlash();
$csrfToken = getCsrfToken();
?>
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Login — NILEST Proposal Portal</title>
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Poppins:wght@300;400;500;600;700&display=swap" rel="stylesheet">
  <link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.5.2/css/all.min.css">
  <link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/izitoast@1.4.0/dist/css/iziToast.min.css">
  <link rel="icon" type="image/png" href="assets/images/logo.png">
  <link rel="stylesheet" href="assets/css/style.css">
  <link rel="stylesheet" href="assets/css/responsive.css">
</head>
<body class="auth-page">
  <div class="auth-container">
    <div class="auth-card">
      <div class="auth-header">
        <img src="assets/images/logo.png" alt="NILEST Emblem" class="auth-logo">
        <h1>NILEST Proposal Portal</h1>
        <p>Sign in with your username or institutional email</p>
      </div>

      <?php if ($needsSetup): ?>
        <div class="notice-box">
          No administrator account has been configured yet.
          <a href="setup.php" style="font-weight: 600; text-decoration: underline;">Create the initial administrator account</a>
          before signing in.
        </div>
      <?php endif; ?>

      <form method="POST" action="actions/authenticate.php" novalidate>
        <input type="hidden" name="csrf_token" value="<?= e($csrfToken) ?>">

        <div class="form-group">
          <label for="email" class="form-label">Username or Email Address <span class="required-mark">*</span></label>
          <input type="text" id="email" name="email" class="form-control" placeholder="admin, supervisor, or name@nilest.edu.ng" required autocomplete="username">
        </div>

        <div class="form-group">
          <label for="password" class="form-label">Password <span class="required-mark">*</span></label>
          <input type="password" id="password" name="password" class="form-control" placeholder="Enter your password" required autocomplete="current-password">
        </div>

        <button type="submit" class="btn btn-primary" style="width: 100%;">
          <i class="fa-solid fa-right-to-bracket" aria-hidden="true"></i>
          <span>Sign In to Portal</span>
        </button>
      </form>

      <div class="auth-footer-links">
        <a href="index.php"><i class="fa-solid fa-arrow-left" aria-hidden="true"></i> Back to Home</a>
        <?php if ($needsSetup): ?>
          <a href="setup.php">Initial Admin Setup</a>
        <?php else: ?>
          <span style="color: var(--text-muted);">NILEST, Zaria</span>
        <?php endif; ?>
      </div>
    </div>
  </div>

  <?php if ($flash): ?>
    <div id="nilestFlashData" data-type="<?= e($flash['type']) ?>" data-message="<?= e($flash['message']) ?>" hidden></div>
  <?php endif; ?>
  <script src="https://cdn.jsdelivr.net/npm/izitoast@1.4.0/dist/js/iziToast.min.js"></script>
  <script src="assets/js/main.js"></script>
</body>
</html>
