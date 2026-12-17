/**
 * RadarFAP Brasil — Integração nativa direta com o Firebase Firestore (REST API)
 * Projeto: radarfap-brasil
 * Funciona sem dependências externas no Node.js 18+, Vercel Serverless e Frontend.
 */

const FIREBASE_PROJECT_ID = process.env.FIREBASE_PROJECT_ID || 'radarfap-brasil';
const FIREBASE_API_KEY = process.env.FIREBASE_API_KEY || 'AIzaSyB3nxB5zNNZhmc0CkC-ShAjT98eVorXrcE';
const FIRESTORE_BASE = `https://firestore.googleapis.com/v1/projects/${FIREBASE_PROJECT_ID}/databases/(default)/documents`;

function toFirestoreFields(obj) {
  return {
    fields: {
      payload: { stringValue: JSON.stringify(obj) },
      updatedAt: { stringValue: new Date().toISOString() }
    }
  };
}

function fromFirestoreDoc(doc) {
  const raw = doc?.fields?.payload?.stringValue;
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

/**
 * Salva ou atualiza um usuário individual no Firebase Firestore
 * (coleção radarfap_users e documento central radarfap_workspaces/default-workspace)
 */
export async function syncUserToSupabase(user) {
  if (!FIREBASE_PROJECT_ID) return false;

  const userDoc = {
    id: user.id,
    nome: user.nome,
    email: String(user.email || '').toLowerCase(),
    passwordHash: user.passwordHash || '',
    role: user.role || 'pesquisador',
    instituicao: user.instituicao || '',
    ativo: user.ativo !== false,
    trialActive: user.trialActive !== false,
    trialExpiresAt: user.trialExpiresAt || null,
    criadoEm: user.criadoEm || new Date().toISOString(),
    ultimoAcesso: user.ultimoAcesso || new Date().toISOString()
  };

  // 1. Salva documento individual na coleção radarfap_users
  try {
    const safeDocId = encodeURIComponent(userDoc.id);
    await fetch(`${FIRESTORE_BASE}/radarfap_users/${safeDocId}?key=${FIREBASE_API_KEY}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fields: {
          id: { stringValue: userDoc.id },
          nome: { stringValue: userDoc.nome },
          email: { stringValue: userDoc.email },
          role: { stringValue: userDoc.role },
          instituicao: { stringValue: userDoc.instituicao },
          ativo: { booleanValue: userDoc.ativo },
          payload: { stringValue: JSON.stringify(userDoc) },
          updatedAt: { stringValue: new Date().toISOString() }
        }
      })
    });
  } catch (err) {
    console.warn('[Firebase] Aviso ao gravar radarfap_users:', err.message);
  }

  // 2. Mescla no documento central radarfap_workspaces/default-workspace
  try {
    const getRes = await fetch(`${FIRESTORE_BASE}/radarfap_workspaces/default-workspace?key=${FIREBASE_API_KEY}`);
    let currentData = {};
    if (getRes.ok) {
      const doc = await getRes.json();
      currentData = fromFirestoreDoc(doc) || {};
    }

    const currentUsers = Array.isArray(currentData.users) ? currentData.users : [];
    const userMap = new Map(currentUsers.map(u => [u.id || u.email, u]));
    userMap.set(userDoc.id, userDoc);
    currentData.users = Array.from(userMap.values());

    const patchRes = await fetch(`${FIRESTORE_BASE}/radarfap_workspaces/default-workspace?key=${FIREBASE_API_KEY}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(toFirestoreFields(currentData))
    });

    return patchRes.ok;
  } catch (err) {
    console.warn('[Firebase] Falha ao sincronizar workspace:', err.message);
    return false;
  }
}

/**
 * Puxa todos os usuários cadastrados diretamente do Firebase Firestore
 */
export async function fetchUsersFromSupabase() {
  if (!FIREBASE_PROJECT_ID) return null;

  try {
    const res = await fetch(`${FIRESTORE_BASE}/radarfap_workspaces/default-workspace?key=${FIREBASE_API_KEY}`);
    if (res.ok) {
      const doc = await res.json();
      const data = fromFirestoreDoc(doc);
      if (Array.isArray(data?.users) && data.users.length > 0) {
        return data.users;
      }
    }
  } catch (err) {
    console.warn('[Firebase] Erro ao carregar usuários:', err.message);
  }
  return null;
}

export { FIREBASE_PROJECT_ID, FIREBASE_API_KEY, FIRESTORE_BASE };
