const {
  Logger,
  successResponse,
  errorResponse,
  getUserFromAuth,
  getSecrets,
  cognitoClient,
} = require('../utils/common');
const { AdminUpdateUserAttributesCommand, AdminGetUserCommand } = require('@aws-sdk/client-cognito-identity-provider');

const logger = new Logger({ function: 'fido-register' });

exports.handler = async (event) => {
  const httpMethod = event.httpMethod || event.requestContext?.http?.method;

  logger.info('FIDO registration endpoint invoked', {
    method: httpMethod,
    action: event.body ? JSON.parse(event.body).action : 'unknown',
  });

  try {
    // Get authenticated user
    const user = getUserFromAuth(event);
    if (!user) {
      return errorResponse('Unauthorized', 401, 'UNAUTHORIZED');
    }

    // Handle DELETE method for removing passkeys
    if (httpMethod === 'DELETE') {
      return await deleteFIDOCredentials(user);
    }

    const body = JSON.parse(event.body || '{}');
    const action = body.action;

    if (action === 'init') {
      // Initialize FIDO registration
      return await initFIDORegistration(user, event);
    } else if (action === 'complete') {
      // Complete FIDO registration
      return await completeFIDORegistration(user, body.credential);
    } else {
      return errorResponse('Invalid action', 400, 'INVALID_ACTION');
    }
  } catch (error) {
    logger.error('FIDO registration failed', {
      error: error.message,
      stack: error.stack,
    });

    return errorResponse(
      error.message || 'Failed to process FIDO registration',
      500,
      'FIDO_REGISTRATION_ERROR'
    );
  }
};

async function initFIDORegistration(user, event) {
  logger.info('Initializing FIDO registration', {
    userId: user.userId,
  });
  
  try {
    const crypto = require('crypto');
    const secrets = await getSecrets();
    
    // Generate challenge
    const challenge = crypto.randomBytes(32).toString('base64url');
    
    // Determine RP ID based on origin (support localhost for development)
    const origin = event.headers?.origin || event.headers?.Origin || '';
    const isLocalhost = origin.includes('localhost') || origin.includes('127.0.0.1');
    const rpId = isLocalhost ? 'localhost' : (secrets.FIDO_RP_ID || 'manideepkalusani.com');

    // Create WebAuthn registration options
    const registrationOptions = {
      challenge,
      rp: {
        name: secrets.FIDO_RP_NAME || 'CIAM Demo',
        id: rpId,
      },
      user: {
        id: Buffer.from(user.userId).toString('base64url'),
        name: user.email,
        displayName: user.username || user.email,
      },
      pubKeyCredParams: [
        { type: 'public-key', alg: -7 },  // ES256
        { type: 'public-key', alg: -257 }, // RS256
      ],
      timeout: 60000,
      attestation: 'none',
      authenticatorSelection: {
        authenticatorAttachment: 'platform',
        userVerification: 'required',
        requireResidentKey: false,
      },
      extensions: {
        credProps: true,
      },
    };
    
    // Get existing credentials to exclude
    const existingCredentials = await getExistingCredentials(user.userId);
    if (existingCredentials.length > 0) {
      registrationOptions.excludeCredentials = existingCredentials.map(cred => ({
        type: 'public-key',
        id: cred.credentialId,
        transports: cred.transports || ['internal'],
      }));
    }
    
    logger.info('FIDO registration options generated', {
      userId: user.userId,
      challengeLength: challenge.length,
    });
    
    return successResponse({
      registrationOptions,
      message: 'FIDO registration initialized',
    });
  } catch (error) {
    logger.error('Failed to initialize FIDO registration', {
      error: error.message,
      userId: user.userId,
    });
    throw error;
  }
}

async function completeFIDORegistration(user, credential) {
  logger.info('Completing FIDO registration', {
    userId: user.userId,
  });
  
  try {
    // Validate credential structure
    if (!credential || !credential.id || !credential.response) {
      throw new Error('Invalid credential data');
    }
    
    // In production, you would:
    // 1. Verify the attestation
    // 2. Verify the challenge
    // 3. Verify the origin
    // 4. Extract and store the public key
    // For this demo, we'll do basic validation
    
    const { id, rawId, response, type } = credential;
    
    // Decode client data JSON
    const clientDataJSON = Buffer.from(response.clientDataJSON, 'base64').toString('utf-8');
    const clientData = JSON.parse(clientDataJSON);
    
    // Verify origin (allow localhost for development)
    const isLocalhostOrigin = clientData.origin.includes('localhost') || clientData.origin.includes('127.0.0.1');
    const expectedOrigin = 'https://manideepkalusani.com';
    if (clientData.origin !== expectedOrigin && !isLocalhostOrigin) {
      logger.warn('Origin mismatch during FIDO registration', {
        expected: expectedOrigin,
        provided: clientData.origin,
      });
    }
    
    // Verify type
    if (clientData.type !== 'webauthn.create') {
      throw new Error('Invalid ceremony type');
    }
    
    // Create credential record
    const credentialRecord = {
      credentialId: id,
      rawId: rawId,
      type: type,
      transports: response.transports || ['internal'],
      createdAt: new Date().toISOString(),
      lastUsed: null,
      counter: 0,
      // In production, store the public key here
      // publicKey: extractedPublicKey,
    };
    
    // Get existing credentials
    const existingCredentials = await getExistingCredentials(user.userId);
    
    // Add new credential
    const updatedCredentials = [...existingCredentials, credentialRecord];
    
    // Update user attributes
    const secrets = await getSecrets();
    const userPoolId = secrets.COGNITO_USER_POOL_ID;
    
    const updateParams = {
      UserPoolId: userPoolId,
      Username: user.userId,
      UserAttributes: [
        {
          Name: 'custom:fido_credentials',
          Value: JSON.stringify(updatedCredentials),
        },
      ],
    };
    
    await cognitoClient.send(new AdminUpdateUserAttributesCommand(updateParams));
    
    logger.info('FIDO credential registered successfully', {
      userId: user.userId,
      credentialId: id,
      totalCredentials: updatedCredentials.length,
    });
    
    return successResponse({
      message: 'FIDO credential registered successfully',
      credential: {
        id: credentialRecord.credentialId,
        createdAt: credentialRecord.createdAt,
      },
      totalCredentials: updatedCredentials.length,
    });
  } catch (error) {
    logger.error('Failed to complete FIDO registration', {
      error: error.message,
      userId: user.userId,
    });
    throw error;
  }
}

async function getExistingCredentials(userId) {
  try {
    const secrets = await getSecrets();
    const userPoolId = secrets.COGNITO_USER_POOL_ID;

    const getUserParams = {
      UserPoolId: userPoolId,
      Username: userId,
    };

    const userResponse = await cognitoClient.send(new AdminGetUserCommand(getUserParams));

    // Find fido_credentials attribute
    const fidoAttr = userResponse.UserAttributes?.find(
      attr => attr.Name === 'custom:fido_credentials'
    );

    if (fidoAttr && fidoAttr.Value) {
      return JSON.parse(fidoAttr.Value);
    }

    return [];
  } catch (error) {
    logger.error('Failed to get existing credentials', {
      error: error.message,
      userId,
    });
    return [];
  }
}

async function deleteFIDOCredentials(user) {
  logger.info('Deleting FIDO credentials', {
    userId: user.userId,
  });

  try {
    const secrets = await getSecrets();
    const userPoolId = secrets.COGNITO_USER_POOL_ID;

    // Clear the fido_credentials attribute
    const updateParams = {
      UserPoolId: userPoolId,
      Username: user.userId,
      UserAttributes: [
        {
          Name: 'custom:fido_credentials',
          Value: '[]',
        },
      ],
    };

    await cognitoClient.send(new AdminUpdateUserAttributesCommand(updateParams));

    logger.info('FIDO credentials deleted successfully', {
      userId: user.userId,
    });

    return successResponse({
      message: 'Passkey removed successfully',
    });
  } catch (error) {
    logger.error('Failed to delete FIDO credentials', {
      error: error.message,
      userId: user.userId,
    });
    throw error;
  }
}
