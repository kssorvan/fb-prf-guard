chrome.webNavigation.onCompleted.addListener((details) => {
    if (details.url.includes('facebook.com')) {
        chrome.scripting.executeScript({
            target: { tabId: details.tabId },
            function: checkInitialState
        });
    }
});

function checkInitialState() {
    chrome.runtime.sendMessage({
        type: 'PAGE_LOADED',
        url: window.location.href
    });
}

// Simple rate limiter: Track last API call time per user
const rateLimit = new Map();
const RATE_LIMIT_MS = 1000; // 1 second between API calls per user

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (message.type === 'TOGGLE_GUARD') {
        if (!message.userId || !message.fbDtsg) {
            sendResponse({ success: false, error: 'Missing required parameters' });
            return true;
        }

        // Validate inputs
        if (!/^\d+$/.test(message.userId) || !/^[A-Za-z0-9_-]+$/.test(message.fbDtsg)) {
            sendResponse({ success: false, error: 'Invalid userId or fbDtsg format' });
            return true;
        }

        // Check rate limit
        const lastCall = rateLimit.get(message.userId) || 0;
        if (Date.now() - lastCall < RATE_LIMIT_MS) {
            sendResponse({ success: false, error: 'Rate limit exceeded, please wait' });
            return true;
        }

        chrome.tabs.query({ active: true, currentWindow: true }, async (tabs) => {
            if (!tabs[0]) {
                sendResponse({ success: false, error: 'No active tab found' });
                return;
            }

            try {
                const [result] = await chrome.scripting.executeScript({
                    target: { tabId: tabs[0].id },
                    function: toggleAvatarGuard,
                    args: [message.userId, message.fbDtsg, message.toggle]
                });

                if (chrome.runtime.lastError) {
                    sendResponse({ success: false, error: chrome.runtime.lastError.message });
                } else if (!result.result) {
                    sendResponse({ success: false, error: 'No response from API call' });
                } else {
                    rateLimit.set(message.userId, Date.now());
                    sendResponse(result.result);
                }
            } catch (error) {
                sendResponse({ success: false, error: `Script execution failed: ${error.message}` });
            }
        });
        return true;
    }

    if (message.type === 'CHECK_STATUS') {
        if (!message.userId || !message.fbDtsg) {
            sendResponse({ success: false, error: 'Missing required parameters' });
            return true;
        }

        // Validate inputs
        if (!/^\d+$/.test(message.userId) || !/^[A-Za-z0-9_-]+$/.test(message.fbDtsg)) {
            sendResponse({ success: false, error: 'Invalid userId or fbDtsg format' });
            return true;
        }

        // Check rate limit
        const lastCall = rateLimit.get(message.userId) || 0;
        if (Date.now() - lastCall < RATE_LIMIT_MS) {
            sendResponse({ success: false, error: 'Rate limit exceeded, please wait' });
            return true;
        }

        chrome.tabs.query({ active: true, currentWindow: true }, async (tabs) => {
            if (!tabs[0]) {
                sendResponse({ success: false, error: 'No active tab found' });
                return;
            }

            try {
                const [result] = await chrome.scripting.executeScript({
                    target: { tabId: tabs[0].id },
                    function: checkGuardStatus,
                    args: [message.userId, message.fbDtsg]
                });

                if (chrome.runtime.lastError) {
                    sendResponse({ success: false, error: chrome.runtime.lastError.message });
                } else if (!result.result) {
                    sendResponse({ success: false, error: 'No response from status check' });
                } else {
                    rateLimit.set(message.userId, Date.now());
                    sendResponse(result.result);
                }
            } catch (error) {
                sendResponse({ success: false, error: `Status check failed: ${error.message}` });
            }
        });
        return true;
    }
});

function toggleAvatarGuard(userId, fbDtsg, toggle) {
    function makeid(a) {
        let b = "";
        for (let d = 0; d < a; d++) {
            b += "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789".charAt(
                Math.floor(Math.random() * 62)
            );
        }
        return b;
    }

    if (!userId || !fbDtsg) {
        return { success: false, error: 'Invalid parameters in API call' };
    }

    if (!/^\d+$/.test(userId) || !/^[A-Za-z0-9_-]+$/.test(fbDtsg)) {
        return { success: false, error: 'Invalid userId or fbDtsg format' };
    }

    const variables = {
        input: {
            is_shielded: toggle,
            session_id: 'Aimen25Cne' + makeid(14),
            actor_id: userId,
            client_mutation_id: 'Aimen25Cne' + (10 + 80 * Math.random())
        },
    };

    const body = new URLSearchParams();
    body.append('av', userId);
    body.append('__user', userId);
    body.append('__a', 1);
    body.append('fb_dtsg', fbDtsg);
    body.append('variables', JSON.stringify(variables));
    body.append('server_timestamps', true);
    body.append('doc_id', '1477043292367183');

    return fetch('https://www.facebook.com/api/graphql/', {
        method: 'POST',
        headers: {
            'Content-Type': 'application/x-www-form-urlencoded',
            'User-Agent': navigator.userAgent,
            'Origin': 'https://www.facebook.com'
        },
        body: body.toString(),
    })
    .then(response => {
        if (!response.ok) {
            throw new Error(`HTTP error ${response.status}: ${response.statusText}`);
        }
        return response.json();
    })
    .then(res => {
        if (res.errors) {
            const errorMsg = res.errors[0]?.message || 'Unknown GraphQL error';
            return { success: false, error: `GraphQL error: ${errorMsg}` };
        }
        if (!res.data) {
            return { success: false, error: 'No data returned from API' };
        }
        return { success: true, data: res.data };
    })
    .catch(error => ({
        success: false,
        error: `Network error: ${error.message}`
    }));
}

function checkGuardStatus(userId, fbDtsg) {
    function makeid(a) {
        let b = "";
        for (let d = 0; d < a; d++) {
            b += "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789".charAt(
                Math.floor(Math.random() * 62)
            );
        }
        return b;
    }

    if (!userId || !fbDtsg) {
        return { success: false, error: 'Invalid parameters in status check' };
    }

    if (!/^\d+$/.test(userId) || !/^[A-Za-z0-9_-]+$/.test(fbDtsg)) {
        return { success: false, error: 'Invalid userId or fbDtsg format' };
    }

    // Note: The doc_id for status checking likely differs from the mutation doc_id (1477043292367183).
    // To find the correct doc_id:
    // 1. Open DevTools (F12) on https://www.facebook.com.
    // 2. Go to Network tab, filter for 'graphql'.
    // 3. Look for queries related to profile settings (e.g., containing 'is_shielded').
    // 4. Check the 'doc_id' in the request payload.
    // Fallback to mutation doc_id if status doc_id is unknown.
    const statusDocId = '1477043292367183'; // Replace with correct status query doc_id

    const variables = {
        userID: userId // Simplified for status query; adjust based on actual query requirements
    };

    const body = new URLSearchParams();
    body.append('av', userId);
    body.append('__user', userId);
    body.append('__a', 1);
    body.append('fb_dtsg', fbDtsg);
    body.append('variables', JSON.stringify(variables));
    body.append('server_timestamps', true);
    body.append('doc_id', statusDocId);

    return fetch('https://www.facebook.com/api/graphql/', {
        method: 'POST',
        headers: {
            'Content-Type': 'application/x-www-form-urlencoded',
            'User-Agent': navigator.userAgent,
            'Origin': 'https://www.facebook.com'
        },
        body: body.toString(),
    })
    .then(response => {
        if (!response.ok) {
            throw new Error(`HTTP error ${response.status}: ${response.statusText}`);
        }
        return response.json();
    })
    .then(res => {
        if (res.errors) {
            const errorMsg = res.errors[0]?.message || 'Unknown GraphQL error';
            return { success: false, error: `GraphQL error: ${errorMsg}` };
        }
        if (!res.data) {
            return { success: false, error: 'No data returned from status check' };
        }

        // Try multiple possible fields for status; inspect response in DevTools to confirm
        const isShielded = res.data?.viewer?.profile?.is_shielded || 
                          res.data?.profile?.is_shielded || 
                          res.data?.user?.profile_picture_guard_enabled || 
                          false;

        if (isShielded === undefined) {
            return { success: false, error: 'Unable to parse guard status from response' };
        }

        return { success: true, data: { isShielded } };
    })
    .catch(error => ({
        success: false,
        error: `Network error: ${error.message}`
    }));
}

function checkUpdate() {
    fetch("https://raw.githubusercontent.com/DuckCIT/Facebook-Avatar-Guard/main/data/version.json")
        .then(response => {
            if (!response.ok) {
                throw new Error(`HTTP error ${response.status}`);
            }
            return response.json();
        })
        .then(data => {
            const currentVersion = chrome.runtime.getManifest().version;
            if (data.version > currentVersion) {
                chrome.storage.local.get(["update_notified"], (result) => {
                    if (!result.update_notified || result.update_notified !== data.version) {
                        chrome.storage.local.set({ update_notified: data.version });
                        chrome.notifications.create("update_notification", {
                            type: "basic",
                            iconUrl: "img/icon.png",
                            title: "New Update Available!",
                            message: `A new version (${data.version}) is available. Click here to update.`,
                            priority: 2
                        });
                        chrome.notifications.onClicked.addListener((notificationId) => {
                            if (notificationId === "update_notification") {
                                chrome.tabs.create({ url: "https://github.com/DuckCIT/Facebook-Avatar-Guard" });
                            }
                        });
                    }
                });
            }
        })
        .catch(() => {});
}

chrome.runtime.onStartup.addListener(checkUpdate);
chrome.runtime.onInstalled.addListener(checkUpdate);