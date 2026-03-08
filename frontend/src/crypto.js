// Client-side encryption utilities using Web Crypto API
// Notes are encrypted with AES-256-GCM before being sent to server
// Encryption key is derived from user's password + salt using PBKDF2

/**
 * Derive an encryption key from password and salt using PBKDF2
 * @param {string} password - User's password
 * @param {string} saltHex - Hex-encoded salt from server
 * @returns {Promise<CryptoKey>} - Derived encryption key
 */
async function deriveKey(password, saltHex) {
  const encoder = new TextEncoder();
  const salt = hexToBytes(saltHex);

  // Import password as key material
  const keyMaterial = await window.crypto.subtle.importKey(
    'raw',
    encoder.encode(password),
    'PBKDF2',
    false,
    ['deriveBits', 'deriveKey']
  );

  // Derive AES-GCM key from password
  return window.crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: salt,
      iterations: 100000, // High iteration count for security
      hash: 'SHA-256'
    },
    keyMaterial,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

/**
 * Encrypt text using AES-256-GCM
 * @param {string} plaintext - Text to encrypt
 * @param {string} password - User's password
 * @param {string} saltHex - Hex-encoded salt
 * @returns {Promise<string>} - Encrypted text with IV prepended (hex encoded)
 */
export async function encryptText(plaintext, password, saltHex) {
  const encoder = new TextEncoder();
  const key = await deriveKey(password, saltHex);

  // Generate random IV (12 bytes for GCM)
  const iv = window.crypto.getRandomValues(new Uint8Array(12));

  // Encrypt
  const ciphertext = await window.crypto.subtle.encrypt(
    {
      name: 'AES-GCM',
      iv: iv
    },
    key,
    encoder.encode(plaintext)
  );

  // Prepend IV to ciphertext and convert to hex
  const combined = new Uint8Array(iv.length + ciphertext.byteLength);
  combined.set(iv, 0);
  combined.set(new Uint8Array(ciphertext), iv.length);

  return bytesToHex(combined);
}

/**
 * Decrypt text using AES-256-GCM
 * @param {string} ciphertextHex - Hex-encoded encrypted text with IV prepended
 * @param {string} password - User's password
 * @param {string} saltHex - Hex-encoded salt
 * @returns {Promise<string>} - Decrypted plaintext
 */
export async function decryptText(ciphertextHex, password, saltHex) {
  const decoder = new TextDecoder();
  const key = await deriveKey(password, saltHex);

  // Convert hex to bytes
  const combined = hexToBytes(ciphertextHex);

  // Extract IV (first 12 bytes) and ciphertext
  const iv = combined.slice(0, 12);
  const ciphertext = combined.slice(12);

  // Decrypt
  const plaintext = await window.crypto.subtle.decrypt(
    {
      name: 'AES-GCM',
      iv: iv
    },
    key,
    ciphertext
  );

  return decoder.decode(plaintext);
}

/**
 * Convert hex string to Uint8Array
 */
function hexToBytes(hex) {
  const bytes = new Uint8Array(hex.length / 2);
  for (let i = 0; i < hex.length; i += 2) {
    bytes[i / 2] = parseInt(hex.substr(i, 2), 16);
  }
  return bytes;
}

/**
 * Convert Uint8Array to hex string
 */
function bytesToHex(bytes) {
  return Array.from(bytes)
    .map(b => b.toString(16).padStart(2, '0'))
    .join('');
}
