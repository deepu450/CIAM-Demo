const { Logger } = require('../utils/common');

const logger = new Logger({ trigger: 'define-auth-challenge' });

exports.handler = async (event) => {
  logger.info('Define auth challenge trigger invoked', {
    triggerSource: event.triggerSource,
    username: event.userName,
    sessionLength: event.request.session.length,
  });
  
  try {
    const session = event.request.session;
    
    // Check if user doesn't exist
    if (event.request.userNotFound) {
      logger.warn('Authentication failed - user not found', {
        username: event.userName,
      });
      event.response.failAuthentication = true;
      return event;
    }
    
    // Default response
    event.response.challengeName = 'CUSTOM_CHALLENGE';
    event.response.issueTokens = false;
    event.response.failAuthentication = false;
    
    // Check if this is the first challenge
    if (session.length === 0) {
      // First challenge - always issue a FIDO challenge
      logger.info('Initiating first challenge', {
        username: event.userName,
        challengeType: 'FIDO_CHALLENGE',
      });
      return event;
    }
    
    // Get the last challenge result
    const lastChallenge = session[session.length - 1];
    
    // If the last challenge was answered correctly
    if (lastChallenge.challengeResult === true) {
      // Check what type of challenge it was
      const challengeMetadata = lastChallenge.challengeMetadata;
      
      if (challengeMetadata === 'FIDO_CHALLENGE') {
        // FIDO challenge passed - issue tokens
        logger.info('FIDO challenge passed - issuing tokens', {
          username: event.userName,
        });
        event.response.issueTokens = true;
        event.response.failAuthentication = false;
      } else if (challengeMetadata === 'MAGIC_LINK') {
        // Magic link verified - issue tokens
        logger.info('Magic link verified - issuing tokens', {
          username: event.userName,
        });
        event.response.issueTokens = true;
        event.response.failAuthentication = false;
      } else {
        // Unknown challenge type passed - issue tokens anyway
        logger.warn('Unknown challenge type passed', {
          username: event.userName,
          challengeMetadata,
        });
        event.response.issueTokens = true;
      }
    } else if (lastChallenge.challengeResult === false) {
      // Challenge failed
      
      // Allow up to 3 attempts
      const attempts = session.filter(s => 
        s.challengeMetadata === lastChallenge.challengeMetadata
      ).length;
      
      if (attempts >= 3) {
        logger.warn('Maximum authentication attempts exceeded', {
          username: event.userName,
          attempts,
        });
        event.response.failAuthentication = true;
        event.response.issueTokens = false;
      } else {
        logger.info('Challenge failed - retrying', {
          username: event.userName,
          attempt: attempts + 1,
        });
        // Retry the same challenge
        event.response.challengeName = 'CUSTOM_CHALLENGE';
        event.response.issueTokens = false;
        event.response.failAuthentication = false;
      }
    }
    
    logger.info('Auth challenge defined', {
      username: event.userName,
      challengeName: event.response.challengeName,
      issueTokens: event.response.issueTokens,
      failAuthentication: event.response.failAuthentication,
    });
    
    return event;
  } catch (error) {
    logger.error('Failed to define auth challenge', {
      error: error.message,
      stack: error.stack,
    });
    
    // Fail authentication on error
    event.response.failAuthentication = true;
    event.response.issueTokens = false;
    return event;
  }
};
