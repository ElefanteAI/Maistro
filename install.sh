#!/usr/bin/env bash
set -euo pipefail

DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$DIR"

have_min_python() {
  "$1" -c 'import sys; raise SystemExit(0 if sys.version_info >= (3, 8) else 1)' >/dev/null 2>&1
}

find_python() {
  for candidate in python3 python; do
    if command -v "$candidate" >/dev/null 2>&1 && have_min_python "$candidate"; then
      PYTHON_CMD="$candidate"
      return 0
    fi
  done
  return 1
}

install_python() {
  if [[ "$OSTYPE" == darwin* ]]; then
    if ! command -v brew >/dev/null 2>&1; then
      /bin/bash -c "$(curl -fsSL https://raw.githubusercontent.com/Homebrew/install/HEAD/install.sh)"
    fi
    brew install python
    return
  fi

  if command -v apt-get >/dev/null 2>&1; then
    sudo apt-get update -y
    sudo apt-get install -y python3 python3-pip python3-venv
    return
  fi

  if command -v dnf >/dev/null 2>&1; then
    sudo dnf install -y python3 python3-pip
    return
  fi

  if command -v yum >/dev/null 2>&1; then
    sudo yum install -y python3 python3-pip
    return
  fi

  echo
  echo "Could not install Python automatically."
  echo "Please install Python 3.8+ and rerun: bash install.sh"
  echo
  exit 1
}

if ! find_python; then
  echo
  echo "Python 3.8+ not found. Installing it first..."
  echo
  install_python
  find_python || {
    echo
    echo "Python installation did not complete cleanly."
    echo "Please install Python 3.8+ manually and rerun: bash install.sh"
    echo
    exit 1
  }
fi

exec "$PYTHON_CMD" "$DIR/install.py"
