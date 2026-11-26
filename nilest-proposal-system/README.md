# NILEST Online Project Proposal Submission and Approval System

**Case Study:** Nigerian Institute of Leather and Science Technology (NILEST), Zaria

## XAMPP Installation & Setup Instructions

1. **Install and start Apache and MySQL in XAMPP**
   - Open the XAMPP Control Panel and start both **Apache** and **MySQL**.

2. **Create and import the database using phpMyAdmin**
   - Open `http://localhost/phpmyadmin`.
   - Import `database.sql` from the `nilest-proposal-system/` folder (creates the `nilest_proposal_system` database with all tables, foreign keys, and indexes).

3. **Place the application folder inside `htdocs`**
   - Copy the `nilest-proposal-system/` directory into your XAMPP `htdocs` folder (e.g., `C:\xampp\htdocs\nilest-proposal-system`).

4. **Configure the database connection**
   - Review `config/database.php`. It uses procedural PHP `mysqli_*` helpers and connects by default to `localhost`, database `nilest_proposal_system`, username `root`, and empty password `""`. Update those values if your MySQL configuration differs.

5. **Default Seeded Logins**
   - On first database connection, `ensureDefaultUsers($conn)` seeds the default accounts automatically if missing:
     - **Administrator:** username `admin` (`admin@nilest.edu.ng`) / password `admin`
     - **Supervisor:** username `supervisor` (`bello@nilest.edu.ng`) / password `1234`
     - **Student:** username `amina` (`amina@nilest.edu.ng`) / password `StudentPass123!`
   - If the `users` table is empty and you want to register a custom administrator first, visit `http://localhost/nilest-proposal-system/setup.php` before signing in.

6. **Open the application through `localhost`**
   - Visit `http://localhost/nilest-proposal-system/` to view the landing page and sign in at `login.php`.
