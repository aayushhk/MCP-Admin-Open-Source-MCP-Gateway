import crypto from 'crypto';

const VAULT_MASTER_KEY = crypto.createHash('sha256')
  .update(process.env.VAULT_ENCRYPTION_KEY || process.env.VAULT_MASTER_KEY || process.env.JWT_SECRET || crypto.randomBytes(32).toString('hex'))
  .digest();

export function encryptSecret(plaintext: string): string {
  if (!plaintext) return '';
  if (typeof plaintext === 'string' && plaintext.startsWith('enc:v1:')) {
    return plaintext;
  }
  try {
    const iv = crypto.randomBytes(12);
    const cipher = crypto.createCipheriv('aes-256-gcm', VAULT_MASTER_KEY, iv);
    let encrypted = cipher.update(plaintext, 'utf8', 'hex');
    encrypted += cipher.final('hex');
    const authTag = cipher.getAuthTag().toString('hex');
    return `enc:v1:${iv.toString('hex')}:${authTag}:${encrypted}`;
  } catch (e) {
    console.error('[Vault] Encryption error:', e);
    return plaintext;
  }
}

export function decryptSecret(ciphertext: string): string {
  if (!ciphertext) return '';
  if (typeof ciphertext !== 'string') return String(ciphertext);
  let current = ciphertext;
  let iterations = 0;
  while (typeof current === 'string' && current.startsWith('enc:v1:') && iterations < 5) {
    iterations++;
    try {
      const parts = current.split(':');
      if (parts.length < 5) break;
      const iv = Buffer.from(parts[2], 'hex');
      const tag = Buffer.from(parts[3], 'hex');
      const encryptedHex = parts[4];
      const decipher = crypto.createDecipheriv('aes-256-gcm', VAULT_MASTER_KEY, iv);
      decipher.setAuthTag(tag);
      let decrypted = decipher.update(encryptedHex, 'hex', 'utf8');
      decrypted += decipher.final('utf8');
      current = decrypted;
    } catch (err) {
      console.error('[Vault] Failed to decrypt secret:', err);
      break;
    }
  }
  return current;
}

export function extractCleanApiKey(secretVal: string): string {
  if (!secretVal) return '';
  const decrypted = decryptSecret(secretVal).trim();
  if (!decrypted) return '';
  if (decrypted.startsWith('{') || decrypted.startsWith('[') || decrypted.includes('"apiKey"') || decrypted.includes('"api_key"') || decrypted.includes('"apiToken"') || decrypted.includes('"api_token"') || decrypted.includes('"token"') || decrypted.includes('"secret_text"') || decrypted.includes('"accessToken"') || decrypted.includes('"access_token"') || decrypted.includes('"instanceUrl"') || decrypted.includes('"instance_url"')) {
    try {
      const parsed = JSON.parse(decrypted);
      // Multi-field credentials (e.g. Jira Cloud instanceUrl/email/apiToken, SMTP host/port/user/pass, DB credentials) must NOT be reduced to a single key
      if (
        parsed.host ||
        parsed.port ||
        parsed.server ||
        parsed.instanceUrl ||
        parsed.instance_url ||
        parsed.website_url ||
        parsed.websiteUrl ||
        parsed.baseUrl ||
        parsed.base_url ||
        parsed.serverUrl ||
        parsed.server_url ||
        parsed.serverAddress ||
        parsed.domain ||
        (parsed.user && parsed.password) ||
        (parsed.username && parsed.password) ||
        (parsed.email && (parsed.password || parsed.apiToken || parsed.api_token || parsed.token || parsed.apiKey || parsed.api_key))
      ) {
        return decrypted;
      }
      const candidate = parsed.apiKey || 
        parsed.api_key || 
        parsed.apiToken ||
        parsed.api_token ||
        parsed.token || 
        parsed.secret || 
        parsed.key || 
        parsed.secret_text || 
        parsed.accessToken || 
        parsed.access_token || 
        parsed.botToken ||
        parsed.bot_token ||
        (parsed.props && (parsed.props.apiKey || parsed.props.api_key || parsed.props.apiToken || parsed.props.api_token || parsed.props.token || parsed.props.secret_text || parsed.props.accessToken)) || 
        (parsed.credentials && (parsed.credentials.apiKey || parsed.credentials.api_key || parsed.credentials.apiToken || parsed.credentials.api_token || parsed.credentials.token || parsed.credentials.accessToken));
      if (typeof candidate === 'string' && candidate.trim()) {
        return candidate.trim();
      }
    } catch {}
  }
  return decrypted;
}
