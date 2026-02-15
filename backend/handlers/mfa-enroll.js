const {
  Logger,
  successResponse,
  errorResponse,
  getUserFromAuth,
  getSecrets,
  cognitoClient,
} = require('../utils/common');
const {
  AssociateSoftwareTokenCommand,
  VerifySoftwareTokenCommand,
  AdminSetUserMFAPreferenceCommand,
} = require('@aws-sdk/client-cognito-identity-provider');
const { sendMFAEnabledEmail } = require('../utils/notifications');

const logger = new Logger({ function: 'mfa-enroll' });

exports.handler = async (event) => {
  logger.info('MFA enrollment endpoint invoked');
  
  try {
    const user = getUserFromAuth(event);
    if (!user) {
      return errorResponse('Unauthorized', 401, 'UNAUTHORIZED');
    }
    
    const body = JSON.parse(event.body || '{}');
    const { action, method, code } = body;
    
    if (action === 'init') {
      return await initMFAEnrollment(event, user, method);
    } else if (action === 'verify') {
      return await verifyMFAEnrollment(event, user, method, code);
    } else {
      return errorResponse('Invalid action', 400, 'INVALID_ACTION');
    }
  } catch (error) {
    logger.error('MFA enrollment failed', {
      error: error.message,
      stack: error.stack,
    });
    
    return errorResponse(
      error.message || 'Failed to enroll MFA',
      500,
      'MFA_ENROLLMENT_ERROR'
    );
  }
};

async function initMFAEnrollment(event, user, method) {
  logger.info('Initializing MFA enrollment', {
    userId: user.userId,
    method,
  });

  try {
    if (method === 'TOTP') {
      // Get access token from request body (not from Authorization header which contains ID token)
      const body = JSON.parse(event.body || '{}');
      const accessToken = body.accessToken;

      if (!accessToken) {
        return errorResponse('Access token required', 400, 'ACCESS_TOKEN_REQUIRED');
      }

      // Associate software token
      const associateCommand = new AssociateSoftwareTokenCommand({
        AccessToken: accessToken,
      });
      
      const response = await cognitoClient.send(associateCommand);
      
      // Generate QR code data for authenticator app
      const otpauthUrl = `otpauth://totp/CIAM Demo:${user.email}?secret=${response.SecretCode}&issuer=CIAM%20Demo`;
      
      logger.info('TOTP enrollment initialized', {
        userId: user.userId,
      });
      
      return successResponse({
        method: 'TOTP',
        secretCode: response.SecretCode,
        qrCodeUrl: otpauthUrl,
        message: 'Scan QR code with authenticator app and verify with code',
      });
    } else if (method === 'SMS') {
      // SMS MFA is automatically enabled when phone number is verified
      return successResponse({
        method: 'SMS',
        message: 'SMS MFA can be enabled after phone number verification',
      });
    } else {
      return errorResponse('Invalid MFA method', 400, 'INVALID_MFA_METHOD');
    }
  } catch (error) {
    logger.error('Failed to initialize MFA enrollment', {
      error: error.message,
      userId: user.userId,
    });
    throw error;
  }
}

async function verifyMFAEnrollment(event, user, method, code) {
  logger.info('Verifying MFA enrollment', {
    userId: user.userId,
    method,
  });

  try {
    if (!code) {
      return errorResponse('Verification code required', 400, 'CODE_REQUIRED');
    }

    // Get access token from request body (not from Authorization header which contains ID token)
    const body = JSON.parse(event.body || '{}');
    const accessToken = body.accessToken;

    if (!accessToken) {
      return errorResponse('Access token required', 400, 'ACCESS_TOKEN_REQUIRED');
    }

    if (method === 'TOTP') {
      // Verify software token
      const verifyCommand = new VerifySoftwareTokenCommand({
        AccessToken: accessToken,
        UserCode: code,
      });
      
      await cognitoClient.send(verifyCommand);
      
      // Set MFA preference
      const setPreferenceCommand = new AdminSetUserMFAPreferenceCommand({
        UserPoolId: (await getSecrets()).COGNITO_USER_POOL_ID,
        Username: user.userId,
        SoftwareTokenMfaSettings: {
          Enabled: true,
          PreferredMfa: true,
        },
      });
      
      await cognitoClient.send(setPreferenceCommand);
      
      // Send confirmation email
      try {
        await sendMFAEnabledEmail(user.email, user.name);
      } catch (emailError) {
        logger.error('Failed to send MFA enabled email', {
          error: emailError.message,
        });
      }
      
      logger.info('TOTP MFA enrolled successfully', {
        userId: user.userId,
      });
      
      return successResponse({
        message: 'MFA enrolled successfully',
        method: 'TOTP',
        enabled: true,
      });
    } else {
      return errorResponse('Invalid MFA method', 400, 'INVALID_MFA_METHOD');
    }
  } catch (error) {
    logger.error('Failed to verify MFA enrollment', {
      error: error.message,
      userId: user.userId,
    });
    
    if (error.name === 'CodeMismatchException') {
      return errorResponse('Invalid verification code', 400, 'INVALID_CODE');
    }
    
    throw error;
  }
}
