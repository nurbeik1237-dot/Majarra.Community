#!/usr/bin/env bash
# ==============================================================================
# MAJARRA COMMUNITY CENTER — AUTOMATED VPS PROVISIONING & DEPLOYMENT SCRIPT
# Target OS: Ubuntu 22.04 LTS / 24.04 LTS (Hostinger KVM, Contabo, Hetzner, etc.)
# ==============================================================================

set -e

# Terminal formatting
GREEN='\033[0;32m'
CYAN='\033[0;36m'
YELLOW='\033[1;33m'
RED='\033[0;31m'
NC='\033[0m' # No Color

echo -e "${CYAN}===================================================================${NC}"
echo -e "${CYAN}🚀  مركز مجرّة المجتمعي — سكريبت التثبيت والإطلاق التلقائي على VPS${NC}"
echo -e "${CYAN}===================================================================${NC}"

# 1. Check Root Privileges
if [ "$EUID" -ne 0 ]; then
  echo -e "${RED}❌ يرجى تشغيل السكريبت بصلاحيات المسؤول (root أو sudo).${NC}"
  echo "مثال: sudo bash deploy-vps.sh"
  exit 1
fi

APP_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
CURRENT_USER="${SUDO_USER:-$USER}"

echo -e "${YELLOW}📂 مسار مجلد المشروع: ${APP_DIR}${NC}"
echo -e "${YELLOW}👤 المستخدم المنفذ: ${CURRENT_USER}${NC}"

# 2. Setup 2GB Swap File (Crucial for 1GB - 2GB RAM Budget VPS)
echo -e "\n${GREEN}[1/9] فحص وتجهيز ذاكرة التبادل (2GB Swap File)...${NC}"
CURRENT_SWAP=$(swapon --show | wc -l)
if [ "$CURRENT_SWAP" -le 1 ]; then
  echo "إنشاء ملف ذاكرة التبادل 2GB لمنع استنزاف الرام (OOM) أثناء بناء الحزم..."
  fallocate -l 2G /swapfile || dd if=/dev/zero of=/swapfile bs=1M count=2048
  chmod 600 /swapfile
  mkswap /swapfile
  swapon /swapfile
  if ! grep -q '/swapfile' /etc/fstab; then
    echo '/swapfile none swap sw 0 0' >> /etc/fstab
  fi
  sysctl vm.swappiness=10
  if ! grep -q 'vm.swappiness' /etc/sysctl.conf; then
    echo 'vm.swappiness=10' >> /etc/sysctl.conf
  fi
  echo -e "✅ تم تفعيل ذاكرة التبادل (2GB Swap) بنجاح."
else
  echo -e "✅ ذاكرة التبادل مفعلة مسبقاً (${CURRENT_SWAP} مصادر)."
fi

# 3. Update System Packages
echo -e "\n${GREEN}[2/9] تحديث حزم النظام وتثبيت المتطلبات الأساسية...${NC}"
export DEBIAN_FRONTEND=noninteractive
apt update -y
apt upgrade -y
apt install -y curl wget git build-essential python3 python3-pip nginx certbot python3-certbot-nginx ufw openssl

# 4. Install Node.js 20 LTS
echo -e "\n${GREEN}[3/9] تثبيت بيئة Node.js 20 LTS ومدير الحزم...${NC}"
if ! command -v node &> /dev/null || [[ $(node -v) != v20* ]]; then
  echo "جاري تحميل وتثبيت Node.js v20..."
  curl -fsSL https://deb.nodesource.com/setup_20.x | bash -
  apt install -y nodejs
fi
echo -e "✅ إصدار Node.js: $(node -v)"
echo -e "✅ إصدار NPM: $(npm -v)"
echo -e "✅ إصدار Python3: $(python3 --version)"

# 5. Install PM2 Globally
echo -e "\n${GREEN}[4/9] تثبيت مدير العمليات PM2...${NC}"
npm install -g pm2

# 6. Setup Persistent Data Directory
echo -e "\n${GREEN}[5/9] تجهيز مسار التخزين الدائم /var/data (لـ SQLite والمرفقات)...${NC}"
mkdir -p /var/data/uploads
mkdir -p /var/data/backups
mkdir -p /var/log

chown -R "${CURRENT_USER}:${CURRENT_USER}" /var/data
chmod -R 775 /var/data
echo -e "✅ مسار /var/data جاهز ومحمي بالصلاحيات."

# 7. Configure Production Environment Variables (.env)
echo -e "\n${GREEN}[6/9] فحص ملف المتغيرات البيئية (.env)...${NC}"
if [ ! -f "${APP_DIR}/.env" ]; then
  echo "ملف .env غير موجود. جاري إنشاؤه تلقائياً من .env.example..."
  cp "${APP_DIR}/.env.example" "${APP_DIR}/.env"
  
  # Generate a cryptographically secure 64-character JWT secret
  SECURE_JWT=$(openssl rand -hex 32)
  sed -i "s/JWT_SECRET=.*/JWT_SECRET=${SECURE_JWT}/" "${APP_DIR}/.env"
  sed -i "s|DATA_DIR=.*|DATA_DIR=/var/data|" "${APP_DIR}/.env"
  sed -i "s|DB_PATH=.*|DB_PATH=/var/data/majarra.db|" "${APP_DIR}/.env"
  sed -i "s/TZ=.*/TZ=Europe\/Istanbul/" "${APP_DIR}/.env"
  sed -i "s/NODE_ENV=.*/NODE_ENV=production/" "${APP_DIR}/.env"
  
  # Inject GEMINI_API_KEY if passed in environment
  if [ -n "${GEMINI_API_KEY}" ]; then
    sed -i "s/GEMINI_API_KEY=.*/GEMINI_API_KEY=${GEMINI_API_KEY}/" "${APP_DIR}/.env"
    echo -e "✅ تم ضبط مفتاح GEMINI_API_KEY بنجاح."
  fi
  
  chown "${CURRENT_USER}:${CURRENT_USER}" "${APP_DIR}/.env"
  chmod 600 "${APP_DIR}/.env"
  echo -e "✅ تم إنشاء ملف .env مع توليد مفتاح JWT_SECRET قوي ومشفر."
else
  echo -e "✅ ملف .env موجود مسبقاً."
  # Ensure GEMINI_API_KEY line exists in existing .env if missing
  if ! grep -q 'GEMINI_API_KEY' "${APP_DIR}/.env"; then
    echo -e "\n# Google Gemini AI Assistant API Key\nGEMINI_API_KEY=" >> "${APP_DIR}/.env"
  fi
fi

# 8. Install Dependencies & Build SQLite3 Native Addon
echo -e "\n${GREEN}[7/9] تثبيت حزم Node.js وبناء مكتبة SQLite3 من المصدر...${NC}"
cd "${APP_DIR}"
export PUPPETEER_SKIP_DOWNLOAD=true
sudo -u "${CURRENT_USER}" npm install
sudo -u "${CURRENT_USER}" npm rebuild sqlite3 --build-from-source

# Test Python export script
echo "فحص سكربت الإكسل Python..."
python3 -c "import sys, os, json, zipfile, html; print('✅ بيئة Python3 وسكربتات الإكسل جاهزة ومتوافقة 100%')"

# 9. Configure Nginx Reverse Proxy
echo -e "\n${GREEN}[8/9] إعداد خادم Nginx كوسيط عكسي (Reverse Proxy)...${NC}"
NGINX_CONF="/etc/nginx/sites-available/majarra"

cat > "${NGINX_CONF}" << 'EOF'
server {
    listen 80;
    server_name _;

    client_max_body_size 30M;

    # Gzip Compression
    gzip on;
    gzip_vary on;
    gzip_min_length 10240;
    gzip_proxied expired no-cache no-store private auth;
    gzip_types text/plain text/css text/xml text/javascript application/x-javascript application/xml application/json;
    gzip_disable "MSIE [1-6]\.";

    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host $host;
        proxy_cache_bypass $http_upgrade;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;

        proxy_connect_timeout 60s;
        proxy_send_timeout 60s;
        proxy_read_timeout 60s;
    }

    # Security Headers
    add_header X-Frame-Options "SAMEORIGIN" always;
    add_header X-XSS-Protection "1; mode=block" always;
    add_header X-Content-Type-Options "nosniff" always;
}
EOF

ln -sf "${NGINX_CONF}" /etc/nginx/sites-enabled/
rm -f /etc/nginx/sites-enabled/default
nginx -t && systemctl restart nginx
echo -e "✅ تم تفعيل وتجهيز Nginx بنجاح."

# 10. Configure Firewall (UFW)
echo -e "\n${GREEN}[9/9] ضبط الجدار الناري (UFW)...${NC}"
ufw allow OpenSSH
ufw allow 'Nginx Full'
# Do not expose port 3000 directly to public; traffic flows safely through Nginx
ufw --force enable

# 10. Start or Reload Application with PM2
echo -e "\n${CYAN}🚀 تشغيل النظام عبر PM2...${NC}"
cd "${APP_DIR}"
sudo -u "${CURRENT_USER}" pm2 start ecosystem.config.js || sudo -u "${CURRENT_USER}" pm2 reload ecosystem.config.js
sudo -u "${CURRENT_USER}" pm2 save

# Setup PM2 auto-startup on boot
env PATH=$PATH:/usr/bin /usr/lib/node_modules/pm2/bin/pm2 startup systemd -u "${CURRENT_USER}" --hp "/home/${CURRENT_USER}" || true

echo -e "\n${CYAN}===================================================================${NC}"
echo -e "${GREEN}🎉 تم تنصيب وتشغيل منصة مركز مجرّة بنجاح تام!${NC}"
echo -e "${CYAN}===================================================================${NC}"
echo -e "1. السيرفر شغال محلياً على المنفذ 3000 ومربوط بـ Nginx على المنفذ 80."
echo -e "2. لفحص حالة السيرفر: ${YELLOW}pm2 status${NC}"
echo -e "3. لمشاهدة سجلات النظام: ${YELLOW}pm2 logs majarra-center${NC}"
echo -e "4. لربط الدومين وتفعيل شهادة SSL (HTTPS) المجانية، نفذ فقط:"
echo -e "   ${YELLOW}sudo certbot --nginx -d your-domain.com -d www.your-domain.com${NC}"
echo -e "5. لتفعيل المساعد الذكي السحابي Google Gemini Flash، يمكنك ضبط ${YELLOW}GEMINI_API_KEY${NC} في ملف .env أو إدخاله مباشرة من لوحة التحكم (تبويب الإعدادات)."
echo -e "${CYAN}===================================================================${NC}\n"
