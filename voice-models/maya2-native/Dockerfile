FROM nvidia/cuda:12.8.1-cudnn-runtime-ubuntu22.04

ENV DEBIAN_FRONTEND=noninteractive \
    PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1

RUN apt-get update && apt-get install -y --no-install-recommends \
    python3.11 python3.11-venv python3-pip git libsndfile1 ca-certificates \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app
RUN python3.11 -m pip install --upgrade pip && \
    python3.11 -m pip install --extra-index-url https://download.pytorch.org/whl/cu128 \
      "maya3[server] @ git+https://github.com/MayaResearch/maya2-native" \
      fastapi "uvicorn[standard]" soundfile numpy

COPY server.py /app/server.py
EXPOSE 8080
CMD ["python3.11", "-m", "uvicorn", "server:app", "--host", "0.0.0.0", "--port", "8080"]
