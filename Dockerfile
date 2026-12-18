FROM python:3.12-slim
ENV PYTHONUNBUFFERED=1 DATA_DIR=/data
WORKDIR /app
COPY nas_vuln_watch.py entrypoint.py /app/
# runs as a non-root user; compose overrides the uid/gid to match your DSM user
RUN useradd -u 1000 -m app && mkdir /data && chown app /data
USER app
ENTRYPOINT ["python", "/app/entrypoint.py"]
COPY api.py /app/
COPY dist/ /app/dist/
