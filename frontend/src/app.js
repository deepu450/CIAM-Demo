// UI State Management
let currentUser = null;
let pendingVerificationEmail = null;

// Initialize app
document.addEventListener('DOMContentLoaded', () => {
    console.log('CIAM Demo App Initialized');
    checkAuthStatus();
    setupEventListeners();
    setupRouting();
});

// Check if user is already authenticated
async function checkAuthStatus() {
    try {
        // First try Cognito session
        const user = await getCurrentUser();
        if (user) {
            currentUser = user;
            showDashboard();
            return;
        }
    } catch (error) {
        console.log('No Cognito session');
    }

    // Check for passkey session
    const passkeySession = sessionStorage.getItem('passkeySession');
    if (passkeySession) {
        try {
            currentUser = JSON.parse(passkeySession);
            showDashboard();
            return;
        } catch (e) {
            console.log('Invalid passkey session');
            sessionStorage.removeItem('passkeySession');
        }
    }

    // No session - if on protected page, redirect to login
    handleNoSession();
}

// Handle case when there's no valid session
function handleNoSession() {
    const path = window.location.pathname;
    // If user is on dashboard without session, redirect to login
    if (path === '/dashboard') {
        // Reset UI
        document.getElementById('loginBtn').style.display = 'block';
        document.getElementById('signupBtn').style.display = 'block';
        document.getElementById('userMenu').style.display = 'none';
        currentUser = null;
        sessionStorage.removeItem('passkeySession');
        showPage('loginPage');
        showNotification('Session expired. Please log in again.', 'error');
    }
}

// Setup event listeners
function setupEventListeners() {
    // Navigation buttons
    document.getElementById('loginBtn')?.addEventListener('click', () => showPage('loginPage'));
    document.getElementById('signupBtn')?.addEventListener('click', () => showPage('signupPage'));
    document.getElementById('logoutBtn')?.addEventListener('click', handleLogout);

    // Forms
    document.getElementById('signupForm')?.addEventListener('submit', handleSignup);
    document.getElementById('loginForm')?.addEventListener('submit', handleLogin);
    document.getElementById('verificationForm')?.addEventListener('submit', handleVerification);
    document.getElementById('fidoLoginBtn')?.addEventListener('click', handleFidoLogin);

    // Setup form validation
    setupFormValidation();
}

// Setup real-time form validation
function setupFormValidation() {
    const signupForm = document.getElementById('signupForm');
    if (!signupForm) return;

    const fields = [
        'signupFirstName',
        'signupLastName',
        'signupEmail',
        'signupPhone',
        'signupPassword'
    ];

    fields.forEach(fieldId => {
        const field = document.getElementById(fieldId);
        if (field) {
            // Validate on blur (when user leaves the field)
            field.addEventListener('blur', () => validateField(field));

            // Clear error on input
            field.addEventListener('input', () => {
                if (field.classList.contains('invalid')) {
                    validateField(field);
                }
            });
        }
    });
}

// Validate individual field
function validateField(field) {
    const formGroup = field.closest('.form-group');
    const errorElement = formGroup.querySelector('.error-message');

    // Clear previous error state
    field.classList.remove('invalid', 'valid');
    if (errorElement) errorElement.textContent = '';

    // Check validity
    if (!field.value.trim()) {
        field.classList.add('invalid');
        if (errorElement) errorElement.textContent = 'This field is required';
        return false;
    }

    // Custom validation messages
    if (!field.checkValidity()) {
        field.classList.add('invalid');
        if (errorElement) {
            const errorMessage = getValidationMessage(field);
            errorElement.textContent = errorMessage;
        }
        return false;
    }

    field.classList.add('valid');
    return true;
}

// Get custom validation message
function getValidationMessage(field) {
    const id = field.id;
    const value = field.value;

    if (field.validity.valueMissing) {
        return 'This field is required';
    }

    if (id === 'signupFirstName' || id === 'signupLastName') {
        if (field.validity.tooShort) {
            return 'Must be at least 2 characters long';
        }
        if (field.validity.patternMismatch) {
            return 'Should contain only letters, spaces, hyphens, or apostrophes';
        }
    }

    if (id === 'signupEmail') {
        if (field.validity.typeMismatch || field.validity.patternMismatch) {
            return 'Please enter a valid email address';
        }
    }

    if (id === 'signupPhone') {
        if (field.validity.patternMismatch || field.validity.tooShort || field.validity.tooLong) {
            return 'Please enter a 10-digit phone number';
        }
    }

    if (id === 'signupPassword') {
        if (field.validity.tooShort) {
            return 'Password must be at least 12 characters long';
        }
        if (field.validity.patternMismatch) {
            // Check specific requirements
            const hasLower = /[a-z]/.test(value);
            const hasUpper = /[A-Z]/.test(value);
            const hasNumber = /\d/.test(value);
            const hasSymbol = /[@$!%*?&]/.test(value);

            if (!hasLower) return 'Password must include a lowercase letter';
            if (!hasUpper) return 'Password must include an uppercase letter';
            if (!hasNumber) return 'Password must include a number';
            if (!hasSymbol) return 'Password must include a symbol (@$!%*?&)';
        }
    }

    return 'Please check this field';
}

// Validate entire form
function validateForm(formId) {
    const form = document.getElementById(formId);
    if (!form) return false;

    let isValid = true;
    const fields = form.querySelectorAll('input[required]');

    fields.forEach(field => {
        if (!validateField(field)) {
            isValid = false;
        }
    });

    return isValid;
}

// Clear form fields and validation states
function clearForm(formId) {
    const form = document.getElementById(formId);
    if (!form) return;

    // Reset form fields
    form.reset();

    // Clear validation states
    const inputs = form.querySelectorAll('input');
    inputs.forEach(input => {
        input.classList.remove('valid', 'invalid');
        const formGroup = input.closest('.form-group');
        const errorElement = formGroup?.querySelector('.error-message');
        if (errorElement) errorElement.textContent = '';
    });
}

// Page Navigation
function showPage(pageId) {
    // Clear forms when navigating away
    clearForm('signupForm');
    clearForm('loginForm');
    clearForm('verificationForm');

    // Hide all pages
    document.querySelectorAll('.page').forEach(page => {
        page.classList.remove('active');
    });

    // Show selected page
    document.getElementById(pageId)?.classList.add('active');

    // Update URL without page reload
    const routes = {
        'landingPage': '/',
        'signupPage': '/signup',
        'loginPage': '/login',
        'verificationPage': '/verify',
        'dashboardPage': '/dashboard'
    };

    const path = routes[pageId] || '/';
    if (window.location.pathname !== path) {
        window.history.pushState({ page: pageId }, '', path);
    }
}

// Setup routing - handle browser back/forward buttons
function setupRouting() {
    // Handle popstate (back/forward browser buttons)
    window.addEventListener('popstate', (event) => {
        if (event.state && event.state.page) {
            showPageWithoutHistory(event.state.page);
        } else {
            // If no state, navigate based on current URL
            navigateFromURL();
        }
    });

    // Navigate to the correct page on initial load
    navigateFromURL();
}

// Show page without updating history (used for popstate)
function showPageWithoutHistory(pageId) {
    document.querySelectorAll('.page').forEach(page => {
        page.classList.remove('active');
    });
    document.getElementById(pageId)?.classList.add('active');
}

// Navigate based on current URL path
function navigateFromURL() {
    const path = window.location.pathname;
    const pageMap = {
        '/': 'landingPage',
        '/signup': 'signupPage',
        '/login': 'loginPage',
        '/verify': 'verificationPage',
        '/dashboard': 'dashboardPage'
    };

    const pageId = pageMap[path] || 'landingPage';
    showPageWithoutHistory(pageId);

    // Update history state if not present
    if (!window.history.state) {
        window.history.replaceState({ page: pageId }, '', path);
    }
}

// Show Dashboard
function showDashboard() {
    showPage('dashboardPage');
    
    // Update UI
    document.getElementById('loginBtn').style.display = 'none';
    document.getElementById('signupBtn').style.display = 'none';
    document.getElementById('userMenu').style.display = 'flex';
    
    // Populate dashboard
    populateDashboard();
}

// Populate Dashboard
async function populateDashboard() {
    if (!currentUser) return;

    // Check if this is a passkey session
    const isPasskeyAuth = currentUser.authMethod === 'passkey' || currentUser.authMethod === 'FIDO';

    // Check if we have a valid Cognito session (passkey auth now provides real tokens)
    let hasValidCognitoSession = false;
    try {
        const cognitoUser = userPool?.getCurrentUser();
        if (cognitoUser) {
            await new Promise((resolve) => {
                cognitoUser.getSession((err, session) => {
                    hasValidCognitoSession = !err && session && session.isValid();
                    resolve();
                });
            });
        }
    } catch (e) {
        console.log('Could not check Cognito session:', e);
    }

    // Display name - now should have full name from Cognito for passkey sessions too
    let displayName;
    if (currentUser.given_name || currentUser.family_name) {
        displayName = `${currentUser.given_name || ''} ${currentUser.family_name || ''}`.trim();
    } else {
        // Use email prefix as fallback
        displayName = currentUser.email ? currentUser.email.split('@')[0] : 'User';
    }

    document.getElementById('dashboardName').textContent = displayName;
    document.getElementById('userName').textContent = displayName;
    document.getElementById('profileEmail').textContent = currentUser.email || 'Not available';
    document.getElementById('profilePhone').textContent = currentUser.phone_number || 'Not provided';

    // Email verified status
    const emailVerified = currentUser.email_verified === true || currentUser.email_verified === 'true';
    document.getElementById('profileEmailVerified').textContent = emailVerified ? '✅ Yes' : '❌ No';

    // Check MFA status - with real Cognito session, passkey users can now manage MFA
    if (hasValidCognitoSession) {
        // Valid Cognito session (password or passkey with tokens): full MFA access
        try {
            const mfaStatus = await getMFAStatus();
            updateMFAUI(mfaStatus.enabled);
        } catch (error) {
            console.error('Failed to get MFA status:', error);
            updateMFAUI(false);
        }
    } else if (isPasskeyAuth) {
        // Passkey session without Cognito tokens (fallback): show limited info
        document.getElementById('profileMfaStatus').textContent = '🔑 Passkey Active';
        const mfaButton = document.getElementById('mfaToggleBtn');
        mfaButton.textContent = 'Manage MFA';
        mfaButton.onclick = () => showNotification('Please sign in with password to manage MFA settings', 'info');
        mfaButton.className = 'btn btn-secondary';
    } else {
        // No valid session
        updateMFAUI(false);
    }

    // Update passkey UI based on status
    // Parse fido_credentials from Cognito custom attribute
    let passkeyCount = 0;
    const fidoCredentialsAttr = currentUser['custom:fido_credentials'];
    if (fidoCredentialsAttr) {
        try {
            const credentials = JSON.parse(fidoCredentialsAttr);
            passkeyCount = Array.isArray(credentials) ? credentials.length : 0;
        } catch (e) {
            console.log('Failed to parse fido credentials:', e);
        }
    }
    // Fallback for passkey session without full Cognito attributes
    if (passkeyCount === 0 && isPasskeyAuth) {
        passkeyCount = 1;
    }
    document.getElementById('profilePasskeys').textContent = passkeyCount;
    updatePasskeyUI(passkeyCount > 0, isPasskeyAuth && !hasValidCognitoSession);

    // Add login activity
    const activity = document.getElementById('activityLog');
    const loginTime = new Date().toLocaleString();
    const authMethod = isPasskeyAuth ? '🔑 Passkey' : '🔐 Password';
    const sessionType = hasValidCognitoSession ? '(Full session)' : '(Limited session)';
    activity.innerHTML = `
        <p class="activity-item">✅ Logged in via ${authMethod} ${isPasskeyAuth ? sessionType : ''} at ${loginTime}</p>
    `;
}

// Update MFA UI based on status
function updateMFAUI(isEnabled) {
    const statusElement = document.getElementById('profileMfaStatus');
    const mfaButton = document.getElementById('mfaToggleBtn');

    if (isEnabled) {
        statusElement.textContent = '✅ Enabled';
        mfaButton.textContent = 'Disable MFA';
        mfaButton.onclick = showDisableMfaConfirmation;
        mfaButton.className = 'btn btn-secondary';
    } else {
        statusElement.textContent = '❌ Not Enabled';
        mfaButton.textContent = 'Enable MFA';
        mfaButton.onclick = showMfaSetup;
        mfaButton.className = 'btn btn-primary';
    }
}

// Update Passkey UI based on status
function updatePasskeyUI(hasPasskey, isPasskeySession) {
    const passkeyButton = document.getElementById('passkeyToggleBtn');

    if (hasPasskey) {
        passkeyButton.textContent = 'Remove Passkey';
        passkeyButton.className = 'btn btn-secondary';
        if (isPasskeySession) {
            // Can't delete passkey while logged in with it
            passkeyButton.onclick = () => showNotification('Cannot remove passkey while signed in with it. Please sign in with password first.', 'info');
        } else {
            passkeyButton.onclick = showDeletePasskeyConfirmation;
        }
    } else {
        passkeyButton.textContent = 'Add Passkey';
        passkeyButton.onclick = showFidoSetup;
        passkeyButton.className = 'btn btn-primary';
    }
}

// Delete Passkey Modal Functions
function showDeletePasskeyConfirmation() {
    document.getElementById('deletePasskeyModal').style.display = 'flex';
}

function closeDeletePasskeyModal() {
    document.getElementById('deletePasskeyModal').style.display = 'none';
}

async function confirmDeletePasskey() {
    showLoading(true);

    try {
        await apiCall('/auth/fido/register', 'DELETE');
        closeDeletePasskeyModal();
        // Refresh user data from Cognito to get updated passkey count
        const freshUserData = await getCurrentUser();
        currentUser = freshUserData;
        populateDashboard();
        showNotification('Passkey removed successfully', 'success');
    } catch (error) {
        showNotification(error.message || 'Failed to remove passkey', 'error');
    } finally {
        showLoading(false);
    }
}

// Handle Signup
async function handleSignup(e) {
    e.preventDefault();

    // Validate form before submission
    if (!validateForm('signupForm')) {
        showNotification('Please fix the errors in the form', 'error');
        return;
    }

    showLoading(true);

    const firstName = document.getElementById('signupFirstName').value.trim();
    const lastName = document.getElementById('signupLastName').value.trim();
    const email = document.getElementById('signupEmail').value.trim();
    const phone = document.getElementById('signupPhone').value.trim();
    const password = document.getElementById('signupPassword').value;

    try {
        await signUp(firstName, lastName, email, phone, password);
        pendingVerificationEmail = email;  // Store email for verification
        showNotification('Account created! Please check your email for verification code.', 'success');
        showPage('verificationPage');
    } catch (error) {
        showNotification(error.message, 'error');
    } finally {
        showLoading(false);
    }
}

// Handle Login
async function handleLogin(e) {
    e.preventDefault();
    showLoading(true);
    
    const email = document.getElementById('loginEmail').value;
    const password = document.getElementById('loginPassword').value;
    
    try {
        const user = await signIn(email, password);
        currentUser = user;
        showNotification('Login successful!', 'success');
        showDashboard();
    } catch (error) {
        showNotification(error.message, 'error');
    } finally {
        showLoading(false);
    }
}

// Handle Verification
async function handleVerification(e) {
    e.preventDefault();
    showLoading(true);

    const code = document.getElementById('verificationCode').value;
    const email = pendingVerificationEmail;

    if (!email) {
        showNotification('Session expired. Please sign up again.', 'error');
        showLoading(false);
        showPage('signupPage');
        return;
    }

    try {
        await confirmSignUp(email, code);
        pendingVerificationEmail = null;  // Clear stored email after successful verification
        showNotification('Email verified! You can now login.', 'success');
        showPage('loginPage');
    } catch (error) {
        showNotification(error.message, 'error');
    } finally {
        showLoading(false);
    }
}

// Handle FIDO Login
async function handleFidoLogin() {
    showLoading(true);

    try {
        const user = await fidoAuthenticate();

        // User data now comes with full Cognito attributes
        currentUser = {
            ...user,
            authMethod: 'passkey'
        };

        // Check if we have a valid Cognito session (set up by fidoAuthenticate)
        // If not, fall back to sessionStorage
        try {
            const cognitoUser = userPool?.getCurrentUser();
            if (cognitoUser) {
                cognitoUser.getSession((err, session) => {
                    if (!err && session && session.isValid()) {
                        console.log('Passkey login: Valid Cognito session established');
                        // Clear any old passkey session storage
                        sessionStorage.removeItem('passkeySession');
                    } else {
                        // Fallback to sessionStorage if Cognito session failed
                        sessionStorage.setItem('passkeySession', JSON.stringify(currentUser));
                    }
                });
            } else {
                // Fallback to sessionStorage
                sessionStorage.setItem('passkeySession', JSON.stringify(currentUser));
            }
        } catch (e) {
            // Fallback to sessionStorage on any error
            sessionStorage.setItem('passkeySession', JSON.stringify(currentUser));
        }

        showNotification('Passkey authentication successful!', 'success');
        showDashboard();
    } catch (error) {
        showNotification(error.message || 'Passkey authentication failed', 'error');
    } finally {
        showLoading(false);
    }
}

// Handle Logout
async function handleLogout() {
    try {
        await signOut();
        currentUser = null;
        // Clear passkey session if exists
        sessionStorage.removeItem('passkeySession');

        // Reset UI
        document.getElementById('loginBtn').style.display = 'block';
        document.getElementById('signupBtn').style.display = 'block';
        document.getElementById('userMenu').style.display = 'none';

        showNotification('Logged out successfully', 'success');
        showPage('landingPage');
    } catch (error) {
        showNotification(error.message, 'error');
    }
}

// MFA Setup Modal Functions
let mfaEnrollmentData = null;
let qrCodeInstance = null;

function showMfaSetup() {
    showLoading(true);

    enrollMFA()
        .then(result => {
            showLoading(false);
            mfaEnrollmentData = result;

            if (result.qrCodeUrl) {
                // Clear previous QR code if exists
                const qrContainer = document.getElementById('mfaQrCode');
                qrContainer.innerHTML = '';

                // Generate QR code using QRCode.js library
                qrCodeInstance = new QRCode(qrContainer, {
                    text: result.qrCodeUrl,
                    width: 250,
                    height: 250,
                    colorDark: '#000000',
                    colorLight: '#ffffff',
                    correctLevel: QRCode.CorrectLevel.H
                });

                // Show modal with QR code
                document.getElementById('mfaSecretCode').textContent = result.secretCode;
                document.getElementById('mfaVerificationCode').value = '';
                document.getElementById('mfaSetupModal').style.display = 'flex';
            }
        })
        .catch(error => {
            showLoading(false);
            showNotification(error.message, 'error');
        });
}

function closeMfaSetupModal() {
    document.getElementById('mfaSetupModal').style.display = 'none';
    mfaEnrollmentData = null;
    qrCodeInstance = null;
}

function copySecretCode() {
    const secretCode = document.getElementById('mfaSecretCode').textContent;
    navigator.clipboard.writeText(secretCode).then(() => {
        showNotification('Secret code copied to clipboard!', 'success');
    }).catch(() => {
        showNotification('Failed to copy code', 'error');
    });
}

async function submitMfaVerification(event) {
    event.preventDefault();

    const code = document.getElementById('mfaVerificationCode').value;

    if (!code || code.length !== 6) {
        showNotification('Please enter a valid 6-digit code', 'error');
        return;
    }

    showLoading(true);

    try {
        await verifyMFAEnrollment(code);
        closeMfaSetupModal();
        // Refresh user data from Cognito
        const freshUserData = await getCurrentUser();
        currentUser = freshUserData;
        populateDashboard();
        showNotification('MFA enabled successfully!', 'success');
    } catch (error) {
        showNotification(error.message, 'error');
    } finally {
        showLoading(false);
    }
}

// Disable MFA Confirmation Modal Functions
function showDisableMfaConfirmation() {
    document.getElementById('disableMfaModal').style.display = 'flex';
}

function closeDisableMfaModal() {
    document.getElementById('disableMfaModal').style.display = 'none';
}

async function confirmDisableMfa() {
    showLoading(true);

    try {
        await disableMFA();
        closeDisableMfaModal();
        // Refresh user data from Cognito
        const freshUserData = await getCurrentUser();
        currentUser = freshUserData;
        populateDashboard();
        showNotification('MFA disabled successfully', 'success');
    } catch (error) {
        showNotification(error.message || 'Failed to disable MFA', 'error');
    } finally {
        showLoading(false);
    }
}

// FIDO Setup
async function showFidoSetup() {
    showLoading(true);

    try {
        await fidoRegister();
        // Refresh user data from Cognito to get updated passkey count
        const freshUserData = await getCurrentUser();
        currentUser = freshUserData;
        populateDashboard();
        showNotification('Passkey registered successfully!', 'success');
    } catch (error) {
        showNotification(error.message || 'Failed to register passkey', 'error');
    } finally {
        showLoading(false);
    }
}

// Change Password Modal Functions
function changePassword() {
    const modal = document.getElementById('changePasswordModal');
    modal.style.display = 'flex';
    // Reset form
    document.getElementById('changePasswordForm').reset();
    // Reset validation indicators
    document.querySelectorAll('.requirement').forEach(req => {
        req.classList.remove('met');
    });
    document.getElementById('password-match').style.display = 'none';
}

function closeChangePasswordModal() {
    const modal = document.getElementById('changePasswordModal');
    modal.style.display = 'none';
}

// Password Validation
function validatePasswordStrength() {
    const password = document.getElementById('newPassword').value;

    // Check each requirement
    const requirements = {
        length: password.length >= 12,
        uppercase: /[A-Z]/.test(password),
        lowercase: /[a-z]/.test(password),
        number: /[0-9]/.test(password),
        symbol: /[^A-Za-z0-9]/.test(password)
    };

    // Update UI for each requirement
    document.getElementById('req-length').classList.toggle('met', requirements.length);
    document.getElementById('req-uppercase').classList.toggle('met', requirements.uppercase);
    document.getElementById('req-lowercase').classList.toggle('met', requirements.lowercase);
    document.getElementById('req-number').classList.toggle('met', requirements.number);
    document.getElementById('req-symbol').classList.toggle('met', requirements.symbol);

    // Update input validation class
    const input = document.getElementById('newPassword');
    const allMet = Object.values(requirements).every(req => req);
    input.classList.toggle('valid', allMet);
    input.classList.toggle('invalid', password.length > 0 && !allMet);

    // Also check password match if confirm field has value
    validatePasswordMatch();

    return allMet;
}

function validatePasswordMatch() {
    const newPassword = document.getElementById('newPassword').value;
    const confirmPassword = document.getElementById('confirmPassword').value;
    const matchIndicator = document.getElementById('password-match');

    if (confirmPassword.length === 0) {
        matchIndicator.style.display = 'none';
        return true;
    }

    const matches = newPassword === confirmPassword;
    matchIndicator.style.display = 'block';
    matchIndicator.textContent = matches ? '✓ Passwords match' : '✗ Passwords do not match';
    matchIndicator.classList.toggle('met', matches);

    const confirmInput = document.getElementById('confirmPassword');
    confirmInput.classList.toggle('valid', matches);
    confirmInput.classList.toggle('invalid', !matches);

    return matches;
}

// Submit Password Change
async function submitPasswordChange(event) {
    event.preventDefault();

    const currentPassword = document.getElementById('currentPassword').value;
    const newPassword = document.getElementById('newPassword').value;
    const confirmPassword = document.getElementById('confirmPassword').value;

    // Validate password strength
    if (!validatePasswordStrength()) {
        showNotification('Please meet all password requirements', 'error');
        return;
    }

    // Validate password match
    if (newPassword !== confirmPassword) {
        showNotification('Passwords do not match', 'error');
        return;
    }

    try {
        showLoading(true);

        // Get current Cognito user
        const cognitoUser = userPool.getCurrentUser();

        if (!cognitoUser) {
            throw new Error('No user session found');
        }

        // Change password using Cognito SDK
        await new Promise((resolve, reject) => {
            cognitoUser.getSession((err, session) => {
                if (err) {
                    reject(err);
                    return;
                }

                cognitoUser.changePassword(currentPassword, newPassword, (err, result) => {
                    if (err) {
                        reject(err);
                        return;
                    }
                    resolve(result);
                });
            });
        });

        showLoading(false);
        closeChangePasswordModal();
        showNotification('Password changed successfully!', 'success');

    } catch (error) {
        showLoading(false);
        console.error('Password change error:', error);

        let errorMessage = 'Failed to change password';
        if (error.code === 'NotAuthorizedException') {
            errorMessage = 'Current password is incorrect';
        } else if (error.code === 'InvalidPasswordException') {
            errorMessage = 'New password does not meet requirements';
        } else if (error.message) {
            errorMessage = error.message;
        }

        showNotification(errorMessage, 'error');
    }
}

// UI Utilities
function showLoading(show) {
    document.getElementById('loadingOverlay').style.display = show ? 'flex' : 'none';
}

function showNotification(message, type = 'success') {
    const notification = document.getElementById('notification');
    notification.textContent = message;
    notification.className = `notification ${type}`;
    notification.style.display = 'block';
    
    setTimeout(() => {
        notification.style.display = 'none';
    }, 5000);
}
