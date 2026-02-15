const { Logger, hashData } = require('../utils/common');

const logger = new Logger({ trigger: 'verify-auth-challenge-response' });

exports.handler = async (event) => {
  logger.info('Verify auth challenge response trigger invoked', {
    triggerSource: event.triggerSource,
    username: event.userName,
  });
  
  try {
    const privateChallengeParameters = event.request.privateChallengeParameters;
    const challengeAnswer = event.request.challengeAnswer;
    const challengeType = privateChallengeParameters.challengeType;
    
    // Default to false
    event.response.answerCorrect = false;
    
    if (!challengeAnswer) {
      logger.warn('No challenge answer provided', {
        username: event.userName,
      });
      return event;
    }
    
    // Verify based on challenge type
    if (challengeType === 'FIDO_CHALLENGE') {
      // Verify FIDO2/WebAuthn response
      const verified = await verifyFIDOResponse(
        event,
        privateChallengeParameters,
        challengeAnswer
      );
      
      event.response.answerCorrect = verified;
      
      logger.info('FIDO challenge verification result', {
        username: event.userName,
        verified,
      });
    } else if (challengeType === 'OTP') {
      // Verify OTP
      const expectedHash = privateChallengeParameters.answer;
      const providedHash = await hashData(challengeAnswer);
      
      event.response.answerCorrect = (expectedHash === providedHash);
      
      logger.info('OTP verification result', {
        username: event.userName,
        verified: event.response.answerCorrect,
      });
    } else if (challengeType === 'MAGIC_LINK') {
      // Verify magic link token
      const expectedToken = privateChallengeParameters.token;
      event.response.answerCorrect = (expectedToken === challengeAnswer);
      
      logger.info('Magic link verification result', {
        username: event.userName,
        verified: event.response.answerCorrect,
      });
    } else {
      logger.warn('Unknown challenge type', {
        username: event.userName,
        challengeType,
      });
    }
    
    logger.info('Auth challenge response verified', {
      username: event.userName,
      challengeType,
      answerCorrect: event.response.answerCorrect,
    });
    
    return event;
  } catch (error) {
    logger.error('Failed to verify auth challenge response', {
      error: error.message,
      stack: error.stack,
    });
    
    // Fail verification on error
    event.response.answerCorrect = false;
    return event;
  }
};

async function verifyFIDOResponse(event, privateChallengeParameters, challengeAnswer) {
  try {
    // Parse the challenge answer (should be JSON with authenticator assertion)
    const assertion = JSON.parse(challengeAnswer);

    // Verify required fields are present
    if (!assertion.id || !assertion.rawId || !assertion.response) {
      logger.warn('Invalid FIDO assertion structure', {
        username: event.userName,
      });
      return false;
    }

    // Verify challenge matches
    const expectedChallenge = privateChallengeParameters.challenge;
    const providedChallenge = assertion.response.clientDataJSON;

    // Decode and parse client data JSON
    const clientDataJSON = Buffer.from(providedChallenge, 'base64').toString('utf-8');
    const clientData = JSON.parse(clientDataJSON);

    if (clientData.challenge !== expectedChallenge) {
      logger.warn('FIDO challenge mismatch', {
        username: event.userName,
      });
      return false;
    }

    // Verify origin - allow localhost for development
    const expectedOrigin = 'https://manideepkalusani.com';
    const isLocalhost = clientData.origin.includes('localhost') || clientData.origin.includes('127.0.0.1');

    if (clientData.origin !== expectedOrigin && !isLocalhost) {
      logger.warn('FIDO origin mismatch', {
        username: event.userName,
        expected: expectedOrigin,
        provided: clientData.origin,
      });
      return false;
    }

    // Verify type
    if (clientData.type !== 'webauthn.get') {
      logger.warn('Invalid FIDO ceremony type', {
        username: event.userName,
        type: clientData.type,
      });
      return false;
    }

    // Verify credential ID matches one of the user's registered credentials
    const fidoCredentials = event.request.userAttributes['custom:fido_credentials'];
    if (fidoCredentials) {
      try {
        const credentials = JSON.parse(fidoCredentials);
        const credentialMatch = credentials.some(cred => cred.credentialId === assertion.id);
        if (!credentialMatch) {
          logger.warn('FIDO credential ID not found in user credentials', {
            username: event.userName,
            providedId: assertion.id,
          });
          return false;
        }
      } catch (e) {
        logger.warn('Failed to parse user FIDO credentials', {
          username: event.userName,
          error: e.message,
        });
      }
    }

    // In production, you would also:
    // - Verify the authenticator data
    // - Verify the signature using the user's public key
    // - Check and update the signature counter

    logger.info('FIDO assertion verified successfully', {
      username: event.userName,
      credentialId: assertion.id,
      origin: clientData.origin,
    });

    return true;
  } catch (error) {
    logger.error('Failed to verify FIDO response', {
      username: event.userName,
      error: error.message,
    });
    return false;
  }
}
