// FIDO2/WebAuthn Module

// Register FIDO Passkey
async function fidoRegister() {
    try {
        // Check if WebAuthn is supported
        if (!window.PublicKeyCredential) {
            throw new Error('WebAuthn is not supported in this browser');
        }
        
        // Initialize registration
        const initResponse = await apiCall('/auth/fido/register', 'POST', {
            action: 'init'
        });
        
        const options = initResponse.data.registrationOptions;
        
        // Convert base64url strings to ArrayBuffers
        const publicKey = {
            ...options,
            challenge: base64urlToBuffer(options.challenge),
            user: {
                ...options.user,
                id: base64urlToBuffer(options.user.id)
            }
        };
        
        // If there are excluded credentials, convert them
        if (publicKey.excludeCredentials) {
            publicKey.excludeCredentials = publicKey.excludeCredentials.map(cred => ({
                ...cred,
                id: base64urlToBuffer(cred.id)
            }));
        }
        
        // Create credential
        const credential = await navigator.credentials.create({ publicKey });
        
        // Prepare credential for server
        const credentialForServer = {
            id: credential.id,
            rawId: bufferToBase64url(credential.rawId),
            type: credential.type,
            response: {
                clientDataJSON: bufferToBase64url(credential.response.clientDataJSON),
                attestationObject: bufferToBase64url(credential.response.attestationObject),
                transports: credential.response.getTransports ? credential.response.getTransports() : ['internal']
            }
        };
        
        // Complete registration
        await apiCall('/auth/fido/register', 'POST', {
            action: 'complete',
            credential: credentialForServer
        });
        
        return true;
    } catch (error) {
        console.error('FIDO registration error:', error);
        throw error;
    }
}

// Passkey email modal state
let passkeyEmailResolve = null;
let passkeyEmailReject = null;

// Show passkey email modal and return promise
function showPasskeyEmailModal() {
    return new Promise((resolve, reject) => {
        passkeyEmailResolve = resolve;
        passkeyEmailReject = reject;
        document.getElementById('passkeyEmail').value = '';
        document.getElementById('passkeyEmailModal').style.display = 'flex';
        setTimeout(() => document.getElementById('passkeyEmail').focus(), 100);
    });
}

// Close passkey email modal
function closePasskeyEmailModal() {
    document.getElementById('passkeyEmailModal').style.display = 'none';
    if (passkeyEmailReject) {
        passkeyEmailReject(new Error('Passkey authentication cancelled'));
    }
    passkeyEmailResolve = null;
    passkeyEmailReject = null;
}

// Submit passkey email form
function submitPasskeyEmail(event) {
    event.preventDefault();
    const email = document.getElementById('passkeyEmail').value.trim();
    if (email && passkeyEmailResolve) {
        document.getElementById('passkeyEmailModal').style.display = 'none';
        passkeyEmailResolve(email);
        passkeyEmailResolve = null;
        passkeyEmailReject = null;
    }
}

// Authenticate with FIDO Passkey
// Uses Cognito CUSTOM_AUTH flow for secure token issuance
async function fidoAuthenticate() {
    try {
        // Check if WebAuthn is supported
        if (!window.PublicKeyCredential) {
            throw new Error('WebAuthn is not supported in this browser');
        }

        // Get email for authentication using styled modal
        const email = await showPasskeyEmailModal();
        if (!email) {
            throw new Error('Email required for passkey authentication');
        }

        // Step 1: Initialize authentication via Cognito CUSTOM_AUTH
        // This triggers Cognito's DefineAuthChallenge and CreateAuthChallenge Lambdas
        const initResponse = await publicApiCall('/auth/fido/authenticate', 'POST', {
            action: 'init',
            email: email
        });

        const options = initResponse.data.authenticationOptions;
        const cognitoSession = initResponse.data.session; // Important: Cognito session for next step

        // Convert base64url strings to ArrayBuffers
        const publicKey = {
            ...options,
            challenge: base64urlToBuffer(options.challenge)
        };

        // Convert allowCredentials if present
        if (options.allowCredentials && options.allowCredentials.length > 0) {
            publicKey.allowCredentials = options.allowCredentials.map(cred => ({
                ...cred,
                id: base64urlToBuffer(cred.id)
            }));
        }

        // Step 2: Get credential from authenticator (passkey)
        const assertion = await navigator.credentials.get({ publicKey });

        // Prepare assertion for server
        const assertionForServer = {
            id: assertion.id,
            rawId: bufferToBase64url(assertion.rawId),
            type: assertion.type,
            response: {
                clientDataJSON: bufferToBase64url(assertion.response.clientDataJSON),
                authenticatorData: bufferToBase64url(assertion.response.authenticatorData),
                signature: bufferToBase64url(assertion.response.signature),
                userHandle: assertion.response.userHandle ? bufferToBase64url(assertion.response.userHandle) : null
            }
        };

        // Step 3: Complete authentication with Cognito
        // This triggers VerifyAuthChallengeResponse Lambda
        // On success, Cognito issues real JWT tokens
        const result = await publicApiCall('/auth/fido/authenticate', 'POST', {
            action: 'complete',
            email: email,
            assertion: assertionForServer,
            session: cognitoSession // Pass Cognito session
        });

        // Step 4: Set up Cognito session with the returned tokens
        if (result.data.idToken && result.data.accessToken) {
            // Create a Cognito session from the tokens
            await setupCognitoSession(email, result.data);
        }

        // Return user data with all attributes from Cognito
        return result.data.user;
    } catch (error) {
        console.error('FIDO authentication error:', error);
        throw error;
    }
}

// Set up Cognito session from tokens returned by passkey authentication
async function setupCognitoSession(email, tokenData) {
    try {
        if (!userPool) initCognito();

        // Create CognitoUser
        const userData = {
            Username: email,
            Pool: userPool
        };
        const cognitoUser = new AmazonCognitoIdentity.CognitoUser(userData);

        // Create session tokens
        const idToken = new AmazonCognitoIdentity.CognitoIdToken({
            IdToken: tokenData.idToken
        });
        const accessToken = new AmazonCognitoIdentity.CognitoAccessToken({
            AccessToken: tokenData.accessToken
        });
        const refreshToken = new AmazonCognitoIdentity.CognitoRefreshToken({
            RefreshToken: tokenData.refreshToken
        });

        // Create and set the session
        const session = new AmazonCognitoIdentity.CognitoUserSession({
            IdToken: idToken,
            AccessToken: accessToken,
            RefreshToken: refreshToken
        });

        // Set the session on the user
        cognitoUser.setSignInUserSession(session);

        // Update global session reference
        currentSession = session;

        console.log('Cognito session established from passkey authentication');
        return session;
    } catch (error) {
        console.error('Failed to set up Cognito session:', error);
        // Don't throw - passkey auth still succeeded, just session setup failed
        return null;
    }
}

// Utility Functions
function base64urlToBuffer(base64url) {
    const base64 = base64url.replace(/-/g, '+').replace(/_/g, '/');
    const binary = atob(base64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
        bytes[i] = binary.charCodeAt(i);
    }
    return bytes.buffer;
}

function bufferToBase64url(buffer) {
    const bytes = new Uint8Array(buffer);
    let binary = '';
    for (let i = 0; i < bytes.length; i++) {
        binary += String.fromCharCode(bytes[i]);
    }
    const base64 = btoa(binary);
    return base64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=/g, '');
}
