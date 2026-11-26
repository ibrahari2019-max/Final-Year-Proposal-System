export type UserRole = 'admin' | 'student' | 'supervisor';
export type AccountStatus = 'active' | 'inactive';

export const PROPOSAL_STATUSES = [
  'Draft',
  'Pending Review',
  'Under Review',
  'Revision Required',
  'Resubmitted',
  'Approved',
  'Rejected',
] as const;

export type ProposalStatus = (typeof PROPOSAL_STATUSES)[number];

export const NILEST_DEPARTMENTS = [
  'Leather Technology',
  'Polymer and Textile Technology',
  'Science Laboratory Technology',
  'Computer Science',
  'Environmental Science',
  'Footwear and Leathergoods Technology',
  'Industrial Chemistry',
  'Microbiology and Biotechnology',
] as const;

export interface StatusMeta {
  label: ProposalStatus;
  slug: string;
  icon: string;
  description: string;
}

export const STATUS_META: Record<ProposalStatus, StatusMeta> = {
  Draft: {
    label: 'Draft',
    slug: 'draft',
    icon: 'fa-file-pen',
    description: 'Saved as draft before formal submission',
  },
  'Pending Review': {
    label: 'Pending Review',
    slug: 'pending-review',
    icon: 'fa-clock',
    description: 'Submitted and awaiting supervisor review',
  },
  'Under Review': {
    label: 'Under Review',
    slug: 'under-review',
    icon: 'fa-magnifying-glass',
    description: 'Currently being evaluated by assigned supervisor',
  },
  'Revision Required': {
    label: 'Revision Required',
    slug: 'revision-required',
    icon: 'fa-rotate-left',
    description: 'Supervisor requested corrections before approval',
  },
  Resubmitted: {
    label: 'Resubmitted',
    slug: 'resubmitted',
    icon: 'fa-paper-plane',
    description: 'Revised document uploaded and awaiting re-evaluation',
  },
  Approved: {
    label: 'Approved',
    slug: 'approved',
    icon: 'fa-circle-check',
    description: 'Proposal formally approved for project execution',
  },
  Rejected: {
    label: 'Rejected',
    slug: 'rejected',
    icon: 'fa-circle-xmark',
    description: 'Proposal declined with supervisor explanation',
  },
};

export function isValidProposalStatus(value: string): value is ProposalStatus {
  return (PROPOSAL_STATUSES as readonly string[]).includes(value);
}

export function isValidEmail(email: string): boolean {
  const trimmed = email.trim();
  if (!trimmed || trimmed.length > 150) return false;
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(trimmed);
}

export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024; // 10MB

const ALLOWED_EXTENSIONS = new Set(['pdf', 'doc', 'docx']);
const ALLOWED_MIME_TYPES = new Set([
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/octet-stream', // fallback when browser/curl omits exact office mime, still verified by extension & magic bytes
]);

export interface FileValidationResult {
  valid: boolean;
  extension?: string;
  error?: string;
}

export function validateProposalUpload(params: {
  originalName: string;
  mimeType: string;
  sizeBytes: number;
  headerBytes?: Uint8Array;
}): FileValidationResult {
  const { originalName, mimeType, sizeBytes, headerBytes } = params;
  if (!originalName || typeof originalName !== 'string') {
    return { valid: false, error: 'Please select a proposal document to upload.' };
  }

  const baseName = originalName.split(/[\\/]/).pop() ?? '';
  const dotIdx = baseName.lastIndexOf('.');
  if (dotIdx <= 0 || dotIdx === baseName.length - 1) {
    return { valid: false, error: 'Invalid file format. Please upload PDF, DOC, or DOCX.' };
  }

  // Block double extensions with executable suffixes
  const parts = baseName.toLowerCase().split('.');
  const dangerous = new Set(['php', 'phtml', 'phar', 'exe', 'bat', 'sh', 'js', 'mjs', 'cjs', 'html', 'htm', 'svg']);
  if (parts.some((p) => dangerous.has(p))) {
    return { valid: false, error: 'Executable or unsafe file types are not permitted.' };
  }

  const ext = parts[parts.length - 1];
  if (!ALLOWED_EXTENSIONS.has(ext)) {
    return { valid: false, error: 'Invalid file format. Please upload PDF, DOC, or DOCX.' };
  }

  if (mimeType && !ALLOWED_MIME_TYPES.has(mimeType.toLowerCase())) {
    return { valid: false, error: 'Invalid file MIME type. Please upload PDF, DOC, or DOCX.' };
  }

  if (!Number.isFinite(sizeBytes) || sizeBytes <= 0) {
    return { valid: false, error: 'Uploaded file appears to be empty.' };
  }

  if (sizeBytes > MAX_UPLOAD_BYTES) {
    return { valid: false, error: 'File size exceeds the 10MB maximum upload limit.' };
  }

  if (headerBytes && headerBytes.length >= 4) {
    if (ext === 'pdf') {
      const sig = String.fromCharCode(headerBytes[0], headerBytes[1], headerBytes[2], headerBytes[3]);
      if (sig !== '%PDF') {
        return { valid: false, error: 'File content does not match a valid PDF document.' };
      }
    } else if (ext === 'docx') {
      // DOCX is a ZIP archive starting with PK\x03\x04
      if (!(headerBytes[0] === 0x50 && headerBytes[1] === 0x4b)) {
        return { valid: false, error: 'File content does not match a valid DOCX document.' };
      }
    } else if (ext === 'doc') {
      // Legacy DOC is OLE2 CFBF (D0 CF 11 E0) or RTF ({\rtf)
      const isOle =
        headerBytes[0] === 0xd0 &&
        headerBytes[1] === 0xcf &&
        headerBytes[2] === 0x11 &&
        headerBytes[3] === 0xe0;
      const isRtf =
        headerBytes[0] === 0x7b &&
        headerBytes[1] === 0x5c &&
        headerBytes[2] === 0x72 &&
        headerBytes[3] === 0x74;
      if (!isOle && !isRtf) {
        return { valid: false, error: 'File content does not match a valid DOC document.' };
      }
    }
  }

  return { valid: true, extension: ext };
}

export function canUserViewProposal(
  user: { user_id: number; role: UserRole },
  proposal: { student_id: number; supervisor_id: number | null },
): boolean {
  if (user.role === 'admin') return true;
  if (user.role === 'student') return proposal.student_id === user.user_id;
  if (user.role === 'supervisor') return proposal.supervisor_id === user.user_id;
  return false;
}

export function canStudentReviseProposal(
  user: { user_id: number; role: UserRole },
  proposal: { student_id: number; status: ProposalStatus },
): { allowed: boolean; reason?: string } {
  if (user.role !== 'student' || proposal.student_id !== user.user_id) {
    return { allowed: false, reason: 'You do not have permission to perform this action.' };
  }
  if (proposal.status === 'Approved') {
    return { allowed: false, reason: 'Approved proposals cannot be modified through standard revision.' };
  }
  if (proposal.status !== 'Revision Required') {
    return {
      allowed: false,
      reason: 'Revisions can only be uploaded when the proposal status is Revision Required.',
    };
  }
  return { allowed: true };
}

export function canSupervisorReviewProposal(
  user: { user_id: number; role: UserRole },
  proposal: { supervisor_id: number | null; status: ProposalStatus },
  action: 'under_review' | 'approve' | 'request_correction' | 'reject',
): { allowed: boolean; targetStatus?: ProposalStatus; reason?: string } {
  if (user.role !== 'supervisor' || proposal.supervisor_id !== user.user_id) {
    return { allowed: false, reason: 'You do not have permission to review this proposal.' };
  }
  if (proposal.status === 'Draft') {
    return { allowed: false, reason: 'Draft proposals have not been submitted for review yet.' };
  }
  if (proposal.status === 'Approved') {
    return { allowed: false, reason: 'This proposal has already been approved.' };
  }

  const map: Record<typeof action, ProposalStatus> = {
    under_review: 'Under Review',
    approve: 'Approved',
    request_correction: 'Revision Required',
    reject: 'Rejected',
  };

  return { allowed: true, targetStatus: map[action] };
}

export interface PaginationResult {
  page: number;
  perPage: number;
  totalItems: number;
  totalPages: number;
  offset: number;
  startItem: number;
  endItem: number;
}

export function calculatePagination(
  totalItems: number,
  requestedPage: number,
  perPage = 10,
): PaginationResult {
  const safePerPage = Math.max(1, Math.min(100, Math.floor(perPage)));
  const totalPages = Math.max(1, Math.ceil(totalItems / safePerPage));
  const page = Math.max(1, Math.min(totalPages, Math.floor(requestedPage || 1)));
  const offset = (page - 1) * safePerPage;
  const startItem = totalItems === 0 ? 0 : offset + 1;
  const endItem = Math.min(totalItems, offset + safePerPage);
  return {
    page,
    perPage: safePerPage,
    totalItems,
    totalPages,
    offset,
    startItem,
    endItem,
  };
}

export interface ProposalSummaryRow {
  status: ProposalStatus;
  department: string;
  supervisor_name: string | null;
}

export interface ReportSummary {
  total: number;
  byStatus: Record<ProposalStatus, number>;
  byDepartment: Array<{ department: string; total: number; approved: number; pending: number; revision: number; rejected: number }>;
  bySupervisor: Array<{ supervisor: string; total: number; approved: number; pending: number; revision: number; rejected: number }>;
}

export function buildReportSummary(rows: ProposalSummaryRow[]): ReportSummary {
  const byStatus: Record<ProposalStatus, number> = {
    Draft: 0,
    'Pending Review': 0,
    'Under Review': 0,
    'Revision Required': 0,
    Resubmitted: 0,
    Approved: 0,
    Rejected: 0,
  };

  const deptMap = new Map<string, { department: string; total: number; approved: number; pending: number; revision: number; rejected: number }>();
  const supMap = new Map<string, { supervisor: string; total: number; approved: number; pending: number; revision: number; rejected: number }>();

  for (const row of rows) {
    if (isValidProposalStatus(row.status)) {
      byStatus[row.status]++;
    }
    const dept = row.department || 'Unassigned';
    if (!deptMap.has(dept)) {
      deptMap.set(dept, { department: dept, total: 0, approved: 0, pending: 0, revision: 0, rejected: 0 });
    }
    const dEntry = deptMap.get(dept)!;
    dEntry.total++;
    if (row.status === 'Approved') dEntry.approved++;
    else if (row.status === 'Rejected') dEntry.rejected++;
    else if (row.status === 'Revision Required') dEntry.revision++;
    else if (row.status === 'Pending Review' || row.status === 'Under Review' || row.status === 'Resubmitted') {
      dEntry.pending++;
    }

    const sup = row.supervisor_name || 'Unassigned';
    if (!supMap.has(sup)) {
      supMap.set(sup, { supervisor: sup, total: 0, approved: 0, pending: 0, revision: 0, rejected: 0 });
    }
    const sEntry = supMap.get(sup)!;
    sEntry.total++;
    if (row.status === 'Approved') sEntry.approved++;
    else if (row.status === 'Rejected') sEntry.rejected++;
    else if (row.status === 'Revision Required') sEntry.revision++;
    else if (row.status === 'Pending Review' || row.status === 'Under Review' || row.status === 'Resubmitted') {
      sEntry.pending++;
    }
  }

  return {
    total: rows.length,
    byStatus,
    byDepartment: Array.from(deptMap.values()).sort((a, b) => b.total - a.total),
    bySupervisor: Array.from(supMap.values()).sort((a, b) => b.total - a.total),
  };
}
