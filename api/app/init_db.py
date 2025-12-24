from sqlalchemy import select
from .db import engine, SessionLocal, Base
from . import models
from .security import hash_password
from .config import settings

def main():
    Base.metadata.create_all(bind=engine)

    db = SessionLocal()
    try:
        role_defs = [
            ("admin", "Администратор"),
            ("dean", "Сотрудник деканата"),
            ("teacher", "Преподаватель"),
            ("student", "Студент"),
        ]
        existing = {r.code for r in db.scalars(select(models.Role)).all()}
        for code, name in role_defs:
            if code not in existing:
                db.add(models.Role(code=code, name=name))
        db.commit()

        admin_role = db.scalar(select(models.Role).where(models.Role.code == "admin"))
        if admin_role:
            u = db.scalar(select(models.User).where(models.User.login == settings.admin_login))
            if not u:
                db.add(models.User(
                    login=settings.admin_login,
                    password_hash=hash_password(settings.admin_password),
                    role_id=admin_role.id,
                    is_active=True
                ))
                db.commit()
    finally:
        db.close()

if __name__ == "__main__":
    main()
