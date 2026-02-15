const {
  Logger,
  successResponse,
  errorResponse,
  getUserFromAuth,
  getSecrets,
  cognitoClient,
} = require('../utils/common');
const { AdminGetUserCommand } = require('@aws-sdk/client-cognito-identity-provider');

const logger = new Logger({ function: 'profile' });

/**
 * User Profile Endpoint
 * 
 * Returns the authenticated user's profile information
 */
exports.handler = async (event) => {
  logger.info('Profile endpoint invoked');
  
  try {
    // Get authenticated user
    const user = getUserFromAuth(event);
    if (!user) {
      return errorResponse('Unauthorized', 401, 'UNAUTHORIZED');
    }
    
    // Get full user details from Cognito
    const secrets = await getSecrets();
    const userPoolId = secrets.COGNITO_USER_POOL_ID;
    
    const getUserParams = {
      UserPoolId: userPoolId,
      Username: user.userId,
    };
    
    const userResponse = await cognitoClient.send(new AdminGetUserCommand(getUserParams));
    
    // Format user attributes
    const attributes = {};
    userResponse.UserAttributes?.forEach(attr => {
      attributes[attr.Name] = attr.Value;
    });
    
    // Get FIDO credentials count
    let fidoCredentialsCount = 0;
    if (attributes['custom:fido_credentials']) {
      try {
        const credentials = JSON.parse(attributes['custom:fido_credentials']);
        fidoCredentialsCount = credentials.length;
      } catch (e) {
        logger.warn('Failed to parse FIDO credentials', {
          error: e.message,
        });
      }
    }
    
    // Build profile response
    const profile = {
      userId: user.userId,
      username: userResponse.Username,
      email: attributes.email,
      name: attributes.name,
      emailVerified: attributes.email_verified === 'true',
      phoneNumber: attributes.phone_number,
      phoneVerified: attributes.phone_number_verified === 'true',
      mfaEnabled: userResponse.UserMFASettingList?.length > 0,
      mfaMethods: userResponse.UserMFASettingList || [],
      fidoCredentials: fidoCredentialsCount,
      status: userResponse.UserStatus,
      enabled: userResponse.Enabled,
      createdAt: userResponse.UserCreateDate,
      lastModified: userResponse.UserLastModifiedDate,
    };
    
    logger.info('Profile retrieved successfully', {
      userId: user.userId,
    });
    
    return successResponse(profile);
  } catch (error) {
    logger.error('Failed to get profile', {
      error: error.message,
      stack: error.stack,
    });
    
    return errorResponse(
      error.message || 'Failed to get user profile',
      500,
      'PROFILE_ERROR'
    );
  }
};
