// Cognito Authentication Module
let userPool, currentSession;

// Initialize Cognito User Pool
function initCognito() {
    if (!window.CONFIG) {
        console.error('Configuration not loaded');
        return;
    }
    
    const poolData = {
        UserPoolId: window.CONFIG.userPoolId,
        ClientId: window.CONFIG.userPoolClientId
    };
    
    userPool = new AmazonCognitoIdentity.CognitoUserPool(poolData);
}

// Sign Up
async function signUp(firstName, lastName, email, phone, password) {
    return new Promise((resolve, reject) => {
        if (!userPool) initCognito();

        // Format phone number to E.164 format (add +1 for US)
        let formattedPhone = phone.trim();
        // Remove any spaces, dashes, or parentheses
        formattedPhone = formattedPhone.replace(/[\s\-\(\)]/g, '');
        // Add +1 if not already present
        if (!formattedPhone.startsWith('+')) {
            formattedPhone = '+1' + formattedPhone;
        }

        const attributeList = [
            new AmazonCognitoIdentity.CognitoUserAttribute({
                Name: 'email',
                Value: email
            }),
            new AmazonCognitoIdentity.CognitoUserAttribute({
                Name: 'given_name',
                Value: firstName
            }),
            new AmazonCognitoIdentity.CognitoUserAttribute({
                Name: 'family_name',
                Value: lastName
            }),
            new AmazonCognitoIdentity.CognitoUserAttribute({
                Name: 'phone_number',
                Value: formattedPhone
            })
        ];

        userPool.signUp(email, password, attributeList, null, (err, result) => {
            if (err) {
                reject(err);
                return;
            }
            resolve(result.user);
        });
    });
}

// Confirm Sign Up
async function confirmSignUp(email, code) {
    return new Promise((resolve, reject) => {
        if (!userPool) initCognito();
        
        const userData = {
            Username: email,
            Pool: userPool
        };
        
        const cognitoUser = new AmazonCognitoIdentity.CognitoUser(userData);
        
        cognitoUser.confirmRegistration(code, true, (err, result) => {
            if (err) {
                reject(err);
                return;
            }
            resolve(result);
        });
    });
}

// Sign In
async function signIn(email, password) {
    return new Promise((resolve, reject) => {
        if (!userPool) initCognito();
        
        const authenticationData = {
            Username: email,
            Password: password
        };
        
        const authenticationDetails = new AmazonCognitoIdentity.AuthenticationDetails(authenticationData);
        
        const userData = {
            Username: email,
            Pool: userPool
        };
        
        const cognitoUser = new AmazonCognitoIdentity.CognitoUser(userData);
        
        cognitoUser.authenticateUser(authenticationDetails, {
            onSuccess: (result) => {
                currentSession = result;
                getUserAttributes(cognitoUser)
                    .then(attributes => resolve(attributes))
                    .catch(err => reject(err));
            },
            onFailure: (err) => {
                reject(err);
            },
            mfaRequired: (codeDeliveryDetails) => {
                const code = prompt(`MFA Code (sent to ${codeDeliveryDetails.DeliveryMedium}):`);
                if (code) {
                    cognitoUser.sendMFACode(code, {
                        onSuccess: (result) => {
                            currentSession = result;
                            getUserAttributes(cognitoUser)
                                .then(attributes => resolve(attributes))
                                .catch(err => reject(err));
                        },
                        onFailure: (err) => reject(err)
                    });
                } else {
                    reject(new Error('MFA cancelled'));
                }
            },
            totpRequired: () => {
                // Store resolve/reject for use in modal submit
                window.mfaLoginResolve = resolve;
                window.mfaLoginReject = reject;
                window.mfaLoginCognitoUser = cognitoUser;

                // Show MFA login modal
                document.getElementById('mfaLoginCode').value = '';
                document.getElementById('mfaLoginModal').style.display = 'flex';
                // Focus on input after modal is shown
                setTimeout(() => document.getElementById('mfaLoginCode').focus(), 100);
            }
        });
    });
}

// Get User Attributes
async function getUserAttributes(cognitoUser) {
    return new Promise((resolve, reject) => {
        cognitoUser.getUserAttributes((err, attributes) => {
            if (err) {
                reject(err);
                return;
            }
            
            const userAttributes = {};
            attributes.forEach(attr => {
                userAttributes[attr.Name] = attr.Value;
            });
            
            resolve(userAttributes);
        });
    });
}

// Get Current User
async function getCurrentUser() {
    return new Promise((resolve, reject) => {
        if (!userPool) initCognito();
        
        const cognitoUser = userPool.getCurrentUser();
        
        if (!cognitoUser) {
            reject(new Error('No current user'));
            return;
        }
        
        cognitoUser.getSession((err, session) => {
            if (err) {
                reject(err);
                return;
            }
            
            if (!session.isValid()) {
                reject(new Error('Session invalid'));
                return;
            }
            
            currentSession = session;
            getUserAttributes(cognitoUser)
                .then(attributes => resolve(attributes))
                .catch(err => reject(err));
        });
    });
}

// Sign Out
async function signOut() {
    return new Promise((resolve) => {
        if (!userPool) initCognito();
        
        const cognitoUser = userPool.getCurrentUser();
        if (cognitoUser) {
            cognitoUser.signOut();
        }
        
        currentSession = null;
        resolve();
    });
}

// Get Access Token
function getAccessToken() {
    if (currentSession) {
        return currentSession.getAccessToken().getJwtToken();
    }
    return null;
}

// Get ID Token (required for API Gateway Cognito User Pool authorizer)
function getIdToken() {
    if (currentSession) {
        return currentSession.getIdToken().getJwtToken();
    }
    return null;
}

// Public API Call Helper (for unauthenticated endpoints like passkey login)
async function publicApiCall(endpoint, method = 'GET', body = null) {
    const options = {
        method,
        headers: {
            'Content-Type': 'application/json'
        }
    };

    if (body) {
        options.body = JSON.stringify(body);
    }

    const response = await fetch(`${window.CONFIG.apiEndpoint}${endpoint}`, options);

    if (!response.ok) {
        let errorMessage = `API request failed (${response.status} ${response.statusText})`;
        try {
            const contentType = response.headers.get('content-type');
            if (contentType && contentType.includes('application/json')) {
                const error = await response.json();
                errorMessage = error.error?.message || error.message || errorMessage;
            }
        } catch (parseError) {
            console.error('Error parsing error response:', parseError);
        }
        throw new Error(errorMessage);
    }

    return response.json();
}

// API Call Helper (for authenticated endpoints)
async function apiCall(endpoint, method = 'GET', body = null) {
    // Use ID token for API Gateway Cognito authorizer (not access token)
    const token = getIdToken();

    // Check if user is authenticated
    if (!token) {
        throw new Error('Not authenticated. Please log in again.');
    }

    // Check if session is still valid
    if (currentSession && !currentSession.isValid()) {
        throw new Error('Session expired. Please log in again.');
    }

    const options = {
        method,
        headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${token}`
        }
    };

    if (body) {
        options.body = JSON.stringify(body);
    }

    const response = await fetch(`${window.CONFIG.apiEndpoint}${endpoint}`, options);

    if (!response.ok) {
        // Try to parse error as JSON, but handle non-JSON responses gracefully
        let errorMessage = `API request failed (${response.status} ${response.statusText})`;

        // Handle 401 Unauthorized specifically
        if (response.status === 401) {
            errorMessage = 'Unauthorized. Please log in again.';
            // Optionally redirect to login
            // window.location.href = '/login.html';
        }

        try {
            const contentType = response.headers.get('content-type');
            if (contentType && contentType.includes('application/json')) {
                const error = await response.json();
                errorMessage = error.error?.message || error.message || errorMessage;
            } else {
                // Non-JSON response (HTML error page, etc.)
                const text = await response.text();
                console.error('Non-JSON error response:', text);
            }
        } catch (parseError) {
            console.error('Error parsing error response:', parseError);
        }

        throw new Error(errorMessage);
    }

    return response.json();
}

// Forgot Password Functions
let forgotPasswordEmail = '';

function showForgotPasswordModal() {
    document.getElementById('forgotPasswordModal').style.display = 'flex';
    document.getElementById('forgotPasswordStep1').style.display = 'block';
    document.getElementById('forgotPasswordStep2').style.display = 'none';
    document.getElementById('forgotPasswordEmail').value = '';
}

function closeForgotPasswordModal() {
    document.getElementById('forgotPasswordModal').style.display = 'none';
    forgotPasswordEmail = '';
}

async function submitForgotPasswordEmail(event) {
    event.preventDefault();

    const email = document.getElementById('forgotPasswordEmail').value;
    forgotPasswordEmail = email;

    if (!userPool) initCognito();

    const userData = {
        Username: email,
        Pool: userPool
    };

    const cognitoUser = new AmazonCognitoIdentity.CognitoUser(userData);

    try {
        await new Promise((resolve, reject) => {
            cognitoUser.forgotPassword({
                onSuccess: () => resolve(),
                onFailure: (err) => reject(err),
                inputVerificationCode: () => resolve()
            });
        });

        // Show step 2 (verification code + new password)
        document.getElementById('forgotPasswordStep1').style.display = 'none';
        document.getElementById('forgotPasswordStep2').style.display = 'block';
        showNotification('Verification code sent to your email!', 'success');
    } catch (error) {
        console.error('Forgot password error:', error);
        showNotification(error.message || 'Failed to send verification code', 'error');
    }
}

async function submitPasswordReset(event) {
    event.preventDefault();

    const code = document.getElementById('verificationCode').value;
    const newPassword = document.getElementById('newPasswordReset').value;

    // Validate password strength
    if (!validateResetPasswordStrength()) {
        showNotification('Please meet all password requirements', 'error');
        return;
    }

    if (!userPool) initCognito();

    const userData = {
        Username: forgotPasswordEmail,
        Pool: userPool
    };

    const cognitoUser = new AmazonCognitoIdentity.CognitoUser(userData);

    try {
        await new Promise((resolve, reject) => {
            cognitoUser.confirmPassword(code, newPassword, {
                onSuccess: () => resolve(),
                onFailure: (err) => reject(err)
            });
        });

        closeForgotPasswordModal();
        showNotification('Password reset successfully! You can now log in with your new password.', 'success');
    } catch (error) {
        console.error('Password reset error:', error);
        let errorMessage = 'Failed to reset password';
        if (error.code === 'CodeMismatchException') {
            errorMessage = 'Invalid verification code';
        } else if (error.code === 'ExpiredCodeException') {
            errorMessage = 'Verification code expired. Please request a new one.';
        } else if (error.message) {
            errorMessage = error.message;
        }
        showNotification(errorMessage, 'error');
    }
}

function validateResetPasswordStrength() {
    const password = document.getElementById('newPasswordReset').value;

    // Check each requirement
    const requirements = {
        length: password.length >= 12,
        uppercase: /[A-Z]/.test(password),
        lowercase: /[a-z]/.test(password),
        number: /[0-9]/.test(password),
        symbol: /[^A-Za-z0-9]/.test(password)
    };

    // Update UI for each requirement
    document.getElementById('reset-req-length').classList.toggle('met', requirements.length);
    document.getElementById('reset-req-uppercase').classList.toggle('met', requirements.uppercase);
    document.getElementById('reset-req-lowercase').classList.toggle('met', requirements.lowercase);
    document.getElementById('reset-req-number').classList.toggle('met', requirements.number);
    document.getElementById('reset-req-symbol').classList.toggle('met', requirements.symbol);

    // Update input validation class
    const input = document.getElementById('newPasswordReset');
    const allMet = Object.values(requirements).every(req => req);
    input.classList.toggle('valid', allMet);
    input.classList.toggle('invalid', password.length > 0 && !allMet);

    return allMet;
}

// MFA Login Modal Functions
async function submitMfaLogin(event) {
    event.preventDefault();

    const code = document.getElementById('mfaLoginCode').value;

    if (!code || code.length !== 6) {
        showNotification('Please enter a valid 6-digit code', 'error');
        return;
    }

    const cognitoUser = window.mfaLoginCognitoUser;
    const resolve = window.mfaLoginResolve;
    const reject = window.mfaLoginReject;

    if (!cognitoUser || !resolve || !reject) {
        showNotification('MFA session expired. Please try logging in again.', 'error');
        closeMfaLoginModal();
        return;
    }

    try {
        cognitoUser.sendMFACode(code, {
            onSuccess: (result) => {
                currentSession = result;
                closeMfaLoginModal();
                getUserAttributes(cognitoUser)
                    .then(attributes => resolve(attributes))
                    .catch(err => reject(err));
            },
            onFailure: (err) => {
                let errorMessage = 'Invalid code. Please try again.';
                if (err.code === 'CodeMismatchException') {
                    errorMessage = 'Invalid verification code';
                } else if (err.message) {
                    errorMessage = err.message;
                }
                showNotification(errorMessage, 'error');
            }
        }, 'SOFTWARE_TOKEN_MFA');
    } catch (error) {
        console.error('MFA login error:', error);
        showNotification('Failed to verify code. Please try again.', 'error');
    }
}

function cancelMfaLogin() {
    const reject = window.mfaLoginReject;
    if (reject) {
        reject(new Error('MFA cancelled'));
    }
    closeMfaLoginModal();
}

function closeMfaLoginModal() {
    document.getElementById('mfaLoginModal').style.display = 'none';
    window.mfaLoginResolve = null;
    window.mfaLoginReject = null;
    window.mfaLoginCognitoUser = null;
}
