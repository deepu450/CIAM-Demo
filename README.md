# CIAM Demo - Enterprise Identity & Access Management

A production-ready Customer Identity and Access Management (CIAM) solution showcasing advanced authentication features including passwordless authentication with FIDO2 WebAuthn passkeys, MFA, and comprehensive security controls.

## 🎯 Features

### Core Authentication
- **User Registration & Login** - Email/password authentication with Cognito
- **Email Verification** - Automated email verification workflow
- **Password Reset** - Secure password recovery flow
- **Session Management** - JWT tokens with automatic refresh

### Advanced Security Features
- **Passwordless Authentication** - FIDO2 WebAuthn passkeys support
- **Multi-Factor Authentication (MFA)** - TOTP authenticator support
- **Adaptive Authentication** - Risk-based authentication with device tracking
- **Account Recovery** - Multiple recovery options
- **Brute Force Protection** - Rate limiting and account lockout

### CIAM Capabilities
- **Lambda Triggers** - Custom authentication flows and business logic
  - Pre-signup validation
  - Post-confirmation welcome emails
  - Custom message templates
  - Define/Create/Verify Auth Challenge (for passwordless)
  - Pre/Post authentication logging
- **User Profile Management** - Custom attributes and preferences
- **Audit Logging** - CloudWatch logs for compliance
- **Email Notifications** - SES integration

## 🏗️ Architecture

```
┌─────────────────┐
│   CloudFront    │ ← Custom Domain (manideepkalusani.com)
│   + ACM Cert    │
└────────┬────────┘
         │
┌────────▼────────┐
│   S3 Bucket     │ ← Static Website Hosting
│   (Frontend)    │
└─────────────────┘

┌─────────────────┐
│  API Gateway    │ ← REST API
└────────┬────────┘
         │
┌────────▼────────┐
│  Lambda Funcs   │ ← Node.js Functions
│  - Auth APIs    │
│  - FIDO APIs    │
│  - MFA APIs     │
└────────┬────────┘
         │
┌────────▼────────┐
│ Cognito Pool    │ ← User Authentication
│  + Lambda       │    - Pre-signup
│    Triggers     │    - Post-confirmation
│                 │    - Custom message
│                 │    - Auth challenge
└─────────────────┘

┌─────────────────┐
│ Secrets Manager │ ← Environment Variables
│  - API Keys     │
│  - Config       │
└─────────────────┘

┌─────────────────┐
│   CloudWatch    │ ← Logging & Monitoring
└─────────────────┘

┌─────────────────┐
│       SES       │ ← Email Notifications
└─────────────────┘
```

## 📁 Project Structure

```
CIAM Demo/
├── backend/                      # Serverless backend
│   ├── handlers/                # API Lambda function handlers
│   │   ├── health.js           # Health check endpoint
│   │   ├── fido-register.js    # FIDO2 registration
│   │   ├── fido-authenticate.js # FIDO2 authentication
│   │   ├── mfa-enroll.js       # MFA enrollment
│   │   └── mfa-verify.js       # MFA verification
│   ├── cognito-triggers/        # Cognito Lambda triggers
│   │   ├── pre-signup.js
│   │   ├── post-confirmation.js
│   │   ├── pre-authentication.js
│   │   ├── post-authentication.js
│   │   ├── custom-message.js
│   │   ├── define-auth-challenge.js
│   │   ├── create-auth-challenge.js
│   │   └── verify-auth-challenge-response.js
│   ├── utils/                   # Shared utilities
│   │   ├── common.js           # AWS clients & helpers
│   │   └── notifications.js    # Email/SMS services
│   ├── serverless.yml          # Serverless Framework config
│   ├── package.json
│   └── .env.example
├── frontend/                    # Static web application
│   ├── index.html              # Main HTML page
│   ├── styles.css              # Application styles
│   ├── app.js                  # Main app logic
│   ├── auth.js                 # Authentication module
│   ├── fido.js                 # FIDO2 WebAuthn module
│   ├── mfa.js                  # MFA module
│   └── profile.js              # User profile module
├── deployment/                  # Deployment scripts
│   ├── deploy.sh               # Deployment shell script
│   └── deploy.yml              # GitHub Actions workflow
├── docs/                       # Documentation
│   ├── AWS_SETUP_INSTRUCTIONS.md
│   ├── CLOUDFRONT_SETUP.md    # CloudFront & Route 53 setup
│   ├── PROJECT_SUMMARY.md
│   ├── QUICKSTART.md
│   ├── SETUP.md
│   ├── SETUP_CHECKLIST.md
│   └── SIMPLIFIED_SETUP.md
├── config.example.js           # Configuration template
└── README.md
```

## 🚀 Quick Start

### Prerequisites
- Node.js 18.x or later
- AWS CLI configured with credentials
- Serverless Framework: `npm install -g serverless`
- Domain registered in Route53 (manideepkalusani.com)

### 1. Clone and Install

```bash
git clone https://github.com/yourusername/ciam-demo-project.git
cd ciam-demo-project
cd backend && npm install
# Frontend is static - no dependencies to install
```

### 2. Configure AWS Secrets

Create secrets in AWS Secrets Manager:

```bash
aws secretsmanager create-secret \
  --name ciam-demo/prod \
  --secret-string '{
    "COGNITO_USER_POOL_ID": "your-pool-id",
    "COGNITO_CLIENT_ID": "your-client-id",
    "SES_EMAIL_FROM": "noreply@manideepkalusani.com",
    "DOMAIN_NAME": "manideepkalusani.com",
    "ACM_CERTIFICATE_ARN": "your-certificate-arn"
  }'
```

### 3. Deploy Backend

```bash
cd backend
npm run deploy          # Deploys to dev stage
npm run deploy:prod     # Deploys to production
```

### 4. Deploy Frontend

The frontend is a static website (HTML/CSS/JS) - just upload to S3:

```bash
# Upload to S3
aws s3 sync frontend/ s3://ciam-demo-frontend --delete

# If using CloudFront, invalidate cache
aws cloudfront create-invalidation \
  --distribution-id YOUR_DISTRIBUTION_ID \
  --paths "/*"
```

### 5. Setup CloudFront (Optional - Recommended for Production)

For custom domain with HTTPS (required for FIDO2):

```bash
# See detailed guide
cat docs/CLOUDFRONT_SETUP.md
```

**Quick setup**:
1. Request ACM certificate in us-east-1
2. Create CloudFront distribution pointing to S3 bucket
3. Update Route 53 A record to point to CloudFront
4. Add distribution ID to AWS Secrets Manager:
   ```bash
   aws secretsmanager update-secret \
     --secret-id ciam-demo/prod \
     --secret-string '{"CLOUDFRONT_DISTRIBUTION_ID": "E1234567890ABC", ...}'
   ```

## 🔐 Security Configuration

### IAM Role Permissions Required

The Lambda execution role needs these permissions:
- `cognito-idp:*` - Cognito operations
- `secretsmanager:GetSecretValue` - Read secrets
- `logs:CreateLogGroup/CreateLogStream/PutLogEvents` - CloudWatch logs
- `ses:SendEmail` - Email sending
- `s3:GetObject/PutObject` - S3 operations (if needed)

### Secrets Manager Variables

Store these in AWS Secrets Manager (`ciam-demo/prod`):
```json
{
  "COGNITO_USER_POOL_ID": "us-east-1_xxxxx",
  "COGNITO_CLIENT_ID": "xxxxxxxxxxxxx",
  "COGNITO_USER_POOL_ARN": "arn:aws:cognito-idp:...",
  "SES_EMAIL_FROM": "noreply@manideepkalusani.com",
  "SES_REGION": "us-east-1",
  "DOMAIN_NAME": "manideepkalusani.com",
  "ACM_CERTIFICATE_ARN": "arn:aws:acm:...",
  "FIDO_RP_ID": "manideepkalusani.com",
  "FIDO_RP_NAME": "CIAM Demo",
  "LOG_LEVEL": "info"
}
```

## 📊 Key Features Demonstrated

### 1. Passwordless Authentication (FIDO2)
- WebAuthn/FIDO2 passkey registration
- Biometric authentication support
- Device credential management
- Challenge-response authentication flow

### 2. Multi-Factor Authentication
- TOTP authenticator apps (Google Authenticator, Authy)
- Backup codes
- MFA preference management

### 3. Lambda Triggers Implementation
- **Pre-signup**: Email domain validation, custom attribute population
- **Post-confirmation**: Welcome email, user onboarding
- **Custom message**: Branded email templates
- **Define Auth Challenge**: Passwordless flow initiation
- **Create Auth Challenge**: FIDO challenge generation
- **Verify Auth Challenge**: Passkey verification
- **Pre-authentication**: Risk assessment, device tracking
- **Post-authentication**: Login analytics, session logging

### 4. Security Best Practices
- Password policies (complexity, history, expiration)
- Account recovery mechanisms
- Session timeout configuration
- CORS policies
- Security headers (CSP, HSTS, X-Frame-Options)
- Rate limiting and throttling
- Audit logging

## 🧪 Testing

```bash
# Backend tests
cd backend
npm test

# Frontend tests
cd frontend
npm test

# E2E tests
npm run test:e2e
```

## 📈 Monitoring & Observability

### CloudWatch Logs
- All Lambda functions log to CloudWatch
- Log groups: `/aws/lambda/ciam-demo-{function-name}`
- Retention: 30 days (configurable)

### Metrics & Alarms
- Failed login attempts
- MFA enrollment rates
- Passwordless adoption
- API latency
- Error rates

### Dashboard
Custom CloudWatch dashboard available at:
```
https://console.aws.amazon.com/cloudwatch/dashboard/ciam-demo
```

## 💰 Cost Optimization

Estimated monthly costs (assuming 10,000 users, 100,000 requests):
- **Cognito**: ~$275 (50,000 MAUs @ $0.0055 per MAU)
- **Lambda**: ~$5 (100,000 requests, 128MB, 1s avg)
- **API Gateway**: ~$0.35 (100,000 requests)
- **CloudFront**: ~$1 (1GB transfer)
- **S3**: ~$0.50 (storage + requests)
- **Secrets Manager**: ~$0.40 (1 secret)
- **CloudWatch**: ~$5 (logs + metrics)
- **Total**: ~$287/month

Free tier covers first 50,000 MAUs, so initial costs are minimal.

## 🔄 CI/CD Pipeline

GitHub Actions workflow automatically:
1. Runs tests on PR
2. Deploys to dev on merge to `develop`
3. Deploys to prod on merge to `main`
4. Invalidates CloudFront cache
5. Sends deployment notifications

## 📚 Additional Resources

- [Cognito User Pool Documentation](https://docs.aws.amazon.com/cognito/latest/developerguide/cognito-user-identity-pools.html)
- [WebAuthn Guide](https://webauthn.guide/)
- [Serverless Framework Docs](https://www.serverless.com/framework/docs)
- [CIAM Best Practices](https://auth0.com/blog/ciam-what-it-is-and-why-you-need-it/)

## 🤝 Contributing

This is a demo project for interview purposes. Feel free to fork and modify for your own use cases.

## 📝 License

MIT License - feel free to use this project as a reference or starting point for your CIAM implementations.

## 👤 Author

**Mani Kalusani**
- GitHub: [@mani-username](https://github.com/mani-username)
- LinkedIn: [Mani Kalusani](https://linkedin.com/in/mani-kalusani)
- Website: [manideepkalusani.com](https://manideepkalusani.com)

---

**Note**: This project demonstrates enterprise-grade CIAM capabilities suitable for production use. All security best practices and AWS Well-Architected Framework principles are followed.
