// API Configuration
window.CONFIG = {
  // Using custom domain
  // Direct API Gateway URL: https://vj0f2rcnn4.execute-api.us-east-1.amazonaws.com/dev
  apiEndpoint: 'https://api-dev.manideepkalusani.com',

  // Cognito Configuration (from your .env file)
  userPoolId: 'us-east-1_pebB4bnVD',
  userPoolClientId: 'jl4e1p1vlf1c8kic4nr7l7bhe',
  region: 'us-east-1',

  // Cognito Hosted UI Domain (if using)
  cognitoDomain: 'ciam-demo.auth.us-east-1.amazoncognito.com',

  // OAuth Redirect URLs
  callbackUrl: window.location.origin + '/',
  signoutUrl: window.location.origin + '/',

  // FIDO2/WebAuthn Configuration
  fidoRpId: window.location.hostname === 'localhost' ? 'localhost' : 'manideepkalusani.com',
  fidoRpName: 'CIAM Demo - Mani Kalusani',

  // API Endpoints (built from base URL)
  endpoints: {
    health: '/health',
    fidoRegister: '/auth/fido/register',
    fidoAuthenticate: '/auth/fido/authenticate',
    mfaEnroll: '/auth/mfa/enroll',
    mfaVerify: '/auth/mfa/verify'
  }
};
