const admin = require('firebase-admin');
const fs = require('fs');
const path = require('path');

const firebaseEnabled = (process.env.ENABLE_FIREBASE || 'false').toLowerCase() === 'true';
const serviceAccountPath = path.resolve(__dirname, '../../firebase-service-account.json');

const createMockCollection = () => ({
    add: async () => ({ id: `mock-${Date.now()}` }),
    where() { return this; },
    orderBy() { return this; },
    limit() { return this; },
    get: async () => ({ empty: true, docs: [], forEach: () => {} })
});

const mockDb = {
    collection() {
        return createMockCollection();
    }
};

if (!firebaseEnabled) {
    console.log('[!] Firebase disabled via ENABLE_FIREBASE=false. Using mock database layer.');
    module.exports = mockDb;
} else {
    if (!fs.existsSync(serviceAccountPath)) {
        console.warn(`[!] Firebase credential not found at ${serviceAccountPath}. Using mock database layer.`);
        module.exports = mockDb;
    } else {
        const serviceAccount = require(serviceAccountPath);
        const looksLikePlaceholder = !serviceAccount.project_id || String(serviceAccount.project_id).includes('GANTI_');

        if (looksLikePlaceholder) {
            console.warn('[!] Firebase credential still contains placeholder values. Using mock database layer.');
            module.exports = mockDb;
        } else {
            if (!admin.apps.length) {
                admin.initializeApp({
                    credential: admin.credential.cert(serviceAccount)
                });
            }

            const db = admin.firestore();
            console.log('[+] Firebase Firestore Initialized');
            module.exports = db;
        }
    }
}
