const { Logger, extractUserInfo } = require('../utils/common');
const { sendWelcomeEmail } = require('../utils/notifications');

const logger = new Logger({ trigger: 'post-confirmation' });

exports.handler = async (event) => {
  logger.info('Post-confirmation trigger invoked', {
    triggerSource: event.triggerSource,
    username: event.userName,
  });
  
  try {
    const userInfo = extractUserInfo(event);
    const { email, name, userId } = userInfo;
    
    // Send welcome email
    try {
      await sendWelcomeEmail(email, name);
      logger.info('Welcome email sent successfully', {
        email,
        userId,
      });
    } catch (emailError) {
      // Log error but don't fail the confirmation
      // The user is already confirmed, email failure shouldn't block them
      logger.error('Failed to send welcome email', {
        error: emailError.message,
        email,
        userId,
      });
    }
    
    // Log successful confirmation for analytics
    logger.info('User confirmation completed', {
      userId,
      email,
      timestamp: new Date().toISOString(),
      triggerSource: event.triggerSource,
    });
    
    // You can add additional logic here:
    // - Add user to a mailing list
    // - Initialize user preferences
    // - Trigger onboarding workflow
    // - Send notification to admin
    // - Update analytics/metrics
    
    return event;
  } catch (error) {
    logger.error('Post-confirmation processing failed', {
      error: error.message,
      stack: error.stack,
    });
    
    // Don't throw error - user is already confirmed
    // Just log and return the event
    return event;
  }
};
