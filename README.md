# Attendance Marking System

Simple attendance management system with:

- Login and logout
- Dashboard summary cards
- Mark present/absent with search
- Attendance records screen
- Export attendance records to Excel (`.xlsx`)

The project uses:

- **Backend:** Python Flask API
- **Database:** MySQL (XAMPP)
- **Frontend:** HTML/CSS/JavaScript (interactive UI with icons)

## 1) Database Setup (XAMPP MySQL)

1. Start **Apache** and **MySQL** from XAMPP Control Panel.
2. Open phpMyAdmin: `http://localhost/phpmyadmin`
3. Import `database/schema.sql`

This creates database `attendance_system` with sample admin and students.

Demo login:

- Email: `admin@attendance.com`
- Password: `admin123`

Note: Sample student names/emails in `database/schema.sql` are for demo purposes. If you re-import the SQL after edits, the frontend will show the updated names.

## 2) Backend Setup (Flask)

1. Install Python 3.10+ (if not installed).
2. Open terminal inside project root:

```bash
cd backend
pip install -r requirements.txt
python app.py
```

Backend runs on: `http://127.0.0.1:5000`

## 3) Frontend Setup

Use XAMPP Apache to serve frontend:

- Open: `http://localhost/Attendance%20Marking/frontend/`

## Features Included

- **Human-friendly UI:** soft colors, clear cards, icons, and mobile-style bottom navigation.
- **Attendance marking:** mark each student as Present/Absent.
- **Dashboard analytics:** total students, present, absent, and recent activity.
- **Record management:** filter by date range.
- **Excel export:** download attendance records to `.xlsx`.
- **Logout:** secure session logout from top-right icon.

## API Notes

Auth is token-based using `Authorization: Bearer <token>` headers.

Main endpoints:

- `POST /api/login`
- `POST /api/logout`
- `GET /api/dashboard`
- `GET /api/students`
- `POST /api/attendance/mark`
- `GET /api/attendance/records`
- `GET /api/attendance/export`

## Security Note

This project is a local/demo build intended for learning purposes:

- `database/schema.sql` seeds a demo admin account and sample student records with placeholder names/emails — none of it is real data.
- The default MySQL connection in `backend/app.py` uses XAMPP's default local credentials (`root` with no password), which is standard for local development only.
- Passwords are stored in plain text and sessions are kept in memory — this is fine for a local demo, but should **not** be used as-is in a production deployment. For production, use hashed passwords (e.g. `bcrypt`), environment variables for DB credentials, and a persistent session/token store.
