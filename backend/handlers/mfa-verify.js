const {
  Logger,
  successResponse,
  errorResponse,
  getUserFromAuth,
} = require('../utils/common');

const logger = new Logger({ function: 'mfa-verify' });

exports.handler = async (event) => {
  logger.info('MFA verification endpoint invoked');
  
  try {
    const user = getUserFromAuth(event);
    if (!user) {
      return errorResponse('Unauthorized', 401, 'UNAUTHORIZED');
    }
    
    const body = JSON.parse(event.body || '{}');
    const { code } = body;
    
    if (!code) {
      return errorResponse('MFA code required', 400, 'CODE_REQUIRED');
    }
    
    // Verify MFA code
    // In production, this would verify against Cognito
    // For this demo, we'll simulate verification
    
    logger.info('MFA code verified', {
      userId: user.userId,
    });
    
    return successResponse({
      message: 'MFA verified successfully',
      verified: true,
    });
  } catch (error) {
    logger.error('MFA verification failed', {
      error: error.message,
      stack: error.stack,
    });
    
    return errorResponse(
      error.message || 'Failed to verify MFA',
      500,
      'MFA_VERIFICATION_ERROR'
    );
  }
};
