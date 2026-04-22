#!/bin/bash
set -euo pipefail

APP_NAME="CyberLex"
APP_SLUG="cyberlex"
APP_DIR="/opt/${APP_SLUG}"
NODE_VERSION="20"
DEFAULT_PORT="3008"
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
SOURCE_DIR="$SCRIPT_DIR"
RUNTIME_MODE="pm2"
ACTION="install"
PURGE_MODE="false"
UNINSTALL_SCOPE=""
CHROME_BIN=""

GREEN='\033[0;32m'
CYAN='\033[0;36m'
YELLOW='\033[1;33m'
RED='\033[0;31m'
NC='\033[0m'

print_banner() {
  clear || true
  echo -e "${CYAN}"
  echo "===================================================================="
  echo "   ██████╗██╗   ██╗██████╗ ███████╗██████╗ ██╗     ███████╗██╗  ██╗"
  echo "  ██╔════╝╚██╗ ██╔╝██╔══██╗██╔════╝██╔══██╗██║     ██╔════╝╚██╗██╔╝"
  echo "  ██║      ╚████╔╝ ██████╔╝█████╗  ██████╔╝██║     █████╗   ╚███╔╝ "
  echo "  ██║       ╚██╔╝  ██╔══██╗██╔══╝  ██╔══██╗██║     ██╔══╝   ██╔██╗ "
  echo "  ╚██████╗   ██║   ██████╔╝███████╗██║  ██║███████╗███████╗██╔╝ ██╗"
  echo "   ╚═════╝   ╚═╝   ╚═════╝ ╚══════╝╚═╝  ╚═╝╚══════╝╚══════╝╚═╝  ╚═╝"
  echo "===================================================================="
  if [ "$ACTION" = "uninstall" ]; then
    echo "   Smart uninstaller | hapus app, runtime, dan artefak CyberLex"
  else
    echo "   Smart installer | WhatsApp / Telegram / Discord | PM2 / systemd / Docker"
  fi
  echo "===================================================================="
  echo -e "${NC}"
}

step() { echo -e "\n${YELLOW}[$1] $2${NC}"; }
info() { echo -e "${CYAN}$1${NC}"; }
success() { echo -e "${GREEN}$1${NC}"; }
warn() { echo -e "${YELLOW}$1${NC}"; }
error() { echo -e "${RED}$1${NC}"; }

usage() {
  cat <<EOF
Usage:
  sudo ./installer.sh
      Install atau update CyberLex secara interaktif.

  sudo ./installer.sh --uninstall
      Hapus CyberLex secara interaktif. Anda bisa pilih hanya app,
      app + runtime, atau full purge.

  sudo ./installer.sh --uninstall --purge
      Full purge langsung: hapus app, artefak runtime, Docker CyberLex,
      serta tools tambahan seperti nmap/clamav/chromium yang biasa dipakai CyberLex.
EOF
}

parse_args() {
  while [ $# -gt 0 ]; do
    case "$1" in
      --uninstall)
        ACTION="uninstall"
        ;;
      --purge)
        PURGE_MODE="true"
        ;;
      -h|--help)
        usage
        exit 0
        ;;
      *)
        error "Argumen tidak dikenal: $1"
        usage
        exit 1
        ;;
    esac
    shift
  done
}

prompt_default() {
  local label="$1" default_value="$2" input
  read -r -p "${label} [${default_value}]: " input
  echo "${input:-$default_value}"
}

prompt_secret_default() {
  local label="$1" default_value="$2" input
  read -r -s -p "${label} [hidden]: " input
  echo
  echo "${input:-$default_value}"
}

confirm() {
  local label="$1" default_choice="${2:-N}" input suffix
  if [ "$default_choice" = "Y" ]; then
    suffix="[Y/n]"
  else
    suffix="[y/N]"
  fi
  read -r -p "${label} ${suffix}: " input
  input="${input:-$default_choice}"
  case "$input" in
    y|Y|yes|YES) return 0 ;;
    *) return 1 ;;
  esac
}

is_true() {
  case "$(echo "${1:-}" | tr '[:upper:]' '[:lower:]')" in
    1|true|yes|y|on) return 0 ;;
    *) return 1 ;;
  esac
}

choose_integration() {
  local choice
  echo "Pilih integrasi utama untuk instance ${APP_NAME}:"
  echo "  1) WhatsApp"
  echo "  2) Telegram"
  echo "  3) Discord"
  while true; do
    read -r -p "Masukkan pilihan [1-3]: " choice
    case "$choice" in
      1) INTEGRATION_PLATFORM="whatsapp"; INTEGRATION_LABEL="WhatsApp"; break ;;
      2) INTEGRATION_PLATFORM="telegram"; INTEGRATION_LABEL="Telegram"; break ;;
      3) INTEGRATION_PLATFORM="discord"; INTEGRATION_LABEL="Discord"; break ;;
      *) warn "Pilihan tidak valid. Masukkan 1, 2, atau 3." ;;
    esac
  done
}

choose_runtime() {
  local choice
  echo
  echo "Pilih mode menjalankan service ${APP_NAME}:"
  echo "  1) PM2      - cocok untuk Node.js tradisional, reload mudah"
  echo "  2) systemd  - native Linux service, ringan dan stabil"
  echo "  3) Docker   - containerized, mudah dipindah / distandardisasi"
  while true; do
    read -r -p "Masukkan pilihan [1-3]: " choice
    case "$choice" in
      1) RUNTIME_MODE="pm2"; break ;;
      2) RUNTIME_MODE="systemd"; break ;;
      3) RUNTIME_MODE="docker"; break ;;
      *) warn "Pilihan tidak valid. Masukkan 1, 2, atau 3." ;;
    esac
  done
}

choose_uninstall_scope() {
  local choice
  if [ "$PURGE_MODE" = "true" ]; then
    UNINSTALL_SCOPE="full_purge"
    return
  fi

  echo "Pilih scope uninstall CyberLex:"
  echo "  1) App only      - hapus service, source, env, logs, session, dan image/container CyberLex"
  echo "  2) App + runtime - hapus poin di atas + Node.js/PM2/Chromium yang biasa dipakai CyberLex"
  echo "  3) Full purge    - hapus poin di atas + Docker CyberLex + nmap/clamav/chromium (lebih agresif)"
  read -r -p "Masukkan pilihan [1-3] (default 2): " choice
  case "${choice:-2}" in
    1) UNINSTALL_SCOPE="app_only" ;;
    2) UNINSTALL_SCOPE="runtime_purge" ;;
    3) UNINSTALL_SCOPE="full_purge" ;;
    *) UNINSTALL_SCOPE="runtime_purge" ;;
  esac
}

ensure_root() {
  if [ "$EUID" -ne 0 ]; then
    error "[!] Jalankan sebagai ROOT (sudo ./installer.sh)"
    exit 1
  fi
}

apt_install() {
  export DEBIAN_FRONTEND=noninteractive
  apt-get install -y --no-install-recommends "$@"
}

install_system_packages() {
  apt-get update -y
  apt_install curl git unzip rsync build-essential psmisc lsof ufw nmap clamav ca-certificates gnupg
  if is_true "${ENABLE_WHATSAPP:-false}" || [ "$INTEGRATION_PLATFORM" = "whatsapp" ]; then
    apt_install libnss3 libxss1 libasound2 libatk-bridge2.0-0 libgtk-3-0 libgbm1 libnss3-dev libgdk-pixbuf2.0-0 libffi-dev libappindicator3-1 fonts-liberation xdg-utils
  fi
}

install_nodejs_if_needed() {
  local current_major=""
  if command -v node >/dev/null 2>&1; then
    current_major="$(node -v | sed 's/^v//' | cut -d. -f1)"
  fi
  if [ -z "$current_major" ] || [ "$current_major" -lt "$NODE_VERSION" ]; then
    curl -fsSL "https://deb.nodesource.com/setup_${NODE_VERSION}.x" | bash -
    apt_install nodejs
  fi
}

install_pm2_if_needed() {
  install_nodejs_if_needed
  npm install -g pm2 --no-fund --no-audit
  pm2 install pm2-logrotate || true
}

install_docker_if_needed() {
  if command -v docker >/dev/null 2>&1 && docker compose version >/dev/null 2>&1; then
    return
  fi
  install -m 0755 -d /etc/apt/keyrings
  if [ ! -f /etc/apt/keyrings/docker.gpg ]; then
    curl -fsSL https://download.docker.com/linux/ubuntu/gpg | gpg --dearmor -o /etc/apt/keyrings/docker.gpg
    chmod a+r /etc/apt/keyrings/docker.gpg
  fi
  . /etc/os-release
  echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.gpg] https://download.docker.com/linux/ubuntu ${VERSION_CODENAME} stable" > /etc/apt/sources.list.d/docker.list
  apt-get update -y
  apt_install docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
  systemctl enable docker
  systemctl start docker
}

prepare_whatsapp_browser() {
  CHROME_BIN=""
  is_true "${ENABLE_WHATSAPP:-false}" || [ "$INTEGRATION_PLATFORM" = "whatsapp" ] || return 0

  for bin in chromium chromium-browser google-chrome-stable google-chrome; do
    if command -v "$bin" >/dev/null 2>&1; then
      CHROME_BIN="$(command -v "$bin")"
      break
    fi
  done

  if [ -n "$CHROME_BIN" ]; then
    success "Browser sistem ditemukan: $CHROME_BIN"
    return 0
  fi

  if apt-cache show chromium >/dev/null 2>&1; then
    warn "Chromium sistem belum ada. Menginstal chromium agar npm tidak perlu download browser lagi."
    apt_install chromium || true
    CHROME_BIN="$(command -v chromium || true)"
  elif apt-cache show chromium-browser >/dev/null 2>&1; then
    warn "Chromium sistem belum ada. Menginstal chromium-browser agar npm tidak perlu download browser lagi."
    apt_install chromium-browser || true
    CHROME_BIN="$(command -v chromium-browser || true)"
  fi

  if [ -n "$CHROME_BIN" ]; then
    success "Browser headless siap dipakai: $CHROME_BIN"
  else
    warn "Browser sistem tidak tersedia di repo ini. Install dependency WhatsApp akan tetap jalan, tetapi step npm bisa lebih lama karena Puppeteer download browser sendiri."
  fi
}

deploy_local_source() {
  if [ ! -f "$SOURCE_DIR/backend/package.json" ]; then
    error "[!] Paket lokal tidak lengkap. Jalankan installer dari folder CyberLex hasil extract ZIP."
    exit 1
  fi
  if [ -d "$APP_DIR" ]; then
    local backup_dir="${APP_DIR}_bak_$(date +%Y%m%d_%H%M%S)"
    warn "Instalasi lama terdeteksi. Backup dipindahkan ke $backup_dir"
    mv "$APP_DIR" "$backup_dir"
  fi
  mkdir -p "$APP_DIR"
  rsync -a --exclude '.git' --exclude 'node_modules' --exclude 'backend/node_modules' --exclude '*.zip' "$SOURCE_DIR/" "$APP_DIR/"
}

locate_working_dir() {
  if [ -f "$APP_DIR/backend/package.json" ]; then
    WORKING_DIR="$APP_DIR/backend"
  elif [ -f "$APP_DIR/package.json" ]; then
    WORKING_DIR="$APP_DIR"
  else
    error "[!] package.json tidak ditemukan di paket ${APP_NAME}."
    exit 1
  fi
}

collect_configuration() {
  echo
  info "Masukkan konfigurasi inti ${APP_NAME}. Tekan Enter untuk pakai default."
  TARGET_PORT="$(prompt_default 'Port aplikasi' "$DEFAULT_PORT")"
  SERVER_IP="$(prompt_default 'IP server / VPS' '127.0.0.1')"
  PROTECTED_DIR="$(prompt_default 'Direktori yang dipantau' '/var/www/html')"
  BACKUP_DIR="$(prompt_default 'Direktori backup' '/root/backup_vault')"
  GEMINI_API_KEYS="$(prompt_default 'Gemini API Keys (pisahkan koma jika lebih dari satu)' '')"
  ENABLE_FIREBASE="$(prompt_default 'Aktifkan Firebase? (true/false)' 'false')"

  ENABLE_WHATSAPP="false"
  ENABLE_TELEGRAM="false"
  ENABLE_DISCORD="false"

  ADMIN_NUMBER=""
  TELEGRAM_BOT_TOKEN=""
  TELEGRAM_CHAT_ID=""
  TELEGRAM_ADMIN_ID=""
  DISCORD_BOT_TOKEN=""
  DISCORD_CHANNEL_ID=""
  DISCORD_GUILD_ID=""
  DISCORD_ADMIN_ID=""

  case "$INTEGRATION_PLATFORM" in
    whatsapp) ENABLE_WHATSAPP="true" ;;
    telegram) ENABLE_TELEGRAM="true" ;;
    discord) ENABLE_DISCORD="true" ;;
  esac

  echo
  info "Aktifkan gateway tambahan bila diperlukan. Enter = default."
  if [ "$INTEGRATION_PLATFORM" != "whatsapp" ] && confirm "Aktifkan WhatsApp juga?" "N"; then
    ENABLE_WHATSAPP="true"
  fi
  if [ "$INTEGRATION_PLATFORM" != "telegram" ] && confirm "Aktifkan Telegram juga?" "N"; then
    ENABLE_TELEGRAM="true"
  fi
  if [ "$INTEGRATION_PLATFORM" != "discord" ] && confirm "Aktifkan Discord juga?" "N"; then
    ENABLE_DISCORD="true"
  fi

  if is_true "$ENABLE_WHATSAPP"; then
    ADMIN_NUMBER="$(prompt_default 'Nomor admin WhatsApp (628xxx tanpa +)' '6281234567890')"
  fi

  if is_true "$ENABLE_TELEGRAM"; then
    TELEGRAM_BOT_TOKEN="$(prompt_secret_default 'Telegram Bot Token' 'isi_token_telegram')"
    TELEGRAM_CHAT_ID="$(prompt_default 'Telegram Chat ID' 'isi_chat_id')"
    TELEGRAM_ADMIN_ID="$(prompt_default 'Telegram Admin ID' 'isi_admin_id')"
  fi

  if is_true "$ENABLE_DISCORD"; then
    DISCORD_BOT_TOKEN="$(prompt_secret_default 'Discord Bot Token' 'isi_token_discord')"
    DISCORD_CHANNEL_ID="$(prompt_default 'Discord Channel ID' 'isi_channel_id')"
    DISCORD_GUILD_ID="$(prompt_default 'Discord Guild ID' 'isi_guild_id')"
    DISCORD_ADMIN_ID="$(prompt_default 'Discord Admin ID' 'isi_admin_id')"
  fi
}

write_runtime_files() {
  mkdir -p "$WORKING_DIR"
  cat > "$WORKING_DIR/.env" <<EOF_ENV
APP_NAME=${APP_NAME}
APP_ENV=production
PORT=${TARGET_PORT}
INTEGRATION_PLATFORM=${INTEGRATION_PLATFORM}
INTEGRATION_LABEL=${INTEGRATION_LABEL}
SERVER_IP=${SERVER_IP}
PROTECTED_DIR=${PROTECTED_DIR}
BACKUP_DIR=${BACKUP_DIR}
GEMINI_API_KEYS=${GEMINI_API_KEYS}
ENABLE_FIREBASE=${ENABLE_FIREBASE}
ENABLE_WHATSAPP=${ENABLE_WHATSAPP}
ENABLE_TELEGRAM=${ENABLE_TELEGRAM}
ENABLE_DISCORD=${ENABLE_DISCORD}
WHATSAPP_SESSION_NAME=cyberlex-session
PUPPETEER_EXECUTABLE_PATH=${CHROME_BIN}

# WhatsApp profile
ADMIN_NUMBER=${ADMIN_NUMBER}

# Telegram profile
TELEGRAM_BOT_TOKEN=${TELEGRAM_BOT_TOKEN}
TELEGRAM_CHAT_ID=${TELEGRAM_CHAT_ID}
TELEGRAM_ADMIN_ID=${TELEGRAM_ADMIN_ID}

# Discord profile
DISCORD_BOT_TOKEN=${DISCORD_BOT_TOKEN}
DISCORD_CHANNEL_ID=${DISCORD_CHANNEL_ID}
DISCORD_GUILD_ID=${DISCORD_GUILD_ID}
DISCORD_ADMIN_ID=${DISCORD_ADMIN_ID}
EOF_ENV

  cat > "$WORKING_DIR/firebase-service-account.json" <<'EOF_JSON'
{
  "type": "service_account",
  "project_id": "GANTI_PROJECT_ID",
  "private_key": "-----BEGIN PRIVATE KEY-----\nGANTI_PRIVATE_KEY\n-----END PRIVATE KEY-----\n",
  "client_email": "GANTI_EMAIL"
}
EOF_JSON
}

install_dependencies() {
  cd "$WORKING_DIR"
  rm -rf node_modules

  npm config set fund false >/dev/null 2>&1 || true
  npm config set audit false >/dev/null 2>&1 || true
  npm config set update-notifier false >/dev/null 2>&1 || true

  if is_true "$ENABLE_WHATSAPP" || [ "$INTEGRATION_PLATFORM" = "whatsapp" ]; then
    info "Mode dengan WhatsApp aktif: gateway WA akan diinstall. Ini butuh browser headless."
    if [ -n "$CHROME_BIN" ]; then
      info "Menggunakan browser sistem ${CHROME_BIN}; download browser Puppeteer dilewati agar step ini lebih cepat."
      CI=true PUPPETEER_SKIP_DOWNLOAD=true PUPPETEER_EXECUTABLE_PATH="$CHROME_BIN" npm ci --omit=dev --no-audit --no-fund --progress=false
    else
      warn "Browser sistem belum tersedia. npm sedang menyiapkan browser headless sendiri; wajar jika tahap ini makan waktu beberapa menit."
      CI=true npm ci --omit=dev --no-audit --no-fund --progress=false
    fi
  else
    info "Mode tanpa WhatsApp: dependency WhatsApp, Chromium, dan optional package berat dilewati agar instalasi jauh lebih cepat."
    CI=true PUPPETEER_SKIP_DOWNLOAD=true npm ci --omit=dev --omit=optional --no-audit --no-fund --progress=false
  fi
}

write_systemd_service() {
  mkdir -p "${WORKING_DIR}/logs"
  cat > /etc/systemd/system/${APP_SLUG}.service <<EOF_SERVICE
[Unit]
Description=${APP_NAME} native service
After=network.target

[Service]
Type=simple
WorkingDirectory=${WORKING_DIR}
Environment=NODE_ENV=production
ExecStart=/usr/bin/node ${WORKING_DIR}/src/index.js
Restart=always
RestartSec=5
User=root
StandardOutput=append:${WORKING_DIR}/logs/systemd.out.log
StandardError=append:${WORKING_DIR}/logs/systemd.err.log

[Install]
WantedBy=multi-user.target
EOF_SERVICE
  systemctl daemon-reload
  systemctl enable ${APP_SLUG}
  systemctl restart ${APP_SLUG}
}

start_with_pm2() {
  cd "$WORKING_DIR"
  pm2 delete "$APP_NAME" 2>/dev/null || true
  pm2 start src/index.js --name "$APP_NAME" --update-env
  pm2 save
  pm2 startup systemd -u root --hp /root >/tmp/pm2-startup-cyberlex.log 2>&1 || true
}

start_with_docker() {
  cd "$APP_DIR"
  export CYBERLEX_PORT="$TARGET_PORT"
  export CYBERLEX_PLATFORM="$INTEGRATION_PLATFORM"
  docker compose down || true
  docker compose up -d --build
}

stop_other_runtimes() {
  if command -v pm2 >/dev/null 2>&1; then
    pm2 delete "$APP_NAME" 2>/dev/null || true
    pm2 save >/dev/null 2>&1 || true
  fi
  systemctl stop ${APP_SLUG} 2>/dev/null || true
  systemctl disable ${APP_SLUG} 2>/dev/null || true
  rm -f /etc/systemd/system/${APP_SLUG}.service
  systemctl daemon-reload || true
  systemctl reset-failed ${APP_SLUG} 2>/dev/null || true
  if command -v docker >/dev/null 2>&1 && [ -d "$APP_DIR" ] && [ -f "$APP_DIR/docker-compose.yml" ]; then
    (cd "$APP_DIR" && docker compose down --remove-orphans) 2>/dev/null || true
  fi
  docker rm -f cyberlex 2>/dev/null || true
}

start_service() {
  stop_other_runtimes
  case "$RUNTIME_MODE" in
    pm2)
      install_pm2_if_needed
      start_with_pm2
      ;;
    systemd)
      install_nodejs_if_needed
      write_systemd_service
      ;;
    docker)
      install_docker_if_needed
      start_with_docker
      ;;
  esac
}

remove_cyberlex_app() {
  stop_other_runtimes
  if command -v docker >/dev/null 2>&1; then
    docker image rm cyberlex 2>/dev/null || true
  fi
  rm -rf "$APP_DIR"
  find /opt -maxdepth 1 -type d -name "${APP_SLUG}_bak_*" -exec rm -rf {} + 2>/dev/null || true
  success "Artefak aplikasi CyberLex berhasil dihapus."
}

remove_node_runtime() {
  warn "Menghapus Node.js, npm, PM2, dan browser headless yang biasa dipakai CyberLex."
  if command -v pm2 >/dev/null 2>&1; then
    npm uninstall -g pm2 >/dev/null 2>&1 || true
  fi
  apt-get remove -y nodejs chromium chromium-browser google-chrome-stable google-chrome >/dev/null 2>&1 || true
  apt-get autoremove -y >/dev/null 2>&1 || true
}

remove_docker_runtime() {
  if ! command -v docker >/dev/null 2>&1; then
    return 0
  fi

  local other_containers=""
  other_containers="$(docker ps -a --format '{{.Names}}' 2>/dev/null | grep -v '^cyberlex$' || true)"
  if [ -n "$other_containers" ]; then
    warn "Container Docker lain terdeteksi. Paket Docker TIDAK dihapus agar service lain tidak ikut rusak."
    warn "Container lain: $(echo "$other_containers" | tr '\n' ' ')"
    return 0
  fi

  warn "Menghapus paket Docker yang dipakai CyberLex."
  systemctl stop docker 2>/dev/null || true
  apt-get remove -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin >/dev/null 2>&1 || true
  rm -rf /var/lib/docker >/dev/null 2>&1 || true
  apt-get autoremove -y >/dev/null 2>&1 || true
}

remove_support_tools() {
  warn "Menghapus tools tambahan CyberLex (nmap, clamav, chromium bila masih ada). UFW dibiarkan demi keamanan dasar server."
  apt-get remove -y nmap clamav clamav-base clamav-freshclam clamav-daemon chromium chromium-browser >/dev/null 2>&1 || true
  apt-get autoremove -y >/dev/null 2>&1 || true
}

print_runtime_recommendation() {
  echo
  echo "Rekomendasi runtime:"
  echo "- PM2: terbaik untuk mayoritas VPS Node.js, reload cepat, log mudah, paling praktis."
  echo "- systemd: terbaik jika ingin service native Linux tanpa process manager tambahan."
  echo "- Docker: terbaik jika ingin deployment portable, isolasi dependency, dan standar tim/devops."
}

print_summary() {
  echo
  echo "===================================================================="
  success "✅ INSTALASI CYBERLEX SELESAI"
  echo "===================================================================="
  echo -e "Nama Aplikasi : ${CYAN}${APP_NAME}${NC}"
  echo -e "Mode Integrasi: ${CYAN}${INTEGRATION_LABEL}${NC}"
  echo -e "Runtime      : ${CYAN}${RUNTIME_MODE}${NC}"
  echo -e "Direktori App : ${CYAN}${APP_DIR}${NC}"
  echo -e "Direktori Kerja: ${CYAN}${WORKING_DIR}${NC}"
  echo -e "Port         : ${CYAN}${TARGET_PORT}${NC}"
  echo -e "Env File     : ${CYAN}${WORKING_DIR}/.env${NC}"
  if [ -n "$CHROME_BIN" ]; then
    echo -e "Browser WA   : ${CYAN}${CHROME_BIN}${NC}"
  fi
  echo "===================================================================="
  case "$RUNTIME_MODE" in
    pm2) warn "Monitoring: pm2 status | pm2 logs ${APP_NAME} --raw" ;;
    systemd) warn "Monitoring: systemctl status ${APP_SLUG} | journalctl -u ${APP_SLUG} -f" ;;
    docker) warn "Monitoring: docker compose ps | docker compose logs -f" ;;
  esac
  if is_true "$ENABLE_WHATSAPP" || [ "$INTEGRATION_PLATFORM" = "whatsapp" ]; then
    warn "Untuk WhatsApp, buka log runtime dan scan QR yang muncul."
  fi
  if [ "$ENABLE_FIREBASE" != "true" ]; then
    warn "Firebase nonaktif. Ubah ENABLE_FIREBASE=true dan isi firebase-service-account.json saat siap."
  fi
  echo "===================================================================="
}

print_uninstall_summary() {
  echo
  echo "===================================================================="
  success "✅ UNINSTALL CYBERLEX SELESAI"
  echo "===================================================================="
  echo -e "Scope       : ${CYAN}${UNINSTALL_SCOPE}${NC}"
  echo -e "Direktori App: ${CYAN}${APP_DIR}${NC}"
  warn "Jika sebelumnya memakai runtime bersama aplikasi lain, cek kembali service yang masih dibutuhkan."
  echo "===================================================================="
}

run_uninstall() {
  print_banner
  ensure_root
  choose_uninstall_scope

  echo
  echo "Scope yang dipilih: ${UNINSTALL_SCOPE}"
  if ! confirm "Lanjutkan proses uninstall CyberLex?" "N"; then
    warn "Uninstall dibatalkan."
    exit 0
  fi

  step "1/3" "Menghentikan service dan menghapus artefak aplikasi"
  remove_cyberlex_app

  case "$UNINSTALL_SCOPE" in
    app_only)
      ;;
    runtime_purge)
      step "2/3" "Menghapus runtime Node.js / PM2 / browser headless"
      remove_node_runtime
      ;;
    full_purge)
      step "2/4" "Menghapus runtime Node.js / PM2 / browser headless"
      remove_node_runtime
      step "3/4" "Menghapus Docker CyberLex dan tools tambahan"
      remove_docker_runtime
      remove_support_tools
      ;;
  esac

  print_uninstall_summary
}

run_install() {
  print_banner
  ensure_root
  choose_integration
  choose_runtime
  print_runtime_recommendation

  step "1/8" "Menyiapkan paket sistem"
  install_system_packages

  step "2/8" "Menyiapkan runtime ${RUNTIME_MODE}"
  case "$RUNTIME_MODE" in
    docker) install_docker_if_needed ;;
    pm2) install_pm2_if_needed ;;
    systemd) install_nodejs_if_needed ;;
  esac

  step "3/8" "Menyiapkan browser headless bila dibutuhkan"
  prepare_whatsapp_browser

  step "4/8" "Mendeploy source lokal ${APP_NAME}"
  deploy_local_source
  locate_working_dir
  success "Direktori kerja aktif: $WORKING_DIR"

  step "5/8" "Mengumpulkan konfigurasi integrasi"
  collect_configuration

  step "6/8" "Membuat .env dan template firebase-service-account.json"
  write_runtime_files
  success "File konfigurasi berhasil dibuat."

  step "7/8" "Menginstal dependency backend"
  if [ "$RUNTIME_MODE" != "docker" ]; then
    install_dependencies
  else
    info "Mode Docker akan menginstal dependency saat build image."
  fi

  step "8/8" "Menjalankan service dengan ${RUNTIME_MODE}"
  start_service
  print_summary
}

main() {
  parse_args "$@"
  if [ "$ACTION" = "uninstall" ]; then
    run_uninstall
  else
    run_install
  fi
}

main "$@"
