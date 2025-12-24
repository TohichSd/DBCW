from sqlalchemy import BigInteger, String, SmallInteger, DateTime, Date, ForeignKey, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column, relationship
from datetime import datetime, date
from .db import Base

class Role(Base):
    __tablename__ = "role"
    id: Mapped[int] = mapped_column(BigInteger, primary_key=True)
    code: Mapped[str] = mapped_column(String(20), unique=True, nullable=False)
    name: Mapped[str] = mapped_column(String(100), nullable=False)

class User(Base):
    __tablename__ = "app_user"
    id: Mapped[int] = mapped_column(BigInteger, primary_key=True)
    login: Mapped[str] = mapped_column(String(50), unique=True, nullable=False)
    password_hash: Mapped[str] = mapped_column(String(200), nullable=False)
    role_id: Mapped[int] = mapped_column(ForeignKey("role.id"), nullable=False)
    is_active: Mapped[bool] = mapped_column(default=True, nullable=False)

    role = relationship("Role")
    student = relationship("Student", back_populates="user", uselist=False)
    teacher = relationship("Teacher", back_populates="user", uselist=False)

class Department(Base):
    __tablename__ = "department"
    id: Mapped[int] = mapped_column(BigInteger, primary_key=True)
    name: Mapped[str] = mapped_column(String(200), unique=True, nullable=False)
    teachers = relationship("Teacher", back_populates="department")
    subjects = relationship("Subject", back_populates="department")

class StudyGroup(Base):
    __tablename__ = "study_group"
    id: Mapped[int] = mapped_column(BigInteger, primary_key=True)
    code: Mapped[str] = mapped_column(String(50), unique=True, nullable=False)
    course: Mapped[int] = mapped_column(SmallInteger, nullable=False)
    direction: Mapped[str] = mapped_column(String(200), nullable=False)
    students = relationship("Student", back_populates="group")
    exams = relationship("Exam", back_populates="group")

class Teacher(Base):
    __tablename__ = "teacher"
    id: Mapped[int] = mapped_column(BigInteger, primary_key=True)
    last_name: Mapped[str] = mapped_column(String(100), nullable=False)
    first_name: Mapped[str] = mapped_column(String(100), nullable=False)
    middle_name: Mapped[str | None] = mapped_column(String(100))
    department_id: Mapped[int] = mapped_column(ForeignKey("department.id"), nullable=False)
    user_id: Mapped[int | None] = mapped_column(ForeignKey("app_user.id"), unique=True)
    department = relationship("Department", back_populates="teachers")
    exams = relationship("Exam", back_populates="teacher")
    user = relationship("User", back_populates="teacher")

class Subject(Base):
    __tablename__ = "subject"
    __table_args__ = (UniqueConstraint("name", "department_id", "att_type", name="uq_subject"),)
    id: Mapped[int] = mapped_column(BigInteger, primary_key=True)
    name: Mapped[str] = mapped_column(String(200), nullable=False)
    att_type: Mapped[str] = mapped_column(String(10), nullable=False)
    department_id: Mapped[int] = mapped_column(ForeignKey("department.id"), nullable=False)
    department = relationship("Department", back_populates="subjects")
    exams = relationship("Exam", back_populates="subject")
    retakes = relationship("Retake", back_populates="subject")

class Student(Base):
    __tablename__ = "student"
    id: Mapped[int] = mapped_column(BigInteger, primary_key=True)
    last_name: Mapped[str] = mapped_column(String(100), nullable=False)
    first_name: Mapped[str] = mapped_column(String(100), nullable=False)
    middle_name: Mapped[str | None] = mapped_column(String(100))
    record_book: Mapped[str] = mapped_column(String(50), unique=True, nullable=False)
    group_id: Mapped[int] = mapped_column(ForeignKey("study_group.id"), nullable=False)
    user_id: Mapped[int | None] = mapped_column(ForeignKey("app_user.id"), unique=True)
    group = relationship("StudyGroup", back_populates="students")
    results = relationship("Result", back_populates="student")
    retakes = relationship("Retake", back_populates="student")
    user = relationship("User", back_populates="student")

class Exam(Base):
    __tablename__ = "exam"
    __table_args__ = (
        UniqueConstraint("group_id", "exam_time", name="uq_exam_group_time"),
        UniqueConstraint("teacher_id", "exam_time", name="uq_exam_teacher_time"),
    )
    id: Mapped[int] = mapped_column(BigInteger, primary_key=True)
    subject_id: Mapped[int] = mapped_column(ForeignKey("subject.id"), nullable=False)
    group_id: Mapped[int] = mapped_column(ForeignKey("study_group.id"), nullable=False)
    teacher_id: Mapped[int] = mapped_column(ForeignKey("teacher.id"), nullable=False)
    exam_time: Mapped[datetime] = mapped_column(DateTime, nullable=False)
    subject = relationship("Subject", back_populates="exams")
    group = relationship("StudyGroup", back_populates="exams")
    teacher = relationship("Teacher", back_populates="exams")
    sheet = relationship("Sheet", back_populates="exam", uselist=False)

class Sheet(Base):
    __tablename__ = "sheet"
    id: Mapped[int] = mapped_column(BigInteger, primary_key=True)
    exam_id: Mapped[int] = mapped_column(ForeignKey("exam.id"), unique=True, nullable=False)
    sheet_type: Mapped[str] = mapped_column(String(15), nullable=False)
    status: Mapped[str] = mapped_column(String(10), nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow, nullable=False)
    exam = relationship("Exam", back_populates="sheet")
    results = relationship("Result", back_populates="sheet")

class Result(Base):
    __tablename__ = "result"
    __table_args__ = (UniqueConstraint("sheet_id", "student_id", name="uq_result_sheet_student"),)
    id: Mapped[int] = mapped_column(BigInteger, primary_key=True)
    sheet_id: Mapped[int] = mapped_column(ForeignKey("sheet.id"), nullable=False)
    student_id: Mapped[int] = mapped_column(ForeignKey("student.id"), nullable=False)
    mark: Mapped[int | None] = mapped_column(SmallInteger)
    absence: Mapped[bool] = mapped_column(default=False, nullable=False)
    entered_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow, nullable=False)
    sheet = relationship("Sheet", back_populates="results")
    student = relationship("Student", back_populates="results")

class Retake(Base):
    __tablename__ = "retake"
    __table_args__ = (UniqueConstraint("student_id", "subject_id", "status", name="uq_retake_unique"),)
    id: Mapped[int] = mapped_column(BigInteger, primary_key=True)
    student_id: Mapped[int] = mapped_column(ForeignKey("student.id"), nullable=False)
    subject_id: Mapped[int] = mapped_column(ForeignKey("subject.id"), nullable=False)
    issue_date: Mapped[date] = mapped_column(Date, default=date.today, nullable=False)
    reason: Mapped[str] = mapped_column(String(50), nullable=False)
    status: Mapped[str] = mapped_column(String(20), nullable=False)
    comment: Mapped[str | None] = mapped_column(String)
    student = relationship("Student", back_populates="retakes")
    subject = relationship("Subject", back_populates="retakes")
