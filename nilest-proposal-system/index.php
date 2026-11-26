<?php
require_once __DIR__ . '/includes/auth.php';

$conn = getDB();
$user = currentUser();
$portalHref = $user ? redirectByRole($user['role']) : 'login.php';
$portalLabel = $user ? 'Go to Dashboard' : 'Login';
$needsSetup = !hasAnyAdmin($conn);
$flash = popFlash();
?>
<!DOCTYPE html>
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
  <link rel="icon" type="image/png" href="assets/images/logo.png">
  <link rel="stylesheet" href="assets/css/style.css">
  <link rel="stylesheet" href="assets/css/responsive.css">
</head>
<body>
  <header class="landing-header">
    <div class="container landing-nav-inner">
      <a href="index.php" class="brand-wordmark">
        <img src="assets/images/logo.png" alt="NILEST Emblem">
        <span>NILEST Proposal Portal</span>
      </a>

      <nav class="landing-nav-links" id="landingNavLinks" aria-label="Primary Navigation">
        <a href="#about">About</a>
        <a href="#features">Features</a>
        <a href="#how-it-works">How It Works</a>
        <a href="#contact">Contact</a>
      </nav>

      <div class="landing-nav-actions">
        <a href="<?= e($portalHref) ?>" class="btn btn-primary btn-sm"><?= e($portalLabel) ?></a>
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
            <a href="<?= e($needsSetup ? 'setup.php' : $portalHref) ?>" class="btn btn-primary">
              <span><?= $needsSetup ? 'Initialize Portal' : 'Get Started' ?></span>
              <i class="fa-solid fa-arrow-right" aria-hidden="true"></i>
            </a>
            <a href="<?= e($portalHref) ?>" class="btn btn-outline">
              <i class="fa-solid fa-right-to-bracket" aria-hidden="true"></i>
              <span><?= e($portalLabel) ?></span>
            </a>
          </div>
        </div>
        <div class="hero-media-frame">
          <img src="assets/images/hero-research.jpg" alt="NILEST students and academic supervisors reviewing project proposals">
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
            <img src="assets/images/logo.png" alt="NILEST Emblem">
            <span>NILEST, Zaria</span>
          </div>
          <p class="footer-text">
            Nigerian Institute of Leather and Science Technology (NILEST), Zaria.
          </p>
          <p class="footer-text">
            Online Project Proposal Submission and Approval System for managing student research proposals and supervision workflows.
          </p>
        </div>

        <div>
          <h4 class="footer-heading">Portal Navigation</h4>
          <ul class="footer-links">
            <li><a href="#about">About the System</a></li>
            <li><a href="#features">Key Features</a></li>
            <li><a href="#how-it-works">How It Works</a></li>
            <li><a href="<?= e($portalHref) ?>"><?= e($portalLabel) ?></a></li>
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
        <span>&copy; <?= date('Y') ?> Nigerian Institute of Leather and Science Technology (NILEST), Zaria.</span>
        <span>Online Project Proposal Submission and Approval System</span>
      </div>
    </div>
  </footer>

  <?php if ($flash): ?>
    <div id="nilestFlashData" data-type="<?= e($flash['type']) ?>" data-message="<?= e($flash['message']) ?>" hidden></div>
  <?php endif; ?>
  <script src="https://cdn.jsdelivr.net/npm/izitoast@1.4.0/dist/js/iziToast.min.js"></script>
  <script src="assets/js/main.js"></script>
</body>
</html>
