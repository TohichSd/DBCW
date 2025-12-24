from pydantic_settings import BaseSettings, SettingsConfigDict

class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")
    database_url: str = "postgresql+psycopg://deanery:deanery_password@localhost:5432/deanery"
    jwt_secret: str = "change_me"
    admin_login: str = "admin"
    admin_password: str = "admin"

settings = Settings()
