#!/bin/bash

set -e

echo "Starting deployment of Notess app..."

# Colors for output
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

# Navigate to project directory
cd /root/notess

echo -e "${YELLOW}Step 1: Installing backend dependencies...${NC}"
cd backend
python3 -m venv venv
source venv/bin/activate
pip install -r requirements.txt

# Create logs directory
mkdir -p logs

echo -e "${YELLOW}Step 2: Initializing database...${NC}"
python3 -c "from app import init_db; init_db()"

cd ..

echo -e "${YELLOW}Step 3: Installing frontend dependencies...${NC}"
cd frontend
npm install

echo -e "${YELLOW}Step 4: Building React frontend...${NC}"
npm run build

cd ..

echo -e "${YELLOW}Step 5: Configuring nginx...${NC}"
# Copy nginx config to sites-available
sudo cp nginx.conf /etc/nginx/sites-available/notess

# Create symlink if it doesn't exist
if [ ! -f /etc/nginx/sites-enabled/notess ]; then
    sudo ln -s /etc/nginx/sites-available/notess /etc/nginx/sites-enabled/notess
fi

# Test nginx configuration
sudo nginx -t

echo -e "${YELLOW}Step 6: Creating systemd service for backend...${NC}"
sudo tee /etc/systemd/system/notess-backend.service > /dev/null <<EOF
[Unit]
Description=Notess Flask Backend
After=network.target

[Service]
Type=notify
User=root
WorkingDirectory=/root/notess/backend
Environment="PATH=/root/notess/backend/venv/bin"
ExecStart=/root/notess/backend/venv/bin/gunicorn -c gunicorn_config.py app:app
ExecReload=/bin/kill -s HUP \$MAINPID
KillMode=mixed
TimeoutStopSec=5
PrivateTmp=true
Restart=always

[Install]
WantedBy=multi-user.target
EOF

echo -e "${YELLOW}Step 7: Starting services...${NC}"
# Reload systemd
sudo systemctl daemon-reload

# Enable and start backend service
sudo systemctl enable notess-backend
sudo systemctl restart notess-backend

# Restart nginx
sudo systemctl restart nginx

echo -e "${YELLOW}Step 8: Setting up HTTPS with Let's Encrypt...${NC}"
# Check if certbot is installed
if ! command -v certbot &> /dev/null; then
    echo "Installing certbot..."
    sudo apt update
    sudo apt install -y certbot python3-certbot-nginx
fi

# Check if certificate already exists
if [ ! -d "/etc/letsencrypt/live/notes.robertkottelin.com" ]; then
    echo "Obtaining SSL certificate..."
    sudo certbot --nginx -d notes.robertkottelin.com --non-interactive --agree-tos --email admin@robertkottelin.com --redirect
    echo -e "${GREEN}SSL certificate obtained successfully!${NC}"
else
    echo "SSL certificate already exists, skipping..."
fi

# Verify automatic renewal is set up
echo "Verifying automatic renewal..."
sudo systemctl list-timers | grep certbot

echo -e "${GREEN}Deployment complete!${NC}"
echo -e "${GREEN}Your app is now available at https://notes.robertkottelin.com${NC}"
echo ""
echo "Useful commands:"
echo "  - Check backend status: sudo systemctl status notess-backend"
echo "  - View backend logs: sudo journalctl -u notess-backend -f"
echo "  - Check nginx status: sudo systemctl status nginx"
echo "  - View nginx logs: sudo tail -f /var/log/nginx/error.log"
echo "  - Check SSL certificate: sudo certbot certificates"
echo "  - Test renewal: sudo certbot renew --dry-run"
