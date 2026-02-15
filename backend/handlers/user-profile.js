const {
  Logger,
  successResponse,
  errorResponse,
  getUserFromAuth,
  getSecrets,
  cognitoClient,
} = require('../utils/common');
const {
  AdminGetUserCommand,
} = require('@aws-sdk/client-cognito-identity-provider');

const logger = new Logger({ function: 'user-profile' });

exports.handler = async (event) => {
  logger.info('User profile endpoint invoked');

  try {
    const user = getUserFromAuth(event);
    if (!user) {
      return errorResponse('Unauthorized', 401, 'UNAUTHORIZED');
    }

    // Get detailed user info from Cognito
    const getUserCommand = new AdminGetUserCommand({
      UserPoolId: (await getSecrets()).COGNITO_USER_POOL_ID,
      Username: user.userId,
    });

    const userData = await cognitoClient.send(getUserCommand);

    // Extract user attributes
    const attributes = {};
    userData.UserAttributes.forEach(attr => {
      attributes[attr.Name] = attr.Value;
    });

    // Check MFA status
    const mfaEnabled = userData.UserMFASettingList && userData.UserMFASettingList.length > 0;
    const preferredMfa = userData.PreferredMfaSetting || null;

    logger.info('User profile retrieved', {
      userId: user.userId,
      mfaEnabled,
      preferredMfa,
    });

    return successResponse({
      userId: user.userId,
      email: attributes.email,
      name: attributes.name || attributes.given_name || user.name,
      given_name: attributes.given_name,
      family_name: attributes.family_name,
      phone_number: attributes.phone_number,
      email_verified: attributes.email_verified === 'true',
      phone_number_verified: attributes.phone_number_verified === 'true',
      mfa: {
        enabled: mfaEnabled,
        methods: userData.UserMFASettingList || [],
        preferred: preferredMfa,
      },
      created: userData.UserCreateDate,
      modified: userData.UserLastModifiedDate,
      status: userData.UserStatus,
    });
  } catch (error) {
    logger.error('Failed to get user profile', {
      error: error.message,
      stack: error.stack,
    });

    return errorResponse(
      error.message || 'Failed to get user profile',
      500,
      'USER_PROFILE_ERROR'
    );
  }
};
