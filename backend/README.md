# CIAM Demo Backend

A serverless authentication platform built on AWS, showcasing modern Customer Identity and Access Management (CIAM) patterns. This project demonstrates passwordless authentication, multi-factor authentication, and secure user management using AWS Cognito and Lambda.

## What This Project Does

This backend handles everything related to user authentication and identity management. Instead of relying on traditional passwords, it supports modern authentication methods like passkeys (FIDO2/WebAuthn) and TOTP-based MFA. All sensitive configuration is securely stored in AWS Secrets Manager.

## Project Structure

```
backend/
├── handlers/           # API endpoint handlers
├── cognito-triggers/   # Cognito Lambda triggers
├── utils/              # Shared utilities
├── serverless.yml      # Infrastructure definition
└── .env                # Environment configuration
```

## API Handlers

These are the Lambda functions that power the REST API endpoints.

### health.js
A simple health check endpoint that returns the API status. Useful for monitoring and load balancer health checks.

### fido-register.js
Handles passkey registration for passwordless authentication. When a user wants to set up a passkey, this endpoint:
- Generates WebAuthn registration options with a cryptographic challenge
- Verifies the credential response from the user's authenticator
- Stores the credential in the user's Cognito profile
- Also handles passkey deletion when users want to remove their passkeys

### fido-authenticate.js
Handles passwordless login using passkeys. This works with Cognito's custom authentication flow:
- Initiates the CUSTOM_AUTH flow and returns a challenge
- Verifies the passkey assertion and returns real Cognito tokens on success
- No password needed - the passkey proves the user's identity

### mfa-enroll.js
Lets users set up TOTP-based multi-factor authentication. It:
- Generates a secret key and QR code URL for authenticator apps
- Verifies the TOTP code to confirm setup
- Enables MFA on the user's Cognito account

### mfa-verify.js
Verifies MFA codes during login when MFA is required.

### mfa-disable.js
Allows users to turn off MFA on their account. Sends a notification email to alert the user about the security change.

### user-profile.js
Returns the authenticated user's profile information, including their MFA status, email verification status, and account details.

## Cognito Triggers

These Lambda functions hook into Cognito's authentication lifecycle. They're automatically invoked by Cognito at specific points during signup, login, and other auth events.

### pre-signup.js
Runs before a new user is created. It:
- Validates the email format
- Ensures first and last names are provided
- Formats phone numbers to include the country code
- Auto-confirms users from specific domains (useful for testing)

### post-confirmation.js
Runs after a user confirms their email. It sends a welcome email to new users. Even if the email fails, the user's confirmation isn't affected.

### pre-authentication.js
Runs before every login attempt. It:
- Logs authentication attempts for security auditing
- Calculates a basic risk score
- Could be extended to block suspicious login attempts

### post-authentication.js
Runs after a successful login. It:
- Updates the user's last login timestamp
- Increments their login count
- Logs the successful authentication

### custom-message.js
Customizes the emails and SMS messages that Cognito sends. This includes:
- Email verification codes
- Password reset codes
- MFA codes
- Admin-created user welcome messages

All messages use branded HTML templates instead of Cognito's default plain text.

### define-auth-challenge.js
Controls the custom authentication flow for passwordless login. It decides:
- What challenge to present (FIDO or OTP)
- Whether to issue tokens after a successful challenge
- Whether to fail authentication after too many attempts

### create-auth-challenge.js
Generates the actual authentication challenge. For passkey login, it:
- Creates a cryptographic challenge
- Retrieves the user's registered credentials
- Sends the challenge parameters to the client

For users without passkeys, it falls back to email OTP.

### verify-auth-challenge-response.js
Verifies the user's response to the authentication challenge. For passkeys, it:
- Parses the authenticator assertion
- Verifies the challenge matches
- Checks the origin and credential ID
- Returns success if everything checks out

## Utilities

### common.js
Shared utilities used across all handlers:
- AWS SDK clients (Cognito, SES, Secrets Manager)
- Secret fetching with caching
- Standardized API response helpers
- JWT parsing and user extraction
- Logging utilities
- Input validation and sanitization

### notifications.js
Email functionality using AWS SES:
- Branded HTML email templates
- Welcome, verification, password reset, and MFA notification emails
- Consistent styling across all communications

## Configuration

The app uses a single `.env` file that references AWS Secrets Manager for all sensitive values:

```env
AWS_REGION=us-east-1
SECRETS_ARN=arn:aws:secretsmanager:...
LAMBDA_EXECUTION_ROLE_ARN=arn:aws:iam:...
COGNITO_USER_POOL_ARN=arn:aws:cognito-idp:...
LOG_LEVEL=info
```

The actual secrets (Cognito IDs, SES configuration, domain settings) are stored in Secrets Manager and fetched at runtime. This keeps sensitive values out of the codebase.

## Deployment

```bash
# Deploy to dev
npm run deploy

# Deploy to production
npm run deploy:prod

# Remove deployment
npm run remove
```

## How Authentication Works

### Password + MFA Flow
1. User logs in with email/password through Cognito
2. If MFA is enabled, Cognito challenges for TOTP code
3. User provides code from authenticator app
4. Cognito issues tokens

### Passkey (Passwordless) Flow
1. User clicks "Sign in with Passkey"
2. Backend initiates CUSTOM_AUTH flow with Cognito
3. `define-auth-challenge` says "issue a FIDO challenge"
4. `create-auth-challenge` generates the challenge
5. User authenticates with their passkey (Face ID, Touch ID, etc.)
6. Backend sends assertion to Cognito
7. `verify-auth-challenge-response` validates the assertion
8. `define-auth-challenge` says "issue tokens"
9. Cognito returns access, ID, and refresh tokens

## Security Considerations

- All secrets are stored in AWS Secrets Manager, not in code
- FIDO2/WebAuthn provides phishing-resistant authentication
- Origin validation prevents credential theft
- Structured logging for security auditing
- Rate limiting considerations in pre-authentication
- Email notifications for security-sensitive actions (MFA changes)

---

Built by Mani Kalusani
