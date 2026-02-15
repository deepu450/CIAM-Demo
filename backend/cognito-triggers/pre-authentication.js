const { Logger, extractUserInfo } = require('../utils/common');

const logger = new Logger({ trigger: 'pre-authentication' });

exports.handler = async (event) => {
  logger.info('Pre-authentication trigger invoked', {
    triggerSource: event.triggerSource,
    username: event.userName,
    clientId: event.callerContext?.clientId,
  });
  
  try {
    const userInfo = extractUserInfo(event);
    const { email, userId } = userInfo;
    
    // Log authentication attempt
    logger.info('Authentication attempt', {
      userId,
      email,
      timestamp: new Date().toISOString(),
      clientId: event.callerContext?.clientId,
      userNotFound: event.request?.userNotFound,
    });
    
    // Check if user exists
    if (event.request?.userNotFound) {
      logger.warn('Authentication attempt for non-existent user', {
        username: event.userName,
      });
      // Cognito will handle the error, we just log it
    }
    
    // Risk assessment logic
    // In production, you might:
    // - Check IP against blocklist
    // - Analyze login patterns
    // - Check device fingerprint
    // - Implement rate limiting per user
    // - Check for account lockout
    
    // Example: Simple rate limiting check
    // You would typically use DynamoDB or Redis for distributed rate limiting
    const riskScore = calculateRiskScore(event);
    
    if (riskScore > 0.8) {
      logger.warn('High risk authentication attempt detected', {
        userId,
        email,
        riskScore,
      });
      
      // You can throw an error to block authentication
      // throw new Error('Authentication blocked due to suspicious activity');
      
      // Or let it proceed but log for review
      logger.info('Allowing high-risk authentication with monitoring', {
        userId,
        riskScore,
      });
    }
    
    // Log successful pre-authentication check
    logger.info('Pre-authentication validation passed', {
      userId,
      email,
      riskScore,
    });
    
    return event;
  } catch (error) {
    logger.error('Pre-authentication validation failed', {
      error: error.message,
      stack: error.stack,
    });
    
    // Throw error to block authentication
    throw error;
  }
};

function calculateRiskScore(event) {
  let riskScore = 0;
  
  // Check for user not found (possible credential stuffing)
  if (event.request?.userNotFound) {
    riskScore += 0.3;
  }
  
  // Check for validation data anomalies
  const validationData = event.request?.validationData || {};
  
  // Example: Check if request is from unusual location
  if (validationData.ipAddress) {
    // In production, check against known IPs or geolocation
    // riskScore += checkIpRisk(validationData.ipAddress);
  }
  
  // Example: Check if request is from unusual user agent
  if (validationData.userAgent) {
    // In production, check for suspicious user agents
    // riskScore += checkUserAgentRisk(validationData.userAgent);
  }
  
  // Cap at 1.0
  return Math.min(riskScore, 1.0);
}
