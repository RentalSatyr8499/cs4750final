#!/usr/bin/env bash
set -e

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
DEPLOY="$ROOT/deploy"
ENV_NAME="api"
LOGFILE="$DEPLOY/setup.log"

chmod +x "$DEPLOY"/*.sh

echo "Setting up backend environment..."

if ! command -v module >/dev/null 2>&1; then
    echo "Error: Environment modules are unavailable."
    exit 1
fi

module load miniforge/26.7.2

CONDA_BASE="$(conda info --base)"
source "$CONDA_BASE/etc/profile.d/conda.sh"

echo "Preparing Conda environment..."

if ! conda env list | awk '{print $1}' | grep -qx "$ENV_NAME"; then
    conda create -n "$ENV_NAME" python=3.12 -y >> "$LOGFILE" 2>&1
else
    echo "Conda environment already exists."
fi

conda activate "$ENV_NAME"

echo "Installing Python dependencies..."

python -m pip install -r "$DEPLOY/requirements.txt" >> "$LOGFILE" 2>&1

echo
echo "Setup complete!"
echo "Python: $(which python)"
echo "Version: $(python --version)"
echo "Detailed logs: $LOGFILE"