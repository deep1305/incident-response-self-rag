from functools import lru_cache
from pathlib import Path
import re
import os

from pydantic import BaseModel, model_validator
from dotenv import load_dotenv

ROOT = Path(__file__).resolve().parent.parent   # adjust if your layout differs
load_dotenv(ROOT / ".env")

_INDEX_NAME_RE = re.compile(r"^[a-z0-9]([a-z0-9-]*[a-z0-9])?$")


class Settings(BaseModel):
    # OpenAI
    openai_api_key: str = os.getenv("OPENAI_API_KEY", "")
    openai_model: str = os.getenv("OPENAI_MODEL_NAME", "gpt-6.1-terra")
    embedding_model: str = os.getenv("OPENAI_EMBEDDING_MODEL", "text-embedding-3-large")
    embedding_dimension: int = int(os.getenv("OPENAI_EMBEDDING_DIMENSIONS", "3072"))

    # Pinecone
    pinecone_api_key: str = os.getenv("PINECONE_API_KEY", "")
    pinecone_index_name: str = os.getenv(
        "PINECONE_INDEX_NAME", "cloudops-sentinel-openai-self-rag"
    )
    pinecone_namespace: str = os.getenv("PINECONE_NAMESPACE", "incident-response")
    pinecone_cloud: str = os.getenv("PINECONE_CLOUD", "aws")      # legacy client only
    pinecone_region: str = os.getenv("PINECONE_REGION", "us-east-1")  # legacy only

    # Internet search
    tavily_api_key: str = os.getenv("TAVILY_API_KEY", "")

    # Self-RAG controls
    top_k: int = int(os.getenv("TOP_K", "5"))
    max_support_retries: int = int(os.getenv("MAX_SUPPORT_RETRIES", "3"))
    max_retrieval_rewrites: int = int(os.getenv("MAX_RETRIEVAL_REWRITES", "3"))
    max_web_rewrites: int = int(os.getenv("MAX_WEB_RETRIES", "3"))
    database_path: str = os.getenv("DATABASE_PATH", "data/audit.db")

    @property
    def database_file(self) -> Path:
        p = Path(self.database_path)
        return p if p.is_absolute() else ROOT / p

    @model_validator(mode="after")
    def _check(self) -> "Settings":
        missing = [
            n
            for n, v in (
                ("OPENAI_API_KEY", self.openai_api_key),
                ("PINECONE_API_KEY", self.pinecone_api_key),
                ("TAVILY_API_KEY", self.tavily_api_key),
            )
            if not v
        ]
        if missing:
            raise RuntimeError(f"Missing env vars: {', '.join(missing)}")

        if not _INDEX_NAME_RE.match(self.pinecone_index_name):
            raise ValueError(
                f"Invalid PINECONE_INDEX_NAME {self.pinecone_index_name!r}: "
                "lowercase letters, digits and hyphens only."
            )
        return self


@lru_cache
def get_settings() -> Settings:
    return Settings()