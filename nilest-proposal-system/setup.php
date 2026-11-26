<?php
require_once __DIR__ . '/includes/auth.php';
require_once __DIR__ . '/includes/functions.php';

$conn = getDB();
if (hasAnyAdmin($conn)) {
    setFlash('info', 'System administrator is already configured. Please sign in.');
    header('Location: login.php');
    exit;
}

$error = null;
if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    if (!verifyCsrfToken($_POST['csrf_token'] ?? null)) {
        $error = 'Invalid security token. Please refresh and try again.';
    } else {
        $fullName = trim((string)($_POST['full_name'] ?? ''));
        $email = strtolower(trim((string)($_POST['email'] ?? '')));
        $department = trim((string)($_POST['department'] ?? 'Administration'));
        $password = (string)($_POST['password'] ?? '');
        $confirm = (string)($_POST['confirm_password'] ?? '');

        if ($fullName === '' || $email === '' || $password === '') {
            $error = 'All required fields must be filled out.';
        } elseif (!filter_var($email, FILTER_VALIDATE_EMAIL)) {
            $error = 'Please enter a valid email address.';
        } elseif (strlen($password) < 8) {
            $error = 'Administrator password must be at least 8 characters long.';
        } elseif ($password !== $confirm) {
            $error = 'Password and confirmation do not match.';
        } else {
            mysqli_begin_transaction($conn);
            if (hasAnyAdmin($conn)) {
                mysqli_rollback($conn);
                setFlash('info', 'Administrator already exists.');
                header('Location: login.php');
                exit;
            }
            $hash = password_hash($password, PASSWORD_DEFAULT);
            $res = db_execute(
                $conn,
                "INSERT INTO users (full_name, username, email, password_hash, role, department, registration_number, account_status, created_at)
                 VALUES (?, 'admin', ?, ?, 'admin', ?, NULL, 'active', NOW())",
                'ssss',
                array($fullName, $email, $hash, $department)
            );
            if ($res['ok']) {
                mysqli_commit($conn);
                setFlash('success', 'Initial administrator account created. You may now sign in.');
                header('Location: login.php');
                exit;
            }
            mysqli_rollback($conn);
            $error = 'Could not create administrator account. Email may already be in use.';
        }
    }
}

$csrfToken = getCsrfToken();
?>
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Initial Administrator Setup — NILEST Proposal Portal</title>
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
  <div class="auth-container" style="max-width: 500px;">
    <div class="auth-card">
      <div class="auth-header">
        <img src="assets/images/logo.png" alt="NILEST Emblem" class="auth-logo">
        <h1>Initial Administrator Setup</h1>
        <p>Create the primary administrator account for NILEST Proposal Portal. This setup locks automatically once completed.</p>
      </div>

      <?php if ($error): ?>
        <div class="notice-box error"><?= e($error) ?></div>
      <?php endif; ?>

      <form method="POST" action="setup.php" novalidate>
        <input type="hidden" name="csrf_token" value="<?= e($csrfToken) ?>">

        <div class="form-group">
          <label for="full_name" class="form-label">Administrator Full Name <span class="required-mark">*</span></label>
          <input type="text" id="full_name" name="full_name" class="form-control" required value="<?= e($_POST['full_name'] ?? '') ?>">
        </div>

        <div class="form-group">
          <label for="email" class="form-label">Institutional Email <span class="required-mark">*</span></label>
          <input type="email" id="email" name="email" class="form-control" required value="<?= e($_POST['email'] ?? '') ?>">
        </div>

        <div class="form-group">
          <label for="department" class="form-label">Unit / Department</label>
          <input type="text" id="department" name="department" class="form-control" value="<?= e($_POST['department'] ?? 'Academic Registry') ?>">
        </div>

        <div class="form-group">
          <label for="password" class="form-label">Password (min 8 characters) <span class="required-mark">*</span></label>
          <input type="password" id="password" name="password" class="form-control" required minlength="8">
        </div>

        <div class="form-group">
          <label for="confirm_password" class="form-label">Confirm Password <span class="required-mark">*</span></label>
          <input type="password" id="confirm_password" name="confirm_password" class="form-control" required minlength="8">
        </div>

        <button type="submit" class="btn btn-navy" style="width: 100%;">
          <i class="fa-solid fa-shield-halved" aria-hidden="true"></i>
          <span>Create Administrator Account</span>
        </button>
      </form>

      <div class="auth-footer-links">
        <a href="index.php"><i class="fa-solid fa-arrow-left" aria-hidden="true"></i> Back to Home</a>
        <a href="login.php">Go to Login</a>
      </div>
    </div>
  </div>
  <script src="https://cdn.jsdelivr.net/npm/izitoast@1.4.0/dist/js/iziToast.min.js"></script>
  <script src="assets/js/main.js"></script>
</body>
</html>
