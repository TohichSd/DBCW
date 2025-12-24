from pydantic import BaseModel, Field
from datetime import datetime, date
from typing import Optional

class LoginIn(BaseModel):
    login: str
    password: str

class TokenOut(BaseModel):
    token: str
    role: str

class MeOut(BaseModel):
    id: int
    login: str
    role: str

# -------- Admin users ----------
class UserIn(BaseModel):
    login: str
    password: str
    role_code: str
    is_active: bool = True

class UserOut(BaseModel):
    id: int
    login: str
    role_code: str
    is_active: bool

class RoleOut(BaseModel):
    id: int
    code: str

# -------- Domain entities ----------
class DepartmentIn(BaseModel):
    name: str

class DepartmentOut(DepartmentIn):
    id: int

class GroupIn(BaseModel):
    code: str
    course: int = Field(ge=1, le=6)
    direction: str

class GroupOut(GroupIn):
    id: int

class TeacherCreate(BaseModel):
    last_name: str
    first_name: str
    middle_name: Optional[str] = None
    department_id: int
    # создаём пользователя автоматически
    user_login: str
    user_password: str

class TeacherOut(BaseModel):
    id: int
    last_name: str
    first_name: str
    middle_name: Optional[str] = None
    department_id: int
    user_id: Optional[int] = None

class StudentCreate(BaseModel):
    last_name: str
    first_name: str
    middle_name: Optional[str] = None
    record_book: str
    group_id: int
    # создаём пользователя автоматически
    user_login: str
    user_password: str

class StudentOut(BaseModel):
    id: int
    last_name: str
    first_name: str
    middle_name: Optional[str] = None
    record_book: str
    group_id: int
    user_id: Optional[int] = None

class SubjectIn(BaseModel):
    name: str
    att_type: str
    department_id: int

class SubjectOut(SubjectIn):
    id: int

class ExamIn(BaseModel):
    subject_id: int
    group_id: int
    teacher_id: int
    exam_time: datetime

class ExamOut(ExamIn):
    id: int

class SheetIn(BaseModel):
    exam_id: int
    sheet_type: str
    status: str

class SheetOut(SheetIn):
    id: int
    created_at: datetime

class ResultIn(BaseModel):
    sheet_id: int
    student_id: int
    mark: Optional[int] = None
    absence: bool = False

class ResultUpdate(BaseModel):
    mark: Optional[int] = None
    absence: bool = False

class ResultOut(ResultIn):
    id: int
    entered_at: datetime

class SheetResultRow(BaseModel):
    result_id: Optional[int] = None
    student_id: int
    student_name: str
    record_book: str
    mark: Optional[int] = None
    absence: bool = False
    entered_at: Optional[datetime] = None

class RetakeOut(BaseModel):
    id: int
    student_id: int
    subject_id: int
    issue_date: date
    reason: str
    status: str
    comment: Optional[str] = None

class MyExamOut(BaseModel):
    exam_id: int
    exam_time: datetime
    group_code: str
    subject_name: str
    sheet_id: Optional[int] = None
