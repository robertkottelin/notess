import multiprocessing

# Server socket
bind = "0.0.0.0:5001"
backlog = 2048

# Worker processes
workers = multiprocessing.cpu_count() * 2 + 1
worker_class = "sync"
worker_connections = 1000
timeout = 30
keepalive = 2

# Logging
accesslog = "/root/notess/backend/logs/access.log"
errorlog = "/root/notess/backend/logs/error.log"
loglevel = "info"

# Process naming
proc_name = "notess-backend"

# Server mechanics
daemon = False
pidfile = "/root/notess/backend/gunicorn.pid"
