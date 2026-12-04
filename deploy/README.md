# Deployment

## To Run

From the project root: `cd deploy && ./setup.sh`, then `./start.sh`. Open `http://127.0.0.1:8000/` or check `/health`; stop with `./stop.sh`. Setup requires Environment Modules and Conda.

## Files

- `setup.sh` - creates the `api` Conda environment and installs dependencies.
- `start.sh` - starts the FastAPI app with Uvicorn in the background.
- `stop.sh` - stops the server or removes a stale PID file.
- `requirements.txt` - Python dependencies.
- `server.log` - server output.
- `server.pid` - running server process ID.

## Configuration

Defaults:

```text
HOST=127.0.0.1
PORT=8000
APP_MODULE=main:app
```

Override values when starting:

```bash
HOST=0.0.0.0 PORT=8080 ./start.sh
```