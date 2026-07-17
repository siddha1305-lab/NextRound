from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    anthropic_api_key: str = ""
    database_path: str = "data/nextround.db"

    model_config = SettingsConfigDict(env_file=".env", extra="ignore")


settings = Settings()
