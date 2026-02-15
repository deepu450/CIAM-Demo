const { successResponse, Logger } = require('../utils/common');

const logger = new Logger({ function: 'health' });

exports.handler = async (event) => {
  logger.info('Health check requested');
  
  return successResponse({
    status: 'healthy',
    timestamp: new Date().toISOString(),
    version: '1.0.0',
    service: 'ciam-demo-backend',
  });
};
