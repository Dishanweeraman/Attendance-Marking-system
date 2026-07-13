CREATE DATABASE IF NOT EXISTS attendance_system;
USE attendance_system;

CREATE TABLE IF NOT EXISTS users (
    id INT AUTO_INCREMENT PRIMARY KEY,
    full_name VARCHAR(120) NOT NULL,
    email VARCHAR(150) NOT NULL UNIQUE,
    password VARCHAR(255) NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS students (
    id INT AUTO_INCREMENT PRIMARY KEY,
    full_name VARCHAR(120) NOT NULL,
    email VARCHAR(150) NOT NULL UNIQUE,
    department VARCHAR(120) NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS attendance_records (
    id INT AUTO_INCREMENT PRIMARY KEY,
    student_id INT NOT NULL,
    attendance_date DATE NOT NULL,
    status ENUM('present', 'absent', 'late') NOT NULL,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT fk_attendance_student
        FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE CASCADE,
    UNIQUE KEY unique_student_date (student_id, attendance_date)
);

-- Ensure existing installs get the new ENUM value.
ALTER TABLE attendance_records
  MODIFY status ENUM('present', 'absent', 'late') NOT NULL;

-- Reset demo data so the UI shows only the English names below.
-- Use DELETE (not TRUNCATE) because MySQL blocks TRUNCATE on FK-referenced tables.
DELETE FROM attendance_records;
DELETE FROM students;

INSERT INTO users (full_name, email, password)
VALUES ('Admin User', 'admin@attendance.com', 'admin123')
ON DUPLICATE KEY UPDATE full_name = VALUES(full_name);

INSERT INTO students (full_name, email, department) VALUES
('John Smith', 'john.smith@gmail.com', 'Computer Engineering'),
('Michael Johnson', 'michael.johnson@gmail.com', 'Computer Engineering'),
('David Williams', 'david.williams@gmail.com', 'Computer Engineering'),
('Ethan Brown', 'ethan.brown@gmail.com', 'Computer Engineering'),
('Daniel Miller', 'daniel.miller@gmail.com', 'Computer Engineering'),
('Sophia Davis', 'sophia.davis@gmail.com', 'Information Technology'),
('Olivia Wilson', 'olivia.wilson@gmail.com', 'Information Technology'),
('Emma Taylor', 'emma.taylor@gmail.com', 'Computer Science')
ON DUPLICATE KEY UPDATE full_name = VALUES(full_name);
