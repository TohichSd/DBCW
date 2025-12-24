from fastapi import Depends, HTTPException, Header
from sqlalchemy.orm import Session
from sqlalchemy import select
from .db import get_db
from . import models
from .security import jwt_decode

def get_current_user(authorization: str | None = Header(default=None), db: Session = Depends(get_db)) -> models.User:
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Missing Bearer token")
    token = authorization.split(" ", 1)[1].strip()
    try:
        payload = jwt_decode(token)
    except Exception:
        raise HTTPException(status_code=401, detail="Invalid token")
    user_id = payload.get("sub")
    if not user_id:
        raise HTTPException(status_code=401, detail="Invalid token payload")
    user = db.get(models.User, int(user_id))
    if not user or not user.is_active:
        raise HTTPException(status_code=401, detail="User not found/inactive")
    return user

def require_role(*roles: str):
    def _dep(user: models.User = Depends(get_current_user), db: Session = Depends(get_db)) -> models.User:
        role = db.get(models.Role, user.role_id)
        code = role.code if role else ""
        if code not in roles:
            raise HTTPException(status_code=403, detail="Forbidden")
        return user
    return _dep
