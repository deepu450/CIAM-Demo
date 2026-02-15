const { SecretsManagerClient, GetSecretValueCommand } = require('@aws-sdk/client-secrets-manager');
const { CognitoIdentityProviderClient } = require('@aws-sdk/client-cognito-identity-provider');
const { SESClient } = require('@aws-sdk/client-ses');

// Initialize AWS clients
const secretsClient = new SecretsManagerClient({ region: process.env.REGION });
const cognitoClient = new CognitoIdentityProviderClient({ region: process.env.REGION });
const sesClient = new SESClient({ region: process.env.REGION });

// Cache for secrets to avoid repeated calls
let secretsCache = null;
let secretsCacheTime = null;
const CACHE_TTL = 5 * 60 * 1000; // 5 minutes

async function getSecrets() {
  // Helper function to create fallback config from environment variables
  const getEnvFallback = () => ({
    SES_EMAIL_FROM: process.env.SES_EMAIL_FROM,
    SES_REGION: process.env.SES_REGION || process.env.AWS_REGION,
    COGNITO_USER_POOL_ID: process.env.COGNITO_USER_POOL_ID,
    COGNITO_CLIENT_ID: process.env.COGNITO_CLIENT_ID,
    COGNITO_USER_POOL_ARN: process.env.COGNITO_USER_POOL_ARN,
    S3_BUCKET_NAME: process.env.S3_BUCKET_NAME,
    DOMAIN_NAME: process.env.DOMAIN_NAME,
    FIDO_RP_ID: process.env.FIDO_RP_ID,
    FIDO_RP_NAME: process.env.FIDO_RP_NAME,
  });

  // If SECRETS_ARN is not configured, return environment variables
  if (!process.env.SECRETS_ARN) {
    console.log('SECRETS_ARN not configured, using environment variables');
    return getEnvFallback();
  }

  const now = Date.now();

  // Return cached secrets if still valid
  if (secretsCache && secretsCacheTime && (now - secretsCacheTime) < CACHE_TTL) {
    return secretsCache;
  }

  try {
    const command = new GetSecretValueCommand({
      SecretId: process.env.SECRETS_ARN,
    });

    const response = await secretsClient.send(command);
    const secrets = JSON.parse(response.SecretString);

    // Update cache
    secretsCache = secrets;
    secretsCacheTime = now;

    return secrets;
  } catch (error) {
    console.error('Error fetching secrets:', error);
    // Fall back to environment variables on error
    console.log('Falling back to environment variables');
    return getEnvFallback();
  }
}

function createResponse(statusCode, body, headers = {}) {
  return {
    statusCode,
    headers: {
      'Content-Type': 'application/json',
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Credentials': true,
      ...headers,
    },
    body: JSON.stringify(body),
  };
}

function successResponse(data, statusCode = 200) {
  return createResponse(statusCode, {
    success: true,
    data,
  });
}

function errorResponse(message, statusCode = 500, errorCode = 'INTERNAL_ERROR') {
  return createResponse(statusCode, {
    success: false,
    error: {
      code: errorCode,
      message,
    },
  });
}

class Logger {
  constructor(context) {
    this.context = context || {};
    this.level = process.env.LOG_LEVEL || 'info';
  }
  
  log(level, message, data = {}) {
    const logEntry = {
      timestamp: new Date().toISOString(),
      level,
      message,
      context: this.context,
      ...data,
    };
    
    console.log(JSON.stringify(logEntry));
  }
  
  info(message, data) {
    this.log('info', message, data);
  }
  
  warn(message, data) {
    this.log('warn', message, data);
  }
  
  error(message, data) {
    this.log('error', message, data);
  }
  
  debug(message, data) {
    if (this.level === 'debug') {
      this.log('debug', message, data);
    }
  }
}

function extractUserInfo(event) {
  const userAttributes = event.request?.userAttributes || {};
  return {
    userId: event.userName,
    email: userAttributes.email,
    name: userAttributes.name,
    phoneNumber: userAttributes.phone_number,
  };
}

function isValidEmail(email) {
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  return emailRegex.test(email);
}

function sanitizeInput(input) {
  if (typeof input !== 'string') return input;
  return input.trim().replace(/[<>]/g, '');
}

function generateCode(length = 6) {
  const digits = '0123456789';
  let code = '';
  for (let i = 0; i < length; i++) {
    code += digits[Math.floor(Math.random() * digits.length)];
  }
  return code;
}

async function hashData(data) {
  const crypto = require('crypto');
  return crypto.createHash('sha256').update(data).digest('hex');
}

function parseJWT(token) {
  try {
    const parts = token.split('.');
    if (parts.length !== 3) {
      throw new Error('Invalid token format');
    }
    const payload = Buffer.from(parts[1], 'base64').toString('utf-8');
    return JSON.parse(payload);
  } catch (error) {
    console.error('Error parsing JWT:', error);
    return null;
  }
}

function getUserFromAuth(event) {
  const authHeader = event.headers?.Authorization || event.headers?.authorization;
  if (!authHeader) return null;

  const token = authHeader.replace('Bearer ', '');
  const claims = parseJWT(token);

  if (!claims) return null;

  return {
    userId: claims.sub,
    email: claims.email,
    username: claims['cognito:username'],
    name: claims.name || claims.given_name || claims.email?.split('@')[0] || 'User',
  };
}

const rateLimitStore = new Map();

function checkRateLimit(key, maxRequests = 10, windowMs = 60000) {
  const now = Date.now();
  const record = rateLimitStore.get(key) || { count: 0, resetTime: now + windowMs };
  
  // Reset if window expired
  if (now > record.resetTime) {
    record.count = 0;
    record.resetTime = now + windowMs;
  }
  
  // Check limit
  if (record.count >= maxRequests) {
    return false;
  }
  
  // Increment counter
  record.count++;
  rateLimitStore.set(key, record);
  
  return true;
}

setInterval(() => {
  const now = Date.now();
  for (const [key, record] of rateLimitStore.entries()) {
    if (now > record.resetTime) {
      rateLimitStore.delete(key);
    }
  }
}, 60000); // Clean up every minute

module.exports = {
  // Clients
  cognitoClient,
  sesClient,

  // Functions
  getSecrets,
  createResponse,
  successResponse,
  errorResponse,
  extractUserInfo,
  isValidEmail,
  sanitizeInput,
  generateCode,
  hashData,
  parseJWT,
  getUserFromAuth,
  checkRateLimit,

  // Classes
  Logger,
};
