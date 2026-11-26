<?php
/**
 * Database Configuration & Procedural MySQLi Helpers (XAMPP / Apache + MySQL)
 */
define('DB_HOST', getenv('NILEST_DB_HOST') ?: 'localhost');
define('DB_NAME', getenv('NILEST_DB_NAME') ?: 'nilest_proposal_system');
define('DB_USER', getenv('NILEST_DB_USER') ?: 'root');
define('DB_PASS', getenv('NILEST_DB_PASS') ?: '');
define('DB_CHARSET', 'utf8mb4');

/**
 * Returns a shared procedural mysqli connection and initializes default accounts if empty.
 */
function getDB()
{
    static $conn = null;
    static $seeded = false;

    if ($conn instanceof mysqli) {
        return $conn;
    }

    mysqli_report(MYSQLI_REPORT_OFF);
    $conn = @mysqli_connect(DB_HOST, DB_USER, DB_PASS, DB_NAME);
    if (!$conn) {
        error_log('NILEST DB Connection Error: ' . mysqli_connect_error());
        http_response_code(500);
        exit('Unable to connect to the database. Verify MySQL is running and nilest_proposal_system is imported.');
    }

    mysqli_set_charset($conn, DB_CHARSET);

    if (!$seeded) {
        $seeded = true;
        ensureDefaultUsers($conn);
    }

    return $conn;
}

/**
 * Executes a prepared SELECT/DML statement and returns the mysqli_stmt on success.
 */
function db_prepare_and_execute($conn, $sql, $types = '', $params = array())
{
    $stmt = mysqli_prepare($conn, $sql);
    if (!$stmt) {
        error_log('NILEST SQL Prepare Error: ' . mysqli_error($conn));
        return false;
    }

    if ($types !== '' && !empty($params)) {
        $refs = array($stmt, $types);
        foreach ($params as $k => $v) {
            $refs[] = &$params[$k];
        }
        call_user_func_array('mysqli_stmt_bind_param', $refs);
    }

    if (!mysqli_stmt_execute($stmt)) {
        error_log('NILEST SQL Execute Error: ' . mysqli_stmt_error($stmt));
        mysqli_stmt_close($stmt);
        return false;
    }

    return $stmt;
}

/**
 * Fetches all matching rows as an indexed array of associative arrays.
 */
function db_fetch_all($conn, $sql, $types = '', $params = array())
{
    $stmt = db_prepare_and_execute($conn, $sql, $types, $params);
    if (!$stmt) {
        return array();
    }
    $result = mysqli_stmt_get_result($stmt);
    if (!$result) {
        mysqli_stmt_close($stmt);
        return array();
    }
    $rows = mysqli_fetch_all($result, MYSQLI_ASSOC);
    mysqli_free_result($result);
    mysqli_stmt_close($stmt);
    return is_array($rows) ? $rows : array();
}

/**
 * Fetches a single row as an associative array or null.
 */
function db_fetch_one($conn, $sql, $types = '', $params = array())
{
    $stmt = db_prepare_and_execute($conn, $sql, $types, $params);
    if (!$stmt) {
        return null;
    }
    $result = mysqli_stmt_get_result($stmt);
    if (!$result) {
        mysqli_stmt_close($stmt);
        return null;
    }
    $row = mysqli_fetch_assoc($result);
    mysqli_free_result($result);
    mysqli_stmt_close($stmt);
    return $row ? $row : null;
}

/**
 * Fetches a single scalar column value from the first row.
 */
function db_scalar($conn, $sql, $types = '', $params = array())
{
    $stmt = db_prepare_and_execute($conn, $sql, $types, $params);
    if (!$stmt) {
        return null;
    }
    $result = mysqli_stmt_get_result($stmt);
    if (!$result) {
        mysqli_stmt_close($stmt);
        return null;
    }
    $row = mysqli_fetch_row($result);
    mysqli_free_result($result);
    mysqli_stmt_close($stmt);
    return $row ? $row[0] : null;
}

/**
 * Executes a prepared INSERT, UPDATE, or DELETE query.
 */
function db_execute($conn, $sql, $types = '', $params = array())
{
    $stmt = db_prepare_and_execute($conn, $sql, $types, $params);
    if (!$stmt) {
        return array('ok' => false, 'insert_id' => 0, 'affected_rows' => 0);
    }
    $insertId = (int)mysqli_insert_id($conn);
    $affected = (int)mysqli_stmt_affected_rows($stmt);
    mysqli_stmt_close($stmt);
    return array('ok' => true, 'insert_id' => $insertId, 'affected_rows' => $affected);
}

/**
 * Ensures default administrator, supervisor, and sample student logins exist.
 */
function ensureDefaultUsers($conn)
{
    $totalUsers = (int)db_scalar($conn, 'SELECT COUNT(*) FROM users');
    $adminRow = db_fetch_one(
        $conn,
        "SELECT user_id FROM users WHERE LOWER(username) = 'admin' OR LOWER(email) = 'admin@nilest.edu.ng' LIMIT 1"
    );
    $supRow = db_fetch_one(
        $conn,
        "SELECT user_id FROM users WHERE LOWER(username) = 'supervisor' OR LOWER(email) = 'bello@nilest.edu.ng' LIMIT 1"
    );

    if ($totalUsers > 0 && $adminRow && $supRow) {
        return;
    }

    $adminId = $adminRow ? (int)$adminRow['user_id'] : 0;
    if ($adminId <= 0) {
        $adminHash = password_hash('admin', PASSWORD_DEFAULT);
        $res = db_execute(
            $conn,
            "INSERT IGNORE INTO users (full_name, username, email, password_hash, role, department, registration_number, account_status, created_at)
             VALUES ('Dr. Sadiq Abdullahi', 'admin', 'admin@nilest.edu.ng', ?, 'admin', 'Academic Registry', NULL, 'active', NOW())",
            's',
            array($adminHash)
        );
        $adminId = $res['insert_id'];
        if ($adminId <= 0) {
            $adminId = (int)db_scalar($conn, "SELECT user_id FROM users WHERE role = 'admin' LIMIT 1");
        }
    }

    $supId = $supRow ? (int)$supRow['user_id'] : 0;
    if ($supId <= 0) {
        $supHash = password_hash('1234', PASSWORD_DEFAULT);
        $res = db_execute(
            $conn,
            "INSERT IGNORE INTO users (full_name, username, email, password_hash, role, department, registration_number, account_status, created_at)
             VALUES ('Dr. Ibrahim Bello', 'supervisor', 'bello@nilest.edu.ng', ?, 'supervisor', 'Leather Technology', NULL, 'active', NOW())",
            's',
            array($supHash)
        );
        $supId = $res['insert_id'];
        if ($supId <= 0) {
            $supId = (int)db_scalar($conn, "SELECT user_id FROM users WHERE role = 'supervisor' LIMIT 1");
        }
    }

    if ($totalUsers === 0 && $adminId > 0 && $supId > 0) {
        $stuHash = password_hash('StudentPass123!', PASSWORD_DEFAULT);
        $stuRes = db_execute(
            $conn,
            "INSERT IGNORE INTO users (full_name, username, email, password_hash, role, department, registration_number, account_status, created_at)
             VALUES ('Amina Yusuf', 'amina', 'amina@nilest.edu.ng', ?, 'student', 'Leather Technology', 'NILEST/LT/2026/001', 'active', NOW())",
            's',
            array($stuHash)
        );
        $stuId = $stuRes['insert_id'];
        if ($stuId > 0) {
            db_execute(
                $conn,
                'INSERT IGNORE INTO supervisor_assignments (student_id, supervisor_id, assigned_by, assigned_at) VALUES (?, ?, ?, NOW())',
                'iii',
                array($stuId, $supId, $adminId)
            );
        }
    }
}
