from datetime import date, datetime, timedelta
from functools import wraps
from io import BytesIO
import secrets

from flask import Flask, jsonify, request, send_file
from flask_cors import CORS
import mysql.connector
from mysql.connector import Error
from openpyxl import Workbook


app = Flask(__name__)
CORS(app)


DB_CONFIG = {
    "host": "127.0.0.1",
    "port": 3306,
    "user": "root",
    "password": "",
    "database": "attendance_system",
}


active_sessions = {}


def get_connection():
    return mysql.connector.connect(**DB_CONFIG)


def auth_required(func):
    @wraps(func)
    def wrapper(*args, **kwargs):
        auth_header = request.headers.get("Authorization", "")
        if not auth_header.startswith("Bearer "):
            return jsonify({"error": "Unauthorized"}), 401

        token = auth_header.replace("Bearer ", "", 1).strip()
        if token not in active_sessions:
            return jsonify({"error": "Session expired. Please login again."}), 401
        return func(*args, **kwargs)

    return wrapper


@app.get("/api/health")
def health():
    return jsonify({"status": "ok", "message": "Attendance API is running"})


@app.post("/api/login")
def login():
    payload = request.get_json(silent=True) or {}
    email = payload.get("email", "").strip()
    password = payload.get("password", "").strip()

    if not email or not password:
        return jsonify({"error": "Email and password are required."}), 400

    try:
        conn = get_connection()
        cursor = conn.cursor(dictionary=True)
        cursor.execute(
            "SELECT id, full_name, email FROM users WHERE email = %s AND password = %s LIMIT 1",
            (email, password),
        )
        user = cursor.fetchone()
        cursor.close()
        conn.close()
    except Error as exc:
        return jsonify({"error": f"Database error: {exc}"}), 500

    if not user:
        return jsonify({"error": "Invalid credentials."}), 401

    token = secrets.token_urlsafe(32)
    active_sessions[token] = {
        "user_id": user["id"],
        "email": user["email"],
        "login_at": datetime.now().isoformat(),
    }
    return jsonify({"token": token, "user": user})


@app.post("/api/logout")
@auth_required
def logout():
    auth_header = request.headers.get("Authorization", "")
    token = auth_header.replace("Bearer ", "", 1).strip()
    active_sessions.pop(token, None)
    return jsonify({"message": "Logged out successfully"})


@app.get("/api/students")
@auth_required
def list_students():
    search = request.args.get("search", "").strip()
    today = request.args.get("date", date.today().isoformat())

    try:
        conn = get_connection()
        cursor = conn.cursor(dictionary=True)

        sql = """
            SELECT s.id, s.full_name, s.email, s.department, a.status
            FROM students s
            LEFT JOIN attendance_records a
                ON a.student_id = s.id AND a.attendance_date = %s
        """
        params = [today]

        if search:
            sql += " WHERE s.full_name LIKE %s OR s.email LIKE %s"
            params.extend([f"%{search}%", f"%{search}%"])

        sql += " ORDER BY s.full_name ASC"

        cursor.execute(sql, tuple(params))
        students = cursor.fetchall()
        cursor.close()
        conn.close()
        return jsonify({"students": students})
    except Error as exc:
        return jsonify({"error": f"Database error: {exc}"}), 500


@app.post("/api/attendance/mark")
@auth_required
def mark_attendance():
    payload = request.get_json(silent=True) or {}
    attendance_date = payload.get("attendance_date", date.today().isoformat())
    entries = payload.get("entries", [])

    if not entries:
        return jsonify({"error": "No attendance entries received."}), 400

    valid_statuses = {"present", "absent", "late"}
    try:
        conn = get_connection()
        cursor = conn.cursor()

        for entry in entries:
            student_id = entry.get("student_id")
            status = entry.get("status", "").lower()
            if not student_id or status not in valid_statuses:
                continue

            cursor.execute(
                """
                INSERT INTO attendance_records (student_id, attendance_date, status)
                VALUES (%s, %s, %s)
                ON DUPLICATE KEY UPDATE status = VALUES(status)
                """,
                (student_id, attendance_date, status),
            )

        conn.commit()
        cursor.close()
        conn.close()
        return jsonify({"message": "Attendance saved successfully."})
    except Error as exc:
        return jsonify({"error": f"Database error: {exc}"}), 500


@app.post("/api/attendance/clear")
@auth_required
def clear_attendance():
    payload = request.get_json(silent=True) or {}
    attendance_date = payload.get("attendance_date", date.today().isoformat())
    student_id = payload.get("student_id")

    try:
        conn = get_connection()
        cursor = conn.cursor()

        if student_id is not None:
            cursor.execute(
                "DELETE FROM attendance_records WHERE attendance_date = %s AND student_id = %s",
                (attendance_date, student_id),
            )
        else:
            cursor.execute(
                "DELETE FROM attendance_records WHERE attendance_date = %s",
                (attendance_date,),
            )

        conn.commit()
        deleted = cursor.rowcount if cursor.rowcount is not None else 0
        cursor.close()
        conn.close()
        return jsonify(
            {
                "message": "Attendance cleared successfully.",
                "deleted": int(deleted) if isinstance(deleted, (int, float, str)) else 0,
            }
        )
    except Error as exc:
        return jsonify({"error": f"Database error: {exc}"}), 500


@app.get("/api/dashboard")
@auth_required
def dashboard():
    target_date = request.args.get("date", date.today().isoformat())
    try:
        conn = get_connection()
        cursor = conn.cursor(dictionary=True)

        cursor.execute("SELECT COUNT(*) AS total FROM students")
        total_students = cursor.fetchone()["total"]

        cursor.execute(
            """
            SELECT
                SUM(CASE WHEN status = 'present' THEN 1 ELSE 0 END) AS present_count,
                SUM(CASE WHEN status = 'late' THEN 1 ELSE 0 END) AS late_count,
                SUM(CASE WHEN status = 'absent' THEN 1 ELSE 0 END) AS absent_count
            FROM attendance_records
            WHERE attendance_date = %s
            """,
            (target_date,),
        )
        stats_row = cursor.fetchone() or {}
        present_count = int(stats_row.get("present_count") or 0)
        late_count = int(stats_row.get("late_count") or 0)
        absent_count = int(stats_row.get("absent_count") or 0)

        cursor.execute(
            """
            SELECT s.full_name, a.status, a.updated_at
            FROM attendance_records a
            JOIN students s ON s.id = a.student_id
            WHERE a.attendance_date = %s
            ORDER BY a.updated_at DESC
            LIMIT 8
            """,
            (target_date,),
        )
        recent_activity = cursor.fetchall()

        cursor.close()
        conn.close()

        return jsonify(
            {
                "total_students": total_students,
                "present_today": present_count,
                "absent_today": absent_count,
                "late_arrivals": late_count,
                "recent_activity": recent_activity,
            }
        )
    except Error as exc:
        return jsonify({"error": f"Database error: {exc}"}), 500


@app.get("/api/attendance/records")
@auth_required
def attendance_records():
    # Preferred params (Records tab):
    # - attendance_date=YYYY-MM-DD (single day)
    # - status=present|absent|late|all
    # Backwards compatible:
    # - from_date/to_date range
    attendance_date = request.args.get("attendance_date", "").strip()
    status_filter = request.args.get("status", "all").strip().lower()

    start_date = request.args.get(
        "from_date", (date.today() - timedelta(days=7)).isoformat()
    )
    end_date = request.args.get("to_date", date.today().isoformat())

    if attendance_date:
        start_date = attendance_date
        end_date = attendance_date

    try:
        conn = get_connection()
        cursor = conn.cursor(dictionary=True)

        # Summary counts for the selected period (ignores status_filter).
        cursor.execute(
            """
            SELECT
              SUM(CASE WHEN status = 'present' THEN 1 ELSE 0 END) AS present_count,
              SUM(CASE WHEN status = 'late' THEN 1 ELSE 0 END) AS late_count,
              SUM(CASE WHEN status = 'absent' THEN 1 ELSE 0 END) AS absent_count
            FROM attendance_records
            WHERE attendance_date BETWEEN %s AND %s
            """,
            (start_date, end_date),
        )
        summary_row = cursor.fetchone() or {}
        summary = {
            "present": int(summary_row.get("present_count") or 0),
            "absent": int(summary_row.get("absent_count") or 0),
            "late": int(summary_row.get("late_count") or 0),
        }

        sql = """
            SELECT a.attendance_date, s.full_name, s.email, s.department, a.status, a.updated_at
            FROM attendance_records a
            JOIN students s ON s.id = a.student_id
            WHERE a.attendance_date BETWEEN %s AND %s
        """
        params = [start_date, end_date]

        if status_filter and status_filter != "all":
            sql += " AND a.status = %s "
            params.append(status_filter)

        sql += " ORDER BY a.attendance_date DESC, s.full_name ASC"

        cursor.execute(sql, tuple(params))
        rows = cursor.fetchall()
        cursor.close()
        conn.close()
        return jsonify({"records": rows, "summary": summary})
    except Error as exc:
        return jsonify({"error": f"Database error: {exc}"}), 500


@app.get("/api/attendance/export")
@auth_required
def export_excel():
    attendance_date = request.args.get("attendance_date", "").strip()
    status_filter = request.args.get("status", "all").strip().lower()

    start_date = request.args.get(
        "from_date", (date.today() - timedelta(days=30)).isoformat()
    )
    end_date = request.args.get("to_date", date.today().isoformat())

    if attendance_date:
        start_date = attendance_date
        end_date = attendance_date

    try:
        conn = get_connection()
        cursor = conn.cursor(dictionary=True)

        sql = """
            SELECT a.attendance_date, s.full_name, s.email, s.department, a.status, a.updated_at
            FROM attendance_records a
            JOIN students s ON s.id = a.student_id
            WHERE a.attendance_date BETWEEN %s AND %s
        """
        params = [start_date, end_date]

        if status_filter and status_filter != "all":
            sql += " AND a.status = %s "
            params.append(status_filter)

        sql += " ORDER BY a.attendance_date DESC, s.full_name ASC"

        cursor.execute(sql, tuple(params))
        rows = cursor.fetchall()
        cursor.close()
        conn.close()
    except Error as exc:
        return jsonify({"error": f"Database error: {exc}"}), 500

    workbook = Workbook()
    sheet = workbook.active
    sheet.title = "Attendance Records"
    headers = ["Date", "Student Name", "Email", "Department", "Status", "Updated At"]
    sheet.append(headers)
    for row in rows:
        sheet.append(
            [
                str(row["attendance_date"]),
                row["full_name"],
                row["email"],
                row["department"],
                row["status"].capitalize(),
                str(row["updated_at"]),
            ]
        )

    output = BytesIO()
    workbook.save(output)
    output.seek(0)
    filename = f"attendance_records_{start_date}_to_{end_date}.xlsx"
    return send_file(
        output,
        as_attachment=True,
        download_name=filename,
        mimetype="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    )


if __name__ == "__main__":
    app.run(debug=True, host="0.0.0.0", port=5000)
