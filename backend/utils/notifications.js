const { SendEmailCommand } = require('@aws-sdk/client-ses');
const { sesClient, getSecrets, Logger } = require('./common');

const logger = new Logger({ module: 'notifications' });

async function sendEmail({ to, subject, htmlBody, textBody }) {
  try {
    const secrets = await getSecrets();
    const fromEmail = secrets.SES_EMAIL_FROM || 'noreply@manideepkalusani.com';
    
    const params = {
      Source: fromEmail,
      Destination: {
        ToAddresses: Array.isArray(to) ? to : [to],
      },
      Message: {
        Subject: {
          Data: subject,
          Charset: 'UTF-8',
        },
        Body: {
          Html: {
            Data: htmlBody,
            Charset: 'UTF-8',
          },
          Text: {
            Data: textBody || htmlBody.replace(/<[^>]*>/g, ''),
            Charset: 'UTF-8',
          },
        },
      },
    };
    
    const command = new SendEmailCommand(params);
    const result = await sesClient.send(command);
    
    logger.info('Email sent successfully', {
      messageId: result.MessageId,
      to: to,
    });
    
    return result;
  } catch (error) {
    logger.error('Failed to send email', {
      error: error.message,
      to: to,
    });
    throw error;
  }
}

const emailTemplates = {
  welcome: (name) => ({
    subject: 'Welcome to CIAM Demo!',
    html: `
      <!DOCTYPE html>
      <html>
      <head>
        <meta charset="UTF-8">
        <title>Welcome</title>
      </head>
      <body style="font-family: Arial, sans-serif; line-height: 1.6; color: #333; max-width: 600px; margin: 0 auto; padding: 20px;">
        <div style="background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); padding: 30px; text-align: center; border-radius: 10px 10px 0 0;">
          <h1 style="color: white; margin: 0;">Welcome to CIAM Demo</h1>
        </div>
        
        <div style="background: #f9f9f9; padding: 30px; border-radius: 0 0 10px 10px;">
          <h2 style="color: #667eea;">Hello ${name || 'there'}! 👋</h2>
          
          <p>Thank you for signing up for the CIAM Demo platform. We're excited to have you on board!</p>
          
          <div style="background: white; padding: 20px; border-left: 4px solid #667eea; margin: 20px 0;">
            <h3 style="margin-top: 0; color: #667eea;">🔐 Enhanced Security Features</h3>
            <ul style="padding-left: 20px;">
              <li><strong>Passwordless Authentication:</strong> Use FIDO2 passkeys for secure, convenient login</li>
              <li><strong>Multi-Factor Authentication:</strong> Enable MFA for extra security</li>
              <li><strong>Device Management:</strong> Manage your trusted devices</li>
              <li><strong>Session Control:</strong> Monitor and control your active sessions</li>
            </ul>
          </div>
          
          <div style="text-align: center; margin: 30px 0;">
            <a href="https://manideepkalusani.com/dashboard" 
               style="background: #667eea; color: white; padding: 15px 40px; text-decoration: none; border-radius: 5px; display: inline-block; font-weight: bold;">
              Get Started
            </a>
          </div>
          
          <p style="color: #666; font-size: 14px; margin-top: 30px;">
            Need help? Check out our <a href="https://manideepkalusani.com/docs" style="color: #667eea;">documentation</a> 
            or <a href="https://manideepkalusani.com/support" style="color: #667eea;">contact support</a>.
          </p>
        </div>
        
        <div style="text-align: center; padding: 20px; color: #666; font-size: 12px;">
          <p>This is an automated message from CIAM Demo - Mani Kalusani</p>
          <p>© ${new Date().getFullYear()} CIAM Demo. All rights reserved.</p>
        </div>
      </body>
      </html>
    `,
    text: `
Welcome to CIAM Demo!

Hello ${name || 'there'}!

Thank you for signing up for the CIAM Demo platform. We're excited to have you on board!

Enhanced Security Features:
- Passwordless Authentication: Use FIDO2 passkeys for secure, convenient login
- Multi-Factor Authentication: Enable MFA for extra security
- Device Management: Manage your trusted devices
- Session Control: Monitor and control your active sessions

Get Started: https://manideepkalusani.com/dashboard

Need help? Check out our documentation or contact support.

© ${new Date().getFullYear()} CIAM Demo. All rights reserved.
    `,
  }),
  
  verification: (name, code) => ({
    subject: 'Verify Your Email Address',
    html: `
      <!DOCTYPE html>
      <html>
      <head>
        <meta charset="UTF-8">
        <title>Email Verification</title>
      </head>
      <body style="font-family: Arial, sans-serif; line-height: 1.6; color: #333; max-width: 600px; margin: 0 auto; padding: 20px;">
        <div style="background: #667eea; padding: 30px; text-align: center; border-radius: 10px 10px 0 0;">
          <h1 style="color: white; margin: 0;">Email Verification</h1>
        </div>
        
        <div style="background: #f9f9f9; padding: 30px; border-radius: 0 0 10px 10px;">
          <h2 style="color: #667eea;">Hello ${name || 'there'}!</h2>
          
          <p>Please verify your email address to complete your registration.</p>
          
          <div style="background: white; padding: 30px; text-align: center; margin: 20px 0; border-radius: 10px; box-shadow: 0 2px 4px rgba(0,0,0,0.1);">
            <p style="margin: 0 0 15px 0; color: #666;">Your verification code is:</p>
            <div style="font-size: 36px; font-weight: bold; color: #667eea; letter-spacing: 8px; font-family: monospace;">
              ${code}
            </div>
            <p style="margin: 15px 0 0 0; color: #666; font-size: 14px;">This code expires in 24 hours</p>
          </div>
          
          <p style="color: #666; font-size: 14px;">
            If you didn't request this verification, please ignore this email.
          </p>
        </div>
        
        <div style="text-align: center; padding: 20px; color: #666; font-size: 12px;">
          <p>© ${new Date().getFullYear()} CIAM Demo. All rights reserved.</p>
        </div>
      </body>
      </html>
    `,
    text: `
Email Verification

Hello ${name || 'there'}!

Please verify your email address to complete your registration.

Your verification code is: ${code}

This code expires in 24 hours.

If you didn't request this verification, please ignore this email.

© ${new Date().getFullYear()} CIAM Demo. All rights reserved.
    `,
  }),
  
  passwordReset: (name, code) => ({
    subject: 'Password Reset Request',
    html: `
      <!DOCTYPE html>
      <html>
      <head>
        <meta charset="UTF-8">
        <title>Password Reset</title>
      </head>
      <body style="font-family: Arial, sans-serif; line-height: 1.6; color: #333; max-width: 600px; margin: 0 auto; padding: 20px;">
        <div style="background: #667eea; padding: 30px; text-align: center; border-radius: 10px 10px 0 0;">
          <h1 style="color: white; margin: 0;">🔒 Password Reset</h1>
        </div>
        
        <div style="background: #f9f9f9; padding: 30px; border-radius: 0 0 10px 10px;">
          <h2 style="color: #667eea;">Hello ${name || 'there'}!</h2>
          
          <p>We received a request to reset your password. Use the code below to set a new password:</p>
          
          <div style="background: white; padding: 30px; text-align: center; margin: 20px 0; border-radius: 10px; box-shadow: 0 2px 4px rgba(0,0,0,0.1);">
            <p style="margin: 0 0 15px 0; color: #666;">Your reset code is:</p>
            <div style="font-size: 36px; font-weight: bold; color: #667eea; letter-spacing: 8px; font-family: monospace;">
              ${code}
            </div>
            <p style="margin: 15px 0 0 0; color: #666; font-size: 14px;">This code expires in 1 hour</p>
          </div>
          
          <div style="background: #fff3cd; border-left: 4px solid #ffc107; padding: 15px; margin: 20px 0;">
            <p style="margin: 0; color: #856404;">
              <strong>⚠️ Security Notice:</strong> If you didn't request this password reset, 
              please ignore this email and ensure your account is secure.
            </p>
          </div>
        </div>
        
        <div style="text-align: center; padding: 20px; color: #666; font-size: 12px;">
          <p>© ${new Date().getFullYear()} CIAM Demo. All rights reserved.</p>
        </div>
      </body>
      </html>
    `,
    text: `
Password Reset

Hello ${name || 'there'}!

We received a request to reset your password. Use the code below to set a new password:

Your reset code is: ${code}

This code expires in 1 hour.

⚠️ Security Notice: If you didn't request this password reset, please ignore this email and ensure your account is secure.

© ${new Date().getFullYear()} CIAM Demo. All rights reserved.
    `,
  }),
  
  mfaEnabled: (name) => ({
    subject: 'MFA Enabled on Your Account',
    html: `
      <!DOCTYPE html>
      <html>
      <head>
        <meta charset="UTF-8">
        <title>MFA Enabled</title>
      </head>
      <body style="font-family: Arial, sans-serif; line-height: 1.6; color: #333; max-width: 600px; margin: 0 auto; padding: 20px;">
        <div style="background: #28a745; padding: 30px; text-align: center; border-radius: 10px 10px 0 0;">
          <h1 style="color: white; margin: 0;">✅ MFA Enabled</h1>
        </div>

        <div style="background: #f9f9f9; padding: 30px; border-radius: 0 0 10px 10px;">
          <h2 style="color: #28a745;">Hello ${name || 'there'}!</h2>

          <p>Multi-Factor Authentication has been successfully enabled on your account.</p>

          <div style="background: white; padding: 20px; border-left: 4px solid #28a745; margin: 20px 0;">
            <p style="margin: 0;"><strong>What this means:</strong></p>
            <ul style="padding-left: 20px; margin: 10px 0;">
              <li>Your account is now more secure</li>
              <li>You'll need to provide a second factor when logging in</li>
              <li>Keep your authentication device safe</li>
            </ul>
          </div>

          <p style="color: #666; font-size: 14px;">
            If you didn't enable MFA, please contact support immediately.
          </p>
        </div>

        <div style="text-align: center; padding: 20px; color: #666; font-size: 12px;">
          <p>© ${new Date().getFullYear()} CIAM Demo. All rights reserved.</p>
        </div>
      </body>
      </html>
    `,
    text: `
MFA Enabled

Hello ${name || 'there'}!

Multi-Factor Authentication has been successfully enabled on your account.

What this means:
- Your account is now more secure
- You'll need to provide a second factor when logging in
- Keep your authentication device safe

If you didn't enable MFA, please contact support immediately.

© ${new Date().getFullYear()} CIAM Demo. All rights reserved.
    `,
  }),

  mfaDisabled: (name) => ({
    subject: 'MFA Disabled on Your Account',
    html: `
      <!DOCTYPE html>
      <html>
      <head>
        <meta charset="UTF-8">
        <title>MFA Disabled</title>
      </head>
      <body style="font-family: Arial, sans-serif; line-height: 1.6; color: #333; max-width: 600px; margin: 0 auto; padding: 20px;">
        <div style="background: #dc3545; padding: 30px; text-align: center; border-radius: 10px 10px 0 0;">
          <h1 style="color: white; margin: 0;">⚠️ MFA Disabled</h1>
        </div>

        <div style="background: #f9f9f9; padding: 30px; border-radius: 0 0 10px 10px;">
          <h2 style="color: #dc3545;">Hello ${name || 'there'}!</h2>

          <p>Multi-Factor Authentication has been disabled on your account.</p>

          <div style="background: #fff3cd; border-left: 4px solid #ffc107; padding: 15px; margin: 20px 0;">
            <p style="margin: 0; color: #856404;">
              <strong>⚠️ Security Warning:</strong> Your account is now less secure.
              We recommend re-enabling MFA to better protect your account.
            </p>
          </div>

          <div style="background: white; padding: 20px; border-left: 4px solid #dc3545; margin: 20px 0;">
            <p style="margin: 0;"><strong>What this means:</strong></p>
            <ul style="padding-left: 20px; margin: 10px 0;">
              <li>You will only need your password to log in</li>
              <li>Your account has reduced protection</li>
              <li>You can re-enable MFA anytime from your security settings</li>
            </ul>
          </div>

          <p style="color: #666; font-size: 14px;">
            <strong>If you didn't disable MFA, please contact support immediately and secure your account.</strong>
          </p>
        </div>

        <div style="text-align: center; padding: 20px; color: #666; font-size: 12px;">
          <p>© ${new Date().getFullYear()} CIAM Demo. All rights reserved.</p>
        </div>
      </body>
      </html>
    `,
    text: `
MFA Disabled

Hello ${name || 'there'}!

Multi-Factor Authentication has been disabled on your account.

⚠️ Security Warning: Your account is now less secure. We recommend re-enabling MFA to better protect your account.

What this means:
- You will only need your password to log in
- Your account has reduced protection
- You can re-enable MFA anytime from your security settings

If you didn't disable MFA, please contact support immediately and secure your account.

© ${new Date().getFullYear()} CIAM Demo. All rights reserved.
    `,
  }),
};

async function sendWelcomeEmail(email, name) {
  const template = emailTemplates.welcome(name);
  return sendEmail({
    to: email,
    subject: template.subject,
    htmlBody: template.html,
    textBody: template.text,
  });
}

async function sendVerificationEmail(email, name, code) {
  const template = emailTemplates.verification(name, code);
  return sendEmail({
    to: email,
    subject: template.subject,
    htmlBody: template.html,
    textBody: template.text,
  });
}

async function sendPasswordResetEmail(email, name, code) {
  const template = emailTemplates.passwordReset(name, code);
  return sendEmail({
    to: email,
    subject: template.subject,
    htmlBody: template.html,
    textBody: template.text,
  });
}

async function sendMFAEnabledEmail(email, name) {
  const template = emailTemplates.mfaEnabled(name);
  return sendEmail({
    to: email,
    subject: template.subject,
    htmlBody: template.html,
    textBody: template.text,
  });
}

async function sendMFADisabledEmail(email, name) {
  const template = emailTemplates.mfaDisabled(name);
  return sendEmail({
    to: email,
    subject: template.subject,
    htmlBody: template.html,
    textBody: template.text,
  });
}

module.exports = {
  sendEmail,
  sendWelcomeEmail,
  sendVerificationEmail,
  sendPasswordResetEmail,
  sendMFAEnabledEmail,
  sendMFADisabledEmail,
  emailTemplates,
};
