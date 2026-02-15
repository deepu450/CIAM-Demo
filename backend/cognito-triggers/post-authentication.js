const { Logger, extractUserInfo } = require('../utils/common');
const { AdminUpdateUserAttributesCommand } = require('@aws-sdk/client-cognito-identity-provider');
const { cognitoClient, getSecrets } = require('../utils/common');

const logger = new Logger({ trigger: 'post-authentication' });

exports.handler = async (event) => {
  logger.info('Post-authentication trigger invoked', {
    triggerSource: event.triggerSource,
    username: event.userName,
    clientId: event.callerContext?.clientId,
  });
  
  try {
    const userInfo = extractUserInfo(event);
    const { email, userId } = userInfo;
    const newDeviceUsed = event.request?.newDeviceUsed || false;
    
    // Log successful authentication
    logger.info('User authenticated successfully', {
      userId,
      email,
      timestamp: new Date().toISOString(),
      clientId: event.callerContext?.clientId,
      newDeviceUsed,
      triggerSource: event.triggerSource,
    });
    
    // Update last login timestamp
    try {
      const secrets = await getSecrets();
      const userPoolId = secrets.COGNITO_USER_POOL_ID;
      
      const updateParams = {
        UserPoolId: userPoolId,
        Username: event.userName,
        UserAttributes: [
          {
            Name: 'custom:last_login',
            Value: new Date().toISOString(),
          },
          {
            Name: 'custom:login_count',
            Value: String((parseInt(event.request.userAttributes['custom:login_count'] || '0') + 1)),
          },
        ],
      };
      
      await cognitoClient.send(new AdminUpdateUserAttributesCommand(updateParams));
      
      logger.info('User attributes updated', {
        userId,
        lastLogin: updateParams.UserAttributes[0].Value,
      });
    } catch (updateError) {
      // Log error but don't fail authentication
      logger.error('Failed to update user attributes', {
        error: updateError.message,
        userId,
      });
    }
    
    // Send login notification for new device (optional)
    if (newDeviceUsed) {
      logger.info('New device used for login', {
        userId,
        email,
      });
      
      // You can send an email notification here
      // await sendLoginNotification(email, userInfo.name, {
      //   device: 'New Device',
      //   timestamp: new Date().toISOString(),
      // });
    }
    
    // Analytics and metrics
    // In production, you might:
    // - Send metrics to CloudWatch
    // - Update user activity in DynamoDB
    // - Trigger analytics events
    // - Update session tracking
    
    logger.info('Post-authentication processing completed', {
      userId,
      email,
    });
    
    return event;
  } catch (error) {
    logger.error('Post-authentication processing failed', {
      error: error.message,
      stack: error.stack,
    });
    
    // Don't throw error - authentication already succeeded
    // Just log and return the event
    return event;
  }
};
