// 資料抓取：Firestore REST API 優先（3 秒逾時自動降級）+ GAS google.script.run / fetch 備援
// #region api-GAS_API_URL
export const GAS_API_URL = 'https://script.google.com/macros/s/AKfycbxy9TmlJK7YydDApuJYfbIgOT7QkuwRhoMQAO5UqLxS_6fY6wgEs3OytJ2Tk5P6c1Jf/exec';
export const FIRESTORE_BASE_URL = 'https://firestore.googleapis.com/v1/projects/mangojump-setlist/databases/(default)/documents/gig_data';
// #endregion api-GAS_API_URL
// #region api-isGAS
export const isGAS = typeof google !== 'undefined' && Boolean(google.script) && Boolean(google.script.run);
// #endregion api-isGAS
// #region api-fetchFirestoreDoc
export function fetchFirestoreDoc(docId, timeoutMs = 7000) {
            const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
            const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;
            return fetch(`${FIRESTORE_BASE_URL}/${encodeURIComponent(docId)}`, {
                method: 'GET',
                cache: 'no-store',
                signal: controller ? controller.signal : undefined
            })
                .then(res => {
                    if (!res.ok) throw new Error('Firestore HTTP ' + res.status);
                    return res.json();
                })
                .then(doc => {
                    const raw = doc && doc.fields && doc.fields.payload && doc.fields.payload.stringValue;
                    if (!raw) throw new Error('Firestore payload missing');
                    return JSON.parse(raw);
                })
                .finally(() => { if (timer) clearTimeout(timer); });
        }
// #endregion api-fetchFirestoreDoc
// #region api-apiCall
export function apiCall(action, payload) {
            payload = payload || {};
            return new Promise((resolve, reject) => {
                if (isGAS) {
                    const runner = google.script.run
                        .withSuccessHandler(res => resolve(res))
                        .withFailureHandler(err => reject(new Error(err.message || err)));

                    if (action === 'getInitialData') runner.getInitialData();
                    else if (action === 'getEventsData') runner.getEventsData();
                    else if (action === 'getSetlistData') runner.getSetlistData();
                    else if (action === 'getUserData') runner.getUserData(payload.userId, payload.pin || '');
                    else if (action === 'verifyAdminId') runner.verifyAdminId(payload.userId);
                    else if (action === 'verifyAdminPassword') runner.verifyAdminPassword(payload.userId, payload.password);
                    else if (action === 'saveUserData') runner.saveUserData(payload.userId || '', payload.attendedEvents || '', payload.nickname || '', payload.pin || '');
                    else if (action === 'setUserPin') runner.setUserPin(payload.userId || '', payload.currentPin || '', payload.newPin || '');
                    else if (action === 'getFanReports') runner.getFanReports();
                    else if (action === 'submitFanReport') runner.submitFanReport(payload);
                    else reject(new Error('未知操作: ' + action));
                } else {
                    const isPost = (action === 'saveUserData' || action === 'setUserPin' || action === 'verifyAdminPassword' || action === 'submitFanReport');
                    if (isPost) {
                        fetch(GAS_API_URL, {
                            method: 'POST',
                            headers: { 'Content-Type': 'text/plain' },
                            body: JSON.stringify(Object.assign({ action: action }, payload))
                        })
                            .then(res => res.json()).then(resolve).catch(reject);
                    } else {
                        let q = '?action=' + encodeURIComponent(action) + '&_t=' + Date.now();
                        for (let k in payload) {
                            if (payload.hasOwnProperty(k)) q += '&' + encodeURIComponent(k) + '=' + encodeURIComponent(payload[k]);
                        }
                        fetch(GAS_API_URL + q, { cache: 'no-store' })
                            .then(res => res.json()).then(resolve).catch(reject);
                    }
                }
            });
        }
// #endregion api-apiCall
