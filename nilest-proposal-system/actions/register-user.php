<?php
require_once __DIR__ . '/../includes/auth.php';
require_once __DIR__ . '/../includes/functions.php';

$admin = requireRole('admin');
$conn = getDB();

$fallback = '../admin/users.php';
if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    header('Location: ' . $fallback);
    exit;
}

$redirectTo = (string)($_POST['redirect_to'] ?? $fallback);
$allowedRedirects = array('../admin/students.php', '../admin/supervisors.php', '../admin/users.php');
if (!in_array($redirectTo, $allowedRedirects, true)) {
    $redirectTo = $fallback;
}

if (!verifyCsrfToken($_POST['csrf_token'] ?? null)) {
    setFlash('error', 'Invalid security token.');
    header('Location: ' . $redirectTo);
    exit;
}

$mode = (string)($_POST['mode'] ?? 'create');

if ($mode === 'create') {
    $role = (string)($_POST['role'] ?? 'student');
    if (!in_array($role, array('student', 'supervisor'), true)) {
        setFlash('error', 'Invalid user role specified.');
        header('Location: ' . $redirectTo);
        exit;
    }

    $fullName = trim((string)($_POST['full_name'] ?? ''));
    $email = strtolower(trim((string)($_POST['email'] ?? '')));
    $department = trim((string)($_POST['department'] ?? ''));
    $regNumber = trim((string)($_POST['registration_number'] ?? ''));
    $password = (string)($_POST['password'] ?? '');

    if ($fullName === '' || $email === '' || $department === '' || $password === '') {
        setFlash('error', 'Please complete all required registration fields.');
        header('Location: ' . $redirectTo);
        exit;
    }

    if (!filter_var($email, FILTER_VALIDATE_EMAIL)) {
        setFlash('error', 'Please enter a valid institutional email address.');
        header('Location: ' . $redirectTo);
        exit;
    }

    if (strlen($password) < 6) {
        setFlash('error', 'Initial password must be at least 6 characters.');
        header('Location: ' . $redirectTo);
        exit;
    }

    if ($role === 'student' && $regNumber === '') {
        setFlash('error', 'Student registration number is required.');
        header('Location: ' . $redirectTo);
        exit;
    }

    $dupEmail = db_fetch_one($conn, 'SELECT user_id FROM users WHERE email = ? LIMIT 1', 's', array($email));
    if ($dupEmail) {
        setFlash('error', 'An account with this email address already exists.');
        header('Location: ' . $redirectTo);
        exit;
    }

    if ($role === 'student') {
        $dupReg = db_fetch_one($conn, 'SELECT user_id FROM users WHERE registration_number = ? LIMIT 1', 's', array($regNumber));
        if ($dupReg) {
            setFlash('error', 'This registration number is already assigned to another student.');
            header('Location: ' . $redirectTo);
            exit;
        }
    }

    $hash = password_hash($password, PASSWORD_DEFAULT);
    if ($role === 'student') {
        $res = db_execute(
            $conn,
            "INSERT INTO users (full_name, email, password_hash, role, department, registration_number, account_status, created_at)
             VALUES (?, ?, ?, ?, ?, ?, 'active', NOW())",
            'ssssss',
            array($fullName, $email, $hash, $role, $department, $regNumber)
        );
    } else {
        $res = db_execute(
            $conn,
            "INSERT INTO users (full_name, email, password_hash, role, department, registration_number, account_status, created_at)
             VALUES (?, ?, ?, ?, ?, NULL, 'active', NOW())",
            'sssss',
            array($fullName, $email, $hash, $role, $department)
        );
    }

    if ($res['ok']) {
        createNotification($conn, $res['insert_id'], null, 'Your NILEST Proposal Portal account has been created by the administrator.');
        setFlash('success', ucfirst($role) . ' account created successfully.');
    } else {
        setFlash('error', 'Could not create user account.');
    }
    header('Location: ' . $redirectTo);
    exit;
}

if ($mode === 'update') {
    $userId = (int)($_POST['user_id'] ?? 0);
    $fullName = trim((string)($_POST['full_name'] ?? ''));
    $email = strtolower(trim((string)($_POST['email'] ?? '')));
    $department = trim((string)($_POST['department'] ?? ''));
    $regNumber = trim((string)($_POST['registration_number'] ?? ''));
    $accountStatus = (string)($_POST['account_status'] ?? 'active');

    if ($userId <= 0 || $fullName === '' || $email === '' || $department === '' || !in_array($accountStatus, array('active', 'inactive'), true)) {
        setFlash('error', 'Invalid user update data provided.');
        header('Location: ' . $redirectTo);
        exit;
    }

    if (!filter_var($email, FILTER_VALIDATE_EMAIL)) {
        setFlash('error', 'Invalid email address format.');
        header('Location: ' . $redirectTo);
        exit;
    }

    $target = db_fetch_one($conn, 'SELECT user_id, role FROM users WHERE user_id = ? LIMIT 1', 'i', array($userId));
    if (!$target) {
        setFlash('error', 'User account not found.');
        header('Location: ' . $redirectTo);
        exit;
    }

    if ($userId === (int)$admin['user_id'] && $accountStatus !== 'active') {
        setFlash('error', 'You cannot deactivate your own administrator account.');
        header('Location: ' . $redirectTo);
        exit;
    }

    $dup = db_fetch_one($conn, 'SELECT user_id FROM users WHERE email = ? AND user_id != ? LIMIT 1', 'si', array($email, $userId));
    if ($dup) {
        setFlash('error', 'Another user already uses that email address.');
        header('Location: ' . $redirectTo);
        exit;
    }

    if ($target['role'] === 'student' && $regNumber !== '') {
        db_execute(
            $conn,
            'UPDATE users SET full_name = ?, email = ?, department = ?, registration_number = ?, account_status = ? WHERE user_id = ?',
            'sssssi',
            array($fullName, $email, $department, $regNumber, $accountStatus, $userId)
        );
    } else {
        db_execute(
            $conn,
            'UPDATE users SET full_name = ?, email = ?, department = ?, registration_number = NULL, account_status = ? WHERE user_id = ?',
            'ssssi',
            array($fullName, $email, $department, $accountStatus, $userId)
        );
    }

    setFlash('success', 'User account updated successfully.');
    header('Location: ' . $redirectTo);
    exit;
}

if ($mode === 'toggle_status') {
    $userId = (int)($_POST['user_id'] ?? 0);
    if ($userId === (int)$admin['user_id']) {
        setFlash('error', 'You cannot deactivate your own administrator account.');
        header('Location: ' . $redirectTo);
        exit;
    }

    $row = db_fetch_one($conn, 'SELECT account_status FROM users WHERE user_id = ? LIMIT 1', 'i', array($userId));
    if (!$row) {
        setFlash('error', 'User account not found.');
        header('Location: ' . $redirectTo);
        exit;
    }

    $nextStatus = $row['account_status'] === 'active' ? 'inactive' : 'active';
    db_execute($conn, 'UPDATE users SET account_status = ? WHERE user_id = ?', 'si', array($nextStatus, $userId));

    setFlash('success', 'Account status updated to ' . $nextStatus . '.');
    header('Location: ' . $redirectTo);
    exit;
}

setFlash('error', 'Unsupported user management operation.');
header('Location: ' . $redirectTo);
exit;
