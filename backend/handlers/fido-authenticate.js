const {
  Logger,
  successResponse,
  errorResponse,
  getSecrets,
  cognitoClient,
} = require('../utils/common');

const {
  AdminInitiateAuthCommand,
  AdminRespondToAuthChallengeCommand,
  AdminGetUserCommand,
} = require('@aws-sdk/client-cognito-identity-provider');

const logger = new Logger({ function: 'fido-authenticate' });

exports.handler = async (event) => {
  logger.info('FIDO authentication endpoint invoked');

  try {
    const body = JSON.parse(event.body || '{}');
    const { action, email, assertion, session } = body;

    if (!email) {
      return errorResponse('Email required', 400, 'EMAIL_REQUIRED');
    }

    if (action === 'init') {
      return await initFIDOAuthentication(email, event);
    } else if (action === 'complete') {
      if (!session) {
        return errorResponse('Session required', 400, 'SESSION_REQUIRED');
      }
      return await completeFIDOAuthentication(email, assertion, session, event);
    } else {
      return errorResponse('Invalid action', 400, 'INVALID_ACTION');
    }
  } catch (error) {
    logger.error('FIDO authentication failed', {
      error: error.message,
      stack: error.stack,
    });

    return errorResponse(
      error.message || 'Failed to authenticate with FIDO',
      500,
      'FIDO_AUTH_ERROR'
    );
  }
};

async function initFIDOAuthentication(email, event) {
  logger.info('Initializing FIDO authentication via Cognito CUSTOM_AUTH', { email });

  try {
    const secrets = await getSecrets();
    const userPoolId = secrets.COGNITO_USER_POOL_ID;
    const clientId = secrets.COGNITO_CLIENT_ID;

    // Check if user has passkeys before initiating CUSTOM_AUTH flow
    // (ClientMetadata is not passed to CreateAuthChallenge trigger,
    // so we must check here to prevent falling through to OTP)
    const getUserCommand = new AdminGetUserCommand({
      UserPoolId: userPoolId,
      Username: email,
    });

    const userData = await cognitoClient.send(getUserCommand);
    const fidoAttr = userData.UserAttributes?.find(a => a.Name === 'custom:fido_credentials');
    let hasPasskeys = false;

    if (fidoAttr?.Value) {
      try {
        const creds = JSON.parse(fidoAttr.Value);
        hasPasskeys = Array.isArray(creds) && creds.length > 0;
      } catch (e) {
        // invalid JSON means no valid passkeys
      }
    }

    if (!hasPasskeys) {
      logger.info('User has no passkeys registered', { email });
      return errorResponse(
        'No passkey registered for this account. Please log in with your email and password, then register a passkey from your dashboard.',
        400,
        'NO_PASSKEY'
      );
    }

    // Determine RP ID based on origin (support localhost for development)
    // Check multiple header variations since API Gateway may lowercase them
    const origin = event.headers?.origin
      || event.headers?.Origin
      || event.headers?.referer
      || event.headers?.Referer
      || '';

    const isLocalhost = origin.includes('localhost') || origin.includes('127.0.0.1');
    const rpId = isLocalhost ? 'localhost' : (secrets.FIDO_RP_ID || 'manideepkalusani.com');

    logger.info('Determining rpId', { origin, isLocalhost, rpId });

    // Initiate CUSTOM_AUTH flow with Cognito
    // This will trigger DefineAuthChallenge and CreateAuthChallenge Lambdas
    const initiateAuthCommand = new AdminInitiateAuthCommand({
      UserPoolId: userPoolId,
      ClientId: clientId,
      AuthFlow: 'CUSTOM_AUTH',
      AuthParameters: {
        USERNAME: email,
      },
      ClientMetadata: {
        challengeType: 'FIDO_CHALLENGE',
        rpId: rpId,
        origin: origin,
      },
    });

    const authResponse = await cognitoClient.send(initiateAuthCommand);

    logger.info('Cognito CUSTOM_AUTH initiated', {
      email,
      challengeName: authResponse.ChallengeName,
    });

    // Extract challenge parameters from Cognito response
    const challengeParams = authResponse.ChallengeParameters || {};

    logger.info('Challenge parameters from Cognito', {
      email,
      hasChallenge: !!challengeParams.challenge,
      challengeType: challengeParams.challengeType,
      cognitoRpId: challengeParams.rpId,
      localRpId: rpId,
      origin: origin,
    });

    // Build authentication options for the client
    // IMPORTANT: Always use our locally-determined rpId to ensure consistency
    // The rpId MUST match the domain the browser is on
    const authenticationOptions = {
      challenge: challengeParams.challenge || challengeParams.publicChallenge,
      rpId: rpId, // Use locally-determined rpId, not from Cognito
      timeout: parseInt(challengeParams.timeout) || 60000,
      userVerification: 'required',
      allowCredentials: [],
    };

    // Parse allowCredentials if provided by Cognito
    if (challengeParams.allowCredentials) {
      try {
        authenticationOptions.allowCredentials = JSON.parse(challengeParams.allowCredentials);
      } catch (e) {
        logger.warn('Failed to parse allowCredentials', { error: e.message });
      }
    }

    logger.info('FIDO authentication options generated', {
      email,
      rpId: authenticationOptions.rpId,
      hasCredentials: authenticationOptions.allowCredentials.length > 0,
    });

    return successResponse({
      authenticationOptions,
      session: authResponse.Session, // Important: return session for complete step
      message: 'FIDO authentication initialized',
    });
  } catch (error) {
    logger.error('Failed to initialize FIDO authentication', {
      error: error.message,
      email,
      code: error.code || error.name,
    });

    // Handle specific Cognito errors
    if (error.name === 'UserNotFoundException') {
      return errorResponse('User not found', 404, 'USER_NOT_FOUND');
    }

    throw error;
  }
}

async function completeFIDOAuthentication(email, assertion, session, event) {
  logger.info('Completing FIDO authentication via Cognito', { email });

  try {
    // Validate assertion
    if (!assertion || !assertion.id || !assertion.response) {
      throw new Error('Invalid assertion data');
    }

    const secrets = await getSecrets();
    const userPoolId = secrets.COGNITO_USER_POOL_ID;
    const clientId = secrets.COGNITO_CLIENT_ID;

    // Determine origin for metadata
    const origin = event.headers?.origin || event.headers?.Origin || '';

    // Send the FIDO assertion to Cognito as the challenge response
    // Cognito will trigger VerifyAuthChallengeResponse Lambda to verify it
    const respondCommand = new AdminRespondToAuthChallengeCommand({
      UserPoolId: userPoolId,
      ClientId: clientId,
      ChallengeName: 'CUSTOM_CHALLENGE',
      Session: session,
      ChallengeResponses: {
        USERNAME: email,
        ANSWER: JSON.stringify(assertion), // Send full assertion for verification
      },
      ClientMetadata: {
        origin: origin,
      },
    });

    const authResult = await cognitoClient.send(respondCommand);

    logger.info('Cognito challenge response processed', {
      email,
      hasTokens: !!authResult.AuthenticationResult,
    });

    // Check if we got tokens (authentication successful)
    if (authResult.AuthenticationResult) {
      const tokens = authResult.AuthenticationResult;

      // Fetch full user attributes from Cognito
      const getUserCommand = new AdminGetUserCommand({
        UserPoolId: userPoolId,
        Username: email,
      });

      const userData = await cognitoClient.send(getUserCommand);

      // Extract user attributes
      const attributes = {};
      userData.UserAttributes.forEach(attr => {
        attributes[attr.Name] = attr.Value;
      });

      // Count FIDO credentials
      let fidoCredentialCount = 0;
      if (attributes['custom:fido_credentials']) {
        try {
          const creds = JSON.parse(attributes['custom:fido_credentials']);
          fidoCredentialCount = creds.length;
        } catch (e) {
          // Ignore parse errors
        }
      }

      logger.info('FIDO authentication successful - tokens issued', {
        email,
        userId: userData.Username,
      });

      return successResponse({
        message: 'FIDO authentication successful',
        // Return real Cognito tokens
        accessToken: tokens.AccessToken,
        idToken: tokens.IdToken,
        refreshToken: tokens.RefreshToken,
        expiresIn: tokens.ExpiresIn,
        tokenType: tokens.TokenType,
        // Return user profile data
        user: {
          userId: userData.Username,
          email: attributes.email,
          given_name: attributes.given_name,
          family_name: attributes.family_name,
          phone_number: attributes.phone_number,
          email_verified: attributes.email_verified === 'true',
          phone_number_verified: attributes.phone_number_verified === 'true',
          authMethod: 'FIDO',
          fidoCredentials: fidoCredentialCount,
        },
      });
    } else if (authResult.ChallengeName) {
      // Another challenge required (shouldn't happen for FIDO, but handle it)
      logger.warn('Additional challenge required', {
        email,
        challengeName: authResult.ChallengeName,
      });

      return errorResponse(
        'Additional authentication required',
        401,
        'ADDITIONAL_CHALLENGE_REQUIRED'
      );
    } else {
      throw new Error('Authentication failed - no tokens received');
    }
  } catch (error) {
    logger.error('Failed to complete FIDO authentication', {
      error: error.message,
      email,
      code: error.code || error.name,
    });

    // Handle specific Cognito errors
    if (error.name === 'NotAuthorizedException') {
      return errorResponse('Authentication failed', 401, 'AUTH_FAILED');
    }
    if (error.name === 'CodeMismatchException') {
      return errorResponse('Invalid passkey response', 401, 'INVALID_PASSKEY');
    }

    throw error;
  }
}
