import { escapeHtml, type FlashMessage } from './templates.ts';
import type { DbUser } from './db.ts';

export function renderLandingPage(opts: {
  user: DbUser | null;
  needsSetup: boolean;
  flash: FlashMessage | null;
}): string {
  const { user, needsSetup, flash } = opts;
  const portalHref = user
    ? user.role === 'admin'
      ? '/admin/dashboard.php'
      : user.role === 'supervisor'
        ? '/supervisor/dashboard.php'
        : '/student/dashboard.php'
    : '/login.php';
  const portalLabel = user ? 'Go to Dashboard' : 'Login';

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>NILEST Online Project Proposal Submission and Approval System</title>
  <meta name="description" content="A centralized digital platform designed to simplify proposal submission, enhance supervisor feedback, and improve academic project management at NILEST, Zaria.">
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Poppins:wght@300;400;500;600;700&display=swap" rel="stylesheet">
  <link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.5.2/css/all.min.css">
  <link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/izitoast@1.4.0/dist/css/iziToast.min.css">
  <link rel="icon" type="image/png" href="/assets/images/logo.png">
  <link rel="stylesheet" href="/assets/css/style.css">
  <link rel="stylesheet" href="/assets/css/responsive.css">
</head>
<body>
  <header class="landing-header">
    <div class="container landing-nav-inner">
      <a href="/index.php" class="brand-wordmark">
        <img src="/assets/images/logo.png" alt="NILEST Emblem">
        <span>NILEST Proposal Portal</span>
      </a>

      <nav class="landing-nav-links" id="landingNavLinks" aria-label="Primary Navigation">
        <a href="#about">About</a>
        <a href="#features">Features</a>
        <a href="#how-it-works">How It Works</a>
        <a href="#contact">Contact</a>
      </nav>

      <div class="landing-nav-actions">
        <a href="${portalHref}" class="btn btn-primary btn-sm">${escapeHtml(portalLabel)}</a>
        <button type="button" class="mobile-menu-toggle" id="landingMenuToggle" aria-label="Toggle navigation menu" aria-expanded="false">
          <i class="fa-solid fa-bars" aria-hidden="true"></i>
        </button>
      </div>
    </div>
  </header>

  <main>
    <section class="hero-section">
      <div class="container hero-grid">
        <div>
          <p class="hero-kicker">Nigerian Institute of Leather and Science Technology (NILEST), Zaria</p>
          <h1 class="hero-title">Streamlining Project Proposal Submission and Approval</h1>
          <p class="hero-subtitle">
            A centralized digital platform designed to simplify proposal submission, enhance supervisor feedback, and improve academic project management at NILEST.
          </p>
          <div class="hero-cta-row">
            <a href="${needsSetup ? '/setup.php' : portalHref}" class="btn btn-primary">
              <span>${needsSetup ? 'Initialize Portal' : 'Get Started'}</span>
              <i class="fa-solid fa-arrow-right" aria-hidden="true"></i>
            </a>
            <a href="${portalHref}" class="btn btn-outline">
              <i class="fa-solid fa-right-to-bracket" aria-hidden="true"></i>
              <span>${escapeHtml(portalLabel)}</span>
            </a>
          </div>
        </div>
        <div class="hero-media-frame">
          <img src="/assets/images/hero-research.jpg" alt="NILEST students and academic supervisors reviewing project proposals">
        </div>
      </div>
    </section>

    <section class="landing-section" id="about">
      <div class="container">
        <div class="about-split">
          <div>
            <p class="section-kicker">About the System</p>
            <h2 class="section-title">Centralized Academic Oversight from Submission to Approval</h2>
            <p class="section-desc">
              Replacing manual paper submissions with a structured, auditable workflow built specifically for NILEST departments, academic supervisors, and project coordinators.
            </p>
          </div>
          <div class="about-panel">
            <ul class="about-list">
              <li>
                <i class="fa-solid fa-circle-check" aria-hidden="true"></i>
                <span>Students submit project titles, abstracts, and formatted proposal documents electronically.</span>
              </li>
              <li>
                <i class="fa-solid fa-circle-check" aria-hidden="true"></i>
                <span>Assigned supervisors evaluate proposals, record comments, and issue approvals or revision requests.</span>
              </li>
              <li>
                <i class="fa-solid fa-circle-check" aria-hidden="true"></i>
                <span>Every revised upload creates a preserved document version alongside a timestamped status audit trail.</span>
              </li>
              <li>
                <i class="fa-solid fa-circle-check" aria-hidden="true"></i>
                <span>Administrators monitor departmental progress, manage supervisor assignments, and print institutional reports.</span>
              </li>
            </ul>
          </div>
        </div>
      </div>
    </section>

    <section class="landing-section surface-white" id="features">
      <div class="container">
        <div class="section-header">
          <p class="section-kicker">Key Capabilities</p>
          <h2 class="section-title">Built for Structured Academic Proposal Workflows</h2>
          <p class="section-desc">Each module enforces role-based access control and clear accountability across every stage of review.</p>
        </div>

        <div class="features-grid">
          <article class="feature-card">
            <div class="feature-icon"><i class="fa-solid fa-cloud-arrow-up" aria-hidden="true"></i></div>
            <h3>Online Proposal Submission</h3>
            <p>Submit project titles, abstracts, and PDF or Word documents directly through a validated student portal.</p>
          </article>

          <article class="feature-card">
            <div class="feature-icon"><i class="fa-solid fa-comments" aria-hidden="true"></i></div>
            <h3>Supervisor Review</h3>
            <p>Assigned supervisors download proposals, record structured feedback, and request targeted corrections.</p>
          </article>

          <article class="feature-card">
            <div class="feature-icon"><i class="fa-solid fa-stamp" aria-hidden="true"></i></div>
            <h3>Digital Approval</h3>
            <p>Formalize approval or rejection decisions with persistent timestamps, remarks, and instant student alerts.</p>
          </article>

          <article class="feature-card">
            <div class="feature-icon"><i class="fa-solid fa-list-check" aria-hidden="true"></i></div>
            <h3>Proposal Tracking</h3>
            <p>Track real-time status progression from Draft and Pending Review through Revision Required to Approved.</p>
          </article>

          <article class="feature-card">
            <div class="feature-icon"><i class="fa-solid fa-code-branch" aria-hidden="true"></i></div>
            <h3>Document Management</h3>
            <p>Preserve every initial submission and corrected revision independently with protected, authorized downloads.</p>
          </article>

          <article class="feature-card">
            <div class="feature-icon"><i class="fa-solid fa-database" aria-hidden="true"></i></div>
            <h3>Centralized Records</h3>
            <p>Maintain searchable institutional archives across departments, supervisors, and academic cohorts.</p>
          </article>
        </div>
      </div>
    </section>

    <section class="landing-section" id="how-it-works">
      <div class="container">
        <div class="section-header">
          <p class="section-kicker">Workflow</p>
          <h2 class="section-title">How the Proposal Lifecycle Works</h2>
          <p class="section-desc">Four transparent steps connect students, supervisors, and institutional administrators.</p>
        </div>

        <div class="workflow-grid">
          <div class="workflow-step">
            <div class="workflow-number">01</div>
            <h3>Student Submits Proposal</h3>
            <p>The student enters project details, uploads a PDF or DOC/DOCX document, and notifies their assigned supervisor.</p>
          </div>
          <div class="workflow-step">
            <div class="workflow-number">02</div>
            <h3>Supervisor Reviews Proposal</h3>
            <p>The supervisor downloads the proposal document, evaluates the methodology, and records review feedback.</p>
          </div>
          <div class="workflow-step">
            <div class="workflow-number">03</div>
            <h3>Student Receives Feedback</h3>
            <p>If revisions are requested, the student reviews the remarks and uploads a new preserved document version.</p>
          </div>
          <div class="workflow-step">
            <div class="workflow-number">04</div>
            <h3>Supervisor Approves Proposal</h3>
            <p>Once all corrections are satisfied, the supervisor issues final approval and updates institutional records.</p>
          </div>
        </div>
      </div>
    </section>
  </main>

  <footer class="landing-footer" id="contact">
    <div class="container">
      <div class="footer-grid">
        <div>
          <div class="footer-brand">
            <img src="/assets/images/logo.png" alt="NILEST Emblem">
            <span>NILEST, Zaria</span>
          </div>
          <p class="footer-text">Nigerian Institute of Leather and Science Technology (NILEST), Zaria.</p>
          <p class="footer-text">Online Project Proposal Submission and Approval System for managing student research proposals and supervision workflows.</p>
        </div>

        <div>
          <h4 class="footer-heading">Portal Navigation</h4>
          <ul class="footer-links">
            <li><a href="#about">About the System</a></li>
            <li><a href="#features">Key Features</a></li>
            <li><a href="#how-it-works">How It Works</a></li>
            <li><a href="${portalHref}">${escapeHtml(portalLabel)}</a></li>
          </ul>
        </div>

        <div>
          <h4 class="footer-heading">Contact Information</h4>
          <p class="footer-text">Academic Project Coordination Office</p>
          <p class="footer-text">NILEST Campus, Zaria, Kaduna State</p>
          <p class="footer-text">Email: proposals-support@nilest-portal.local</p>
        </div>
      </div>

      <div class="footer-bottom">
        <span>&copy; ${new Date().getFullYear()} Nigerian Institute of Leather and Science Technology (NILEST), Zaria.</span>
        <span>Online Project Proposal Submission and Approval System</span>
      </div>
    </div>
  </footer>

  ${flash ? `<div id="nilestFlashData" data-type="${escapeHtml(flash.type)}" data-message="${escapeHtml(flash.message)}" hidden></div>` : ''}
  <script src="https://cdn.jsdelivr.net/npm/izitoast@1.4.0/dist/js/iziToast.min.js"></script>
  <script src="/assets/js/main.js"></script>
</body>
</html>`;
}

export function renderLoginPage(opts: {
  needsSetup: boolean;
  csrfToken: string;
  flash: FlashMessage | null;
}): string {
  const { needsSetup, csrfToken, flash } = opts;
  return `<!DOCTYPE html>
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
  <link rel="icon" type="image/png" href="/assets/images/logo.png">
  <link rel="stylesheet" href="/assets/css/style.css">
  <link rel="stylesheet" href="/assets/css/responsive.css">
</head>
<body class="auth-page">
  <div class="auth-container">
    <div class="auth-card">
      <div class="auth-header">
        <img src="/assets/images/logo.png" alt="NILEST Emblem" class="auth-logo">
        <h1>NILEST Proposal Portal</h1>
        <p>Sign in with your username or institutional email</p>
      </div>

      ${needsSetup ? `
        <div class="notice-box">
          No administrator account has been configured yet.
          <a href="/setup.php" style="font-weight: 600; text-decoration: underline;">Create the initial administrator account</a>
          before signing in.
        </div>` : ''}

      <form method="POST" action="/actions/authenticate.php" novalidate>
        <input type="hidden" name="csrf_token" value="${escapeHtml(csrfToken)}">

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
        <a href="/index.php"><i class="fa-solid fa-arrow-left" aria-hidden="true"></i> Back to Home</a>
        ${needsSetup ? '<a href="/setup.php">Initial Admin Setup</a>' : '<span style="color: var(--text-muted);">NILEST, Zaria</span>'}
      </div>
    </div>
  </div>

  ${flash ? `<div id="nilestFlashData" data-type="${escapeHtml(flash.type)}" data-message="${escapeHtml(flash.message)}" hidden></div>` : ''}
  <script src="https://cdn.jsdelivr.net/npm/izitoast@1.4.0/dist/js/iziToast.min.js"></script>
  <script src="/assets/js/main.js"></script>
</body>
</html>`;
}

export function renderSetupPage(opts: {
  csrfToken: string;
  error: string | null;
  values?: { full_name?: string; email?: string; department?: string };
}): string {
  const { csrfToken, error, values = {} } = opts;
  return `<!DOCTYPE html>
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
  <link rel="icon" type="image/png" href="/assets/images/logo.png">
  <link rel="stylesheet" href="/assets/css/style.css">
  <link rel="stylesheet" href="/assets/css/responsive.css">
</head>
<body class="auth-page">
  <div class="auth-container" style="max-width: 500px;">
    <div class="auth-card">
      <div class="auth-header">
        <img src="/assets/images/logo.png" alt="NILEST Emblem" class="auth-logo">
        <h1>Initial Administrator Setup</h1>
        <p>Create the primary administrator account for NILEST Proposal Portal. This setup locks automatically once completed.</p>
      </div>

      ${error ? `<div class="notice-box error">${escapeHtml(error)}</div>` : ''}

      <form method="POST" action="/setup.php" novalidate>
        <input type="hidden" name="csrf_token" value="${escapeHtml(csrfToken)}">

        <div class="form-group">
          <label for="full_name" class="form-label">Administrator Full Name <span class="required-mark">*</span></label>
          <input type="text" id="full_name" name="full_name" class="form-control" required value="${escapeHtml(values.full_name ?? '')}">
        </div>

        <div class="form-group">
          <label for="email" class="form-label">Institutional Email <span class="required-mark">*</span></label>
          <input type="email" id="email" name="email" class="form-control" required value="${escapeHtml(values.email ?? '')}">
        </div>

        <div class="form-group">
          <label for="department" class="form-label">Unit / Department</label>
          <input type="text" id="department" name="department" class="form-control" value="${escapeHtml(values.department ?? 'Academic Registry')}">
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
        <a href="/index.php"><i class="fa-solid fa-arrow-left" aria-hidden="true"></i> Back to Home</a>
        <a href="/login.php">Go to Login</a>
      </div>
    </div>
  </div>
  <script src="https://cdn.jsdelivr.net/npm/izitoast@1.4.0/dist/js/iziToast.min.js"></script>
  <script src="/assets/js/main.js"></script>
</body>
</html>`;
}
