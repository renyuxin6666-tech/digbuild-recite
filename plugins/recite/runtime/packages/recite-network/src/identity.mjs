// Creator identity: Ed25519 via node:crypto. The creator id is derived from the public key, so a manifest
// cannot claim someone else's id without their private key. Private keys stay on the creator's own node.
import { createPublicKey, generateKeyPairSync, sign, verify } from 'node:crypto';
import { canonicalize, digest } from '../../graph-core/src/serialize.mjs';

export function creatorIdOf(publicKey) {
  return `creator-${digest({ publicKey }).slice(7)}`;
}

export function createIdentity() {
  const { publicKey, privateKey } = generateKeyPairSync('ed25519');
  const pub = publicKey.export({ type: 'spki', format: 'der' }).toString('base64');
  return { publicKey: pub, creatorId: creatorIdOf(pub), privateKey };
}

export function signBody(identity, body) {
  return sign(null, Buffer.from(canonicalize(body), 'utf8'), identity.privateKey).toString('base64');
}

export function verifyBody(publicKey, body, signature) {
  try {
    const key = createPublicKey({ key: Buffer.from(publicKey, 'base64'), format: 'der', type: 'spki' });
    return verify(null, Buffer.from(canonicalize(body), 'utf8'), key, Buffer.from(signature, 'base64'));
  } catch {
    return false;
  }
}
