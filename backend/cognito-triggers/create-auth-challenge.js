const { Logger, generateCode, hashData } = require('../utils/common');
const { sendEmail } = require('../utils/notifications');

const logger = new Logger({ trigger: 'create-auth-challenge' });

exports.handler = async (event) => {
  logger.info('Create auth challenge trigger invoked', {
    triggerSource: event.triggerSource,
    username: event.userName,
  });
  
  try {
    const userAttributes = event.request.userAttributes;
    const email = userAttributes.email;
    const name = userAttributes.name;
    const fidoCredentials = userAttributes['custom:fido_credentials'];
    
    // Determine challenge type based on user's registered authentication methods
    let challengeType = 'OTP'; // Default to OTP

    // Check if user has FIDO credentials registered
    if (fidoCredentials) {
      try {
        const credentials = JSON.parse(fidoCredentials);
        if (credentials && credentials.length > 0) {
          challengeType = 'FIDO_CHALLENGE';
        }
      } catch (e) {
        logger.warn('Failed to parse FIDO credentials', {
          username: event.userName,
          error: e.message,
        });
      }
    }

    // Create challenge based on type
    if (challengeType === 'FIDO_CHALLENGE') {
      // Generate FIDO2/WebAuthn challenge
      const challenge = await createFIDOChallenge(event);

      // IMPORTANT: All publicChallengeParameters values must be STRINGS
      // Cognito will reject arrays or numbers
      event.response.publicChallengeParameters = {
        challengeType: 'FIDO_CHALLENGE',
        challenge: challenge.publicChallenge,
        allowCredentials: JSON.stringify(challenge.allowCredentials),
        rpId: challenge.rpId,
        timeout: String(challenge.timeout),
      };

      event.response.privateChallengeParameters = {
        challenge: challenge.privateChallenge,
        challengeType: 'FIDO_CHALLENGE',
      };

      event.response.challengeMetadata = 'FIDO_CHALLENGE';

      logger.info('FIDO challenge created', {
        username: event.userName,
        email,
      });
    } else {
      // Generate OTP challenge
      const code = generateCode(6);
      const hashedCode = await hashData(code);
      
      // Send OTP via email
      try {
        await sendEmail({
          to: email,
          subject: 'Your Login Code',
          htmlBody: `
            <html>
              <body style="font-family: Arial, sans-serif; padding: 20px;">
                <div style="max-width: 600px; margin: 0 auto;">
                  <h2 style="color: #667eea;">Login Code</h2>
                  <p>Hello ${name || 'there'},</p>
                  <p>Your login code is:</p>
                  <div style="background: #667eea; color: white; padding: 20px; margin: 20px 0; text-align: center; font-size: 32px; font-weight: bold; letter-spacing: 8px; border-radius: 8px;">
                    ${code}
                  </div>
                  <p>This code expires in 5 minutes.</p>
                  <p style="color: #666; font-size: 14px;">If you didn't request this code, please ignore this message.</p>
                </div>
              </body>
            </html>
          `,
          textBody: `Your login code is: ${code}. This code expires in 5 minutes.`,
        });
        
        logger.info('OTP sent via email', {
          username: event.userName,
          email,
        });
      } catch (emailError) {
        logger.error('Failed to send OTP email', {
          error: emailError.message,
          username: event.userName,
        });
      }
      
      event.response.publicChallengeParameters = {
        challengeType: 'OTP',
        email: email.replace(/(.{2})(.*)(@.*)/, '$1***$3'),
      };
      
      event.response.privateChallengeParameters = {
        challengeType: 'OTP',
        answer: hashedCode,
      };
      
      event.response.challengeMetadata = 'OTP';
    }
    
    logger.info('Auth challenge created successfully', {
      username: event.userName,
      challengeType: event.response.challengeMetadata,
    });
    
    return event;
  } catch (error) {
    logger.error('Failed to create auth challenge', {
      error: error.message,
      stack: error.stack,
    });
    
    // Return default challenge on error
    return event;
  }
};

async function createFIDOChallenge(event) {
  const crypto = require('crypto');

  // Generate random challenge (32 bytes)
  const challenge = crypto.randomBytes(32);
  const challengeBase64 = challenge.toString('base64url');

  // Get user's registered FIDO credentials
  const fidoCredentials = event.request.userAttributes['custom:fido_credentials'];
  let allowCredentials = [];

  if (fidoCredentials) {
    try {
      const credentials = JSON.parse(fidoCredentials);
      allowCredentials = credentials.map(cred => ({
        type: 'public-key',
        id: cred.credentialId,
        transports: cred.transports || ['usb', 'nfc', 'ble', 'internal'],
      }));
    } catch (e) {
      logger.warn('Failed to parse FIDO credentials', {
        error: e.message,
      });
    }
  }

  // Get rpId from client metadata (allows localhost for development)
  const clientMetadata = event.request.clientMetadata || {};
  const origin = clientMetadata.origin || '';
  const isLocalhost = origin.includes('localhost') || origin.includes('127.0.0.1');
  const rpId = clientMetadata.rpId || (isLocalhost ? 'localhost' : 'manideepkalusani.com');

  logger.info('Creating FIDO challenge', {
    rpId,
    origin,
    credentialCount: allowCredentials.length,
  });

  return {
    publicChallenge: challengeBase64,
    privateChallenge: challengeBase64,
    allowCredentials,
    rpId: rpId,
    timeout: 60000, // 60 seconds
  };
}
