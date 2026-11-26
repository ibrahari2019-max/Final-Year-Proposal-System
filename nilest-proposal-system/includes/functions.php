<?php
/**
 * Shared Procedural Helpers for NILEST Proposal Portal
 */

define('NILEST_DEPARTMENTS', array(
    'Leather Technology',
    'Polymer and Textile Technology',
    'Science Laboratory Technology',
    'Computer Science',
    'Environmental Science',
    'Footwear and Leathergoods Technology',
    'Industrial Chemistry',
    'Microbiology and Biotechnology',
));

define('PROPOSAL_STATUSES', array(
    'Draft',
    'Pending Review',
    'Under Review',
    'Revision Required',
    'Resubmitted',
    'Approved',
    'Rejected',
));

function getStatusBadgeHtml($status)
{
    $map = array(
        'Draft' => array('class' => 'status-draft', 'icon' => 'fa-file-pen'),
        'Pending Review' => array('class' => 'status-pending-review', 'icon' => 'fa-clock'),
        'Under Review' => array('class' => 'status-under-review', 'icon' => 'fa-magnifying-glass'),
        'Revision Required' => array('class' => 'status-revision-required', 'icon' => 'fa-rotate-left'),
        'Resubmitted' => array('class' => 'status-resubmitted', 'icon' => 'fa-paper-plane'),
        'Approved' => array('class' => 'status-approved', 'icon' => 'fa-circle-check'),
        'Rejected' => array('class' => 'status-rejected', 'icon' => 'fa-circle-xmark'),
    );

    $meta = isset($map[$status]) ? $map[$status] : array('class' => 'status-draft', 'icon' => 'fa-circle-info');
    return sprintf(
        '<span class="status-badge %s"><i class="fa-solid %s" aria-hidden="true"></i><span>%s</span></span>',
        $meta['class'],
        $meta['icon'],
        e($status)
    );
}

function createNotification($conn, $userId, $proposalId, $message)
{
    if ($proposalId === null) {
        db_execute(
            $conn,
            'INSERT INTO notifications (user_id, proposal_id, message, is_read, created_at) VALUES (?, NULL, ?, 0, NOW())',
            'is',
            array((int)$userId, (string)$message)
        );
    } else {
        db_execute(
            $conn,
            'INSERT INTO notifications (user_id, proposal_id, message, is_read, created_at) VALUES (?, ?, ?, 0, NOW())',
            'iis',
            array((int)$userId, (int)$proposalId, (string)$message)
        );
    }
}

function recordStatusHistory($conn, $proposalId, $previousStatus, $newStatus, $changedBy, $remarks = null)
{
    db_execute(
        $conn,
        'INSERT INTO proposal_status_history (proposal_id, previous_status, new_status, changed_by, remarks, changed_at)
         VALUES (?, ?, ?, ?, ?, NOW())',
        'issis',
        array((int)$proposalId, $previousStatus, (string)$newStatus, (int)$changedBy, $remarks)
    );
}

function getAssignedSupervisorForStudent($conn, $studentId)
{
    return db_fetch_one(
        $conn,
        "SELECT u.user_id, u.full_name, u.email, u.department, sa.assigned_at
         FROM supervisor_assignments sa
         INNER JOIN users u ON u.user_id = sa.supervisor_id
         WHERE sa.student_id = ? AND u.role = 'supervisor' AND u.account_status = 'active'
         LIMIT 1",
        'i',
        array((int)$studentId)
    );
}

function handleProposalUpload($file)
{
    if (!isset($file['error']) || $file['error'] !== UPLOAD_ERR_OK) {
        return array('ok' => false, 'error' => 'Please upload a valid proposal document (PDF, DOC, or DOCX).');
    }

    $maxBytes = 10 * 1024 * 1024; // 10MB
    $size = isset($file['size']) ? (int)$file['size'] : 0;
    if ($size <= 0 || $size > $maxBytes) {
        return array('ok' => false, 'error' => 'File size must be greater than 0 and not exceed 10MB.');
    }

    $originalName = basename((string)($file['name'] ?? ''));
    $parts = explode('.', strtolower($originalName));
    $dangerous = array('php', 'phtml', 'phar', 'exe', 'bat', 'sh', 'js', 'html', 'htm', 'svg');
    foreach ($parts as $p) {
        if (in_array($p, $dangerous, true)) {
            return array('ok' => false, 'error' => 'Executable or unsafe file types are not permitted.');
        }
    }

    $ext = end($parts);
    $allowedExt = array('pdf', 'doc', 'docx');
    if (!in_array($ext, $allowedExt, true)) {
        return array('ok' => false, 'error' => 'Invalid file format. Please upload PDF, DOC, or DOCX.');
    }

    $mime = false;
    if (function_exists('finfo_open')) {
        $finfo = finfo_open(FILEINFO_MIME_TYPE);
        if ($finfo) {
            $mime = finfo_file($finfo, $file['tmp_name']);
            finfo_close($finfo);
        }
    } elseif (function_exists('mime_content_type')) {
        $mime = mime_content_type($file['tmp_name']);
    }

    $allowedMimes = array(
        'application/pdf',
        'application/msword',
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        'application/zip',
        'application/octet-stream',
    );
    if ($mime !== false && !in_array($mime, $allowedMimes, true)) {
        return array('ok' => false, 'error' => 'Invalid file format. Please upload PDF, DOC, or DOCX.');
    }

    $uploadDir = dirname(__DIR__) . '/uploads/proposals';
    if (!is_dir($uploadDir)) {
        mkdir($uploadDir, 0750, true);
    }

    $storedName = sprintf('prop_%s_%s.%s', date('YmdHis'), bin2hex(random_bytes(8)), $ext);
    $destPath = $uploadDir . '/' . $storedName;

    if (!move_uploaded_file($file['tmp_name'], $destPath)) {
        return array('ok' => false, 'error' => 'Failed to save uploaded document on the server.');
    }

    return array('ok' => true, 'relative_path' => 'uploads/proposals/' . $storedName);
}

function getUserInitials($fullName)
{
    $words = preg_split('/\s+/', trim((string)$fullName));
    if (!is_array($words)) {
        $words = array();
    }
    $initials = '';
    foreach ($words as $w) {
        if ($w !== '') {
            $initials .= strtoupper(substr($w, 0, 1));
        }
        if (strlen($initials) >= 2) {
            break;
        }
    }
    return $initials !== '' ? $initials : 'NU';
}

function formatDateTime($dt)
{
    if (!$dt) {
        return '—';
    }
    $ts = strtotime((string)$dt);
    return $ts ? date('M j, Y · g:i A', $ts) : (string)$dt;
}

function buildPagination($total, $page, $perPage = 10)
{
    $totalPages = max(1, (int)ceil($total / $perPage));
    $page = max(1, min($totalPages, (int)$page));
    $offset = ($page - 1) * $perPage;
    return array(
        'total' => (int)$total,
        'page' => $page,
        'per_page' => (int)$perPage,
        'total_pages' => $totalPages,
        'offset' => $offset,
        'start' => $total === 0 ? 0 : $offset + 1,
        'end' => min((int)$total, $offset + $perPage),
    );
}
