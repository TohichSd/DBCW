from fastapi import FastAPI, Depends, HTTPException
from sqlalchemy.orm import Session
from sqlalchemy import select, and_
from datetime import date, datetime, timedelta

from .db import get_db
from . import models, schemas
from .security import verify_password, jwt_encode, hash_password
from .deps import get_current_user, require_role

app = FastAPI(title="Deanery API", version="5.0")

def role_code(db: Session, user: models.User) -> str:
    r = db.get(models.Role, user.role_id)
    return r.code if r else ""

def get_one(db: Session, model, obj_id: int):
    obj = db.get(model, obj_id)
    if not obj:
        raise HTTPException(status_code=404, detail="Not found")
    return obj

def get_role(db: Session, code: str) -> models.Role:
    r = db.scalar(select(models.Role).where(models.Role.code == code))
    if not r:
        raise HTTPException(500, f"role '{code}' not found in DB")
    return r

def create_user(db: Session, login: str, password: str, role_code_str: str, is_active: bool = True) -> models.User:
    r = get_role(db, role_code_str)
    u = models.User(login=login, password_hash=hash_password(password), role_id=r.id, is_active=is_active)
    db.add(u)
    try:
        db.flush()  # get id without commit
    except Exception as e:
        db.rollback()
        raise HTTPException(409, f"conflict: {e}")
    return u

@app.post("/auth/login", response_model=schemas.TokenOut)
def login(payload: schemas.LoginIn, db: Session = Depends(get_db)):
    user = db.scalar(select(models.User).where(models.User.login == payload.login))
    if not user or not user.is_active:
        raise HTTPException(401, "invalid credentials")
    if not verify_password(payload.password, user.password_hash):
        raise HTTPException(401, "invalid credentials")
    rcode = role_code(db, user)
    token = jwt_encode({"sub": user.id, "role": rcode}, ttl_seconds=8 * 3600)
    return schemas.TokenOut(token=token, role=rcode)

@app.get("/auth/me", response_model=schemas.MeOut)
def me(user: models.User = Depends(get_current_user), db: Session = Depends(get_db)):
    return schemas.MeOut(id=user.id, login=user.login, role=role_code(db, user))

# ---------------- Admin: roles & users ----------------
@app.get("/admin/roles", response_model=list[schemas.RoleOut])
def list_roles(_: models.User = Depends(require_role("admin")), db: Session = Depends(get_db)):
    return db.scalars(select(models.Role).order_by(models.Role.code)).all()

@app.get("/admin/users", response_model=list[schemas.UserOut])
def list_users(_: models.User = Depends(require_role("admin")), db: Session = Depends(get_db)):
    rows = db.scalars(select(models.User).order_by(models.User.login)).all()
    return [schemas.UserOut(id=u.id, login=u.login, role_code=role_code(db, u), is_active=u.is_active) for u in rows]

@app.post("/admin/users", response_model=schemas.UserOut)
def create_user_admin(payload: schemas.UserIn, _: models.User = Depends(require_role("admin")), db: Session = Depends(get_db)):
    u = create_user(db, payload.login, payload.password, payload.role_code, payload.is_active)
    db.commit()
    db.refresh(u)
    return schemas.UserOut(id=u.id, login=u.login, role_code=role_code(db, u), is_active=u.is_active)

@app.post("/admin/users/{user_id}/set-role", response_model=schemas.UserOut)
def set_user_role(user_id: int, role_code_in: str, _: models.User = Depends(require_role("admin")), db: Session = Depends(get_db)):
    u = get_one(db, models.User, user_id)
    r = db.scalar(select(models.Role).where(models.Role.code == role_code_in))
    if not r:
        raise HTTPException(400, "unknown role_code")
    u.role_id = r.id
    db.commit()
    db.refresh(u)
    return schemas.UserOut(id=u.id, login=u.login, role_code=role_code(db, u), is_active=u.is_active)

@app.post("/admin/users/{user_id}/set-active", response_model=schemas.UserOut)
def set_user_active(user_id: int, is_active: bool, _: models.User = Depends(require_role("admin")), db: Session = Depends(get_db)):
    u = get_one(db, models.User, user_id)
    u.is_active = is_active
    db.commit()
    db.refresh(u)
    return schemas.UserOut(id=u.id, login=u.login, role_code=role_code(db, u), is_active=u.is_active)

@app.post("/admin/users/{user_id}/set-password", response_model=schemas.UserOut)
def set_user_password(user_id: int, new_password: str, _: models.User = Depends(require_role("admin")), db: Session = Depends(get_db)):
    u = get_one(db, models.User, user_id)
    u.password_hash = hash_password(new_password)
    db.commit()
    db.refresh(u)
    return schemas.UserOut(id=u.id, login=u.login, role_code=role_code(db, u), is_active=u.is_active)

# ---------------- Admin: departments & subjects ----------------
@app.get("/departments", response_model=list[schemas.DepartmentOut])
def list_departments(_: models.User = Depends(get_current_user), db: Session = Depends(get_db)):
    return db.scalars(select(models.Department).order_by(models.Department.name)).all()

@app.post("/departments", response_model=schemas.DepartmentOut)
def create_department(payload: schemas.DepartmentIn, _: models.User = Depends(require_role("admin")), db: Session = Depends(get_db)):
    obj = models.Department(name=payload.name)
    db.add(obj)
    try:
        db.commit()
    except Exception as e:
        db.rollback()
        raise HTTPException(409, f"conflict: {e}")
    db.refresh(obj)
    return obj

@app.post("/departments/{dept_id}/rename", response_model=schemas.DepartmentOut)
def rename_department(dept_id: int, new_name: str, _: models.User = Depends(require_role("admin")), db: Session = Depends(get_db)):
    d = get_one(db, models.Department, dept_id)
    d.name = new_name
    db.commit()
    db.refresh(d)
    return d

@app.post("/departments/{dept_id}/delete")
def delete_department(dept_id: int, _: models.User = Depends(require_role("admin")), db: Session = Depends(get_db)):
    d = get_one(db, models.Department, dept_id)
    db.delete(d)
    try:
        db.commit()
    except Exception as e:
        db.rollback()
        raise HTTPException(409, f"conflict: {e}")
    return {"ok": True}

@app.get("/subjects", response_model=list[schemas.SubjectOut])
def list_subjects(_: models.User = Depends(get_current_user), db: Session = Depends(get_db)):
    return db.scalars(select(models.Subject).order_by(models.Subject.name)).all()

@app.post("/subjects", response_model=schemas.SubjectOut)
def create_subject(payload: schemas.SubjectIn, _: models.User = Depends(require_role("admin")), db: Session = Depends(get_db)):
    if payload.att_type not in ("exam", "credit"):
        raise HTTPException(400, "att_type must be 'exam' or 'credit'")
    get_one(db, models.Department, payload.department_id)
    obj = models.Subject(**payload.model_dump())
    db.add(obj)
    try:
        db.commit()
    except Exception as e:
        db.rollback()
        raise HTTPException(409, f"conflict: {e}")
    db.refresh(obj)
    return obj

@app.post("/subjects/{subject_id}/delete")
def delete_subject(subject_id: int, _: models.User = Depends(require_role("admin")), db: Session = Depends(get_db)):
    s = get_one(db, models.Subject, subject_id)
    db.delete(s)
    try:
        db.commit()
    except Exception as e:
        db.rollback()
        raise HTTPException(409, f"conflict: {e}")
    return {"ok": True}

# ---------------- Dean/Admin: groups/teachers/students/exams/sheets ----------------
@app.get("/groups", response_model=list[schemas.GroupOut])
def list_groups(_: models.User = Depends(get_current_user), db: Session = Depends(get_db)):
    return db.scalars(select(models.StudyGroup).order_by(models.StudyGroup.code)).all()

@app.post("/groups", response_model=schemas.GroupOut)
def create_group(payload: schemas.GroupIn, _: models.User = Depends(require_role("admin", "dean")), db: Session = Depends(get_db)):
    obj = models.StudyGroup(**payload.model_dump())
    db.add(obj)
    try:
        db.commit()
    except Exception as e:
        db.rollback()
        raise HTTPException(409, f"conflict: {e}")
    db.refresh(obj)
    return obj

@app.post("/groups/{group_id}/delete")
def delete_group(group_id: int, _: models.User = Depends(require_role("admin", "dean")), db: Session = Depends(get_db)):
    g = get_one(db, models.StudyGroup, group_id)
    db.delete(g)
    try:
        db.commit()
    except Exception as e:
        db.rollback()
        raise HTTPException(409, f"conflict: {e}")
    return {"ok": True}

@app.get("/teachers", response_model=list[schemas.TeacherOut])
def list_teachers(_: models.User = Depends(get_current_user), db: Session = Depends(get_db)):
    return db.scalars(select(models.Teacher).order_by(models.Teacher.last_name, models.Teacher.first_name)).all()

@app.post("/teachers", response_model=schemas.TeacherOut)
def create_teacher(payload: schemas.TeacherCreate, _: models.User = Depends(require_role("admin", "dean")), db: Session = Depends(get_db)):
    get_one(db, models.Department, payload.department_id)

    try:
        u = create_user(db, payload.user_login, payload.user_password, "teacher", True)
        t = models.Teacher(
            last_name=payload.last_name,
            first_name=payload.first_name,
            middle_name=payload.middle_name,
            department_id=payload.department_id,
            user_id=u.id
        )
        db.add(t)
        db.commit()
        db.refresh(t)
        return t
    except HTTPException:
        raise
    except Exception as e:
        db.rollback()
        raise HTTPException(409, f"conflict: {e}")

@app.post("/teachers/{teacher_id}/delete")
def delete_teacher(teacher_id: int, _: models.User = Depends(require_role("admin", "dean")), db: Session = Depends(get_db)):
    t = get_one(db, models.Teacher, teacher_id)
    # optionally also delete user (keep for audit?); in учебной версии — удалим вместе
    if t.user_id:
        u = db.get(models.User, t.user_id)
        if u:
            db.delete(u)
    db.delete(t)
    try:
        db.commit()
    except Exception as e:
        db.rollback()
        raise HTTPException(409, f"conflict: {e}")
    return {"ok": True}

@app.get("/students", response_model=list[schemas.StudentOut])
def list_students(group_id: int | None = None, user: models.User = Depends(get_current_user), db: Session = Depends(get_db)):
    r = role_code(db, user)
    stmt = select(models.Student)
    if r == "student":
        st = db.scalar(select(models.Student).where(models.Student.user_id == user.id))
        if not st:
            return []
        stmt = stmt.where(models.Student.id == st.id)
    elif group_id is not None:
        stmt = stmt.where(models.Student.group_id == group_id)
    return db.scalars(stmt.order_by(models.Student.last_name, models.Student.first_name)).all()

@app.post("/students", response_model=schemas.StudentOut)
def create_student(payload: schemas.StudentCreate, _: models.User = Depends(require_role("admin", "dean")), db: Session = Depends(get_db)):
    get_one(db, models.StudyGroup, payload.group_id)
    try:
        u = create_user(db, payload.user_login, payload.user_password, "student", True)
        s = models.Student(
            last_name=payload.last_name,
            first_name=payload.first_name,
            middle_name=payload.middle_name,
            record_book=payload.record_book,
            group_id=payload.group_id,
            user_id=u.id
        )
        db.add(s)
        db.commit()
        db.refresh(s)
        return s
    except HTTPException:
        raise
    except Exception as e:
        db.rollback()
        raise HTTPException(409, f"conflict: {e}")

@app.post("/students/{student_id}/delete")
def delete_student(student_id: int, _: models.User = Depends(require_role("admin", "dean")), db: Session = Depends(get_db)):
    s = get_one(db, models.Student, student_id)
    if s.user_id:
        u = db.get(models.User, s.user_id)
        if u:
            db.delete(u)
    db.delete(s)
    try:
        db.commit()
    except Exception as e:
        db.rollback()
        raise HTTPException(409, f"conflict: {e}")
    return {"ok": True}

@app.get("/exams", response_model=list[schemas.ExamOut])
def list_exams(
    date_from: date | None = None,
    date_to: date | None = None,
    group_id: int | None = None,
    teacher_id: int | None = None,
    user: models.User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    stmt = select(models.Exam)
    if date_from:
        stmt = stmt.where(models.Exam.exam_time >= datetime.combine(date_from, datetime.min.time()))
    if date_to:
        stmt = stmt.where(models.Exam.exam_time < datetime.combine(date_to + timedelta(days=1), datetime.min.time()))
    if group_id:
        stmt = stmt.where(models.Exam.group_id == group_id)
    if teacher_id:
        stmt = stmt.where(models.Exam.teacher_id == teacher_id)

    r = role_code(db, user)
    if r == "student":
        st = db.scalar(select(models.Student).where(models.Student.user_id == user.id))
        if not st:
            return []
        stmt = stmt.where(models.Exam.group_id == st.group_id)
    if r == "teacher" and teacher_id is None:
        t = db.scalar(select(models.Teacher).where(models.Teacher.user_id == user.id))
        if not t:
            return []
        stmt = stmt.where(models.Exam.teacher_id == t.id)

    return db.scalars(stmt.order_by(models.Exam.exam_time)).all()

@app.post("/exams", response_model=schemas.ExamOut)
def create_exam(payload: schemas.ExamIn, _: models.User = Depends(require_role("admin", "dean")), db: Session = Depends(get_db)):
    get_one(db, models.Subject, payload.subject_id)
    get_one(db, models.StudyGroup, payload.group_id)
    get_one(db, models.Teacher, payload.teacher_id)
    obj = models.Exam(**payload.model_dump())
    db.add(obj)
    try:
        db.commit()
    except Exception as e:
        db.rollback()
        raise HTTPException(409, f"conflict: {e}")
    db.refresh(obj)
    return obj

@app.post("/exams/{exam_id}/delete")
def delete_exam(exam_id: int, _: models.User = Depends(require_role("admin", "dean")), db: Session = Depends(get_db)):
    ex = get_one(db, models.Exam, exam_id)
    db.delete(ex)
    try:
        db.commit()
    except Exception as e:
        db.rollback()
        raise HTTPException(409, f"conflict: {e}")
    return {"ok": True}

@app.get("/sheets", response_model=list[schemas.SheetOut])
def list_sheets(_: models.User = Depends(get_current_user), db: Session = Depends(get_db)):
    return db.scalars(select(models.Sheet).order_by(models.Sheet.created_at.desc())).all()

@app.post("/sheets", response_model=schemas.SheetOut)
def create_sheet(payload: schemas.SheetIn, _: models.User = Depends(require_role("admin", "dean")), db: Session = Depends(get_db)):
    get_one(db, models.Exam, payload.exam_id)
    obj = models.Sheet(**payload.model_dump())
    db.add(obj)
    try:
        db.commit()
    except Exception as e:
        db.rollback()
        raise HTTPException(409, f"conflict: {e}")
    db.refresh(obj)
    return obj

@app.post("/sheets/{sheet_id}/delete")
def delete_sheet(sheet_id: int, _: models.User = Depends(require_role("admin", "dean")), db: Session = Depends(get_db)):
    sh = get_one(db, models.Sheet, sheet_id)
    db.delete(sh)
    try:
        db.commit()
    except Exception as e:
        db.rollback()
        raise HTTPException(409, f"conflict: {e}")
    return {"ok": True}

@app.get("/sheets/{sheet_id}/results", response_model=list[schemas.SheetResultRow])
def sheet_results(sheet_id: int, _: models.User = Depends(require_role("admin", "dean", "teacher")), db: Session = Depends(get_db)):
    sheet = get_one(db, models.Sheet, sheet_id)
    exam = get_one(db, models.Exam, sheet.exam_id)
    # teacher can view only own exam sheet
    # admin/dean can view all
    user = _
    if role_code(db, user) == "teacher":
        t = db.scalar(select(models.Teacher).where(models.Teacher.user_id == user.id))
        if not t or exam.teacher_id != t.id:
            raise HTTPException(403, "not your sheet")

    students = db.scalars(select(models.Student).where(models.Student.group_id == exam.group_id).order_by(models.Student.last_name, models.Student.first_name)).all()
    res_map = {}
    results = db.scalars(select(models.Result).where(models.Result.sheet_id == sheet_id)).all()
    for r in results:
        res_map[r.student_id] = r

    out = []
    for s in students:
        r = res_map.get(s.id)
        out.append(schemas.SheetResultRow(
            result_id=r.id if r else None,
            student_id=s.id,
            student_name=f"{s.last_name} {s.first_name} {s.middle_name or ''}".strip(),
            record_book=s.record_book,
            mark=r.mark if r else None,
            absence=r.absence if r else False,
            entered_at=r.entered_at if r else None
        ))
    return out

# ---------------- Teacher: my exams + results upsert ----------------
@app.get("/teacher/my-exams", response_model=list[schemas.MyExamOut])
def teacher_my_exams(user: models.User = Depends(require_role("teacher", "admin")), db: Session = Depends(get_db)):
    t = db.scalar(select(models.Teacher).where(models.Teacher.user_id == user.id))
    if not t:
        return []
    stmt = (
        select(models.Exam, models.StudyGroup.code, models.Subject.name, models.Sheet.id)
        .join(models.StudyGroup, models.StudyGroup.id == models.Exam.group_id)
        .join(models.Subject, models.Subject.id == models.Exam.subject_id)
        .outerjoin(models.Sheet, models.Sheet.exam_id == models.Exam.id)
        .where(models.Exam.teacher_id == t.id)
        .order_by(models.Exam.exam_time)
    )
    out = []
    for ex, group_code, subj_name, sheet_id in db.execute(stmt).all():
        out.append(schemas.MyExamOut(exam_id=ex.id, exam_time=ex.exam_time, group_code=group_code, subject_name=subj_name, sheet_id=sheet_id))
    return out

@app.post("/teacher/results", response_model=schemas.ResultOut)
def teacher_set_result(payload: schemas.ResultIn, user: models.User = Depends(require_role("teacher", "admin")), db: Session = Depends(get_db)):
    sheet = get_one(db, models.Sheet, payload.sheet_id)
    exam = get_one(db, models.Exam, sheet.exam_id)
    t = db.scalar(select(models.Teacher).where(models.Teacher.user_id == user.id))
    if not t or exam.teacher_id != t.id:
        raise HTTPException(403, "not your exam")

    if payload.absence and payload.mark is not None:
        raise HTTPException(400, "absence=true requires mark=null")
    if (not payload.absence) and (payload.mark not in (2, 3, 4, 5)):
        raise HTTPException(400, "mark must be 2,3,4,5 when absence=false")

    # UPSERT по (sheet_id, student_id): если уже есть, обновляем
    existing = db.scalar(select(models.Result).where(and_(models.Result.sheet_id == payload.sheet_id, models.Result.student_id == payload.student_id)))
    if existing:
        existing.mark = payload.mark
        existing.absence = payload.absence
        db.commit()
        db.refresh(existing)
        return existing

    obj = models.Result(**payload.model_dump())
    db.add(obj)
    try:
        db.commit()
    except Exception as e:
        db.rollback()
        raise HTTPException(409, f"conflict: {e}")
    db.refresh(obj)
    return obj

@app.post("/results/{result_id}/update", response_model=schemas.ResultOut)
def update_result(result_id: int, payload: schemas.ResultUpdate, user: models.User = Depends(require_role("admin", "dean", "teacher")), db: Session = Depends(get_db)):
    r = get_one(db, models.Result, result_id)
    sheet = get_one(db, models.Sheet, r.sheet_id)
    exam = get_one(db, models.Exam, sheet.exam_id)

    if role_code(db, user) == "teacher":
        t = db.scalar(select(models.Teacher).where(models.Teacher.user_id == user.id))
        if not t or exam.teacher_id != t.id:
            raise HTTPException(403, "not your exam")
        # teacher can only update their own students results

    if payload.absence and payload.mark is not None:
        raise HTTPException(400, "absence=true requires mark=null")
    if (not payload.absence) and (payload.mark not in (2, 3, 4, 5, None)):
        raise HTTPException(400, "mark must be 2,3,4,5 or null")
    r.mark = payload.mark
    r.absence = payload.absence
    db.commit()
    db.refresh(r)
    return r


@app.post("/sheets/{sheet_id}/set-result", response_model=schemas.ResultOut)
def set_result_by_sheet(sheet_id: int, student_id: int, mark: int | None = None, absence: bool = False,
                        user: models.User = Depends(require_role("admin", "dean")), db: Session = Depends(get_db)):
    sheet = get_one(db, models.Sheet, sheet_id)
    exam = get_one(db, models.Exam, sheet.exam_id)
    # student must be in exam group
    st = get_one(db, models.Student, student_id)
    if st.group_id != exam.group_id:
        raise HTTPException(400, "student not in this exam group")
    if absence and mark is not None:
        raise HTTPException(400, "absence=true requires mark=null")
    if (not absence) and (mark not in (2, 3, 4, 5, None)):
        raise HTTPException(400, "mark must be 2..5 or null")
    existing = db.scalar(select(models.Result).where(and_(models.Result.sheet_id == sheet_id, models.Result.student_id == student_id)))
    if existing:
        existing.mark = mark
        existing.absence = absence
        db.commit()
        db.refresh(existing)
        return existing
    obj = models.Result(sheet_id=sheet_id, student_id=student_id, mark=mark, absence=absence)
    db.add(obj)
    db.commit()
    db.refresh(obj)
    return obj


# ---------------- Student ----------------
@app.get("/student/my-results", response_model=list[schemas.ResultOut])
def student_my_results(user: models.User = Depends(require_role("student", "admin")), db: Session = Depends(get_db)):
    st = db.scalar(select(models.Student).where(models.Student.user_id == user.id))
    if not st:
        return []
    stmt = select(models.Result).where(models.Result.student_id == st.id).order_by(models.Result.entered_at.desc())
    return db.scalars(stmt).all()

@app.get("/retakes", response_model=list[schemas.RetakeOut])
def list_retakes(user: models.User = Depends(get_current_user), db: Session = Depends(get_db)):
    r = role_code(db, user)
    stmt = select(models.Retake).order_by(models.Retake.issue_date.desc())
    if r == "student":
        st = db.scalar(select(models.Student).where(models.Student.user_id == user.id))
        if not st:
            return []
        stmt = stmt.where(models.Retake.student_id == st.id)
    return db.scalars(stmt).all()

# ---------------- Reports ----------------
@app.get("/reports/exams/today", response_model=list[schemas.ExamOut])
def exams_today(_: models.User = Depends(get_current_user), db: Session = Depends(get_db)):
    today = date.today()
    start = datetime.combine(today, datetime.min.time())
    end = start + timedelta(days=1)
    stmt = select(models.Exam).where(and_(models.Exam.exam_time >= start, models.Exam.exam_time < end)).order_by(models.Exam.exam_time)
    return db.scalars(stmt).all()
