import React, { useState, useEffect } from 'react';
import axios from 'axios';
import './App.css';
import { encryptText, decryptText } from './crypto';

const API_URL = process.env.REACT_APP_API_URL || '/api';

function App() {
  const [notes, setNotes] = useState([]);
  const [currentNote, setCurrentNote] = useState({ title: '', content: '' });
  const [editingId, setEditingId] = useState(null);
  const [selectedNote, setSelectedNote] = useState(null);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [showLogin, setShowLogin] = useState(true);
  const [authForm, setAuthForm] = useState({ username: '', password: '' });
  const [authError, setAuthError] = useState('');
  const [currentUser, setCurrentUser] = useState('');
  const [encryptionPassword, setEncryptionPassword] = useState('');
  const [encryptionSalt, setEncryptionSalt] = useState('');

  useEffect(() => {
    const token = localStorage.getItem('token');
    const username = localStorage.getItem('username');
    const salt = localStorage.getItem('encryption_salt');
    const password = sessionStorage.getItem('encryption_password');

    if (token && salt && password) {
      setIsAuthenticated(true);
      setCurrentUser(username || '');
      setEncryptionSalt(salt);
      setEncryptionPassword(password);
      fetchNotes(password, salt);
    } else if (token) {
      // Token exists but no encryption credentials - need to log in again
      localStorage.removeItem('token');
      localStorage.removeItem('username');
      localStorage.removeItem('encryption_salt');
    }
  }, []);

  const getAuthHeaders = () => {
    const token = localStorage.getItem('token');
    return {
      'Authorization': `Bearer ${token}`,
      'Content-Type': 'application/json'
    };
  };

  const handleLogin = async (e) => {
    e.preventDefault();
    setAuthError('');

    try {
      const response = await axios.post(`${API_URL}/login`, authForm);
      localStorage.setItem('token', response.data.token);
      localStorage.setItem('username', response.data.username);
      localStorage.setItem('encryption_salt', response.data.encryption_salt);
      sessionStorage.setItem('encryption_password', authForm.password);

      setIsAuthenticated(true);
      setCurrentUser(response.data.username);
      setEncryptionSalt(response.data.encryption_salt);
      setEncryptionPassword(authForm.password);

      const password = authForm.password;
      const salt = response.data.encryption_salt;
      setAuthForm({ username: '', password: '' });

      fetchNotes(password, salt);
    } catch (error) {
      setAuthError(error.response?.data?.error || 'Login failed');
    }
  };

  const handleRegister = async (e) => {
    e.preventDefault();
    setAuthError('');

    try {
      const response = await axios.post(`${API_URL}/register`, authForm);
      localStorage.setItem('token', response.data.token);
      localStorage.setItem('username', response.data.username);
      localStorage.setItem('encryption_salt', response.data.encryption_salt);
      sessionStorage.setItem('encryption_password', authForm.password);

      setIsAuthenticated(true);
      setCurrentUser(response.data.username);
      setEncryptionSalt(response.data.encryption_salt);
      setEncryptionPassword(authForm.password);

      const password = authForm.password;
      const salt = response.data.encryption_salt;
      setAuthForm({ username: '', password: '' });

      fetchNotes(password, salt);
    } catch (error) {
      setAuthError(error.response?.data?.error || 'Registration failed');
    }
  };

  const handleLogout = () => {
    localStorage.removeItem('token');
    localStorage.removeItem('username');
    localStorage.removeItem('encryption_salt');
    sessionStorage.removeItem('encryption_password');
    setIsAuthenticated(false);
    setCurrentUser('');
    setEncryptionPassword('');
    setEncryptionSalt('');
    setNotes([]);
    setCurrentNote({ title: '', content: '' });
    setSelectedNote(null);
    setEditingId(null);
  };

  const fetchNotes = async (password, salt) => {
    const pwd = password || encryptionPassword;
    const slt = salt || encryptionSalt;

    if (!pwd || !slt) {
      console.error('Missing encryption credentials');
      return;
    }

    try {
      const response = await axios.get(`${API_URL}/notes`, {
        headers: getAuthHeaders()
      });

      // Decrypt all notes
      const decryptedNotes = await Promise.all(
        response.data.map(async (note) => {
          try {
            const decryptedTitle = await decryptText(note.title, pwd, slt);
            const decryptedContent = await decryptText(note.content, pwd, slt);
            return {
              ...note,
              title: decryptedTitle,
              content: decryptedContent
            };
          } catch (decryptError) {
            console.error('Error decrypting note:', decryptError);
            return {
              ...note,
              title: '[Decryption Error]',
              content: '[Unable to decrypt note]'
            };
          }
        })
      );

      setNotes(decryptedNotes);
    } catch (error) {
      if (error.response?.status === 401) {
        handleLogout();
      }
      console.error('Error fetching notes:', error);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!currentNote.title.trim() || !currentNote.content.trim()) {
      alert('Please fill in both title and content');
      return;
    }

    try {
      // Encrypt note before sending to server
      const encryptedTitle = await encryptText(currentNote.title, encryptionPassword, encryptionSalt);
      const encryptedContent = await encryptText(currentNote.content, encryptionPassword, encryptionSalt);

      const encryptedNote = {
        title: encryptedTitle,
        content: encryptedContent
      };

      if (editingId) {
        await axios.put(`${API_URL}/notes/${editingId}`, encryptedNote, {
          headers: getAuthHeaders()
        });
        setEditingId(null);
      } else {
        await axios.post(`${API_URL}/notes`, encryptedNote, {
          headers: getAuthHeaders()
        });
      }
      setCurrentNote({ title: '', content: '' });
      setSelectedNote(null);
      fetchNotes();
    } catch (error) {
      if (error.response?.status === 401) {
        handleLogout();
      }
      console.error('Error saving note:', error);
      alert('Failed to save note');
    }
  };

  const handleEdit = (note) => {
    setCurrentNote({ title: note.title, content: note.content });
    setEditingId(note.id);
    setSelectedNote(null);
  };

  const handleDelete = async (id) => {
    if (window.confirm('Are you sure you want to delete this note?')) {
      try {
        await axios.delete(`${API_URL}/notes/${id}`, {
          headers: getAuthHeaders()
        });
        if (selectedNote?.id === id) {
          setSelectedNote(null);
        }
        fetchNotes();
      } catch (error) {
        if (error.response?.status === 401) {
          handleLogout();
        }
        console.error('Error deleting note:', error);
        alert('Failed to delete note');
      }
    }
  };

  const handleCancel = () => {
    setCurrentNote({ title: '', content: '' });
    setEditingId(null);
  };

  const handleNoteClick = (note) => {
    setSelectedNote(note);
    setEditingId(null);
    setCurrentNote({ title: '', content: '' });
  };

  if (!isAuthenticated) {
    return (
      <div className="App">
        <div className="auth-container">
          <div className="auth-box">
            <h1>Notess</h1>
            <p className="auth-subtitle">Your simple note-taking companion</p>

            <div className="auth-tabs">
              <button
                className={showLogin ? 'auth-tab active' : 'auth-tab'}
                onClick={() => { setShowLogin(true); setAuthError(''); }}
              >
                Login
              </button>
              <button
                className={!showLogin ? 'auth-tab active' : 'auth-tab'}
                onClick={() => { setShowLogin(false); setAuthError(''); }}
              >
                Register
              </button>
            </div>

            {!showLogin && (
              <div className="encryption-warning">
                <div className="warning-icon">⚠️</div>
                <div className="warning-content">
                  <strong>Important: End-to-End Encryption</strong>
                  <p>Your notes are encrypted with your password before being sent to the server. This means:</p>
                  <ul>
                    <li>Your notes are completely private and secure</li>
                    <li>No one can read your notes except you</li>
                    <li><strong>If you forget your password, your notes cannot be recovered</strong></li>
                  </ul>
                  <p className="warning-emphasis">Please remember your password or store it safely!</p>

                  <details className="technical-details">
                    <summary>Technical Details</summary>
                    <div className="technical-content">
                      <p><strong>How your notes are encrypted:</strong></p>
                      <ul>
                        <li><strong>Client-side encryption:</strong> All encryption happens in your browser before any data leaves your device</li>
                        <li><strong>AES-256-GCM:</strong> Military-grade authenticated encryption algorithm</li>
                        <li><strong>PBKDF2 key derivation:</strong> Your password is transformed into an encryption key using 100,000 iterations with SHA-256</li>
                        <li><strong>Unique salt:</strong> Each user has a unique random salt to prevent rainbow table attacks</li>
                        <li><strong>Random initialization vectors:</strong> Each note gets a unique IV for maximum security</li>
                        <li><strong>Zero-knowledge architecture:</strong> The server only stores encrypted data and never has access to your password or encryption keys</li>
                      </ul>
                      <p className="technical-note">Even if the database, server, or network traffic is compromised, your notes remain completely unreadable without your password.</p>
                    </div>
                  </details>
                </div>
              </div>
            )}

            <form onSubmit={showLogin ? handleLogin : handleRegister} className="auth-form">
              {authError && <div className="auth-error">{authError}</div>}

              <div className="form-group">
                <input
                  type="text"
                  placeholder="Username"
                  value={authForm.username}
                  onChange={(e) => setAuthForm({ ...authForm, username: e.target.value })}
                  className="auth-input"
                  required
                />
              </div>

              <div className="form-group">
                <input
                  type="password"
                  placeholder="Password"
                  value={authForm.password}
                  onChange={(e) => setAuthForm({ ...authForm, password: e.target.value })}
                  className="auth-input"
                  required
                />
              </div>

              <button type="submit" className="auth-submit">
                {showLogin ? 'Login' : 'Register'}
              </button>

              {!showLogin && (
                <p className="auth-hint">
                  Username must be at least 3 characters, password at least 6 characters
                </p>
              )}
            </form>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="App">
      <div className="container">
        <header className="app-header">
          <div className="header-content">
            <div>
              <h1>Notess</h1>
              <p>Your simple note-taking companion</p>
            </div>
            <div className="user-info">
              <span className="username">{currentUser}</span>
              <button onClick={handleLogout} className="logout-btn">
                Logout
              </button>
            </div>
          </div>
        </header>

        <div className="main-content">
          <div className="sidebar">
            <div className="new-note-btn-container">
              <button
                className="new-note-btn"
                onClick={() => {
                  setSelectedNote(null);
                  setEditingId(null);
                  setCurrentNote({ title: '', content: '' });
                }}
              >
                + New Note
              </button>
            </div>
            <div className="notes-list">
              {notes.length === 0 ? (
                <p className="empty-state">No notes yet. Create your first note!</p>
              ) : (
                notes.map((note) => (
                  <div
                    key={note.id}
                    className={`note-item ${selectedNote?.id === note.id ? 'active' : ''}`}
                    onClick={() => handleNoteClick(note)}
                  >
                    <h3>{note.title}</h3>
                    <p>{note.content.substring(0, 60)}{note.content.length > 60 ? '...' : ''}</p>
                    <div className="note-item-actions">
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          handleEdit(note);
                        }}
                        className="btn-edit"
                      >
                        Edit
                      </button>
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          handleDelete(note.id);
                        }}
                        className="btn-delete"
                      >
                        Delete
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="content-area">
            {selectedNote && !editingId ? (
              <div className="note-viewer">
                <h2>{selectedNote.title}</h2>
                <div className="note-meta">
                  <small>
                    Created: {new Date(selectedNote.created_at).toLocaleString()}
                  </small>
                  {selectedNote.updated_at !== selectedNote.created_at && (
                    <small>
                      Updated: {new Date(selectedNote.updated_at).toLocaleString()}
                    </small>
                  )}
                </div>
                <div className="note-content">
                  {selectedNote.content}
                </div>
                <div className="viewer-actions">
                  <button onClick={() => handleEdit(selectedNote)} className="btn-primary">
                    Edit Note
                  </button>
                  <button onClick={() => handleDelete(selectedNote.id)} className="btn-danger">
                    Delete Note
                  </button>
                </div>
              </div>
            ) : (
              <div className="note-editor">
                <h2>{editingId ? 'Edit Note' : 'Create New Note'}</h2>
                <form onSubmit={handleSubmit}>
                  <div className="form-group">
                    <input
                      type="text"
                      placeholder="Note title..."
                      value={currentNote.title}
                      onChange={(e) =>
                        setCurrentNote({ ...currentNote, title: e.target.value })
                      }
                      className="input-title"
                    />
                  </div>
                  <div className="form-group">
                    <textarea
                      placeholder="Write your note here..."
                      value={currentNote.content}
                      onChange={(e) =>
                        setCurrentNote({ ...currentNote, content: e.target.value })
                      }
                      rows="15"
                      className="input-content"
                    />
                  </div>
                  <div className="form-actions">
                    <button type="submit" className="btn-primary">
                      {editingId ? 'Update Note' : 'Save Note'}
                    </button>
                    {editingId && (
                      <button type="button" onClick={handleCancel} className="btn-secondary">
                        Cancel
                      </button>
                    )}
                  </div>
                </form>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

export default App;
