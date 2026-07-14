import os
import litellm
from langchain_community.chat_models import ChatLiteLLM

# Tell LiteLLM to use your Groq key
litellm.api_key = os.getenv("GROQ_API_KEY")

# Primary model + fallback chain
PRIMARY_MODEL = "groq/llama-3.3-70b-versatile"

# Enable automatic fallback – if primary fails, try these in order
litellm.fallbacks = [{PRIMARY_MODEL: [
    "groq/llama-3.1-8b-instant",
    "groq/gemma2-9b-it"
]}]
litellm.num_retries = 2   # per model


def get_llm(temperature: float = 0.0, model_name: str = None):
    """Return a LangChain ChatLiteLLM instance with fallback already configured."""
    return ChatLiteLLM(
        model=model_name or PRIMARY_MODEL,
        temperature=temperature,
        streaming=False,
    )


def get_llm_streaming(temperature: float = 0.0, model_name: str = None):
    """Return a streaming ChatLiteLLM instance."""
    return ChatLiteLLM(
        model=model_name or PRIMARY_MODEL,
        temperature=temperature,
        streaming=True,
    )
