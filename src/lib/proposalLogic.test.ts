import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildReportSummary,
  calculatePagination,
  canStudentReviseProposal,
  canSupervisorReviewProposal,
  canUserViewProposal,
  isValidEmail,
  validateProposalUpload,
} from './proposalLogic';

test('email validation accepts standard academic emails and rejects invalid ones', () => {
  assert.equal(isValidEmail('student@nilest.edu.ng'), true);
  assert.equal(isValidEmail('admin@zaria.org'), true);
  assert.equal(isValidEmail('not-an-email'), false);
  assert.equal(isValidEmail('missing@domain'), false);
  assert.equal(isValidEmail(''), false);
});

test('file upload validation accepts valid PDF/DOCX and rejects PHP/EXE or oversized files', () => {
  const pdfMagic = new Uint8Array([0x25, 0x50, 0x44, 0x46]); // %PDF
  assert.equal(
    validateProposalUpload({
      originalName: 'leather_tanning_proposal.pdf',
      mimeType: 'application/pdf',
      sizeBytes: 256000,
      headerBytes: pdfMagic,
    }).valid,
    true,
  );

  const docxMagic = new Uint8Array([0x50, 0x4b, 0x03, 0x04]); // PK..
  assert.equal(
    validateProposalUpload({
      originalName: 'revised_proposal.docx',
      mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      sizeBytes: 512000,
      headerBytes: docxMagic,
    }).valid,
    true,
  );

  assert.equal(
    validateProposalUpload({
      originalName: 'exploit.php.pdf',
      mimeType: 'application/pdf',
      sizeBytes: 1024,
      headerBytes: pdfMagic,
    }).valid,
    false,
  );

  assert.equal(
    validateProposalUpload({
      originalName: 'script.exe',
      mimeType: 'application/x-msdownload',
      sizeBytes: 1024,
    }).valid,
    false,
  );

  assert.equal(
    validateProposalUpload({
      originalName: 'huge.pdf',
      mimeType: 'application/pdf',
      sizeBytes: 12 * 1024 * 1024,
      headerBytes: pdfMagic,
    }).valid,
    false,
  );

  assert.equal(
    validateProposalUpload({
      originalName: 'spoofed.pdf',
      mimeType: 'application/pdf',
      sizeBytes: 1024,
      headerBytes: new Uint8Array([0x3c, 0x3f, 0x70, 0x68]), // <?ph
    }).valid,
    false,
  );
});

test('authorization enforces strict student, supervisor, and admin boundaries', () => {
  const proposal = { student_id: 10, supervisor_id: 20 };
  assert.equal(canUserViewProposal({ user_id: 1, role: 'admin' }, proposal), true);
  assert.equal(canUserViewProposal({ user_id: 10, role: 'student' }, proposal), true);
  assert.equal(canUserViewProposal({ user_id: 11, role: 'student' }, proposal), false);
  assert.equal(canUserViewProposal({ user_id: 20, role: 'supervisor' }, proposal), true);
  assert.equal(canUserViewProposal({ user_id: 21, role: 'supervisor' }, proposal), false);
});

test('revision and review guards protect approved and unassigned proposals', () => {
  assert.equal(
    canStudentReviseProposal(
      { user_id: 10, role: 'student' },
      { student_id: 10, status: 'Revision Required' },
    ).allowed,
    true,
  );
  assert.equal(
    canStudentReviseProposal(
      { user_id: 10, role: 'student' },
      { student_id: 10, status: 'Approved' },
    ).allowed,
    false,
  );
  assert.equal(
    canStudentReviseProposal(
      { user_id: 99, role: 'student' },
      { student_id: 10, status: 'Revision Required' },
    ).allowed,
    false,
  );

  assert.equal(
    canSupervisorReviewProposal(
      { user_id: 20, role: 'supervisor' },
      { supervisor_id: 20, status: 'Pending Review' },
      'approve',
    ).targetStatus,
    'Approved',
  );
  assert.equal(
    canSupervisorReviewProposal(
      { user_id: 21, role: 'supervisor' },
      { supervisor_id: 20, status: 'Pending Review' },
      'approve',
    ).allowed,
    false,
  );
  assert.equal(
    canSupervisorReviewProposal(
      { user_id: 20, role: 'supervisor' },
      { supervisor_id: 20, status: 'Approved' },
      'reject',
    ).allowed,
    false,
  );
});

test('pagination and report aggregation compute exact totals', () => {
  const page = calculatePagination(25, 2, 10);
  assert.equal(page.totalPages, 3);
  assert.equal(page.offset, 10);
  assert.equal(page.startItem, 11);
  assert.equal(page.endItem, 20);

  const summary = buildReportSummary([
    { status: 'Approved', department: 'Leather Technology', supervisor_name: 'Dr. Bello' },
    { status: 'Pending Review', department: 'Leather Technology', supervisor_name: 'Dr. Bello' },
    { status: 'Revision Required', department: 'Computer Science', supervisor_name: 'Dr. Musa' },
  ]);

  assert.equal(summary.total, 3);
  assert.equal(summary.byStatus.Approved, 1);
  assert.equal(summary.byStatus['Pending Review'], 1);
  assert.equal(summary.byStatus['Revision Required'], 1);
  assert.equal(summary.byDepartment[0].department, 'Leather Technology');
  assert.equal(summary.byDepartment[0].total, 2);
  assert.equal(summary.bySupervisor[0].supervisor, 'Dr. Bello');
});
