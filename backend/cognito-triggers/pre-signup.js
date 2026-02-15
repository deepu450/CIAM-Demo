const { Logger, extractUserInfo, isValidEmail } = require('../utils/common');

const logger = new Logger({ trigger: 'pre-signup' });

exports.handler = async (event) => {
  logger.info('Pre-signup trigger invoked', {
    triggerSource: event.triggerSource,
    username: event.userName,
  });
  
  try {
    const userInfo = extractUserInfo(event);
    const email = userInfo.email;
    const givenName = event.request.userAttributes.given_name;
    const familyName = event.request.userAttributes.family_name;
    const phoneNumber = event.request.userAttributes.phone_number;

    // Validate email format
    if (!email || !isValidEmail(email)) {
      logger.warn('Invalid email format', { email });
      throw new Error('Invalid email address format');
    }

    // Optional: Restrict to specific email domains
    // Uncomment and modify as needed
    /*
    const allowedDomains = ['example.com', 'company.com'];
    const emailDomain = email.split('@')[1];
    if (!allowedDomains.includes(emailDomain)) {
      logger.warn('Email domain not allowed', { email, domain: emailDomain });
      throw new Error('Email domain not allowed for registration');
    }
    */

    // Validate given name (first name)
    if (!givenName || givenName.trim().length < 2) {
      logger.warn('Invalid given name', { givenName });
      throw new Error('First name must be at least 2 characters long');
    }

    // Validate family name (last name)
    if (!familyName || familyName.trim().length < 2) {
      logger.warn('Invalid family name', { familyName });
      throw new Error('Last name must be at least 2 characters long');
    }

    // Format phone number - automatically add +1 if not present
    if (phoneNumber) {
      let formattedPhone = phoneNumber.trim();

      // Remove any spaces, dashes, or parentheses
      formattedPhone = formattedPhone.replace(/[\s\-\(\)]/g, '');

      // If phone doesn't start with +, add +1 (US country code)
      if (!formattedPhone.startsWith('+')) {
        formattedPhone = '+1' + formattedPhone;
      }

      // Update the phone number in the event
      event.request.userAttributes.phone_number = formattedPhone;

      logger.info('Phone number formatted', {
        original: phoneNumber,
        formatted: formattedPhone
      });
    }
    
    // Auto-confirm email for admin users (optional)
    // This is useful for testing or admin accounts
    if (email.endsWith('@manideepkalusani.com')) {
      event.response.autoConfirmUser = true;
      event.response.autoVerifyEmail = true;
      logger.info('Auto-confirming admin user', { email });
    }
    
    // Add custom attributes
    // These will be available in the user's profile
    event.response.autoConfirmUser = event.response.autoConfirmUser || false;
    event.response.autoVerifyEmail = event.response.autoVerifyEmail || false;
    event.response.autoVerifyPhone = event.response.autoVerifyPhone || false;
    
    logger.info('Pre-signup validation successful', {
      email,
      autoConfirm: event.response.autoConfirmUser,
    });
    
    return event;
  } catch (error) {
    logger.error('Pre-signup validation failed', {
      error: error.message,
      stack: error.stack,
    });
    
    // Throw error to prevent signup
    throw error;
  }
};
