// Decode only an exact 32-byte base64url key. Permit the RFC-compatible
// single padding character without accepting alternate spellings or whitespace.
export function decodeRegistrationDraftKey(value) {
  if (typeof value !== 'string' || !/^[A-Za-z0-9_-]{43}=?$/.test(value)) {
    throw new Error('REGISTRATION_DRAFT_ENCRYPTION_KEY must be a canonical base64url-encoded 32-byte key');
  }
  const key = Buffer.from(value, 'base64url');
  const canonical = key.toString('base64url');
  if (key.length !== 32 || (value !== canonical && value !== canonical + '=')) {
    key.fill(0);
    throw new Error('REGISTRATION_DRAFT_ENCRYPTION_KEY must be a canonical base64url-encoded 32-byte key');
  }
  return key;
}
