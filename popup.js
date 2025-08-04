document.addEventListener('DOMContentLoaded', () => {
    const enableButton = document.getElementById('enableButton');
    const disableButton = document.getElementById('disableButton');
    const statusDiv = document.getElementById('status');
    const spinner = document.getElementById('spinner');
    
    const MAX_RETRIES = 3;
    const RETRY_DELAY = 1000;

    function setButtonsState(isProcessing = false) {
        enableButton.disabled = isProcessing;
        disableButton.disabled = isProcessing;
        spinner.classList.toggle('active', isProcessing);
    }

    function updateStatus(message, type = 'normal') {
        statusDiv.textContent = message;
        statusDiv.classList.remove('error', 'success', 'normal');
        statusDiv.classList.add(type);
    }

    async function toggleGuard(userId, fbDtsg, toggle, retryCount = 0) {
        try {
            const response = await new Promise((resolve) => {
                chrome.runtime.sendMessage({
                    type: 'TOGGLE_GUARD',
                    userId,
                    fbDtsg,
                    toggle
                }, resolve);
            });

            if (response.success) {
                const successMsg = toggle ? 'Shield enabled' : 'Shield disabled';
                updateStatus(successMsg, 'success');
                chrome.storage.local.set({ guardStatus: toggle });
            } else {
                if (retryCount < MAX_RETRIES) {
                    await new Promise(resolve => setTimeout(resolve, RETRY_DELAY));
                    return toggleGuard(userId, fbDtsg, toggle, retryCount + 1);
                }
                updateStatus(`Failed: ${response.error || 'Unknown error'}`, 'error');
            }
        } catch (error) {
            if (retryCount < MAX_RETRIES) {
                await new Promise(resolve => setTimeout(resolve, RETRY_DELAY));
                return toggleGuard(userId, fbDtsg, toggle, retryCount + 1);
            }
            updateStatus(`Error: ${error.message || 'Network error'}`, 'error');
        } finally {
            setButtonsState(false);
        }
    }

    chrome.tabs.query({ active: true, currentWindow: true }, async (tabs) => {
        if (!tabs[0]) {
            updateStatus('No active tab found', 'error');
            return;
        }

        try {
            const [result] = await chrome.scripting.executeScript({
                target: { tabId: tabs[0].id },
                function: getPageInfo
            });

            if (chrome.runtime.lastError || !result) {
                updateStatus('Please open Facebook', 'error');
                return;
            }

            const { cookie, html } = result.result;
            const userId = getUserId(cookie);
            const fbDtsg = getFbdtsg({ documentElement: { innerHTML: html } });

            if (!userId || !fbDtsg) {
                updateStatus('Please login to Facebook', 'error');
                return;
            }

            // Check cached status first
            chrome.storage.local.get(['guardStatus'], (result) => {
                if (result.guardStatus !== undefined) {
                    updateStatus(result.guardStatus ? 'Guard Enabled' : 'Guard Disabled', 'success');
                } else {
                    updateStatus('Checking status...', 'normal');
                }
            });

            // Check current status
            chrome.runtime.sendMessage({ type: 'CHECK_STATUS', userId, fbDtsg }, (response) => {
                if (response.success) {
                    updateStatus(response.data.isShielded ? 'Guard Enabled' : 'Guard Disabled', 'success');
                    chrome.storage.local.set({ guardStatus: response.data.isShielded });
                } else {
                    // Fallback to cached status if available
                    chrome.storage.local.get(['guardStatus'], (result) => {
                        if (result.guardStatus !== undefined) {
                            updateStatus(result.guardStatus ? 'Guard Enabled (cached)' : 'Guard Disabled (cached)', 'success');
                        } else {
                            updateStatus(`Status check failed: ${response.error || 'Unknown error'}`, 'error');
                        }
                    });
                }
            });

            enableButton.addEventListener('click', () => {
                setButtonsState(true);
                updateStatus('Enabling...', 'normal');
                toggleGuard(userId, fbDtsg, true);
            });

            disableButton.addEventListener('click', () => {
                setButtonsState(true);
                updateStatus('Disabling...', 'normal');
                toggleGuard(userId, fbDtsg, false);
            });

        } catch (error) {
            updateStatus(`Error accessing page: ${error.message}`, 'error');
        }
    });
});

function getPageInfo() {
    return {
        cookie: document.cookie,
        html: document.documentElement.innerHTML
    };
}

function getFbdtsg(doc) {
    const regex = /"DTSGInitialData",\[],{"token":"(.+?)"/gm;
    const resp = regex.exec(doc.documentElement.innerHTML);
    return resp ? resp[1] : '';
}

function getUserId(cookie) {
    const regex = /c_user=(\d+);/gm;
    const resp = regex.exec(cookie);
    return resp ? resp[1] : '';
}