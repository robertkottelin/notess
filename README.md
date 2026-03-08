# Notess - Note Taking App

A simple and elegant note-taking application built with React frontend and Flask backend with SQLite database.

## Features

- Create, read, update, and delete notes
- Clean and modern UI
- Responsive design
- RESTful API backend
- Persistent storage with SQLite

## Tech Stack

**Frontend:**
- React 18
- Axios for API calls
- CSS3 with modern gradients

**Backend:**
- Python Flask
- SQLite database
- Gunicorn WSGI server
- Flask-CORS for cross-origin requests

**Deployment:**
- Nginx as reverse proxy
- Systemd for process management
- Let's Encrypt SSL/TLS certificates
- Automatic certificate renewal

## Project Structure

```
notess/
├── backend/
│   ├── app.py                 # Flask application
│   ├── requirements.txt       # Python dependencies
│   ├── gunicorn_config.py    # Gunicorn configuration
│   └── notes.db              # SQLite database (created on init)
├── frontend/
│   ├── public/
│   │   └── index.html
│   ├── src/
│   │   ├── App.js            # Main React component
│   │   ├── App.css           # Styles
│   │   ├── index.js          # React entry point
│   │   └── index.css         # Global styles
│   ├── package.json
│   └── build/                # Production build (created by npm build)
├── nginx.conf                # Nginx configuration
├── deploy.sh                 # Deployment script
└── README.md
```

## API Endpoints

- `GET /api/notes` - Get all notes
- `GET /api/notes/:id` - Get a specific note
- `POST /api/notes` - Create a new note
- `PUT /api/notes/:id` - Update a note
- `DELETE /api/notes/:id` - Delete a note
- `GET /api/health` - Health check endpoint

## Deployment Instructions

### Prerequisites

- Ubuntu/Debian server
- Python 3.8+
- Node.js 16+
- Nginx
- Root or sudo access

### Automatic Deployment

1. Make the deploy script executable:
```bash
chmod +x deploy.sh
```

2. Run the deployment script:
```bash
./deploy.sh
```

The script will:
- Install Python dependencies in a virtual environment
- Initialize the SQLite database
- Install Node.js dependencies
- Build the React frontend
- Configure Nginx
- Set up systemd service for the backend
- Start all services

### Manual Deployment

#### Backend Setup

1. Navigate to backend directory:
```bash
cd backend
```

2. Create virtual environment and install dependencies:
```bash
python3 -m venv venv
source venv/bin/activate
pip install -r requirements.txt
```

3. Initialize the database:
```bash
python3 -c "from app import init_db; init_db()"
```

4. Create logs directory:
```bash
mkdir -p logs
```

#### Frontend Setup

1. Navigate to frontend directory:
```bash
cd frontend
```

2. Install dependencies:
```bash
npm install
```

3. Build for production:
```bash
npm run build
```

#### Nginx Configuration

1. Copy nginx configuration:
```bash
sudo cp nginx.conf /etc/nginx/sites-available/notess
sudo ln -s /etc/nginx/sites-available/notess /etc/nginx/sites-enabled/
```

2. Test nginx configuration:
```bash
sudo nginx -t
```

3. Restart nginx:
```bash
sudo systemctl restart nginx
```

#### Backend Service

1. Create systemd service file at `/etc/systemd/system/notess-backend.service`:
```ini
[Unit]
Description=Notess Flask Backend
After=network.target

[Service]
Type=notify
User=root
WorkingDirectory=/root/notess/backend
Environment="PATH=/root/notess/backend/venv/bin"
ExecStart=/root/notess/backend/venv/bin/gunicorn -c gunicorn_config.py app:app
ExecReload=/bin/kill -s HUP $MAINPID
KillMode=mixed
TimeoutStopSec=5
PrivateTmp=true
Restart=always

[Install]
WantedBy=multi-user.target
```

2. Enable and start the service:
```bash
sudo systemctl daemon-reload
sudo systemctl enable notess-backend
sudo systemctl start notess-backend
```

## DNS Configuration

Make sure your domain `notes.robertkottelin.com` points to your server's IP address:

```
A Record: notes.robertkottelin.com -> YOUR_SERVER_IP
```

## SSL/HTTPS (Included in Deployment)

The deployment script automatically sets up HTTPS with Let's Encrypt. The certificate:
- Is obtained and configured automatically during deployment
- Redirects all HTTP traffic to HTTPS
- Renews automatically via systemd timer (runs twice daily)
- Expires after 90 days but auto-renews before expiration

To manually check certificate status:
```bash
sudo certbot certificates
```

To test automatic renewal:
```bash
sudo certbot renew --dry-run
```

To manually renew (if needed):
```bash
sudo certbot renew
```

## Development

### Backend Development

```bash
cd backend
source venv/bin/activate
python app.py
```

Backend will run on http://localhost:5000

### Frontend Development

```bash
cd frontend
npm start
```

Frontend will run on http://localhost:3000 with proxy to backend

## Useful Commands

**Check backend status:**
```bash
sudo systemctl status notess-backend
```

**View backend logs:**
```bash
sudo journalctl -u notess-backend -f
```

**Restart backend:**
```bash
sudo systemctl restart notess-backend
```

**Check nginx status:**
```bash
sudo systemctl status nginx
```

**View nginx logs:**
```bash
sudo tail -f /var/log/nginx/error.log
sudo tail -f /var/log/nginx/access.log
```

## Troubleshooting

**Backend won't start:**
- Check logs: `sudo journalctl -u notess-backend -f`
- Verify virtual environment: `ls backend/venv/bin/`
- Check port 5000 is not in use: `sudo lsof -i :5000`

**Frontend not displaying:**
- Verify build exists: `ls frontend/build/`
- Check nginx configuration: `sudo nginx -t`
- View nginx error logs: `sudo tail -f /var/log/nginx/error.log`

**Database errors:**
- Ensure database is initialized: `python3 -c "from app import init_db; init_db()"`
- Check file permissions: `ls -la backend/notes.db`

## License

MIT
