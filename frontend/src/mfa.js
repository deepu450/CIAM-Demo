// MFA Module

// Get MFA Status from backend (more reliable than client-side check)
async function getMFAStatus() {
    try {
        const response = await apiCall('/auth/user/profile', 'GET');
        return {
            enabled: response.data.mfa.enabled,
            methods: response.data.mfa.methods,
            preferred: response.data.mfa.preferred
        };
    } catch (error) {
        console.error('Failed to get MFA status:', error);
        // Default to not enabled if check fails
        return { enabled: false, methods: [], preferred: null };
    }
}

// Enroll MFA (TOTP)
async function enrollMFA(method = 'TOTP') {
    try {
        // Get access token for Cognito SDK operations
        const accessToken = getAccessToken();

        const response = await apiCall('/auth/mfa/enroll', 'POST', {
            action: 'init',
            method: method,
            accessToken: accessToken  // Include access token for backend Cognito SDK calls
        });

        return response.data;
    } catch (error) {
        console.error('MFA enrollment error:', error);
        throw error;
    }
}

// Verify MFA Enrollment
async function verifyMFAEnrollment(code, method = 'TOTP') {
    try {
        // Get access token for Cognito SDK operations
        const accessToken = getAccessToken();

        const response = await apiCall('/auth/mfa/enroll', 'POST', {
            action: 'verify',
            method: method,
            code: code,
            accessToken: accessToken  // Include access token for backend Cognito SDK calls
        });

        return response.data;
    } catch (error) {
        console.error('MFA verification error:', error);
        throw error;
    }
}

// Disable MFA
async function disableMFA() {
    try {
        const response = await apiCall('/auth/mfa/disable', 'POST', {});
        return response.data;
    } catch (error) {
        console.error('MFA disable error:', error);
        throw error;
    }
}

// Verify MFA During Login
async function verifyMFALogin(code) {
    try {
        const response = await apiCall('/auth/mfa/verify', 'POST', {
            code: code
        });

        return response.data;
    } catch (error) {
        console.error('MFA login verification error:', error);
        throw error;
    }
}
