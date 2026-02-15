const {
  Logger,
  successResponse,
  errorResponse,
  getUserFromAuth,
  getSecrets,
  cognitoClient,
} = require('../utils/common');
const {
  AdminSetUserMFAPreferenceCommand,
} = require('@aws-sdk/client-cognito-identity-provider');
const { sendMFADisabledEmail } = require('../utils/notifications');

const logger = new Logger({ function: 'mfa-disable' });

exports.handler = async (event) => {
  logger.info('MFA disable endpoint invoked');

  try {
    const user = getUserFromAuth(event);
    if (!user) {
      return errorResponse('Unauthorized', 401, 'UNAUTHORIZED');
    }

    // Disable MFA for user
    const setPreferenceCommand = new AdminSetUserMFAPreferenceCommand({
      UserPoolId: (await getSecrets()).COGNITO_USER_POOL_ID,
      Username: user.userId,
      SoftwareTokenMfaSettings: {
        Enabled: false,
        PreferredMfa: false,
      },
    });

    await cognitoClient.send(setPreferenceCommand);

    // Send notification email
    try {
      await sendMFADisabledEmail(user.email, user.name);
    } catch (emailError) {
      logger.error('Failed to send MFA disabled email', {
        error: emailError.message,
      });
      // Don't fail the request if email fails
    }

    logger.info('MFA disabled successfully', {
      userId: user.userId,
    });

    return successResponse({
      message: 'MFA disabled successfully',
      enabled: false,
    });
  } catch (error) {
    logger.error('MFA disable failed', {
      error: error.message,
      stack: error.stack,
    });

    return errorResponse(
      error.message || 'Failed to disable MFA',
      500,
      'MFA_DISABLE_ERROR'
    );
  }
};
