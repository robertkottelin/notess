from flask import Flask, request, jsonify
from flask_cors import CORS
import sqlite3
import os
from datetime import datetime, timedelta, timezone
import bcrypt
import jwt
from functools import wraps
import secrets

app = Flask(__name__)
CORS(app)

DATABASE = 'notes.db'
SECRET_KEY = os.environ.get('SECRET_KEY', 'your-secret-key-change-in-production')

def get_db():
    conn = sqlite3.connect(DATABASE)
    conn.row_factory = sqlite3.Row
    return conn

def init_db():
    with get_db() as conn:
        conn.execute('''
            CREATE TABLE IF NOT EXISTS users (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                username TEXT UNIQUE NOT NULL,
                password_hash TEXT NOT NULL,
                encryption_salt TEXT NOT NULL,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            )
        ''')

        conn.execute('''
            CREATE TABLE IF NOT EXISTS notes (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                title TEXT NOT NULL,
                content TEXT NOT NULL,
                user_id INTEGER NOT NULL,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                FOREIGN KEY (user_id) REFERENCES users (id)
            )
        ''')
        conn.commit()

def token_required(f):
    @wraps(f)
    def decorated(*args, **kwargs):
        token = request.headers.get('Authorization')

        if not token:
            return jsonify({'error': 'Token is missing'}), 401

        try:
            if token.startswith('Bearer '):
                token = token[7:]
            data = jwt.decode(token, SECRET_KEY, algorithms=['HS256'])
            current_user_id = data['user_id']
        except jwt.ExpiredSignatureError:
            return jsonify({'error': 'Token has expired'}), 401
        except jwt.InvalidTokenError:
            return jsonify({'error': 'Invalid token'}), 401
        except Exception:
            return jsonify({'error': 'Token validation failed'}), 401

        return f(current_user_id, *args, **kwargs)

    return decorated

@app.route('/api/register', methods=['POST'])
def register():
    data = request.json
    username = data.get('username')
    password = data.get('password')

    if not username or not password:
        return jsonify({'error': 'Username and password are required'}), 400

    if len(username) < 3:
        return jsonify({'error': 'Username must be at least 3 characters'}), 400

    if len(password) < 6:
        return jsonify({'error': 'Password must be at least 6 characters'}), 400

    conn = get_db()

    existing_user = conn.execute('SELECT id FROM users WHERE username = ?', (username,)).fetchone()
    if existing_user:
        conn.close()
        return jsonify({'error': 'Username already exists'}), 400

    password_hash = bcrypt.hashpw(password.encode('utf-8'), bcrypt.gensalt())
    encryption_salt = secrets.token_hex(32)  # 64 character hex string for client-side encryption

    try:
        cursor = conn.execute(
            'INSERT INTO users (username, password_hash, encryption_salt) VALUES (?, ?, ?)',
            (username, password_hash, encryption_salt)
        )
        conn.commit()
        user_id = cursor.lastrowid

        token = jwt.encode({
            'user_id': user_id,
            'exp': datetime.now(timezone.utc) + timedelta(days=30)
        }, SECRET_KEY, algorithm='HS256')

        conn.close()
        return jsonify({
            'message': 'User registered successfully',
            'token': token,
            'username': username,
            'encryption_salt': encryption_salt
        }), 201
    except Exception as e:
        conn.close()
        return jsonify({'error': 'Registration failed'}), 500

@app.route('/api/login', methods=['POST'])
def login():
    data = request.json
    username = data.get('username')
    password = data.get('password')

    if not username or not password:
        return jsonify({'error': 'Username and password are required'}), 400

    conn = get_db()
    user = conn.execute('SELECT * FROM users WHERE username = ?', (username,)).fetchone()
    conn.close()

    if not user:
        return jsonify({'error': 'Invalid username or password'}), 401

    if not bcrypt.checkpw(password.encode('utf-8'), user['password_hash']):
        return jsonify({'error': 'Invalid username or password'}), 401

    token = jwt.encode({
        'user_id': user['id'],
        'exp': datetime.now(timezone.utc) + timedelta(days=30)
    }, SECRET_KEY, algorithm='HS256')

    return jsonify({
        'message': 'Login successful',
        'token': token,
        'username': username,
        'encryption_salt': user['encryption_salt']
    })

@app.route('/api/me', methods=['GET'])
@token_required
def get_current_user(current_user_id):
    conn = get_db()
    user = conn.execute('SELECT id, username, created_at FROM users WHERE id = ?', (current_user_id,)).fetchone()
    conn.close()

    if not user:
        return jsonify({'error': 'User not found'}), 404

    return jsonify(dict(user))

@app.route('/api/notes', methods=['GET'])
@token_required
def get_notes(current_user_id):
    conn = get_db()
    notes = conn.execute(
        'SELECT * FROM notes WHERE user_id = ? ORDER BY updated_at DESC',
        (current_user_id,)
    ).fetchall()
    conn.close()
    return jsonify([dict(note) for note in notes])

@app.route('/api/notes/<int:note_id>', methods=['GET'])
@token_required
def get_note(current_user_id, note_id):
    conn = get_db()
    note = conn.execute(
        'SELECT * FROM notes WHERE id = ? AND user_id = ?',
        (note_id, current_user_id)
    ).fetchone()
    conn.close()
    if note is None:
        return jsonify({'error': 'Note not found'}), 404
    return jsonify(dict(note))

@app.route('/api/notes', methods=['POST'])
@token_required
def create_note(current_user_id):
    data = request.json
    if not data.get('title') or not data.get('content'):
        return jsonify({'error': 'Title and content are required'}), 400

    conn = get_db()
    cursor = conn.execute(
        'INSERT INTO notes (title, content, user_id) VALUES (?, ?, ?)',
        (data['title'], data['content'], current_user_id)
    )
    conn.commit()
    note_id = cursor.lastrowid
    conn.close()
    return jsonify({'id': note_id, 'message': 'Note created successfully'}), 201

@app.route('/api/notes/<int:note_id>', methods=['PUT'])
@token_required
def update_note(current_user_id, note_id):
    data = request.json
    if not data.get('title') or not data.get('content'):
        return jsonify({'error': 'Title and content are required'}), 400

    conn = get_db()
    result = conn.execute(
        'UPDATE notes SET title = ?, content = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ? AND user_id = ?',
        (data['title'], data['content'], note_id, current_user_id)
    )
    conn.commit()

    if result.rowcount == 0:
        conn.close()
        return jsonify({'error': 'Note not found'}), 404

    conn.close()
    return jsonify({'message': 'Note updated successfully'})

@app.route('/api/notes/<int:note_id>', methods=['DELETE'])
@token_required
def delete_note(current_user_id, note_id):
    conn = get_db()
    result = conn.execute(
        'DELETE FROM notes WHERE id = ? AND user_id = ?',
        (note_id, current_user_id)
    )
    conn.commit()

    if result.rowcount == 0:
        conn.close()
        return jsonify({'error': 'Note not found'}), 404

    conn.close()
    return jsonify({'message': 'Note deleted successfully'})

@app.route('/api/health', methods=['GET'])
def health():
    return jsonify({'status': 'healthy'})

if __name__ == '__main__':
    init_db()
    app.run(host='0.0.0.0', port=5000, debug=False)
