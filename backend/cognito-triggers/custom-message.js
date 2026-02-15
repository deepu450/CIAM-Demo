const { Logger, extractUserInfo } = require('../utils/common');
const { emailTemplates } = require('../utils/notifications');

const logger = new Logger({ trigger: 'custom-message' });

exports.handler = async (event) => {
  logger.info('Custom message trigger invoked', {
    triggerSource: event.triggerSource,
    username: event.userName,
  });
  
  try {
    const userInfo = extractUserInfo(event);
    const { email, name } = userInfo;
    const code = event.request.codeParameter;
    const username = event.request.usernameParameter || event.userName;
    
    // Customize message based on trigger source
    switch (event.triggerSource) {
      case 'CustomMessage_SignUp':
      case 'CustomMessage_ResendCode':
        // Email verification
        const verificationTemplate = emailTemplates.verification(name, code);
        event.response.emailSubject = verificationTemplate.subject;
        event.response.emailMessage = verificationTemplate.html;
        event.response.smsMessage = `Your CIAM Demo verification code is: ${code}`;
        
        logger.info('Customized verification message', {
          email,
          triggerSource: event.triggerSource,
        });
        break;
      
      case 'CustomMessage_ForgotPassword':
        // Password reset
        const resetTemplate = emailTemplates.passwordReset(name, code);
        event.response.emailSubject = resetTemplate.subject;
        event.response.emailMessage = resetTemplate.html;
        event.response.smsMessage = `Your CIAM Demo password reset code is: ${code}. This code expires in 1 hour.`;
        
        logger.info('Customized password reset message', {
          email,
        });
        break;
      
      case 'CustomMessage_UpdateUserAttribute':
        // Attribute update verification
        event.response.emailSubject = 'Verify Your New Email Address';
        event.response.emailMessage = `
          <html>
            <body style="font-family: Arial, sans-serif; padding: 20px;">
              <h2>Email Address Update</h2>
              <p>Hello ${name || 'there'},</p>
              <p>Please verify your new email address with this code:</p>
              <div style="background: #f0f0f0; padding: 15px; margin: 20px 0; text-align: center; font-size: 24px; font-weight: bold; letter-spacing: 4px;">
                ${code}
              </div>
              <p>This code expires in 24 hours.</p>
              <p>If you didn't request this change, please contact support.</p>
            </body>
          </html>
        `;
        event.response.smsMessage = `Your verification code for email update: ${code}`;
        
        logger.info('Customized attribute update message', {
          email,
        });
        break;
      
      case 'CustomMessage_VerifyUserAttribute':
        // Verify user attribute
        event.response.emailSubject = 'Verify Your Information';
        event.response.emailMessage = `
          <html>
            <body style="font-family: Arial, sans-serif; padding: 20px;">
              <h2>Verify Your Information</h2>
              <p>Hello ${name || 'there'},</p>
              <p>Your verification code is:</p>
              <div style="background: #f0f0f0; padding: 15px; margin: 20px 0; text-align: center; font-size: 24px; font-weight: bold; letter-spacing: 4px;">
                ${code}
              </div>
            </body>
          </html>
        `;
        event.response.smsMessage = `Your verification code: ${code}`;
        
        logger.info('Customized verification message', {
          email,
        });
        break;
      
      case 'CustomMessage_Authentication':
        // MFA authentication code
        event.response.emailSubject = 'Your Authentication Code';
        event.response.emailMessage = `
          <html>
            <body style="font-family: Arial, sans-serif; padding: 20px;">
              <h2>Authentication Code</h2>
              <p>Hello ${name || 'there'},</p>
              <p>Your authentication code is:</p>
              <div style="background: #667eea; color: white; padding: 15px; margin: 20px 0; text-align: center; font-size: 32px; font-weight: bold; letter-spacing: 6px; border-radius: 8px;">
                ${code}
              </div>
              <p>This code expires in 5 minutes.</p>
              <p style="color: #666; font-size: 14px;">If you didn't request this code, please ignore this message.</p>
            </body>
          </html>
        `;
        event.response.smsMessage = `Your CIAM Demo authentication code: ${code}. Expires in 5 minutes.`;
        
        logger.info('Customized authentication message', {
          email,
        });
        break;
      
      case 'CustomMessage_AdminCreateUser':
        // Admin-created user
        event.response.emailSubject = 'Welcome! Your Account Has Been Created';
        event.response.emailMessage = `
          <html>
            <body style="font-family: Arial, sans-serif; padding: 20px;">
              <h2>Welcome to CIAM Demo!</h2>
              <p>Hello ${name || 'there'},</p>
              <p>An account has been created for you. Your temporary credentials are:</p>
              <div style="background: #f0f0f0; padding: 15px; margin: 20px 0;">
                <p><strong>Username:</strong> ${username}</p>
                <p><strong>Temporary Password:</strong> <code style="background: #fff; padding: 5px; border-radius: 3px;">${code}</code></p>
              </div>
              <p>You'll be required to change your password on first login.</p>
              <p><a href="https://manideepkalusani.com/login" style="background: #667eea; color: white; padding: 12px 30px; text-decoration: none; border-radius: 5px; display: inline-block; margin: 20px 0;">Login Now</a></p>
            </body>
          </html>
        `;
        event.response.smsMessage = `Welcome to CIAM Demo! Your username: ${username}, Temporary password: ${code}`;
        
        logger.info('Customized admin create user message', {
          email,
        });
        break;
      
      default:
        logger.warn('Unknown trigger source, using default message', {
          triggerSource: event.triggerSource,
        });
    }
    
    logger.info('Custom message created successfully', {
      triggerSource: event.triggerSource,
      email,
    });
    
    return event;
  } catch (error) {
    logger.error('Failed to create custom message', {
      error: error.message,
      stack: error.stack,
      triggerSource: event.triggerSource,
    });
    
    // Return event with default messages if customization fails
    return event;
  }
};
